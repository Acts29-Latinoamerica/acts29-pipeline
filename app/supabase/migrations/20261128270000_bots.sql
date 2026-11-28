-- =====================================================================
-- Pipeline A29 · API y servidor MCP para los bots (17b Paso 4, §9e)
--   · bot_keys: una llave por bot (OpenBot, BrokBot, Claude…). Se guarda solo su
--     huella (sha256): la llave completa se muestra una vez al crearla.
--   · Niveles: «lectura» (sin «Solo equipo»), «lectura_equipo» (con «Solo equipo»)
--     y «escritura» (además guarda resúmenes de IA y notas en las fichas).
--   · bot_herramienta(): la única puerta. Comprueba la llave y el nivel, deja
--     registro de cada llamada (bot_log) y ejecuta la herramienta. La app la llama
--     sin sesión (desde /api/v1 y /api/mcp): la seguridad vive acá.
-- =====================================================================

create table public.bot_keys (
  id bigint generated always as identity primary key,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  nivel text not null default 'lectura' check (nivel in ('lectura', 'lectura_equipo', 'escritura')),
  huella text not null unique,
  pista text not null,
  activa boolean not null default true,
  creada_por uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  usada_at timestamptz
);
create index bot_keys_creada_por_idx on public.bot_keys (creada_por);
alter table public.bot_keys enable row level security;
grant select, update on public.bot_keys to authenticated;
create policy "bots: admin" on public.bot_keys for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create table public.bot_log (
  id bigint generated always as identity primary key,
  bot_id bigint references public.bot_keys (id) on delete cascade,
  herramienta text not null,
  detalle text,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index bot_log_bot_idx on public.bot_log (bot_id, created_at desc);
alter table public.bot_log enable row level security;
grant select on public.bot_log to authenticated;
create policy "bots: admin lee el registro" on public.bot_log for select to authenticated using ((select private.has_role('admin')));

-- Crea una llave (solo administradores). Devuelve la llave completa una sola vez.
create or replace function public.crear_llave_bot(p_nombre text, p_nivel text)
returns text language plpgsql security definer set search_path = '' as $$
declare llave text;
begin
  if not (select private.has_role('admin')) then raise exception 'Solo un administrador crea llaves' using errcode = '42501'; end if;
  if p_nivel not in ('lectura', 'lectura_equipo', 'escritura') then raise exception 'Nivel inválido'; end if;
  llave := 'a29_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.bot_keys (nombre, nivel, huella, pista, creada_por)
  values (trim(p_nombre), p_nivel, encode(extensions.digest(llave, 'sha256'), 'hex'), '…' || right(llave, 4), auth.uid());
  return llave;
end $$;
revoke all on function public.crear_llave_bot(text, text) from public, anon;
grant execute on function public.crear_llave_bot(text, text) to authenticated;

-- ---------- La puerta de los bots ----------
create or replace function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.bot_keys;
  a jsonb := coalesce(p_args, '{}'::jsonb);
  r jsonb;
  pid bigint;
  lim int := least(greatest(coalesce((a ->> 'limite')::int, 50), 1), 200);
  nivel int;
  necesita int;
begin
  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  -- límite simple: 120 llamadas por minuto por bot
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  nivel := case b.nivel when 'lectura' then 1 when 'lectura_equipo' then 2 else 3 end;
  necesita := case p_herramienta when 'guardar_resumen' then 3 when 'agregar_nota' then 3 else 1 end;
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
        'actividad', t.name, 'region', t.region_id, 'fecha', t.start_date) x
      from public.activity_media m join public.activities t on t.id = m.activity_id
      where m.apta_redes and m.kind = 'img' and (a ->> 'region' is null or t.region_id = a ->> 'region') and (a ->> 'actividad' is null or t.id = (a ->> 'actividad')::bigint)
      order by t.start_date desc, m.id limit lim) s;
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
  else
    raise exception 'Herramienta desconocida: %', p_herramienta;
  end case;

  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta, left((a - 'resumen_biografico' - 'texto')::text, 300), true);
  return r;
end $$;
revoke all on function public.bot_herramienta(text, text, jsonb) from public;
grant execute on function public.bot_herramienta(text, text, jsonb) to anon, authenticated;
