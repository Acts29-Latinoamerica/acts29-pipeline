-- Bots que cierran tareas (22 dic 2026, PRODUCT.md §9e)
--   · Nivel nuevo «gestion»: además de escribir notas, cierra tareas y anota contactos.
--     Ninguna llave lo tiene hasta que el administrador se lo da en Gestión › Bots.
--   · actualizar_accion, registrar_contacto y guardar_confidencial.
--   · guardar_confidencial solo agrega: ningún bot puede leer lo confidencial.
--   · Las llaves las crea solo el administrador (is_owner; has_role('admin') incluye a Dirección).
-- La función de siempre pasa a private.bot_herramienta_base, sin cambios. La puerta sigue siendo
-- public.bot_herramienta: atiende las tres nuevas y le pasa el resto. Para tocar una herramienta
-- vieja hay que reemplazar private.bot_herramienta_base, no la puerta.

alter table public.bot_keys drop constraint bot_keys_nivel_check;
alter table public.bot_keys add constraint bot_keys_nivel_check check (nivel in ('lectura', 'lectura_equipo', 'escritura', 'gestion'));

create or replace function public.crear_llave_bot(p_nombre text, p_nivel text)
returns text language plpgsql security definer set search_path = '' as $$
declare llave text;
begin
  if not (select private.is_owner()) then raise exception 'Solo el administrador crea llaves' using errcode = '42501'; end if;
  if p_nivel not in ('lectura', 'lectura_equipo', 'escritura', 'gestion') then raise exception 'Nivel inválido'; end if;
  llave := 'a29_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.bot_keys (nombre, nivel, huella, pista, creada_por)
  values (trim(p_nombre), p_nivel, encode(extensions.digest(llave, 'sha256'), 'hex'), '…' || right(llave, 4), auth.uid());
  return llave;
end $$;

alter function public.bot_herramienta(text, text, jsonb) rename to bot_herramienta_base;
alter function public.bot_herramienta_base(text, text, jsonb) set schema private;
revoke all on function private.bot_herramienta_base(text, text, jsonb) from public, anon, authenticated;

create function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.bot_keys;
  per public.people;
  a jsonb := coalesce(p_args, '{}'::jsonb);
  v_sig text := nullif(trim(a ->> 'siguiente'), '');
  v_nota text := nullif(trim(a ->> 'nota'), '');
  v_resp text := coalesce(a ->> 'responsable', 'coordinator');
  v_medio text := a ->> 'medio';
  v_dia date;
  v_notas text[];
  r jsonb;
begin
  if p_herramienta is null or p_herramienta not in ('actualizar_accion', 'registrar_contacto', 'guardar_confidencial') then
    return private.bot_herramienta_base(p_llave, p_herramienta, p_args);
  end if;

  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  if b.nivel <> 'gestion' then
    raise exception 'La llave de % no tiene permiso para %', b.nombre, p_herramienta using errcode = '42501';
  end if;
  select * into per from public.people where id = (a ->> 'id')::bigint and stage is not null and not is_example for update;
  if per.id is null then raise exception 'No encuentro la ficha %', a ->> 'id'; end if;

  if p_herramienta = 'actualizar_accion' then
    v_dia := (a ->> 'fecha')::date;
    if per.pipeline_status <> 'active' then raise exception 'Esa ficha no está activa'; end if;
    if v_sig is null or v_dia is null then raise exception 'La próxima acción necesita «siguiente» y «fecha»'; end if;
    if char_length(v_sig) > 300 then raise exception 'La próxima acción pasa los 300 caracteres'; end if;
    if v_dia < current_date or v_dia > current_date + 366 then raise exception 'La fecha tiene que estar entre hoy y un año'; end if;
    if v_resp not in ('coordinator', 'planter', 'mentor', 'evaluator', 'team') then raise exception 'Responsable inválido'; end if;
    -- si le toca al plantador, este texto le llega por email en el recordatorio: sin links puestos por un bot
    if v_resp = 'planter' and v_sig ~* '(https?:|www\.|[a-z0-9-]+\.[a-z]{2,}(/|\s|$))' then
      raise exception 'Si le toca al plantador, la próxima acción no lleva links: ese texto le llega por email';
    end if;
    -- la nota guarda lo que había, para poder volver atrás
    insert into public.person_events (person_id, occurred_on, kind, summary, solo_coordinador) values (per.id, current_date, 'note',
      left(b.nombre || ': ' || case when coalesce((a ->> 'hecha')::boolean, false) then 'hecho' else 'cambió' end
        || ' «' || coalesce(per.next_action, 'sin próxima acción') || '»'
        || coalesce(' (' || per.action_owner::text || ', ' || per.due_date::text || ')', '')
        || ' → «' || v_sig || '»' || coalesce('. ' || v_nota, ''), 1500), true);
    update public.people set next_action = v_sig, action_owner = v_resp::public.action_owner, due_date = v_dia where id = per.id;
    r := jsonb_build_object('ok', true, 'mensaje', 'Próxima acción actualizada.', 'antes', jsonb_build_object(
      'proxima_accion', per.next_action, 'responsable', per.action_owner, 'fecha_limite', per.due_date));

  elsif p_herramienta = 'registrar_contacto' then
    v_dia := coalesce((a ->> 'fecha')::date, current_date);
    if v_dia > current_date then raise exception 'La fecha del contacto no puede ser futura'; end if;
    if v_medio is null or v_medio not in ('email', 'message', 'meeting') then raise exception '«medio» es email, message o meeting'; end if;
    if nullif(trim(a ->> 'resumen'), '') is null then raise exception 'Falta el resumen del contacto'; end if;
    insert into public.person_events (person_id, occurred_on, kind, summary, solo_coordinador)
      values (per.id, v_dia, v_medio, b.nombre || ': ' || left(trim(a ->> 'resumen'), 1000), true);
    update public.people set last_contact_on = greatest(last_contact_on, v_dia) where id = per.id;
    r := jsonb_build_object('ok', true, 'mensaje', 'Contacto anotado.');

  else
    if jsonb_typeof(a -> 'notas') is distinct from 'array' then raise exception '«notas» es una lista de textos'; end if;
    select array_agg(left(trim(x), 2000)) into v_notas from jsonb_array_elements_text(a -> 'notas') x where trim(x) <> '';
    if v_notas is null then raise exception 'Falta «notas»'; end if;
    insert into public.person_confidential as c (person_id, notas) values (per.id, v_notas)
      on conflict (person_id) do update set updated_at = now(),
        notas = c.notas || array(select n from unnest(excluded.notas) n where n <> all (c.notas));
    r := jsonb_build_object('ok', true, 'mensaje', 'Guardado en «Confidencial»: solo lo lee el administrador.');
  end if;

  update public.bot_keys set usada_at = now() where id = b.id;
  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta,
    left((a - 'notas' - 'nota' - 'resumen')::text, 300), true);
  return r;
end $$;
revoke all on function public.bot_herramienta(text, text, jsonb) from public;
grant execute on function public.bot_herramienta(text, text, jsonb) to anon, authenticated;
