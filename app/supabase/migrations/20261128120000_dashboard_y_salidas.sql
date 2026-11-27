-- =====================================================================
-- Pipeline A29 · Quién va al Pipeline Dashboard y salidas del pipeline
-- (PRODUCT.md §11, decisiones de Facundo del 27 nov 2026).
--
--   · people.dashboard: si (se prepara para plantar: va al Sheet) ·
--     todavia (pocos datos: espera) · anciano (evaluado para seguir en su
--     iglesia: nunca va al Sheet). Las fichas nuevas arrancan en «todavia».
--   · people.left_on / left_note: fecha y nota de la salida. El motivo es el
--     estado (pipeline_status) o, si pasó a iglesia establecida, quedar activo
--     sin etapa. La ficha nunca se borra: queda en la pestaña Archivo.
--   · registrar_salida(): sacar o volver a alguien del pipeline (solo admin).
--   · La sincronización entiende las salidas en los dos sentidos.
-- =====================================================================

create type public.dashboard_status as enum ('si', 'todavia', 'anciano');

alter table public.people
  add column dashboard public.dashboard_status not null default 'todavia',
  add column left_on date,
  add column left_note text;

-- Arranque: quien ya está unido a una fila del Sheet va al Dashboard.
update public.people p set dashboard = 'si'
where exists (select 1 from public.sheet_links l where l.person_id = p.id);
-- Los que en la importación quedaron «preparándose como ancianos para quedarse en
-- su iglesia» (en el pipeline y ya vinculados a una iglesia miembro) son ancianos.
update public.people p set dashboard = 'anciano'
where p.pipeline_status = 'active' and p.stage in ('rec', 'ent', 'ass', 'c1') and p.church_id is not null
  and not exists (select 1 from public.sheet_links l where l.person_id = p.id);

-- Nuevas listas de la pantalla Sincronización
alter table public.sheet_pending drop constraint sheet_pending_kind_check;
alter table public.sheet_pending add constraint sheet_pending_kind_check
  check (kind in ('nueva', 'dudosa', 'falta', 'espera', 'sacar', 'quitada', 'aviso'));

-- ---------- Salidas y regresos (solo admin) ----------
-- p_motivo: establecida · transicion · abandono · no_recomendado · pausa · volver
create or replace function public.registrar_salida(p_person bigint, p_motivo text, p_fecha date default current_date,
  p_nota text default null, p_etapa public.stage default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  per public.people;
  resumen text;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede registrar salidas del pipeline' using errcode = '42501';
  end if;
  select * into per from public.people where id = p_person;
  if not found then raise exception 'No encuentro esa ficha'; end if;
  p_fecha := coalesce(p_fecha, current_date);

  if p_motivo = 'volver' then
    update public.people set pipeline_status = 'active', stage = coalesce(p_etapa, stage, 'rec'),
      assessment_step = case when coalesce(p_etapa, stage, 'rec') = 'ass' then coalesce(assessment_step, 1) else null end,
      stage_since = p_fecha, left_on = null, left_note = null
    where id = p_person;
    resumen := 'Volvió al pipeline' || coalesce(' (' || p_nota || ')', '') || '.';
  elsif p_motivo = 'establecida' then
    if per.church_id is null then
      raise exception 'Para pasar a iglesia establecida, la ficha tiene que estar vinculada a su iglesia miembro';
    end if;
    update public.people set pipeline_status = 'active', stage = null, assessment_step = null,
      left_on = p_fecha, left_note = p_nota
    where id = p_person;
    -- la iglesia deja de ser plantación cuando ya no le quedan pastores en Cohort 2
    update public.churches c set kind = 'established'
    where c.id = per.church_id and not exists (
      select 1 from public.people x where x.church_id = c.id and x.stage = 'c2' and x.pipeline_status = 'active');
    resumen := 'Salió del pipeline: pasó a miembro de iglesia establecida' || coalesce(' (' || p_nota || ')', '') || '.';
  elsif p_motivo in ('transicion', 'abandono', 'no_recomendado', 'pausa') then
    update public.people set
      pipeline_status = (case p_motivo when 'transicion' then 'former_member' when 'abandono' then 'archived'
                          when 'no_recomendado' then 'not_recommended' else 'paused' end)::public.pipeline_status,
      left_on = p_fecha, left_note = p_nota
    where id = p_person;
    resumen := 'Salió del pipeline: ' || case p_motivo when 'transicion' then 'transición / ex pastor' when 'abandono' then 'abandonó el pipeline'
      when 'no_recomendado' then 'no recomendado' else 'en pausa' end || coalesce(' (' || p_nota || ')', '') || '.';
  else
    raise exception 'Motivo inválido: %', p_motivo;
  end if;

  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, p_fecha, 'stage', resumen, auth.uid());
end $$;
revoke all on function public.registrar_salida(bigint, text, date, text, public.stage) from public, anon;
grant execute on function public.registrar_salida(bigint, text, date, text, public.stage) to authenticated;

-- ---------- Sincronización: el estado ahora trae dashboard y salida ----------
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
        'dashboard', p.dashboard, 'left_on', p.left_on, 'left_note', p.left_note,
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

-- ---------- Sincronización: aplicar (suma dashboard, salida y desvincular) ----------
--   updates.patch admite además: dashboard, left_on, left_note
--   unlinks [person_id, …]: la persona deja de estar unida a una fila del Sheet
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
      church_name = case when x->'patch' ? 'church_name' then nullif(x->'patch'->>'church_name', '') else p.church_name end,
      dashboard = case when x->'patch' ? 'dashboard' then (x->'patch'->>'dashboard')::public.dashboard_status else p.dashboard end,
      left_on = case when x->'patch' ? 'left_on' then (x->'patch'->>'left_on')::date else p.left_on end,
      left_note = case when x->'patch' ? 'left_note' then x->'patch'->>'left_note' else p.left_note end
    where p.id = (x->>'person_id')::bigint;
  end loop;

  for x in select * from jsonb_array_elements(coalesce(p_plan->'create', '[]'::jsonb)) loop
    insert into public.people (first_name, last_name, region_id, country, city, email, stage, stage_since, church_name, origin, dashboard)
    values (x->'person'->>'first_name', coalesce(x->'person'->>'last_name', ''), x->'person'->>'region_id',
            x->'person'->>'country', coalesce(x->'person'->>'city', ''), nullif(x->'person'->>'email', ''),
            (x->'person'->>'stage')::public.stage, current_date, nullif(x->'person'->>'church_name', ''), 'Pipeline Dashboard (Sheet)', 'si')
    returning id into pid;
    delete from public.sheet_links where sheet_key = x->>'sheet_key';
    insert into public.sheet_links (person_id, sheet_key, base_sheet, base_app, linked_by, seen_at)
    values (pid, x->>'sheet_key', coalesce(x->'base_sheet', '{}'::jsonb), coalesce(x->'base_app', '{}'::jsonb), 'creada_app', now());
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (pid, current_date, 'note', 'Creada desde el Pipeline Dashboard (Sheet).', auth.uid());
    creadas := creadas || jsonb_build_object('sheet_key', x->>'sheet_key', 'person_id', pid);
  end loop;

  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  select (e->>'person_id')::bigint, current_date, e->>'kind', e->>'summary', auth.uid()
  from jsonb_array_elements(coalesce(p_plan->'events', '[]'::jsonb)) e;

  delete from public.sheet_links where person_id in (
    select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(p_plan->'unlinks', '[]'::jsonb)) v);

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
