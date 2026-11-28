-- =====================================================================
-- Pipeline A29 · Recordatorios automáticos (§8) y reporte semanal «Trabados y vencidos» (§10)
--   · Salen por email con Resend desde la app (Cloudflare), llamada cada día por el reloj
--     de Supabase con el mismo token del Sheet (SHEET_SYNC_TOKEN, en Vault).
--   · app_settings.recordatorios: interruptor general. Arranca APAGADO: no sale nada a
--     ningún plantador hasta que un administrador lo prende en Gestión › Recordatorios.
--   · reminders_log: lo que se envió (o falló). Evita mandar dos veces el mismo aviso
--     para el mismo vencimiento.
-- =====================================================================

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid()
);
create index app_settings_updated_by_idx on public.app_settings (updated_by);
alter table public.app_settings enable row level security;
grant select, insert, update on public.app_settings to authenticated;
create policy "ajustes: admin" on public.app_settings for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
insert into public.app_settings (key, value) values ('recordatorios', '{"activos": false, "reporte": true}') on conflict do nothing;

create table public.reminders_log (
  id bigint generated always as identity primary key,
  person_id bigint references public.people (id) on delete cascade,
  kind text not null check (kind in ('antes', 'vencido', 'vencido2', 'reporte', 'prueba')),
  due_date date,
  to_email text not null,
  status text not null check (status in ('enviado', 'error')),
  detail text,
  created_at timestamptz not null default now()
);
create index reminders_log_person_idx on public.reminders_log (person_id);
create index reminders_log_created_idx on public.reminders_log (created_at desc);
create unique index reminders_log_once on public.reminders_log (person_id, kind, due_date) where status = 'enviado' and person_id is not null;
alter table public.reminders_log enable row level security;
grant select on public.reminders_log to authenticated;
create policy "recordatorios: admin lee" on public.reminders_log for select to authenticated using ((select private.has_role('admin')));

-- Lo que necesita la corrida: ajustes, personas activas con sus plazos, ya enviados y a quién va el reporte
create or replace function public.recordatorios_estado(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'ajustes', coalesce((select value from public.app_settings where key = 'recordatorios'), '{}'::jsonb),
    'personas', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email, 'region_id', p.region_id,
        'city', p.city, 'country', p.country, 'stage', p.stage, 'assessment_step', p.assessment_step, 'pipeline_status', p.pipeline_status,
        'next_action', p.next_action, 'action_owner', p.action_owner, 'due_date', p.due_date, 'stage_since', p.stage_since,
        'pipeline_since', p.pipeline_since, 'last_contact_on', p.last_contact_on, 'dashboard', p.dashboard, 'is_example', p.is_example)), '[]'::jsonb)
      from public.people p where p.stage is not null and p.pipeline_status = 'active'),
    'enviados', (select coalesce(jsonb_agg(jsonb_build_object('person_id', l.person_id, 'kind', l.kind, 'due_date', l.due_date)), '[]'::jsonb)
      from public.reminders_log l where l.status = 'enviado' and l.person_id is not null and l.created_at > now() - interval '120 days'),
    'reporte_hecho', exists (select 1 from public.reminders_log l where l.kind = 'reporte' and l.status = 'enviado' and l.created_at > now() - interval '5 days'),
    'admins', (select coalesce(jsonb_agg(distinct pr.email), '[]'::jsonb)
      from public.user_roles ur join public.profiles pr on pr.id = ur.user_id where ur.role = 'admin' and pr.email is not null)
  );
end $$;
revoke all on function public.recordatorios_estado(text) from public, anon;
grant execute on function public.recordatorios_estado(text) to anon, authenticated;

-- Deja constancia de un envío (y, si fue a un plantador, en su historial)
create or replace function public.recordatorio_registrar(p_token text, p_person bigint, p_kind text, p_due date, p_to text, p_status text, p_detail text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  insert into public.reminders_log (person_id, kind, due_date, to_email, status, detail)
  values (p_person, p_kind, p_due, left(p_to, 500), p_status, left(p_detail, 500))
  on conflict do nothing;
  if p_person is not null and p_status = 'enviado' and p_kind in ('antes', 'vencido', 'vencido2') then
    insert into public.person_events (person_id, occurred_on, kind, summary)
    values (p_person, current_date, 'email', 'Recordatorio automático: ' ||
      case p_kind when 'antes' then 'su paso vence en 3 días' when 'vencido' then 'su paso venció' else 'su paso sigue vencido' end || '.');
  end if;
end $$;
revoke all on function public.recordatorio_registrar(text, bigint, text, date, text, text, text) from public, anon;
grant execute on function public.recordatorio_registrar(text, bigint, text, date, text, text, text) to anon, authenticated;

-- Reloj diario: 7:00 de Uruguay (10:00 UTC). Los lunes también sale el reporte semanal.
select cron.schedule(
  'recordatorios-diarios',
  '0 10 * * *',
  $$
  select net.http_post(
    url := 'https://app.acts29latinos.com/api/recordatorios/diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
