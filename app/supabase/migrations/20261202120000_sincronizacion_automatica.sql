-- =====================================================================
-- Pipeline A29 · Sincronización automática (2 dic 2026).
-- Cada cambio relevante en la app llega solo, en segundos, al Pipeline Dashboard
-- (Sheet) y a Notion. Ya no hace falta el botón ni esperar al lunes.
--
--   · sync_cola     una fila por cada cambio que todavía no salió (la llenan triggers)
--   · sync_estado   última vez que cada destino salió bien, y su último error
--   · sync_control  una sola fila: si hay una corrida en curso, cuándo se llamó a la
--                   app por última vez y cuántas veces seguidas falló (para esperar más)
--
-- Cómo viaja un cambio:
--   1. Un trigger anota el cambio en sync_cola y le pide a la app que sincronice
--      (pg_net llama a /api/sync recién cuando el guardado se confirma).
--   2. La app toma la cola (sync_tomar), corre la sincronización completa de siempre
--      con cada destino y la suelta (sync_soltar): si todo salió bien, borra lo que tomó.
--   3. Si algo falla o llegaron cambios mientras corría, el reloj de cada minuto
--      (migración «…_reloj») lo vuelve a intentar, cada vez esperando un poco más.
-- Lo que escribe la propia sincronización no se vuelve a encolar (app.sincronizando).
-- Para sumar un destino (por ejemplo Salesforce) no hace falta tocar nada de esto:
-- se agrega en app/src/lib/server/sync/motor.js y aparece solo en sync_estado.
-- =====================================================================

-- ---------- Orígenes nuevos en el registro de corridas ----------
alter table public.sheet_sync_runs drop constraint if exists sheet_sync_runs_origin_check;
alter table public.sheet_sync_runs add constraint sheet_sync_runs_origin_check
  check (origin in ('boton', 'semanal', 'accion', 'auto', 'hora'));

-- Las dos funciones que guardan una sincronización aceptan los orígenes nuevos y marcan
-- su transacción como «sincronizando», para que sus propios cambios no vuelvan a la cola.
-- Se editan sobre su definición actual (sin copiarlas enteras) y se frena si no calza.
do $do$
declare
  fn text;
  d text;
  viejo text := $v$if p_origin not in ('boton', 'semanal', 'accion') then raise exception 'Origen inválido: %', p_origin; end if;$v$;
  nuevo text := $v$if p_origin not in ('boton', 'semanal', 'accion', 'auto', 'hora') then raise exception 'Origen inválido: %', p_origin; end if;
  perform set_config('app.sincronizando', 'si', true);$v$;
begin
  foreach fn in array array['public.sheet_sync_apply(jsonb,text,text)', 'public.notion_sync_apply(jsonb,text,text)'] loop
    d := pg_get_functiondef(fn::regprocedure);
    if position(nuevo in d) > 0 then continue; end if; -- ya estaba
    if position(viejo in d) = 0 then raise exception 'No encuentro el control de origen en %', fn; end if;
    execute replace(d, viejo, nuevo);
  end loop;
end $do$;

-- ---------- Tablas ----------
create table public.sync_cola (
  id bigint generated always as identity primary key,
  person_id bigint,                      -- sin FK: las fichas no se borran y la cola es de paso
  motivo text not null,                  -- p. ej. people:update, person_forms:insert, quedan
  created_at timestamptz not null default now()
);

create table public.sync_estado (
  destino text primary key,              -- sheet · notion · (más adelante) salesforce
  intento_at timestamptz,
  ok_at timestamptz,
  error text,
  errores_seguidos integer not null default 0,
  resumen jsonb not null default '{}'::jsonb
);

create table public.sync_control (
  id smallint primary key default 1 check (id = 1),
  url text not null default 'https://pipeline-a29.pages.dev/api/sync',
  corriendo_desde timestamptz,
  corriendo_origen text,
  llamado_at timestamptz,
  fallos integer not null default 0,
  fin_at timestamptz
);
insert into public.sync_control (id) values (1) on conflict do nothing;

