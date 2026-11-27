-- =====================================================================
-- Pipeline A29 · Sincronización con Notion (base «Partners, Candidates &
-- Aplicants»). PRODUCT.md §11, diseño acordado con Facundo el 27 nov 2026:
--   · Notion manda en los datos extra (WhatsApp, nacimiento, dirección,
--     esposa, redes, coach, próxima acción, formularios y el nombre): van y
--     vienen con la misma regla que el Sheet.
--   · Etapa, país, ciudad, email, iglesia y Status van solo de la app a
--     Notion (el Sheet manda en esos campos; Notion queda de respaldo).
--   · Fichas nuevas en Notion: se crean solas en la app como «todavía no».
--   · Status de salida o «Ancianos» cambiado en Notion: la app pregunta.
-- La lógica vive en el servidor (src/lib/server/notion/). Acá, lo que se
-- guarda entre corridas. Mismo permiso que el Sheet: admin o token del reloj.
-- =====================================================================

create table public.notion_links (
  person_id bigint primary key references public.people (id) on delete cascade,
  page_id text not null unique,          -- id de la página de Notion, sin guiones
  base_notion jsonb not null default '{}'::jsonb,
  base_app jsonb not null default '{}'::jsonb,
  linked_by text not null check (linked_by in ('importacion', 'email', 'nombre', 'manual', 'creada_app', 'creada_notion')),
  linked_at timestamptz not null default now(),
  seen_at timestamptz
);

create table public.notion_pending (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('dudosa', 'vieja', 'status', 'aviso')),
  page_id text,
  person_id bigint references public.people (id) on delete cascade,
  candidate_id bigint references public.people (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index notion_pending_person_idx on public.notion_pending (person_id);
create index notion_pending_candidate_idx on public.notion_pending (candidate_id);

-- Los conflictos de Notion van a la misma tabla que los del Sheet, marcados por fuente.
alter table public.sheet_conflicts add column source text not null default 'sheet' check (source in ('sheet', 'notion'));
alter table public.sheet_conflicts drop constraint sheet_conflicts_field_check;
alter table public.sheet_conflicts add constraint sheet_conflicts_field_check check (field in (
  'etapa', 'pais', 'ciudad', 'email', 'iglesia',
  'nombre', 'whatsapp', 'nacimiento', 'dir_personal', 'esposa', 'tel_esposa', 'redes', 'coach', 'proxima', 'fecha_proxima', 'formularios'));

-- Arranque: las fichas que la importación trajo de Notion ya saben cuál es su página.
insert into public.notion_links (person_id, page_id, linked_by)
select m.fila, replace(substr(m.clave, 8), '-', ''), 'importacion'
from private.import_map m
where m.tabla = 'people' and m.clave like 'notion:%'
  and exists (select 1 from public.people p where p.id = m.fila)
on conflict do nothing;

revoke all on public.notion_links, public.notion_pending from public, anon, authenticated;
grant select on public.notion_links, public.notion_pending to authenticated;
alter table public.notion_links enable row level security;
alter table public.notion_pending enable row level security;
create policy "notion: admin lee" on public.notion_links for select to authenticated using ((select private.has_role('admin')));
create policy "notion: admin lee" on public.notion_pending for select to authenticated using ((select private.has_role('admin')));

-- ---------- Estado para la sincronización con Notion ----------
create or replace function public.notion_sync_state(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar Notion' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email,
        'country', p.country, 'region_id', p.region_id, 'city', p.city, 'stage', p.stage,
        'assessment_step', p.assessment_step, 'pipeline_status', p.pipeline_status, 'dashboard', p.dashboard,
        'church_id', p.church_id, 'church_name', p.church_name, 'church', c.name,
        'whatsapp', p.whatsapp, 'birth_date', p.birth_date, 'personal_address', p.personal_address,
        'spouse_name', p.spouse_name, 'spouse_phone', p.spouse_phone, 'social', p.social,
        'mentor_name', p.mentor_name, 'next_action', p.next_action, 'due_date', p.due_date,
        'forms', (select coalesce(jsonb_object_agg(f.form, f.status), '{}'::jsonb) from public.person_forms f where f.person_id = p.id),
        'is_example', p.is_example) order by p.id), '[]'::jsonb)
      from public.people p left join public.churches c on c.id = p.church_id),
    'links', (select coalesce(jsonb_agg(jsonb_build_object(
        'person_id', l.person_id, 'page_id', l.page_id, 'base_notion', l.base_notion,
        'base_app', l.base_app, 'linked_by', l.linked_by)), '[]'::jsonb)
      from public.notion_links l),
    'conflicts', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'person_id', k.person_id, 'field', k.field,
        'app_value', k.app_value, 'sheet_value', k.sheet_value)), '[]'::jsonb)
      from public.sheet_conflicts k where k.status = 'open' and k.source = 'notion'),
    'pending', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'kind', x.kind, 'page_id', x.page_id, 'person_id', x.person_id,
        'candidate_id', x.candidate_id, 'data', x.data)), '[]'::jsonb)
      from public.notion_pending x),
    'ignored', (select coalesce(jsonb_agg(i.clave), '[]'::jsonb) from public.sheet_ignored i)
  );
