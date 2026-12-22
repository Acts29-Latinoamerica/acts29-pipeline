-- Decisiones, «Hecho por el equipo», modo vacaciones y regla de silencio (22 dic 2026, PRODUCT.md §3)
--   · decisiones: lo que un agente propone. Nada sale hasta que el administrador lo aprueba.
--   · equipo_hecho: lo que hicieron los agentes y la app, con lo que había antes para deshacerlo.
--   · Vacaciones y silencio viven en app_settings.recordatorios.
-- Las dos tablas las lee solo el administrador (is_owner; has_role('admin') incluye a Dirección).

create table public.decisiones (
  id bigint generated always as identity primary key,
  person_id bigint references public.people (id) on delete cascade,
  bot_id bigint references public.bot_keys (id) on delete set null,
  titulo text not null,
  que_paso text,
  recomendacion text,
  email_asunto text,
  email_cuerpo text,
  gmail_hilo text,
  siguiente text,
  responsable public.action_owner,
  fecha date,
  urgente boolean not null default false,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'cambio', 'aprobada', 'descartada')),
  pedido text,
  original jsonb,
  created_at timestamptz not null default now(),
  resuelta_at timestamptz
);
create index decisiones_person_idx on public.decisiones (person_id);
create index decisiones_bot_idx on public.decisiones (bot_id);
create index decisiones_estado_idx on public.decisiones (estado, created_at);

create table public.equipo_hecho (
  id bigint generated always as identity primary key,
  bot_id bigint references public.bot_keys (id) on delete set null,
  person_id bigint references public.people (id) on delete cascade,
  tipo text not null check (tipo in ('accion', 'contacto', 'nota', 'resumen', 'confidencial', 'pausa')),
  detalle text not null,
  event_id bigint references public.person_events (id) on delete set null,
  antes jsonb,
  despues jsonb,
  created_at timestamptz not null default now(),
  deshecho_at timestamptz
);
create index equipo_hecho_person_idx on public.equipo_hecho (person_id);
create index equipo_hecho_bot_idx on public.equipo_hecho (bot_id);
create index equipo_hecho_event_idx on public.equipo_hecho (event_id);
create index equipo_hecho_created_idx on public.equipo_hecho (created_at desc);

revoke all on public.decisiones, public.equipo_hecho from public, anon, authenticated;
grant select on public.decisiones, public.equipo_hecho to authenticated;
alter table public.decisiones enable row level security;
alter table public.equipo_hecho enable row level security;
create policy "decisiones: solo el administrador" on public.decisiones for select to authenticated using ((select private.is_owner()));
create policy "hecho: solo el administrador" on public.equipo_hecho for select to authenticated using ((select private.is_owner()));