revoke all on public.sync_cola, public.sync_estado, public.sync_control from public, anon, authenticated;
grant select on public.sync_cola, public.sync_estado, public.sync_control to authenticated;
alter table public.sync_cola enable row level security;
alter table public.sync_estado enable row level security;
alter table public.sync_control enable row level security;
create policy "sync: admin lee" on public.sync_cola for select to authenticated using ((select private.has_role('admin')));
create policy "sync: admin lee" on public.sync_estado for select to authenticated using ((select private.has_role('admin')));
create policy "sync: admin lee" on public.sync_control for select to authenticated using ((select private.has_role('admin')));

-- ---------- Pedirle a la app que sincronice ----------
--   'cambio' → lo llama el trigger: enseguida, salvo que ya haya una corrida, se haya
--              llamado hace menos de 10 segundos o la última haya fallado.
--   'reloj'  → cada minuto: si quedó algo en la cola. Tras fallos espera 2, 4, 8… hasta 30 min.
--   'hora'   → cada hora: aunque no haya cola, para traer lo editado a mano en el Sheet y Notion.
create or replace function private.sync_disparar(p_motivo text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  c public.sync_control;
  espera interval;
begin
  -- skip locked: un guardado nunca queda esperando por esto
  select * into c from public.sync_control where id = 1 for update skip locked;
  if not found then return false; end if;
  if c.corriendo_desde is not null and c.corriendo_desde > now() - interval '3 minutes' then return false; end if;
  if p_motivo <> 'hora' and not exists (select 1 from public.sync_cola) then return false; end if;
  if p_motivo = 'cambio' then
    if c.fallos > 0 or (c.llamado_at is not null and c.llamado_at > now() - interval '10 seconds') then return false; end if;
  elsif p_motivo = 'reloj' then
    espera := case when c.fallos = 0 then interval '45 seconds'
                   else least(interval '30 minutes', interval '1 minute' * power(2, least(c.fallos, 10))) end;
    if c.llamado_at is not null and c.llamado_at > now() - espera then return false; end if;
  elsif p_motivo <> 'hora' then
    raise exception 'Motivo inválido: %', p_motivo;
  end if;
  -- se cuenta como fallo hasta que la app avise que salió bien (sync_soltar lo vuelve a 0)
  update public.sync_control set llamado_at = now(), fallos = fallos + 1 where id = 1;
  perform net.http_post(
    url := c.url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')),
    body := jsonb_build_object('motivo', p_motivo),
    timeout_milliseconds := 120000);
  return true;
end $$;
revoke all on function private.sync_disparar(text) from public, anon, authenticated;

-- ---------- Triggers: anotar cada cambio relevante ----------
create or replace function private.sync_encolar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pid bigint;
begin
  if coalesce(current_setting('app.sincronizando', true), '') = 'si' then return null; end if;
  if tg_table_name = 'people' then
    pid := new.id;
    if new.is_example and (tg_op = 'INSERT' or old.is_example) then return null; end if; -- los de ejemplo no se sincronizan
  elsif tg_table_name = 'person_forms' then
    pid := case when tg_op = 'DELETE' then old.person_id else new.person_id end;
    if exists (select 1 from public.people p where p.id = pid and p.is_example) then return null; end if;
  elsif tg_table_name = 'churches' then
    if not exists (select 1 from public.people p where p.church_id = new.id and not p.is_example) then return null; end if;
  end if;
  insert into public.sync_cola (person_id, motivo) values (pid, tg_table_name || ':' || lower(tg_op));
  -- pase lo que pase con el aviso, el guardado sigue: si falla, el reloj lo levanta
  begin
    perform private.sync_disparar('cambio');
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function private.sync_encolar() from public, anon, authenticated;

-- Solo los campos que viajan al Sheet o a Notion (ver PRODUCT.md §11)
create trigger people_sync_alta after insert on public.people
  for each row execute function private.sync_encolar();
create trigger people_sync_cambio after update on public.people
  for each row when ((old.first_name, old.last_name, old.email, old.country, old.region_id, old.city, old.church_id, old.church_name,
      old.stage, old.assessment_step, old.pipeline_status, old.dashboard, old.whatsapp, old.birth_date, old.personal_address,
      old.spouse_name, old.spouse_phone, old.social, old.mentor_name, old.next_action, old.due_date, old.action_owner, old.is_example)
    is distinct from (new.first_name, new.last_name, new.email, new.country, new.region_id, new.city, new.church_id, new.church_name,
      new.stage, new.assessment_step, new.pipeline_status, new.dashboard, new.whatsapp, new.birth_date, new.personal_address,
      new.spouse_name, new.spouse_phone, new.social, new.mentor_name, new.next_action, new.due_date, new.action_owner, new.is_example))
  execute function private.sync_encolar();
create trigger person_forms_sync after insert or update or delete on public.person_forms
  for each row execute function private.sync_encolar();
create trigger churches_sync after update of name on public.churches
  for each row when (old.name is distinct from new.name) execute function private.sync_encolar();

-- ---------- La app toma y suelta la cola ----------
-- Solo una corrida a la vez (botón, reloj o cambio). Si una quedó colgada más de 3 minutos, se la da por muerta.
create or replace function public.sync_tomar(p_origen text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.sync_control;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar' using errcode = '42501';
  end if;
  select * into c from public.sync_control where id = 1 for update;
  if c.corriendo_desde is not null and c.corriendo_desde > now() - interval '3 minutes' then
    return jsonb_build_object('ok', false, 'desde', c.corriendo_desde, 'origen', c.corriendo_origen);
  end if;
  update public.sync_control set corriendo_desde = now(), corriendo_origen = p_origen where id = 1;
  -- se devuelven los ids exactos: lo que llegue mientras corre queda para la próxima
  return jsonb_build_object('ok', true, 'ids', (select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from public.sync_cola));
end $$;

--   p_resultado = { destinos: { sheet: { ok, error, resumen }, notion: {…} }, repetir: bool }
create or replace function public.sync_soltar(p_ids jsonb, p_resultado jsonb, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d record;
  todo_ok boolean := true;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar' using errcode = '42501';
  end if;
  for d in select key, value from jsonb_each(coalesce(p_resultado->'destinos', '{}'::jsonb)) loop
    if not coalesce((d.value->>'ok')::boolean, false) then todo_ok := false; end if;
    insert into public.sync_estado as e (destino, intento_at, ok_at, error, errores_seguidos, resumen)
    values (d.key, now(),
      case when (d.value->>'ok')::boolean then now() end,
      case when (d.value->>'ok')::boolean then null else left(d.value->>'error', 2000) end,
      case when (d.value->>'ok')::boolean then 0 else 1 end,
      coalesce(d.value->'resumen', '{}'::jsonb))
    on conflict (destino) do update set
      intento_at = now(),
      ok_at = case when (d.value->>'ok')::boolean then now() else e.ok_at end,
      error = excluded.error,
      errores_seguidos = case when (d.value->>'ok')::boolean then 0 else e.errores_seguidos + 1 end,
      resumen = case when (d.value->>'ok')::boolean then excluded.resumen else e.resumen end;
  end loop;
  if todo_ok then
    delete from public.sync_cola where id in (select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) v);
  end if;
  if coalesce((p_resultado->>'repetir')::boolean, false) then
    insert into public.sync_cola (motivo) values ('quedan');
  end if;
  update public.sync_control set
    corriendo_desde = null, corriendo_origen = null, fin_at = now(),
    fallos = case when todo_ok then 0 else greatest(fallos, 1) end
  where id = 1;
  return jsonb_build_object('ok', todo_ok, 'en_cola', (select count(*) from public.sync_cola));
end $$;

revoke all on function public.sync_tomar(text, text), public.sync_soltar(jsonb, jsonb, text) from public;
grant execute on function public.sync_tomar(text, text), public.sync_soltar(jsonb, jsonb, text) to anon, authenticated;
