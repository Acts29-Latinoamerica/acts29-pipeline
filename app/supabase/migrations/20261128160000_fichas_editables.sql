-- =====================================================================
-- Pipeline A29 · Fichas editables (PRODUCT.md §4.1 y §6)
-- Tres funciones para que un administrador cambie una ficha. Cada una deja
-- su rastro en el historial. Los cambios llegan solos al Sheet y a Notion en
-- la próxima sincronización (la app detecta que cambió de su lado).
--   · mover_etapa()       etapa y, en Assessment, el paso (1 a 3)
--   · registrar_accion()  marcar hecha la próxima acción y cargar la siguiente
--                         (siempre texto + responsable + fecha límite)
--   · editar_ficha()      datos de la persona (lista cerrada de campos)
-- =====================================================================

create or replace function private.nombre_etapa(s public.stage, paso smallint)
returns text language sql immutable set search_path = '' as $$
  select case s when 'rec' then 'Reclutamiento' when 'ent' then 'Entrenamiento'
    when 'ass' then 'Assessment' || coalesce(' (paso ' || paso || ')', '') when 'c1' then 'Cohort 1' when 'c2' then 'Cohort 2'
    else 'sin etapa' end
$$;

create or replace function public.mover_etapa(p_person bigint, p_stage public.stage, p_step integer default null, p_nota text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare per public.people;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede mover de etapa' using errcode = '42501';
  end if;
  select * into per from public.people where id = p_person;
  if not found then raise exception 'No encuentro esa ficha'; end if;
  if per.pipeline_status <> 'active' then raise exception 'La persona está fuera del pipeline: primero volvela al pipeline desde su ficha'; end if;
  if p_step is not null and (p_stage <> 'ass' or p_step not between 1 and 3) then raise exception 'El paso solo existe en Assessment (1 a 3)'; end if;
  if per.stage is not distinct from p_stage and per.assessment_step is not distinct from (case when p_stage = 'ass' then coalesce(p_step, 1)::smallint end) then
    return; -- nada que cambiar
  end if;
  update public.people set stage = p_stage,
    assessment_step = case when p_stage = 'ass' then coalesce(p_step::smallint, case when stage = 'ass' then assessment_step end, 1) end,
    stage_since = case when stage is distinct from p_stage then current_date else stage_since end
  where id = p_person;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, current_date, 'stage',
    'Etapa: ' || private.nombre_etapa(per.stage, per.assessment_step) || ' → '
      || private.nombre_etapa(p_stage, (select assessment_step from public.people where id = p_person))
      || coalesce('. ' || nullif(trim(p_nota), ''), '') || '.',
    auth.uid());
end $$;

create or replace function public.registrar_accion(p_person bigint, p_hecha boolean, p_nota text,
  p_siguiente text, p_responsable public.action_owner, p_fecha date)
returns void language plpgsql security invoker set search_path = '' as $$
declare per public.people;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede cambiar la próxima acción' using errcode = '42501';
  end if;
  if nullif(trim(p_siguiente), '') is null or p_responsable is null or p_fecha is null then
    raise exception 'La próxima acción necesita texto, responsable y fecha';
  end if;
  select * into per from public.people where id = p_person;
  if not found then raise exception 'No encuentro esa ficha'; end if;
  if p_hecha and per.next_action is not null then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (p_person, current_date, 'note', 'Hecho: ' || per.next_action || coalesce('. ' || nullif(trim(p_nota), ''), '') || '.', auth.uid());
  elsif nullif(trim(p_nota), '') is not null then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (p_person, current_date, 'note', trim(p_nota), auth.uid());
  end if;
  update public.people set next_action = trim(p_siguiente), action_owner = p_responsable, due_date = p_fecha,
    last_contact_on = case when p_hecha then current_date else last_contact_on end
  where id = p_person;
end $$;

