-- =====================================================================
-- Pipeline A29 · «Mi perfil»: los pastores de iglesias miembro actualizan sus datos (§6.2)
--   · guardar_mi_perfil(): cada pastor cambia solo sus datos, su familia, sus redes y
--     los datos de su iglesia (compartidos con los otros pastores de esa iglesia).
--     País y región los define el equipo. Se aplica directo (sin aprobación) y queda
--     en el historial con los campos que cambiaron.
--   · invitar_plantador() ahora da el rol que corresponde: «member» a los pastores de
--     iglesias miembro (establecidas o Cohort 2) y «planter» a quien está en proceso.
-- =====================================================================

create or replace function public.guardar_mi_perfil(p_persona jsonb, p_iglesia jsonb)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  per public.people; igl public.churches;
  cambios text[] := '{}';
  campo text; etiqueta text;
  pc constant jsonb := '{"first_name":"Nombre","last_name":"Apellido","whatsapp":"WhatsApp","birth_date":"Fecha de nacimiento","personal_address":"Dirección personal","spouse_name":"Esposa","spouse_email":"Email de la esposa","spouse_phone":"Teléfono de la esposa","children":"Hijos","social":"Redes personales"}';
  ic constant jsonb := '{"name":"Nombre de la iglesia","city":"Ciudad de la iglesia","phone":"Teléfono de la iglesia","website":"Sitio web","meeting_schedule":"Horario de reuniones","avg_attendance":"Asistencia promedio","elders_count":"Cantidad de ancianos","social":"Redes de la iglesia"}';
  nuevo jsonb; viejo jsonb;
