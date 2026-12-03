-- Bots: subir diseños propios (carruseles, posts hechos en Canva o en la compu) al programador.
-- Hasta ahora un bot solo podía usar fotos del banco («Apta para redes»).
--
-- Cómo funciona:
-- 1. El bot pide «subir_diseno». La base crea un enlace de subida de un solo uso (vence en 30 min) y
--    guarda solo su huella (sha256).
-- 2. El archivo llega a la app (por ese enlace o desde una URL que la app descarga). La app lo guarda
--    en el Drive, en la carpeta «Diseños para redes», y lo anota acá con el token del servidor
--    (el mismo del Sheet: los bots no lo tienen, así no pueden anotar archivos ajenos del Drive).
-- 3. «crear_publicacion» acepta en «fotos» esos archivos, pero solo los que subió el mismo bot.

create table if not exists private.bot_subidas (
  id bigint generated always as identity primary key,
  bot_id bigint not null references public.bot_keys (id) on delete cascade,
  huella text not null unique,
  vence timestamptz not null,
  tomada_at timestamptz,
  drive_file_id text unique,
  nombre text,
  mime_type text,
  ancho int,
  alto int,
  subida_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.bot_subidas enable row level security;
create index if not exists bot_subidas_bot on private.bot_subidas (bot_id);

-- El servidor toma un enlace de subida pendiente (una sola vez) y sabe de qué bot es
create or replace function public.bot_subida_tomar(p_token text, p_subida text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.bot_subidas;
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update private.bot_subidas set tomada_at = now()
    where huella = encode(extensions.digest(coalesce(p_subida, ''), 'sha256'), 'hex')
      and tomada_at is null and drive_file_id is null and vence > now()
    returning * into s;
  if s.id is null then raise exception 'El enlace de subida no existe, ya se usó o venció. Pide otro con subir_diseno.'; end if;
  return jsonb_build_object('id', s.id, 'bot', (select k.nombre from public.bot_keys k where k.id = s.bot_id));
end $$;

-- …y anota el archivo que quedó en el Drive
create or replace function public.bot_subida_guardar(p_token text, p_id bigint, p_drive text, p_nombre text, p_mime text, p_ancho int, p_alto int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  if p_mime !~ '^image/(jpeg|png|webp)$' then raise exception 'Solo imágenes JPEG, PNG o WebP'; end if;
  update private.bot_subidas set drive_file_id = p_drive, nombre = left(p_nombre, 180), mime_type = p_mime,
    ancho = p_ancho, alto = p_alto, subida_at = now()
  where id = p_id and tomada_at is not null and drive_file_id is null;
  if not found then raise exception 'La subida ya estaba guardada o no existe'; end if;
end $$;

-- Para mostrar esos diseños en la app (miniaturas y visor): solo quien maneja el programador
create or replace function public.bot_subida_mime(p_drive text)
returns text language sql stable security definer set search_path = '' as $$
  select s.mime_type from private.bot_subidas s
  where s.drive_file_id = p_drive
    and ((select private.has_role('admin'::public.app_role)) or (select private.has_role('direction'::public.app_role)))
$$;
revoke execute on function public.bot_subida_mime(text) from public, anon;
grant execute on function public.bot_subida_mime(text) to authenticated;

create or replace function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  b public.bot_keys;
  a jsonb := coalesce(p_args, '{}'::jsonb);
  r jsonb;
  pid bigint;
  lim int := least(greatest(coalesce((a ->> 'limite')::int, 50), 1), 200);
  nivel int;
  necesita int;
  v_redes text[];
  v_tipo text;
  v_medios jsonb;
  v_fecha timestamptz;
  v_grupo uuid;
  v_ids jsonb;
  v_token text;
begin
  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  nivel := case b.nivel when 'lectura' then 1 when 'lectura_equipo' then 2 else 3 end;
  necesita := case p_herramienta when 'guardar_resumen' then 3 when 'agregar_nota' then 3 when 'crear_publicacion' then 3 when 'subir_diseno' then 3 else 1 end;
  if nivel < necesita then
    raise exception 'La llave de % no tiene permiso para %', b.nombre, p_herramienta using errcode = '42501';
  end if;
  update public.bot_keys set usada_at = now() where id = b.id;

  case p_herramienta
  when 'buscar_personas' then
    select coalesce(jsonb_agg(x order by x ->> 'nombre'), '[]'::jsonb) into r from (
      select jsonb_build_object('id', p.id, 'nombre', p.first_name || ' ' || p.last_name, 'region', p.region_id, 'pais', p.country, 'ciudad', p.city,
        'etapa', p.stage, 'paso_assessment', p.assessment_step, 'estado', p.pipeline_status, 'iglesia', coalesce(c.name, p.church_name),
        'proxima_accion', p.next_action, 'responsable', p.action_owner, 'fecha_limite', p.due_date, 'ultimo_contacto', p.last_contact_on, 'en_etapa_desde', p.stage_since) x
      from public.people p left join public.churches c on c.id = p.church_id
      where p.stage is not null and not p.is_example
        and ((a ->> 'estado' is null and p.pipeline_status = 'active') or p.pipeline_status::text = a ->> 'estado')
        and (a ->> 'region' is null or p.region_id = a ->> 'region')
        and (a ->> 'etapa' is null or p.stage::text = a ->> 'etapa')
        and (a ->> 'texto' is null or (p.first_name || ' ' || p.last_name || ' ' || p.city || ' ' || p.country || ' ' || coalesce(c.name, p.church_name, '')) ilike '%' || (a ->> 'texto') || '%')
        and (coalesce((a ->> 'solo_vencidas')::boolean, false) = false or p.due_date < current_date)
      limit lim) t;
  when 'ver_ficha' then
    pid := (a ->> 'id')::bigint;
    select jsonb_build_object(
      'id', p.id, 'nombre', p.first_name || ' ' || p.last_name, 'email', p.email, 'whatsapp', p.whatsapp, 'region', p.region_id, 'pais', p.country, 'ciudad', p.city,
      'nacimiento', p.birth_date, 'esposa', p.spouse_name, 'hijos', p.children, 'iglesia', coalesce(c.name, p.church_name), 'iglesia_que_envia', p.sending_church,
      'etapa', p.stage, 'paso_assessment', p.assessment_step, 'estado', p.pipeline_status, 'tipo_evaluacion', p.assessment_type, 'recomendacion', p.recommendation,
      'condiciones', p.recommendation_conditions, 'mentor', p.mentor_name, 'origen', p.origin, 'proxima_accion', p.next_action, 'responsable', p.action_owner,
      'fecha_limite', p.due_date, 'ultimo_contacto', p.last_contact_on,
      'formularios', (select coalesce(jsonb_object_agg(f.form, f.status), '{}'::jsonb) from public.person_forms f where f.person_id = p.id),
      'historial', (select coalesce(jsonb_agg(jsonb_build_object('fecha', e.occurred_on, 'tipo', e.kind, 'resumen', e.summary) order by e.occurred_on desc), '[]'::jsonb)
        from (select * from public.person_events where person_id = p.id order by occurred_on desc, id desc limit 25) e),
      'solo_equipo', case when nivel >= 2 then (select to_jsonb(pv) - 'person_id' - 'updated_by' from public.person_private pv where pv.person_id = p.id) end)
    into r from public.people p left join public.churches c on c.id = p.church_id where p.id = pid and not p.is_example;
    if r is null then raise exception 'No encuentro la ficha %', pid; end if;
  when 'trabados' then
    select coalesce(jsonb_agg(x), '[]'::jsonb) into r from (
      select jsonb_build_object('id', p.id, 'nombre', p.first_name || ' ' || p.last_name, 'region', p.region_id, 'etapa', p.stage,
        'proxima_accion', p.next_action, 'responsable', p.action_owner, 'fecha_limite', p.due_date,
        'dias_vencida', case when p.due_date < current_date then current_date - p.due_date end,
        'dias_sin_contacto', case when p.last_contact_on is not null then current_date - p.last_contact_on end) x
      from public.people p
      where p.stage is not null and p.pipeline_status = 'active' and not p.is_example
        and (p.due_date < current_date or p.last_contact_on < current_date - 15)
      order by p.due_date nulls last limit lim) t;
  when 'evaluaciones' then
    select coalesce(jsonb_agg(x order by x ->> 'desde'), '[]'::jsonb) into r from (
      select jsonb_build_object('id', e.id, 'ciudad', e.city, 'pais', e.country, 'desde', e.start_date, 'hasta', e.end_date, 'estado', e.status,
        'lugar', e.venue_name, 'aplicantes', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.first_name || ' ' || p.last_name, 'recomendacion', ap.recommendation)), '[]'::jsonb)
          from public.assessment_event_applicants ap join public.people p on p.id = ap.person_id where ap.event_id = e.id),
        'evaluadores', (select coalesce(jsonb_agg(jsonb_build_object('nombre', v.name, 'estado', v.status)), '[]'::jsonb) from public.assessment_event_evaluators v where v.event_id = e.id)) x
      from public.assessment_events e
      where coalesce((a ->> 'solo_proximas')::boolean, true) = false or e.status in ('draft', 'planned')) t;
  when 'actividades' then
    select coalesce(jsonb_agg(x order by x ->> 'fecha' desc), '[]'::jsonb) into r from (
      select jsonb_build_object('id', t.id, 'nombre', t.name, 'tipo', t.type, 'region', t.region_id, 'pais', t.country, 'ciudad', t.city, 'fecha', t.start_date,
        'asistentes', t.attendees, 'fotos', (select count(*) from public.activity_media m where m.activity_id = t.id), 'carpeta_drive', t.drive_folder_id) x
      from public.activities t
      where (a ->> 'region' is null or t.region_id = a ->> 'region') and (a ->> 'anio' is null or extract(year from t.start_date)::text = a ->> 'anio')
      order by t.start_date desc limit lim) s;
  when 'fotos_aptas' then
    select coalesce(jsonb_agg(x), '[]'::jsonb) into r from (
      select jsonb_build_object('archivo_drive', m.drive_file_id, 'nombre', m.name, 'enlace', 'https://drive.google.com/file/d/' || m.drive_file_id || '/view',
        'actividad', t.name, 'coleccion', m.coleccion, 'region', t.region_id, 'fecha', t.start_date) x
      from public.activity_media m left join public.activities t on t.id = m.activity_id
      where m.apta_redes and m.kind = 'img' and (a ->> 'region' is null or t.region_id = a ->> 'region') and (a ->> 'actividad' is null or t.id = (a ->> 'actividad')::bigint)
        and (a ->> 'coleccion' is null or m.coleccion ilike '%' || (a ->> 'coleccion') || '%')
        and (coalesce((a ->> 'solo_banco_general')::boolean, false) = false or m.activity_id is null)
      order by t.start_date desc nulls last, m.coleccion, m.id limit lim) s;
  when 'guardar_resumen' then
    pid := (a ->> 'id')::bigint;
    if not exists (select 1 from public.people where id = pid and stage is not null) then raise exception 'No encuentro la ficha %', pid; end if;
    insert into public.person_private (person_id) values (pid) on conflict (person_id) do nothing;
    update public.person_private set
      bio_summary = coalesce(nullif(trim(a ->> 'resumen_biografico'), ''), bio_summary),
      form_highlights = case when a ? 'lo_relevante_de_formularios' then array(select jsonb_array_elements_text(a -> 'lo_relevante_de_formularios')) else form_highlights end,
      strengths = case when a ? 'fortalezas' then array(select jsonb_array_elements_text(a -> 'fortalezas')) else strengths end,
      growth_areas = case when a ? 'areas_de_crecimiento' then array(select jsonb_array_elements_text(a -> 'areas_de_crecimiento')) else growth_areas end,
      questions_call = case when a ? 'preguntas_llamada' then array(select jsonb_array_elements_text(a -> 'preguntas_llamada')) else questions_call end,
      questions_forms = case when a ? 'preguntas_formularios' then array(select jsonb_array_elements_text(a -> 'preguntas_formularios')) else questions_forms end,
      questions_eval = case when a ? 'preguntas_evaluacion' then array(select jsonb_array_elements_text(a -> 'preguntas_evaluacion')) else questions_eval end,
      ai_prepared = true, updated_at = now(), updated_by = null
    where person_id = pid;
    insert into public.person_events (person_id, occurred_on, kind, summary) values (pid, current_date, 'note', 'Resumen preparado con IA por ' || b.nombre || ' (revisar antes de usar).');
    r := jsonb_build_object('ok', true, 'mensaje', 'Resumen guardado en «Solo equipo», marcado «Preparado con IA · revisar antes de usar».');
  when 'agregar_nota' then
    pid := (a ->> 'id')::bigint;
    if nullif(trim(a ->> 'texto'), '') is null then raise exception 'Falta el texto de la nota'; end if;
    if not exists (select 1 from public.people where id = pid) then raise exception 'No encuentro la ficha %', pid; end if;
    insert into public.person_events (person_id, occurred_on, kind, summary) values (pid, current_date, 'note', b.nombre || ': ' || left(trim(a ->> 'texto'), 1000));
    r := jsonb_build_object('ok', true, 'mensaje', 'Nota agregada al historial.');

  when 'listar_publicaciones' then
    select coalesce(jsonb_agg(x order by x ->> 'fecha' nulls last), '[]'::jsonb) into r from (
      select jsonb_build_object('id', p.id, 'red', p.red, 'tipo', p.tipo, 'estado', p.estado, 'texto', p.texto,
        'fecha', coalesce(p.publicada_at, p.programada_para), 'archivos', jsonb_array_length(p.medios), 'enlace', p.permalink, 'error', p.error,
        'cargada_por', (select k.nombre from public.bot_keys k where k.id = p.bot_id)) x
      from public.publicaciones p
      where p.estado <> 'cancelada'
        and (a ->> 'estado' is null or p.estado = a ->> 'estado')
        and (a ->> 'red' is null or p.red = a ->> 'red')
        and (a ->> 'desde' is null or coalesce(p.publicada_at, p.programada_para, p.created_at) >= (a ->> 'desde')::date)
        and (a ->> 'hasta' is null or coalesce(p.publicada_at, p.programada_para, p.created_at) < (a ->> 'hasta')::date + 1)
      order by coalesce(p.publicada_at, p.programada_para, p.created_at) desc limit lim) s;

  when 'subir_diseno' then
    -- enlace de subida de un solo uso; los vencidos sin usar se borran
    delete from private.bot_subidas where bot_id = b.id and drive_file_id is null and vence < now() - interval '1 day';
    if (select count(*) from private.bot_subidas where bot_id = b.id and created_at > now() - interval '1 hour') >= 60 then
      raise exception 'Demasiadas subidas en una hora: espera un rato';
    end if;
    v_token := encode(extensions.gen_random_bytes(24), 'hex');
    insert into private.bot_subidas (bot_id, huella, vence) values (b.id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '30 minutes');
    r := jsonb_build_object('ok', true, 'token', v_token, 'vence', now() + interval '30 minutes');

  when 'crear_publicacion' then
    v_tipo := coalesce(a ->> 'tipo', 'post');
    if v_tipo not in ('post', 'carrusel', 'historia') then raise exception 'Tipo inválido: los bots cargan post, carrusel o historia (con fotos del banco o diseños subidos)'; end if;
    select coalesce(array_agg(distinct x), array['instagram']) into v_redes from jsonb_array_elements_text(coalesce(a -> 'redes', '["instagram"]'::jsonb)) x where x in ('instagram', 'facebook');
    if char_length(coalesce(a ->> 'texto', '')) > 2200 then raise exception 'El texto pasa los 2200 caracteres'; end if;
    v_ids := coalesce(a -> 'fotos', '[]'::jsonb);
    if jsonb_typeof(v_ids) <> 'array' or jsonb_array_length(v_ids) = 0 then raise exception 'Falta «fotos»: los archivo_drive de fotos_aptas o de subir_diseno'; end if;
    if jsonb_array_length(v_ids) > 10 then raise exception 'Como máximo 10 fotos'; end if;
    -- cada archivo: una foto del banco «Apta para redes» o un diseño que subió este mismo bot
    select coalesce(jsonb_agg(x.m order by x.ord), '[]'::jsonb) into v_medios from (
      select f.ord, coalesce(
        (select jsonb_build_object('drive_file_id', m.drive_file_id, 'tipo', 'img', 'origen', 'banco', 'medio_id', m.id)
           from public.activity_media m where m.drive_file_id = f.id and m.apta_redes and m.kind = 'img' limit 1),
        (select jsonb_build_object('drive_file_id', s.drive_file_id, 'tipo', 'img', 'origen', 'subida')
           from private.bot_subidas s where s.drive_file_id = f.id and s.bot_id = b.id)) m
      from jsonb_array_elements_text(v_ids) with ordinality f(id, ord)) x
    where x.m is not null;
    if jsonb_array_length(v_medios) <> jsonb_array_length(v_ids) then raise exception 'Algún archivo no existe: usa fotos del banco «Apta para redes» o diseños que hayas subido con subir_diseno'; end if;
    if v_tipo in ('post', 'historia') and jsonb_array_length(v_medios) <> 1 then raise exception 'Un post o una historia llevan una sola foto'; end if;
    if v_tipo = 'carrusel' and jsonb_array_length(v_medios) < 2 then raise exception 'Un carrusel lleva entre 2 y 10 fotos'; end if;
    v_fecha := nullif(a ->> 'programada_para', '')::timestamptz;
    v_grupo := case when array_length(v_redes, 1) > 1 then gen_random_uuid() end;
    insert into public.publicaciones (red, tipo, texto, medios, programada_para, estado, bot_id, creada_por, grupo)
      select red, v_tipo, coalesce(a ->> 'texto', ''), v_medios, v_fecha, 'revisar', b.id, null, v_grupo from unnest(v_redes) red;
    r := jsonb_build_object('ok', true, 'redes', to_jsonb(v_redes), 'mensaje',
      'Publicación cargada «Para revisar». Un administrador la revisa y la programa en Medios › Programador.');
  else
    raise exception 'Herramienta desconocida: %', p_herramienta;
  end case;

  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta, left((a - 'resumen_biografico' - 'texto')::text, 300), true);
  return r;
end $function$;
