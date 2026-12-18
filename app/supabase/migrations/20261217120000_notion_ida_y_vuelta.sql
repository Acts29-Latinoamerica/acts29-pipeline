-- Notion: email, país, ciudad e iglesia ahora van y vienen (17 dic 2026, PRODUCT.md §11).
--
-- Antes la app siempre pisaba esos campos en Notion, así que un cambio hecho en Notion (por
-- ejemplo, el nombre nuevo de una iglesia) se revertía en la corrida siguiente. Ahora gana el
-- lado que cambió y, si cambiaron los dos, el editado más tarde.
--
--   · notion_sync_state  suma la fecha de la última edición de cada ficha y de su iglesia
--                        (para decidir cuál es más reciente).
--   · notion_sync_apply  acepta email, país, región, ciudad y nombre de iglesia en `updates`
--                        y una lista nueva `churches` [{church_id, name}] para renombrar una
--                        iglesia de la red (todos sus pastores). Lo demás queda igual que en
--                        20261202120000 (orígenes auto/hora y app.sincronizando).
--
-- `updates` [{person_id, patch:{first_name, last_name, whatsapp, birth_date, personal_address, spouse_name,
--   spouse_phone, social, mentor_name, next_action, due_date, action_owner, dashboard,
--   email, country, region_id, city, church_name}}]  (un vacío en email, país, ciudad o iglesia no borra)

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
        'updated_at', p.updated_at, 'church_updated_at', c.updated_at,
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
  if p_origin not in ('boton', 'semanal', 'accion', 'auto', 'hora') then raise exception 'Origen inválido: %', p_origin; end if;
  perform set_config('app.sincronizando', 'si', true);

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
      dashboard = case when x->'patch' ? 'dashboard' then (x->'patch'->>'dashboard')::public.dashboard_status else p.dashboard end,
      email = case when x->'patch' ? 'email' then coalesce(nullif(lower(trim(x->'patch'->>'email')), ''), p.email) else p.email end,
      country = case when x->'patch' ? 'country' then coalesce(nullif(trim(x->'patch'->>'country'), ''), p.country) else p.country end,
      region_id = case when x->'patch' ? 'region_id' then coalesce(nullif(x->'patch'->>'region_id', ''), p.region_id) else p.region_id end,
      city = case when x->'patch' ? 'city' then coalesce(nullif(trim(x->'patch'->>'city'), ''), p.city) else p.city end,
      church_name = case when x->'patch' ? 'church_name' then coalesce(nullif(trim(x->'patch'->>'church_name'), ''), p.church_name) else p.church_name end
    where p.id = (x->>'person_id')::bigint;
  end loop;

  -- Iglesias de la red renombradas en Notion (vale para todos sus pastores). Un vacío no borra el nombre.
  for x in select * from jsonb_array_elements(coalesce(p_plan->'churches', '[]'::jsonb)) loop
    update public.churches set name = left(trim(x->>'name'), 200)
    where id = (x->>'church_id')::bigint and nullif(trim(x->>'name'), '') is not null;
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