-- ---------- Resolver una decisión ----------
-- p_datos trae lo que quedó en la tarjeta (editado o no). El email, si hay, ya salió desde la pantalla.
create function public.resolver_decision(p_id bigint, p_estado text, p_datos jsonb default '{}'::jsonb, p_pedido text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  d public.decisiones;
  a jsonb := coalesce(p_datos, '{}'::jsonb);
  v_asunto text; v_cuerpo text; v_sig text; v_resp public.action_owner; v_dia date;
begin
  if not (select private.is_owner()) then raise exception 'Solo el administrador resuelve decisiones' using errcode = '42501'; end if;
  select * into d from public.decisiones where id = p_id for update;
  if d.id is null then raise exception 'No encuentro esa decisión'; end if;
  if p_estado = 'pendiente' then
    if d.estado = 'aprobada' then raise exception 'Esa decisión ya se aprobó'; end if;
    update public.decisiones set estado = 'pendiente', pedido = null, resuelta_at = null where id = p_id;
    return;
  end if;
  if d.estado not in ('pendiente', 'cambio') then raise exception 'Esa decisión ya está resuelta'; end if;
  if p_estado = 'cambio' then
    if nullif(trim(p_pedido), '') is null then raise exception 'Escribe qué quieres cambiar'; end if;
    update public.decisiones set estado = 'cambio', pedido = left(trim(p_pedido), 1000) where id = p_id;
    return;
  elsif p_estado = 'descartada' then
    update public.decisiones set estado = 'descartada', resuelta_at = now() where id = p_id;
    return;
  elsif p_estado <> 'aprobada' then raise exception 'Estado inválido';
  end if;

  v_asunto := nullif(trim(a ->> 'email_asunto'), '');
  v_cuerpo := nullif(trim(a ->> 'email_cuerpo'), '');
  v_sig := nullif(trim(a ->> 'siguiente'), '');
  v_resp := (a ->> 'responsable')::public.action_owner;
  v_dia := (a ->> 'fecha')::date;
  if v_sig is not null and (v_resp is null or v_dia is null) then raise exception 'La próxima acción necesita texto, responsable y fecha'; end if;
  update public.decisiones set estado = 'aprobada', resuelta_at = now(), pedido = null,
    original = case when (d.email_asunto, d.email_cuerpo, d.siguiente) is distinct from (v_asunto, v_cuerpo, v_sig)
      then jsonb_build_object('email_asunto', d.email_asunto, 'email_cuerpo', d.email_cuerpo, 'siguiente', d.siguiente) end,
    email_asunto = v_asunto, email_cuerpo = v_cuerpo, siguiente = v_sig, responsable = case when v_sig is not null then v_resp end, fecha = case when v_sig is not null then v_dia end
  where id = p_id;
  if d.person_id is null then return; end if;
  if a ->> 'email_como' in ('enviado', 'borrador') then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by) values (d.person_id, current_date, 'email',
      'Email «' || left(coalesce(v_asunto, ''), 120) || '»: ' || case a ->> 'email_como' when 'enviado' then 'enviado desde la app' else 'borrador creado en Gmail' end || '.', auth.uid());
    if a ->> 'email_como' = 'enviado' then update public.people set last_contact_on = current_date where id = d.person_id; end if;
  end if;
  if v_sig is not null then
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by, solo_coordinador)
      select id, current_date, 'note', left('Hecho: ' || coalesce(next_action, 'sin próxima acción') || ' → ' || v_sig, 1500), auth.uid(), true from public.people where id = d.person_id;
    update public.people set next_action = v_sig, action_owner = v_resp, due_date = v_dia where id = d.person_id;
  end if;
end $$;
revoke all on function public.resolver_decision(bigint, text, jsonb, text) from public, anon;
grant execute on function public.resolver_decision(bigint, text, jsonb, text) to authenticated;

-- ---------- Deshacer lo que hizo un agente o la app ----------
create function public.deshacer_hecho(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare h public.equipo_hecho; per public.people;
begin
  if not (select private.is_owner()) then raise exception 'Solo el administrador puede deshacer' using errcode = '42501'; end if;
  select * into h from public.equipo_hecho where id = p_id for update;
  if h.id is null then raise exception 'No encuentro ese movimiento'; end if;
  if h.deshecho_at is not null then raise exception 'Eso ya se deshizo'; end if;
  select * into per from public.people where id = h.person_id for update;
  case h.tipo
  when 'accion' then
    if jsonb_build_object('next_action', per.next_action, 'action_owner', per.action_owner, 'due_date', per.due_date) is distinct from h.despues then
      raise exception 'La próxima acción ya cambió después: edítala desde la ficha';
    end if;
    update public.people set next_action = h.antes ->> 'next_action', action_owner = (h.antes ->> 'action_owner')::public.action_owner, due_date = (h.antes ->> 'due_date')::date where id = per.id;
    delete from public.person_events where id = h.event_id;
  when 'contacto' then
    update public.people set last_contact_on = (h.antes ->> 'last_contact_on')::date where id = per.id and last_contact_on is not distinct from (h.despues ->> 'last_contact_on')::date;
    delete from public.person_events where id = h.event_id;
  when 'nota' then
    delete from public.person_events where id = h.event_id;
  when 'pausa' then
    if per.pipeline_status <> 'paused' then raise exception 'Ya no está en pausa'; end if;
    -- dos semanas más, para que la regla no la pause de nuevo mañana
    update public.people set pipeline_status = 'active', left_on = null, left_note = null, due_date = current_date + 14 where id = per.id;
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by) values (per.id, current_date, 'stage', 'Volvió al pipeline.', auth.uid());
  else raise exception 'Esto no se deshace desde acá: edítalo en la ficha';
  end case;
  update public.equipo_hecho set deshecho_at = now() where id = p_id;
