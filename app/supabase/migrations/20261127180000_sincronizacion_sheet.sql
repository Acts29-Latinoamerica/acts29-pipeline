-- =====================================================================
-- Pipeline A29 · Sincronización con el Pipeline Dashboard (Google Sheet,
-- pestaña Latam). PRODUCT.md §11 y §17b.
--
-- La lógica (leer el Sheet, comparar, escribir) vive en el servidor de la app
-- (src/lib/server/sheet/). Acá queda lo que se guarda entre una corrida y otra:
--   · sheet_links      qué fila del Sheet es cada persona y el último valor visto
--                      en cada lado (para saber quién cambió desde la vez anterior)
--   · sheet_conflicts  diferencias que elige un coordinador
--   · sheet_pending    filas nuevas o dudosas, personas que faltan en el Sheet, avisos
--   · sheet_ignored    lo que el coordinador decidió no sincronizar
--   · sheet_sync_runs  registro de cada corrida
-- Solo los admin leen estas tablas. Se escriben únicamente con las funciones de
-- abajo, que piden ser admin o el token del reloj semanal (guardado en Vault).
-- =====================================================================

create table public.sheet_links (
  person_id bigint primary key references public.people (id) on delete cascade,
  sheet_key text not null unique,        -- sheet:<email> o sheet:<nombre-normalizado> (como en la importación)
  sheet_row integer,                     -- última fila donde se vio (solo referencia; se busca siempre por la clave)
  base_sheet jsonb not null default '{}'::jsonb,
  base_app jsonb not null default '{}'::jsonb,
  linked_by text not null check (linked_by in ('email', 'nombre', 'manual', 'creada_app', 'agregada_sheet')),
  linked_at timestamptz not null default now(),
  seen_at timestamptz
);

create table public.sheet_conflicts (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.people (id) on delete cascade,
  field text not null check (field in ('etapa', 'pais', 'ciudad', 'email', 'iglesia')),
  app_value text,
  sheet_value text,
  reason text,
  status text not null default 'open' check (status in ('open', 'app', 'sheet', 'dismissed', 'same')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create unique index sheet_conflicts_open_idx on public.sheet_conflicts (person_id, field) where status = 'open';
create index sheet_conflicts_resolved_by_idx on public.sheet_conflicts (resolved_by);

create table public.sheet_pending (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('nueva', 'dudosa', 'falta', 'aviso')),
  sheet_key text,
  person_id bigint references public.people (id) on delete cascade,
  candidate_id bigint references public.people (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index sheet_pending_person_idx on public.sheet_pending (person_id);
create index sheet_pending_candidate_idx on public.sheet_pending (candidate_id);

create table public.sheet_ignored (
  clave text primary key,                -- sheet:<…> (fila del Sheet) o persona:<id>
  ignored_by uuid references public.profiles (id) on delete set null default auth.uid(),
  ignored_at timestamptz not null default now()
);
create index sheet_ignored_by_idx on public.sheet_ignored (ignored_by);

create table public.sheet_sync_runs (
  id bigint generated always as identity primary key,
  origin text not null check (origin in ('boton', 'semanal', 'accion')),
  started_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  ok boolean not null,
  summary jsonb not null default '{}'::jsonb,
  error text
);
create index sheet_sync_runs_created_idx on public.sheet_sync_runs (created_at desc);
create index sheet_sync_runs_started_by_idx on public.sheet_sync_runs (started_by);

create trigger sheet_conflicts_touch before update on public.sheet_conflicts for each row execute function private.touch_updated_at();

-- ---------- Permisos: solo los admin leen; nadie escribe directo ----------
revoke all on public.sheet_links, public.sheet_conflicts, public.sheet_pending, public.sheet_ignored, public.sheet_sync_runs from public, anon, authenticated;
grant select on public.sheet_links, public.sheet_conflicts, public.sheet_pending, public.sheet_ignored, public.sheet_sync_runs to authenticated;

alter table public.sheet_links enable row level security;
alter table public.sheet_conflicts enable row level security;
alter table public.sheet_pending enable row level security;
alter table public.sheet_ignored enable row level security;
alter table public.sheet_sync_runs enable row level security;

create policy "sheet: admin lee" on public.sheet_links for select to authenticated using ((select private.has_role('admin')));
create policy "sheet: admin lee" on public.sheet_conflicts for select to authenticated using ((select private.has_role('admin')));
create policy "sheet: admin lee" on public.sheet_pending for select to authenticated using ((select private.has_role('admin')));
create policy "sheet: admin lee" on public.sheet_ignored for select to authenticated using ((select private.has_role('admin')));
create policy "sheet: admin lee" on public.sheet_sync_runs for select to authenticated using ((select private.has_role('admin')));

-- ---------- ¿Quién puede sincronizar? ----------
-- Un admin con su sesión, o el reloj semanal con el token que vive en Vault
-- (secreto «sheet_sync_token», lo crea la migración del reloj).
create or replace function private.sheet_sync_allowed(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_role('admin'))
      or (p_token is not null and length(p_token) >= 32 and exists (
            select 1 from vault.decrypted_secrets s
            where s.name = 'sheet_sync_token' and s.decrypted_secret = p_token))
$$;
revoke all on function private.sheet_sync_allowed(text) from public, anon, authenticated;

-- ---------- Estado actual: personas, vínculos, conflictos abiertos e ignorados ----------
create or replace function public.sheet_sync_state(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar el Sheet' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email,
        'country', p.country, 'region_id', p.region_id, 'city', p.city, 'stage', p.stage,
        'assessment_step', p.assessment_step, 'pipeline_status', p.pipeline_status,
        'church_id', p.church_id, 'church_name', p.church_name, 'church', c.name,
        'is_example', p.is_example) order by p.id), '[]'::jsonb)
      from public.people p left join public.churches c on c.id = p.church_id),
    'links', (select coalesce(jsonb_agg(jsonb_build_object(
        'person_id', l.person_id, 'sheet_key', l.sheet_key, 'sheet_row', l.sheet_row,
        'base_sheet', l.base_sheet, 'base_app', l.base_app, 'linked_by', l.linked_by)), '[]'::jsonb)
      from public.sheet_links l),
    'conflicts', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'person_id', k.person_id, 'field', k.field,
        'app_value', k.app_value, 'sheet_value', k.sheet_value)), '[]'::jsonb)
      from public.sheet_conflicts k where k.status = 'open'),
    'pending', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'kind', x.kind, 'sheet_key', x.sheet_key, 'person_id', x.person_id,
        'candidate_id', x.candidate_id, 'data', x.data)), '[]'::jsonb)
      from public.sheet_pending x),
    'ignored', (select coalesce(jsonb_agg(i.clave), '[]'::jsonb) from public.sheet_ignored i)
  );