create or replace function public.editar_ficha(p_person bigint, p_datos jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  per public.people;
  campos text[];
  permitidos text[] := array['first_name', 'last_name', 'email', 'whatsapp', 'birth_date', 'personal_address', 'country', 'region_id',
    'city', 'church_name', 'sending_church', 'origin', 'mentor_name', 'spouse_name', 'spouse_email', 'spouse_phone'];
  nombres jsonb := '{"first_name":"nombre","last_name":"apellido","email":"email","whatsapp":"WhatsApp","birth_date":"fecha de nacimiento",
    "personal_address":"dirección personal","country":"país","region_id":"región","city":"ciudad","church_name":"iglesia",
    "sending_church":"iglesia que envía","origin":"origen","mentor_name":"mentor","spouse_name":"esposa","spouse_email":"email de la esposa",
    "spouse_phone":"teléfono de la esposa"}';
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede editar fichas' using errcode = '42501';
  end if;
  select * into per from public.people where id = p_person;
  if not found then raise exception 'No encuentro esa ficha'; end if;
  select array_agg(k) into campos from jsonb_object_keys(p_datos) k where k <> all (permitidos);
  if campos is not null then raise exception 'Campos que no se pueden editar acá: %', array_to_string(campos, ', '); end if;
  if p_datos ? 'first_name' and nullif(trim(p_datos->>'first_name'), '') is null then raise exception 'El nombre no puede quedar vacío'; end if;
  if (p_datos ? 'country') <> (p_datos ? 'region_id') then raise exception 'País y región van juntos'; end if;

  update public.people p set
    first_name = coalesce(nullif(trim(p_datos->>'first_name'), ''), p.first_name),
    last_name = case when p_datos ? 'last_name' then coalesce(trim(p_datos->>'last_name'), '') else p.last_name end,
    email = case when p_datos ? 'email' then nullif(lower(trim(p_datos->>'email')), '') else p.email end,
    whatsapp = case when p_datos ? 'whatsapp' then nullif(trim(p_datos->>'whatsapp'), '') else p.whatsapp end,
    birth_date = case when p_datos ? 'birth_date' then (nullif(p_datos->>'birth_date', ''))::date else p.birth_date end,
    personal_address = case when p_datos ? 'personal_address' then nullif(trim(p_datos->>'personal_address'), '') else p.personal_address end,
    country = case when p_datos ? 'country' then trim(p_datos->>'country') else p.country end,
    region_id = case when p_datos ? 'region_id' then p_datos->>'region_id' else p.region_id end,
    city = case when p_datos ? 'city' then coalesce(trim(p_datos->>'city'), '') else p.city end,
    church_name = case when p_datos ? 'church_name' then nullif(trim(p_datos->>'church_name'), '') else p.church_name end,
    sending_church = case when p_datos ? 'sending_church' then nullif(trim(p_datos->>'sending_church'), '') else p.sending_church end,
    origin = case when p_datos ? 'origin' then nullif(trim(p_datos->>'origin'), '') else p.origin end,
    mentor_name = case when p_datos ? 'mentor_name' then nullif(trim(p_datos->>'mentor_name'), '') else p.mentor_name end,
    spouse_name = case when p_datos ? 'spouse_name' then nullif(trim(p_datos->>'spouse_name'), '') else p.spouse_name end,
    spouse_email = case when p_datos ? 'spouse_email' then nullif(lower(trim(p_datos->>'spouse_email')), '') else p.spouse_email end,
    spouse_phone = case when p_datos ? 'spouse_phone' then nullif(trim(p_datos->>'spouse_phone'), '') else p.spouse_phone end
  where p.id = p_person;

  -- historial: qué campos cambiaron de verdad (sin copiar los valores: pueden ser datos personales)
  select array_agg(nombres->>k order by k) into campos
  from jsonb_each_text(p_datos) d(k, v)
  where k <> 'region_id' and (to_jsonb(per)->>k) is distinct from nullif(trim(v), '');
  if campos is not null then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (p_person, current_date, 'note', 'Datos editados: ' || array_to_string(campos, ', ') || '.', auth.uid());
  end if;
end $$;

revoke all on function public.mover_etapa(bigint, public.stage, integer, text), public.registrar_accion(bigint, boolean, text, text, public.action_owner, date),
  public.editar_ficha(bigint, jsonb) from public, anon;
grant execute on function public.mover_etapa(bigint, public.stage, integer, text), public.registrar_accion(bigint, boolean, text, text, public.action_owner, date),
  public.editar_ficha(bigint, jsonb) to authenticated;
revoke all on function private.nombre_etapa(public.stage, smallint) from public, anon;
grant execute on function private.nombre_etapa(public.stage, smallint) to authenticated;