end $$;
revoke all on function public.deshacer_hecho(bigint) from public, anon;
grant execute on function public.deshacer_hecho(bigint) to authenticated;

-- ---------- Regla de silencio ----------
-- Recordatorios a los 7 y 14 días de vencido su paso; a los 21, en pausa. Solo si le tocaba al plantador,
-- se le avisó dos veces y no hubo contacto ni mensajes suyos desde entonces. Hasta 5 por día.
create function private.silencio_candidatos()
returns table (id bigint, due_date date) language sql stable security definer set search_path = '' as $$
  with aj as (select value v from public.app_settings where key = 'recordatorios')
  select p.id, p.due_date from public.people p, aj
  where (aj.v ->> 'silencio')::boolean and (aj.v ->> 'activos')::boolean
    and current_date >= coalesce((aj.v ->> 'silencio_desde')::date, 'infinity'::date)
    and not coalesce(current_date between (aj.v #>> '{vacaciones,desde}')::date and (aj.v #>> '{vacaciones,hasta}')::date, false)
    and p.stage in ('rec', 'ent', 'ass') and p.pipeline_status = 'active' and not p.is_example
    and p.action_owner = 'planter' and p.due_date <= current_date - 21
    and (p.last_contact_on is null or p.last_contact_on <= p.due_date)
    and not exists (select 1 from public.messages m where m.person_id = p.id and not m.from_team and m.created_at::date >= p.due_date)
    and exists (select 1 from public.reminders_log l where l.person_id = p.id and l.kind = 'vencido2' and l.status = 'enviado' and l.due_date = p.due_date and l.created_at < now() - interval '5 days')
  order by p.due_date, p.id limit 5
$$;
revoke all on function private.silencio_candidatos() from public, anon, authenticated;

create function public.silencio_pausar(p_token text)
returns int language plpgsql security definer set search_path = '' as $$
declare x record; n int := 0; v_ev bigint;
begin
  if auth.uid() is not null or not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  for x in select * from private.silencio_candidatos() loop
    update public.people set pipeline_status = 'paused', left_on = current_date, left_note = 'Sin respuesta a dos recordatorios' where id = x.id;
    insert into public.person_events (person_id, occurred_on, kind, summary) values (x.id, current_date, 'stage', 'En pausa: sin respuesta a dos recordatorios. Se retoma cuando conteste.') returning id into v_ev;
    insert into public.equipo_hecho (person_id, tipo, detalle, event_id) values (x.id, 'pausa', 'Quedó en pausa: no contestó dos recordatorios de su paso, que venció el ' || to_char(x.due_date, 'DD/MM/YYYY') || '.', v_ev);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.silencio_pausar(text) from public;
grant execute on function public.silencio_pausar(text) to anon, authenticated;

-- ---------- Resumen a la vuelta de las vacaciones ----------
alter table public.reminders_log drop constraint reminders_log_kind_check;
alter table public.reminders_log add constraint reminders_log_kind_check check (kind in ('antes', 'vencido', 'vencido2', 'reporte', 'prueba', 'vuelta'));

create function public.resumen_vuelta(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := (select value -> 'vacaciones' from public.app_settings where key = 'recordatorios'); d date; h date;
begin
  if not (case when auth.uid() is null then private.sheet_sync_allowed(p_token) else (select private.is_owner()) end) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  d := (v ->> 'desde')::date; h := (v ->> 'hasta')::date;
  if d is null or h is null then return null; end if;
  return jsonb_build_object('desde', d, 'hasta', h,
    'enviado', exists (select 1 from public.reminders_log l where l.kind = 'vuelta' and l.status = 'enviado' and l.due_date = h),
    'recordatorios', (select count(*) from public.reminders_log l where l.kind in ('antes', 'vencido', 'vencido2') and l.status = 'enviado' and l.created_at::date between d and h),
    'mensajes', (select coalesce(jsonb_agg(distinct p.first_name || ' ' || p.last_name), '[]'::jsonb) from public.messages m join public.people p on p.id = m.person_id
      where not m.from_team and m.read_at is null),
    'decisiones', (select coalesce(jsonb_agg(jsonb_build_object('titulo', x.titulo, 'nombre', p.first_name || ' ' || p.last_name, 'urgente', x.urgente) order by x.urgente desc, x.id), '[]'::jsonb)
      from public.decisiones x left join public.people p on p.id = x.person_id where x.estado in ('pendiente', 'cambio')),
    'hechos', (select coalesce(jsonb_agg(jsonb_build_object('nombre', y.nombre, 'detalle', y.detalle) order by y.id), '[]'::jsonb) from
      (select q.id, p.first_name || ' ' || p.last_name nombre, q.detalle from public.equipo_hecho q left join public.people p on p.id = q.person_id
       where q.deshecho_at is null and q.created_at::date between d and h order by q.id desc limit 60) y));
end $$;
revoke all on function public.resumen_vuelta(text) from public;
grant execute on function public.resumen_vuelta(text) to anon, authenticated;

-- ---------- La puerta de los bots, con proponer_decision y listar_decisiones ----------
create or replace function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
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
  v_ev bigint;
  v_did bigint;
  d public.decisiones;
  r jsonb;
begin
  if p_herramienta is null or p_herramienta not in ('actualizar_accion', 'registrar_contacto', 'guardar_confidencial', 'proponer_decision', 'listar_decisiones') then
    r := private.bot_herramienta_base(p_llave, p_herramienta, p_args);
    -- lo que escribe en una ficha también aparece en «Hecho por el equipo»
    if p_herramienta in ('agregar_nota', 'guardar_resumen') then
      select * into b from public.bot_keys where huella = encode(extensions.digest(p_llave, 'sha256'), 'hex');
      select max(e.id) into v_ev from public.person_events e where e.person_id = (a ->> 'id')::bigint and e.kind = 'note' and e.created_by is null;
      insert into public.equipo_hecho (bot_id, person_id, tipo, detalle, event_id)
        values (b.id, (a ->> 'id')::bigint, case p_herramienta when 'agregar_nota' then 'nota' else 'resumen' end,
          case p_herramienta when 'agregar_nota' then left(trim(a ->> 'texto'), 500) else 'Preparó el resumen de «Solo equipo».' end, v_ev);
    end if;
    return r;
  end if;

  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  if b.nivel <> 'gestion' then
    raise exception 'La llave de % no tiene permiso para %', b.nombre, p_herramienta using errcode = '42501';
  end if;
  if p_herramienta <> 'listar_decisiones' and (p_herramienta <> 'proponer_decision' or a ->> 'id' is not null) then
    select * into per from public.people where id = (a ->> 'id')::bigint and stage is not null and not is_example for update;
    if per.id is null then raise exception 'No encuentro la ficha %', a ->> 'id'; end if;
  end if;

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
        || ' → «' || v_sig || '»' || coalesce('. ' || v_nota, ''), 1500), true) returning id into v_ev;
    update public.people set next_action = v_sig, action_owner = v_resp::public.action_owner, due_date = v_dia where id = per.id;
    insert into public.equipo_hecho (bot_id, person_id, tipo, detalle, event_id, antes, despues) values (b.id, per.id, 'accion',
      left(case when coalesce((a ->> 'hecha')::boolean, false) then 'Cerró «' else 'Cambió «' end || coalesce(per.next_action, 'sin próxima acción') || '» y dejó «' || v_sig || '»' || coalesce('. ' || v_nota, '.'), 1000), v_ev,
      jsonb_build_object('next_action', per.next_action, 'action_owner', per.action_owner, 'due_date', per.due_date),
      jsonb_build_object('next_action', v_sig, 'action_owner', v_resp, 'due_date', v_dia));
    r := jsonb_build_object('ok', true, 'mensaje', 'Próxima acción actualizada.', 'antes', jsonb_build_object(
      'proxima_accion', per.next_action, 'responsable', per.action_owner, 'fecha_limite', per.due_date));

  elsif p_herramienta = 'registrar_contacto' then
    v_dia := coalesce((a ->> 'fecha')::date, current_date);
    if v_dia > current_date then raise exception 'La fecha del contacto no puede ser futura'; end if;
    if v_medio is null or v_medio not in ('email', 'message', 'meeting') then raise exception '«medio» es email, message o meeting'; end if;
    if nullif(trim(a ->> 'resumen'), '') is null then raise exception 'Falta el resumen del contacto'; end if;
    insert into public.person_events (person_id, occurred_on, kind, summary, solo_coordinador)
      values (per.id, v_dia, v_medio, b.nombre || ': ' || left(trim(a ->> 'resumen'), 1000), true) returning id into v_ev;
    update public.people set last_contact_on = greatest(last_contact_on, v_dia) where id = per.id;
    insert into public.equipo_hecho (bot_id, person_id, tipo, detalle, event_id, antes, despues) values (b.id, per.id, 'contacto',
      left('Anotó un contacto: ' || trim(a ->> 'resumen'), 1000), v_ev,
      jsonb_build_object('last_contact_on', per.last_contact_on), jsonb_build_object('last_contact_on', greatest(per.last_contact_on, v_dia)));
    r := jsonb_build_object('ok', true, 'mensaje', 'Contacto anotado.');

  elsif p_herramienta = 'proponer_decision' then
    v_did := (a ->> 'decision_id')::bigint;
    if nullif(trim(a ->> 'titulo'), '') is null then raise exception 'Falta «titulo»: qué hay que decidir, en una frase'; end if;
    if (nullif(trim(a ->> 'email_asunto'), '') is null) <> (nullif(trim(a ->> 'email_cuerpo'), '') is null) then raise exception 'El email lleva asunto y cuerpo'; end if;
    if a ->> 'email_cuerpo' is not null and per.email is null then raise exception 'Esa persona no tiene email en su ficha (o falta «id»)'; end if;
    if char_length(coalesce(a ->> 'email_cuerpo', '')) > 8000 then raise exception 'El email pasa los 8000 caracteres'; end if;
    v_dia := (a ->> 'fecha')::date;
    if (v_sig is null) <> (v_dia is null) then raise exception 'La próxima acción lleva «siguiente» y «fecha»'; end if;
    if v_sig is not null and per.id is null then raise exception 'La próxima acción necesita «id» de la persona'; end if;
    if v_resp not in ('coordinator', 'planter', 'mentor', 'evaluator', 'team') then raise exception 'Responsable inválido'; end if;
    -- la misma propuesta no se repite: se actualiza
    if v_did is null then
      select x.id into v_did from public.decisiones x where x.estado in ('pendiente', 'cambio') and x.person_id is not distinct from per.id and x.titulo = left(trim(a ->> 'titulo'), 200);
    end if;
    if v_did is not null then
      select * into d from public.decisiones where id = v_did and estado in ('pendiente', 'cambio') for update;
      if d.id is null then raise exception 'Esa decisión no existe o ya se resolvió'; end if;
      if d.person_id is distinct from per.id then raise exception 'Esa decisión es de otra persona'; end if;
      delete from public.decisiones where id = d.id;
    elsif (select count(*) from public.decisiones where estado in ('pendiente', 'cambio')) >= 100 then
      raise exception 'Hay demasiadas decisiones pendientes';
    end if;
    insert into public.decisiones (person_id, bot_id, titulo, que_paso, recomendacion, email_asunto, email_cuerpo, gmail_hilo, siguiente, responsable, fecha, urgente, created_at)
      values (per.id, b.id, left(trim(a ->> 'titulo'), 200), left(nullif(trim(a ->> 'que_paso'), ''), 2000), left(nullif(trim(a ->> 'recomendacion'), ''), 2000),
        left(nullif(trim(a ->> 'email_asunto'), ''), 300), nullif(trim(a ->> 'email_cuerpo'), ''), substring(a ->> 'gmail_hilo' from '^[0-9a-f]{10,20}$'),
        v_sig, case when v_sig is not null then v_resp::public.action_owner end, v_dia, coalesce((a ->> 'urgente')::boolean, false), coalesce(d.created_at, now()))
      returning id into v_did;
    r := jsonb_build_object('ok', true, 'decision_id', v_did, 'mensaje', 'Quedó en «Decisiones»: el administrador la aprueba, la edita o la descarta.');

  elsif p_herramienta = 'listar_decisiones' then
    r := jsonb_build_object(
      'pendientes', (select coalesce(jsonb_agg(jsonb_build_object('decision_id', x.id, 'id', x.person_id, 'titulo', x.titulo, 'estado', x.estado, 'pedido', x.pedido,
          'que_paso', x.que_paso, 'recomendacion', x.recomendacion, 'email_asunto', x.email_asunto, 'email_cuerpo', x.email_cuerpo, 'gmail_hilo', x.gmail_hilo,
          'siguiente', x.siguiente, 'responsable', x.responsable, 'fecha', x.fecha) order by x.id), '[]'::jsonb)
        from public.decisiones x where x.estado = 'cambio' or (x.estado = 'pendiente' and coalesce((a ->> 'solo_cambios')::boolean, false) = false)),
      -- cómo corrige el administrador, para que la próxima salga mejor
      'correcciones', (select coalesce(jsonb_agg(jsonb_build_object('propuesto', x.original, 'aprobado', jsonb_build_object('email_asunto', x.email_asunto, 'email_cuerpo', x.email_cuerpo, 'siguiente', x.siguiente))), '[]'::jsonb)
        from (select * from public.decisiones where estado = 'aprobada' and original is not null order by resuelta_at desc limit 8) x));

  else
    if jsonb_typeof(a -> 'notas') is distinct from 'array' then raise exception '«notas» es una lista de textos'; end if;
    select array_agg(left(trim(x), 2000)) into v_notas from jsonb_array_elements_text(a -> 'notas') x where trim(x) <> '';
    if v_notas is null then raise exception 'Falta «notas»'; end if;
    insert into public.person_confidential as c (person_id, notas) values (per.id, v_notas)
      on conflict (person_id) do update set updated_at = now(),
        notas = c.notas || array(select n from unnest(excluded.notas) n where n <> all (c.notas));
    insert into public.equipo_hecho (bot_id, person_id, tipo, detalle) values (b.id, per.id, 'confidencial', 'Agregó notas a «Confidencial».');
    r := jsonb_build_object('ok', true, 'mensaje', 'Guardado en «Confidencial»: solo lo lee el administrador.');
  end if;

  update public.bot_keys set usada_at = now() where id = b.id;
  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta,
    left((a - 'notas' - 'nota' - 'resumen' - 'que_paso' - 'recomendacion' - 'email_cuerpo')::text, 300), true);
  return r;
end $$;
revoke all on function public.bot_herramienta(text, text, jsonb) from public;
grant execute on function public.bot_herramienta(text, text, jsonb) to anon, authenticated;