end $$;

-- ---------- Aplicar lo que decidió la sincronización con Notion (todo o nada) ----------
-- p_plan:
--   updates   [{person_id, patch:{first_name, last_name, whatsapp, birth_date, personal_address, spouse_name,
--                                 spouse_phone, social, mentor_name, next_action, due_date, action_owner}}]
--   forms     [{person_id, approved:[…], following:[…]}]   (lo que no está en ninguna lista queda «pendiente»)
--   create    [{page_id, person:{…}, forms:{approved, following}, base_notion, base_app}]
--   links     [{person_id, page_id, base_notion, base_app, linked_by}]  (las bases se suman)
--   conflicts_open [{person_id, field, app_value, sheet_value(=valor en Notion), reason}] · conflicts_close [{id, status}]
--   pending   [{kind, page_id, person_id, candidate_id, data}] (reemplaza la lista) · pending_delete [id] · ignore [clave]
--   events [{person_id, kind, summary}] · summary {…} · error 'texto'
create or replace function public.notion_sync_apply(p_plan jsonb, p_origin text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x jsonb;
  pid bigint;
  creadas jsonb := '[]'::jsonb;
  run bigint;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar Notion' using errcode = '42501';
  end if;
  if p_origin not in ('boton', 'semanal', 'accion') then raise exception 'Origen inválido: %', p_origin; end if;

  if p_plan ? 'error' then
    insert into public.sheet_sync_runs (origin, ok, summary, error)
    values (p_origin, false, jsonb_build_object('fuente', 'notion') || coalesce(p_plan->'summary', '{}'::jsonb), left(p_plan->>'error', 2000))
    returning id into run;
    return jsonb_build_object('run_id', run, 'ok', false);
  end if;

  for x in select * from jsonb_array_elements(coalesce(p_plan->'updates', '[]'::jsonb)) loop
    update public.people p set
      first_name = case when x->'patch' ? 'first_name' then x->'patch'->>'first_name' else p.first_name end,
      last_name = case when x->'patch' ? 'last_name' then coalesce(x->'patch'->>'last_name', '') else p.last_name end,
      whatsapp = case when x->'patch' ? 'whatsapp' then nullif(x->'patch'->>'whatsapp', '') else p.whatsapp end,
      birth_date = case when x->'patch' ? 'birth_date' then (nullif(x->'patch'->>'birth_date', ''))::date else p.birth_date end,
      personal_address = case when x->'patch' ? 'personal_address' then nullif(x->'patch'->>'personal_address', '') else p.personal_address end,
      spouse_name = case when x->'patch' ? 'spouse_name' then nullif(x->'patch'->>'spouse_name', '') else p.spouse_name end,
      spouse_phone = case when x->'patch' ? 'spouse_phone' then nullif(x->'patch'->>'spouse_phone', '') else p.spouse_phone end,
      social = case when x->'patch' ? 'social' then coalesce(x->'patch'->'social', '{}'::jsonb) else p.social end,
      mentor_name = case when x->'patch' ? 'mentor_name' then nullif(x->'patch'->>'mentor_name', '') else p.mentor_name end,
      next_action = case when x->'patch' ? 'next_action' then nullif(x->'patch'->>'next_action', '') else p.next_action end,
      due_date = case when x->'patch' ? 'due_date' then (nullif(x->'patch'->>'due_date', ''))::date else p.due_date end,
      action_owner = case when x->'patch' ? 'action_owner' then (x->'patch'->>'action_owner')::public.action_owner else p.action_owner end,
      dashboard = case when x->'patch' ? 'dashboard' then (x->'patch'->>'dashboard')::public.dashboard_status else p.dashboard end
    where p.id = (x->>'person_id')::bigint;
  end loop;

  for x in select * from jsonb_array_elements(coalesce(p_plan->'create', '[]'::jsonb)) loop
    insert into public.people (first_name, last_name, region_id, country, city, email, stage, assessment_step, stage_since,
      pipeline_status, dashboard, church_name, whatsapp, birth_date, personal_address, spouse_name, spouse_phone, social,
      mentor_name, next_action, due_date, action_owner, origin)
    values (x->'person'->>'first_name', coalesce(x->'person'->>'last_name', ''), x->'person'->>'region_id',
      x->'person'->>'country', coalesce(x->'person'->>'city', ''), nullif(x->'person'->>'email', ''),
      (x->'person'->>'stage')::public.stage, (x->'person'->>'assessment_step')::smallint, current_date,
      coalesce(x->'person'->>'pipeline_status', 'active')::public.pipeline_status,
      coalesce(x->'person'->>'dashboard', 'todavia')::public.dashboard_status, nullif(x->'person'->>'church_name', ''),
      nullif(x->'person'->>'whatsapp', ''), (nullif(x->'person'->>'birth_date', ''))::date, nullif(x->'person'->>'personal_address', ''),
      nullif(x->'person'->>'spouse_name', ''), nullif(x->'person'->>'spouse_phone', ''), coalesce(x->'person'->'social', '{}'::jsonb),
      nullif(x->'person'->>'mentor_name', ''), nullif(x->'person'->>'next_action', ''), (nullif(x->'person'->>'due_date', ''))::date,
      (x->'person'->>'action_owner')::public.action_owner, 'Notion')
    returning id into pid;
    x := jsonb_set(x, '{person_id}', to_jsonb(pid));
    p_plan := jsonb_set(p_plan, '{forms}', coalesce(p_plan->'forms', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'person_id', pid, 'approved', coalesce(x->'forms'->'approved', '[]'::jsonb), 'following', coalesce(x->'forms'->'following', '[]'::jsonb))));
    delete from public.notion_links where page_id = x->>'page_id';
    insert into public.notion_links (person_id, page_id, base_notion, base_app, linked_by, seen_at)
    values (pid, x->>'page_id', coalesce(x->'base_notion', '{}'::jsonb), coalesce(x->'base_app', '{}'::jsonb), 'creada_notion', now());
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (pid, current_date, 'note', 'Creada desde Notion (queda «todavía no» para el Pipeline Dashboard).', auth.uid());
    creadas := creadas || jsonb_build_object('page_id', x->>'page_id', 'person_id', pid);
  end loop;

  -- Formularios: aprobados y en seguimiento según Notion; los que salen de las dos listas vuelven a «pendiente»
  for x in select * from jsonb_array_elements(coalesce(p_plan->'forms', '[]'::jsonb)) loop
    pid := (x->>'person_id')::bigint;
    insert into public.person_forms (person_id, form, status)
    select pid, f, 'approved' from jsonb_array_elements_text(coalesce(x->'approved', '[]'::jsonb)) f
    on conflict (person_id, form) do update set status = 'approved';
    insert into public.person_forms (person_id, form, status)
    select pid, f, 'following' from jsonb_array_elements_text(coalesce(x->'following', '[]'::jsonb)) f
    where not (coalesce(x->'approved', '[]'::jsonb) ? f)
    on conflict (person_id, form) do update set status = 'following';
    update public.person_forms set status = 'pending'
    where person_id = pid and status <> 'pending'
      and not (coalesce(x->'approved', '[]'::jsonb) ? form) and not (coalesce(x->'following', '[]'::jsonb) ? form);
  end loop;

  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  select (e->>'person_id')::bigint, current_date, e->>'kind', e->>'summary', auth.uid()
  from jsonb_array_elements(coalesce(p_plan->'events', '[]'::jsonb)) e;

  for x in select * from jsonb_array_elements(coalesce(p_plan->'links', '[]'::jsonb)) loop
    delete from public.notion_links where page_id = x->>'page_id' and person_id <> (x->>'person_id')::bigint;
    insert into public.notion_links (person_id, page_id, base_notion, base_app, linked_by, seen_at)
    values ((x->>'person_id')::bigint, x->>'page_id', coalesce(x->'base_notion', '{}'::jsonb), coalesce(x->'base_app', '{}'::jsonb),
            coalesce(x->>'linked_by', 'manual'), now())
    on conflict (person_id) do update set
      page_id = excluded.page_id,
      base_notion = notion_links.base_notion || excluded.base_notion,
      base_app = notion_links.base_app || excluded.base_app,
      linked_by = case when x ? 'linked_by' then excluded.linked_by else notion_links.linked_by end,
      seen_at = now();
  end loop;

  for x in select * from jsonb_array_elements(coalesce(p_plan->'conflicts_open', '[]'::jsonb)) loop
    insert into public.sheet_conflicts (person_id, field, app_value, sheet_value, reason, source)
    values ((x->>'person_id')::bigint, x->>'field', x->>'app_value', x->>'sheet_value', x->>'reason', 'notion')
    on conflict (person_id, field) where status = 'open' do update set
      app_value = excluded.app_value, sheet_value = excluded.sheet_value,
      reason = coalesce(excluded.reason, sheet_conflicts.reason);
  end loop;
  update public.sheet_conflicts k set status = c->>'status', resolved_at = now(), resolved_by = auth.uid()
  from jsonb_array_elements(coalesce(p_plan->'conflicts_close', '[]'::jsonb)) c
  where k.id = (c->>'id')::bigint and k.status = 'open' and k.source = 'notion';

  if p_plan ? 'pending' then
    delete from public.notion_pending where true;
    insert into public.notion_pending (kind, page_id, person_id, candidate_id, data)
    select e->>'kind', e->>'page_id', (e->>'person_id')::bigint, (e->>'candidate_id')::bigint, coalesce(e->'data', '{}'::jsonb)
    from jsonb_array_elements(p_plan->'pending') e;
  end if;
  delete from public.notion_pending where id in (select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(p_plan->'pending_delete', '[]'::jsonb)) v);
  insert into public.sheet_ignored (clave)
  select v #>> '{}' from jsonb_array_elements(coalesce(p_plan->'ignore', '[]'::jsonb)) v
  on conflict do nothing;

  insert into public.sheet_sync_runs (origin, ok, summary)
  values (p_origin, true, jsonb_build_object('fuente', 'notion') || coalesce(p_plan->'summary', '{}'::jsonb))
  returning id into run;
  return jsonb_build_object('run_id', run, 'ok', true, 'created', creadas);
end $$;

revoke all on function public.notion_sync_state(text), public.notion_sync_apply(jsonb, text, text) from public;
grant execute on function public.notion_sync_state(text), public.notion_sync_apply(jsonb, text, text) to anon, authenticated;