begin
  select * into per from public.people where id = (select private.my_person());
  if per.id is null then raise exception 'Tu cuenta no está vinculada a una ficha' using errcode = '42501'; end if;

  -- datos personales y familia
  viejo := to_jsonb(per);
  for campo, etiqueta in select key, value #>> '{}' from jsonb_each(pc) loop
    if p_persona ? campo then
      nuevo := p_persona -> campo;
      if campo in ('first_name', 'last_name') and nullif(trim(nuevo #>> '{}'), '') is null then raise exception 'El nombre y el apellido no pueden quedar vacíos'; end if;
      if campo = 'children' and jsonb_typeof(nuevo) <> 'array' then raise exception 'Hijos inválidos'; end if;
      if campo = 'social' and jsonb_typeof(nuevo) <> 'object' then raise exception 'Redes inválidas'; end if;
      if (viejo -> campo) is distinct from nuevo and not (coalesce(viejo ->> campo, '') = '' and coalesce(nuevo #>> '{}', '') = '') then
        cambios := cambios || etiqueta;
      end if;
    end if;
  end loop;
  update public.people set
    first_name = coalesce(nullif(trim(p_persona ->> 'first_name'), ''), first_name),
    last_name = coalesce(nullif(trim(p_persona ->> 'last_name'), ''), last_name),
    whatsapp = case when p_persona ? 'whatsapp' then nullif(trim(p_persona ->> 'whatsapp'), '') else whatsapp end,
    birth_date = case when p_persona ? 'birth_date' then nullif(p_persona ->> 'birth_date', '')::date else birth_date end,
    personal_address = case when p_persona ? 'personal_address' then nullif(trim(p_persona ->> 'personal_address'), '') else personal_address end,
    spouse_name = case when p_persona ? 'spouse_name' then nullif(trim(p_persona ->> 'spouse_name'), '') else spouse_name end,
    spouse_email = case when p_persona ? 'spouse_email' then nullif(lower(trim(p_persona ->> 'spouse_email')), '') else spouse_email end,
    spouse_phone = case when p_persona ? 'spouse_phone' then nullif(trim(p_persona ->> 'spouse_phone'), '') else spouse_phone end,
    children = case when p_persona ? 'children' then p_persona -> 'children' else children end,
    social = case when p_persona ? 'social' then p_persona -> 'social' else social end
  where id = per.id;

  -- su iglesia (compartida con los otros pastores)
  if per.church_id is not null and p_iglesia is not null and p_iglesia <> '{}'::jsonb then
    select * into igl from public.churches where id = per.church_id;
    viejo := to_jsonb(igl);
    for campo, etiqueta in select key, value #>> '{}' from jsonb_each(ic) loop
      if p_iglesia ? campo then
        nuevo := p_iglesia -> campo;
        if campo = 'name' and nullif(trim(nuevo #>> '{}'), '') is null then raise exception 'La iglesia necesita un nombre'; end if;
        if (viejo -> campo)::text is distinct from nuevo::text and not (coalesce(viejo ->> campo, '') = coalesce(nuevo #>> '{}', '')) then
          cambios := cambios || etiqueta;
        end if;
      end if;
    end loop;
    update public.churches set
      name = coalesce(nullif(trim(p_iglesia ->> 'name'), ''), name),
      city = coalesce(nullif(trim(p_iglesia ->> 'city'), ''), city),
      phone = case when p_iglesia ? 'phone' then nullif(trim(p_iglesia ->> 'phone'), '') else phone end,
      website = case when p_iglesia ? 'website' then nullif(trim(p_iglesia ->> 'website'), '') else website end,
      meeting_schedule = case when p_iglesia ? 'meeting_schedule' then nullif(trim(p_iglesia ->> 'meeting_schedule'), '') else meeting_schedule end,
      avg_attendance = case when p_iglesia ? 'avg_attendance' then nullif(p_iglesia ->> 'avg_attendance', '')::integer else avg_attendance end,
      elders_count = case when p_iglesia ? 'elders_count' then nullif(p_iglesia ->> 'elders_count', '')::integer else elders_count end,
      social = case when p_iglesia ? 'social' and jsonb_typeof(p_iglesia -> 'social') = 'object' then p_iglesia -> 'social' else social end,
      updated_at = now()
    where id = per.church_id;
  end if;

  if array_length(cambios, 1) > 0 then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (per.id, current_date, 'note', 'Actualizó su perfil: ' || array_to_string(cambios, ', ') || '.', (select auth.uid()));
  end if;
  return cambios;
end $$;
revoke all on function public.guardar_mi_perfil(jsonb, jsonb) from public, anon;
grant execute on function public.guardar_mi_perfil(jsonb, jsonb) to authenticated;

-- Invitación: el rol según dónde está la persona
create or replace function public.invitar_plantador(p_person bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare per public.people; mail text; uid uuid; rol public.app_role;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede invitar' using errcode = '42501';
  end if;
  select * into per from public.people where id = p_person;
  if per.id is null then raise exception 'No encuentro esa ficha'; end if;
  mail := lower(trim(per.email));
  if mail is null or mail = '' then raise exception 'La ficha no tiene email: cárgalo en «Editar datos»'; end if;
  rol := case when per.stage is null or per.stage = 'c2' then 'member' else 'planter' end;
  if per.user_id is not null then
    insert into public.user_roles (user_id, role) values (per.user_id, rol) on conflict do nothing;
    return 'vinculada';
  end if;
  select id into uid from public.profiles where email = mail;
  if uid is not null then
    if exists (select 1 from public.people where user_id = uid) then
      raise exception 'Esa cuenta ya está vinculada a otra ficha';
    end if;
    update public.people set user_id = uid where id = p_person;
    insert into public.user_roles (user_id, role) values (uid, rol) on conflict do nothing;
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (p_person, current_date, 'note', 'Acceso a la app: cuenta vinculada (' || mail || ').', auth.uid());
    return 'vinculada';
  end if;
  insert into public.role_invites (email, role, person_id, invited_by) values (mail, rol, p_person, auth.uid())
  on conflict (email, role, region_id) do update set person_id = excluded.person_id;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, current_date, 'note', 'Invitado a la app con ' || mail || '.', auth.uid());
  return 'invitada';
end $$;