end $$;

-- ---------- Aplicar lo que decidió la sincronización (todo o nada) ----------
-- p_plan (todas las claves son opcionales):
--   updates          [{person_id, patch:{stage, assessment_step, pipeline_status, country, region_id, city, email, church_name}}]
--   events           [{person_id, kind, summary}]
--   create           [{sheet_key, person:{first_name, last_name, region_id, country, city, email, stage, church_name}, base_sheet, base_app}]
--   links            [{person_id, sheet_key, sheet_row, base_sheet, base_app, linked_by}]  (las bases se suman a las que hay)
--   conflicts_open   [{person_id, field, app_value, sheet_value, reason}]
--   conflicts_close  [{id, status}]
--   pending          [{kind, sheet_key, person_id, candidate_id, data}]  (si viene, reemplaza la lista entera)
--   pending_delete   [id, …]
--   ignore           [clave, …]
--   summary {…} · error 'texto' (registra una corrida fallida y no aplica nada)
create or replace function public.sheet_sync_apply(p_plan jsonb, p_origin text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x jsonb;
  pid bigint;
  creadas jsonb := '[]'::jsonb;
  run bigint;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar el Sheet' using errcode = '42501';
  end if;
  if p_origin not in ('boton', 'semanal', 'accion') then raise exception 'Origen inválido: %', p_origin; end if;

  if p_plan ? 'error' then
    insert into public.sheet_sync_runs (origin, ok, summary, error)
    values (p_origin, false, coalesce(p_plan->'summary', '{}'::jsonb), left(p_plan->>'error', 2000))
    returning id into run;
    return jsonb_build_object('run_id', run, 'ok', false);
  end if;

  -- 1. Cambios en las fichas (solo estos campos)
  for x in select * from jsonb_array_elements(coalesce(p_plan->'updates', '[]'::jsonb)) loop
    update public.people p set
      stage = case when x->'patch' ? 'stage' then (x->'patch'->>'stage')::public.stage else p.stage end,
      stage_since = case when x->'patch' ? 'stage' and (x->'patch'->>'stage') is distinct from p.stage::text then current_date else p.stage_since end,
      assessment_step = case when x->'patch' ? 'assessment_step' then (x->'patch'->>'assessment_step')::smallint else p.assessment_step end,
      pipeline_status = case when x->'patch' ? 'pipeline_status' then (x->'patch'->>'pipeline_status')::public.pipeline_status else p.pipeline_status end,
      country = case when x->'patch' ? 'country' then x->'patch'->>'country' else p.country end,
      region_id = case when x->'patch' ? 'region_id' then x->'patch'->>'region_id' else p.region_id end,
      city = case when x->'patch' ? 'city' then x->'patch'->>'city' else p.city end,
      email = case when x->'patch' ? 'email' then nullif(x->'patch'->>'email', '') else p.email end,
      church_name = case when x->'patch' ? 'church_name' then nullif(x->'patch'->>'church_name', '') else p.church_name end
    where p.id = (x->>'person_id')::bigint;
  end loop;

  -- 2. Personas nuevas que vienen del Sheet
  for x in select * from jsonb_array_elements(coalesce(p_plan->'create', '[]'::jsonb)) loop
    insert into public.people (first_name, last_name, region_id, country, city, email, stage, stage_since, church_name, origin)
    values (x->'person'->>'first_name', coalesce(x->'person'->>'last_name', ''), x->'person'->>'region_id',
            x->'person'->>'country', coalesce(x->'person'->>'city', ''), nullif(x->'person'->>'email', ''),
            (x->'person'->>'stage')::public.stage, current_date, nullif(x->'person'->>'church_name', ''), 'Pipeline Dashboard (Sheet)')
    returning id into pid;
    delete from public.sheet_links where sheet_key = x->>'sheet_key';
    insert into public.sheet_links (person_id, sheet_key, base_sheet, base_app, linked_by, seen_at)
    values (pid, x->>'sheet_key', coalesce(x->'base_sheet', '{}'::jsonb), coalesce(x->'base_app', '{}'::jsonb), 'creada_app', now());
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (pid, current_date, 'note', 'Creada desde el Pipeline Dashboard (Sheet).', auth.uid());
    creadas := creadas || jsonb_build_object('sheet_key', x->>'sheet_key', 'person_id', pid);
  end loop;

  -- 3. Historial
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  select (e->>'person_id')::bigint, current_date, e->>'kind', e->>'summary', auth.uid()
  from jsonb_array_elements(coalesce(p_plan->'events', '[]'::jsonb)) e;

  -- 4. Vínculos persona ↔ fila (las bases se suman campo por campo)
  for x in select * from jsonb_array_elements(coalesce(p_plan->'links', '[]'::jsonb)) loop
    delete from public.sheet_links where sheet_key = x->>'sheet_key' and person_id <> (x->>'person_id')::bigint;
    insert into public.sheet_links (person_id, sheet_key, sheet_row, base_sheet, base_app, linked_by, seen_at)
    values ((x->>'person_id')::bigint, x->>'sheet_key', (x->>'sheet_row')::integer,
            coalesce(x->'base_sheet', '{}'::jsonb), coalesce(x->'base_app', '{}'::jsonb), coalesce(x->>'linked_by', 'manual'), now())
    on conflict (person_id) do update set
      sheet_key = excluded.sheet_key,
      sheet_row = coalesce(excluded.sheet_row, sheet_links.sheet_row),
      base_sheet = sheet_links.base_sheet || excluded.base_sheet,
      base_app = sheet_links.base_app || excluded.base_app,
      linked_by = case when x ? 'linked_by' then excluded.linked_by else sheet_links.linked_by end,
      seen_at = now();
  end loop;

  -- 5. Conflictos
  for x in select * from jsonb_array_elements(coalesce(p_plan->'conflicts_open', '[]'::jsonb)) loop
    insert into public.sheet_conflicts (person_id, field, app_value, sheet_value, reason)
    values ((x->>'person_id')::bigint, x->>'field', x->>'app_value', x->>'sheet_value', x->>'reason')
    on conflict (person_id, field) where status = 'open' do update set
      app_value = excluded.app_value, sheet_value = excluded.sheet_value,
      reason = coalesce(excluded.reason, sheet_conflicts.reason);
  end loop;
  update public.sheet_conflicts k set status = c->>'status', resolved_at = now(), resolved_by = auth.uid()
  from jsonb_array_elements(coalesce(p_plan->'conflicts_close', '[]'::jsonb)) c
  where k.id = (c->>'id')::bigint and k.status = 'open';

  -- 6. Pendientes e ignorados
  if p_plan ? 'pending' then
    delete from public.sheet_pending where true;
    insert into public.sheet_pending (kind, sheet_key, person_id, candidate_id, data)
    select e->>'kind', e->>'sheet_key', (e->>'person_id')::bigint, (e->>'candidate_id')::bigint, coalesce(e->'data', '{}'::jsonb)
    from jsonb_array_elements(p_plan->'pending') e;
  end if;
  delete from public.sheet_pending where id in (select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(p_plan->'pending_delete', '[]'::jsonb)) v);
  insert into public.sheet_ignored (clave)
  select v #>> '{}' from jsonb_array_elements(coalesce(p_plan->'ignore', '[]'::jsonb)) v
  on conflict do nothing;

  insert into public.sheet_sync_runs (origin, ok, summary)
  values (p_origin, true, coalesce(p_plan->'summary', '{}'::jsonb))
  returning id into run;
  return jsonb_build_object('run_id', run, 'ok', true, 'created', creadas);
end $$;

-- El reloj semanal llama sin sesión (rol anon) y se identifica con el token.
revoke all on function public.sheet_sync_state(text), public.sheet_sync_apply(jsonb, text, text) from public;
grant execute on function public.sheet_sync_state(text), public.sheet_sync_apply(jsonb, text, text) to anon, authenticated;
