-- Los bots manejan el programador de punta a punta (29 dic 2026, PRODUCT.md §9e)
--   · Herramientas: ver_publicacion, editar_publicacion, programar_publicacion, publicar_ahora,
--     volver_a_borrador y cancelar_publicacion.
--   · Programar, publicar y tocar lo que ya está en la cola piden un permiso aparte de cada llave
--     (bot_keys.puede_programar). Nace apagado y lo da solo el administrador (política «bots: admin»).
--   · Sin ese permiso, un bot solo edita o cancela lo que cargó él mismo y todavía no está en la cola.
--   · Queda quién la puso en la cola: publicaciones.aprobada_bot, además del registro de llamadas.
--   · Las fotos del Drive las copia el servidor a la carpeta pública: antes lo hacía solo el navegador
--     al abrir «Editar». Sube con una ruta reservada (nombre al azar, 10 minutos, una sola vez).
-- La puerta anterior pasa a private.bot_herramienta_gestion, sin cambios.

alter table public.bot_keys add column puede_programar boolean not null default false;
-- sin «references»: con dos llaves foráneas a bot_keys, la pantalla ya publicada no podría pedir bot_keys(nombre).
-- Las llaves de los bots se revocan, no se borran.
alter table public.publicaciones add column aprobada_bot bigint;

create or replace function private.publicaciones_antes() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.estado = 'programada' and (tg_op = 'INSERT' or old.estado is distinct from 'programada') and auth.uid() is not null then
    new.aprobada_por := auth.uid();
    new.aprobada_bot := null;
    new.aprobada_at := now();
    new.error := null;
    new.contenedor := null;
    new.intentos := 0;
  end if;
  if new.estado in ('borrador', 'revisar') then
    new.aprobada_por := null;
    new.aprobada_bot := null;
    new.aprobada_at := null;
  end if;
  return new;
end $$;

-- ---------- Copia de las fotos del Drive a la carpeta pública ----------
create table private.publicacion_copias (
  ruta text primary key,
  publicacion_id bigint not null references public.publicaciones (id) on delete cascade,
  drive_file_id text not null,
  created_at timestamptz not null default now()
);
alter table private.publicacion_copias enable row level security;
create index publicacion_copias_publicacion_idx on private.publicacion_copias (publicacion_id);

-- En «public» porque el rol anónimo no entra al esquema private. Solo dice sí a un nombre al azar que ya se conoce.
create function public.publicacion_ruta_reservada(p_ruta text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.publicacion_copias where ruta = p_ruta and created_at > now() - interval '10 minutes')
$$;
revoke all on function public.publicacion_ruta_reservada(text) from public;
grant execute on function public.publicacion_ruta_reservada(text) to anon, authenticated;
create policy "publicaciones: el servidor sube lo reservado" on storage.objects for insert to anon
  with check (bucket_id = 'publicaciones' and public.publicacion_ruta_reservada(name));

-- Las filas que se mueven juntas: la misma publicación en otras redes, si están en el mismo estado
create function private.publicacion_filas(p_id bigint)
returns setof public.publicaciones language sql stable set search_path = '' as $$
  select h.* from public.publicaciones p join public.publicaciones h on h.id = p.id or (h.grupo = p.grupo and h.estado = p.estado)
  where p.id = p_id and p.estado in ('borrador', 'revisar', 'programada', 'error')
$$;
revoke all on function private.publicacion_filas(bigint) from public, anon, authenticated;

create function public.publicacion_copias_reservar(p_token text, p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  delete from private.publicacion_copias where created_at < now() - interval '1 day';
  with nuevas as (
    insert into private.publicacion_copias (ruta, publicacion_id, drive_file_id)
    select to_char(now(), 'YYYY') || '/' || gen_random_uuid() || '.jpg', p_id, x.d
    from (select distinct m ->> 'drive_file_id' d from private.publicacion_filas(p_id) f, jsonb_array_elements(f.medios) m
          where m ->> 'ruta' is null and m ->> 'tipo' = 'img' and m ->> 'drive_file_id' is not null) x
    returning ruta, drive_file_id)
  select jsonb_build_object('tipo', (select tipo from public.publicaciones where id = p_id),
    'copias', coalesce(jsonb_agg(jsonb_build_object('ruta', ruta, 'drive_file_id', drive_file_id)), '[]'::jsonb)) into r from nuevas;
  return r;
end $$;

-- Ya subidas: cada foto pasa a apuntar a su copia (si mientras tanto cambiaron las fotos, no pisa nada)
create function public.publicacion_copias_listas(p_token text, p_id bigint, p_rutas text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update public.publicaciones p set medios = (
    select jsonb_agg(case when m.v ->> 'ruta' is null and c.ruta is not null then (m.v - 'drive_file_id') || jsonb_build_object('ruta', c.ruta) else m.v end order by m.n)
    from jsonb_array_elements(p.medios) with ordinality m(v, n)
    left join private.publicacion_copias c on c.publicacion_id = p_id and c.ruta = any (p_rutas) and c.drive_file_id = m.v ->> 'drive_file_id')
  where p.id in (select f.id from private.publicacion_filas(p_id) f) and jsonb_array_length(p.medios) > 0;
end $$;
revoke all on function public.publicacion_copias_reservar(text, bigint), public.publicacion_copias_listas(text, bigint, text[]) from public;
grant execute on function public.publicacion_copias_reservar(text, bigint), public.publicacion_copias_listas(text, bigint, text[]) to anon, authenticated;

-- Los mismos controles que revisarMedios() en la pantalla del programador
create function private.publicacion_mal(p_tipo text, p_medios jsonb, p_red text)
returns text language sql stable set search_path = '' as $$
  select case
    when p_tipo = 'post' and not (i = 1 and v = 0) then 'Un post lleva una sola foto.'
    when p_tipo = 'carrusel' and i + v not between 2 and 10 then 'Un carrusel lleva entre 2 y 10 fotos o videos.'
    when p_tipo = 'reel' and not (v = 1 and i = 0) then 'Un reel lleva un solo video.'
    when p_tipo = 'historia' and i + v <> 1 then 'Una historia lleva una sola foto o un solo video.'
    when p_red = 'facebook' and p_tipo = 'carrusel' and v > 0 then 'En Facebook, una publicación con varias fotos no puede llevar videos.'
    when p_red = 'facebook' and p_tipo = 'historia' and v > 0 then 'En Facebook, las historias se publican solo con foto.'
    when p_red = 'youtube' and p_tipo <> 'reel' then 'A YouTube solo va un video (tipo «Reel»).'
  end from (select count(*) filter (where m ->> 'tipo' = 'img') i, count(*) filter (where m ->> 'tipo' = 'video') v from jsonb_array_elements(p_medios) m) x
$$;
revoke all on function private.publicacion_mal(text, jsonb, text) from public, anon, authenticated;

-- ---------- La puerta ----------
alter function public.bot_herramienta(text, text, jsonb) rename to bot_herramienta_gestion;
alter function public.bot_herramienta_gestion(text, text, jsonb) set schema private;
revoke all on function private.bot_herramienta_gestion(text, text, jsonb) from public, anon, authenticated;

create function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.bot_keys;
  a jsonb := coalesce(p_args, '{}'::jsonb);
  p public.publicaciones;
  f public.publicaciones;
  v_ids bigint[];
  v_medios jsonb;
  v_redes text[];
  v_red text;
  v_tipo text;
  v_estado text;
  v_grupo uuid;
  v_fecha timestamptz;
  v_mal text;
  r jsonb;
begin
  if p_herramienta is null or p_herramienta not in ('ver_publicacion', 'editar_publicacion', 'programar_publicacion', 'publicar_ahora', 'volver_a_borrador', 'cancelar_publicacion') then
    r := private.bot_herramienta_gestion(p_llave, p_herramienta, p_args);
    -- con el id, el bot puede seguir con la publicación que acaba de cargar (now() es el de esta llamada)
    if p_herramienta = 'crear_publicacion' then
      r := r || jsonb_build_object('ids', (select jsonb_agg(x.id order by x.id) from public.publicaciones x join public.bot_keys k on k.id = x.bot_id
        where k.huella = encode(extensions.digest(p_llave, 'sha256'), 'hex') and x.created_at = now()));
    end if;
    return r;
  end if;

  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  if p_herramienta <> 'ver_publicacion' and b.nivel not in ('escritura', 'gestion') then
    raise exception 'La llave de % no tiene permiso para %', b.nombre, p_herramienta using errcode = '42501';
  end if;
  if p_herramienta in ('programar_publicacion', 'publicar_ahora') and not b.puede_programar then
    raise exception 'La llave de % no puede programar ni publicar: el administrador da ese permiso en Gestión › Bots', b.nombre using errcode = '42501';
  end if;

  select * into p from public.publicaciones where id = (a ->> 'id')::bigint;
  if p.id is null then raise exception 'No encuentro la publicación %', a ->> 'id'; end if;

  if p_herramienta = 'ver_publicacion' then
    r := jsonb_build_object('id', p.id, 'tipo', p.tipo, 'estado', p.estado, 'fecha', coalesce(p.publicada_at, p.programada_para),
      'cargada_por', coalesce((select k.nombre from public.bot_keys k where k.id = p.bot_id), 'un administrador'),
      'puesta_en_cola_por', case when p.aprobada_at is not null then coalesce((select k.nombre from public.bot_keys k where k.id = p.aprobada_bot), 'un administrador') end,
      'redes', (select jsonb_agg(jsonb_build_object('id', h.id, 'red', h.red, 'estado', h.estado, 'texto', h.texto, 'fecha', coalesce(h.publicada_at, h.programada_para), 'enlace', h.permalink, 'error', h.error) order by h.id)
        from public.publicaciones h where h.id = p.id or (h.grupo = p.grupo and h.estado <> 'cancelada')),
      -- «foto» sirve para reordenar o quitar en editar_publicacion
      'fotos', (select coalesce(jsonb_agg(jsonb_build_object('foto', coalesce(m.v ->> 'ruta', m.v ->> 'drive_file_id'), 'tipo', m.v ->> 'tipo', 'origen', m.v ->> 'origen', 'copiada', m.v ->> 'ruta' is not null) order by m.n), '[]'::jsonb)
        from jsonb_array_elements(p.medios) with ordinality m(v, n)));
  else
    -- se toman las filas (con candado, por si el publicador o una persona las está tocando) y recién ahí se mira el estado
    perform 1 from public.publicaciones x where x.id = p.id or x.grupo = p.grupo order by x.id for update;
    select * into p from public.publicaciones where id = p.id;
    if p.estado not in ('borrador', 'revisar', 'programada', 'error') then raise exception 'Esa publicación ya salió, está saliendo o está cancelada: no se puede cambiar.'; end if;
    select array_agg(x.id order by x.id) into v_ids from private.publicacion_filas(p.id) x;
    if not b.puede_programar and (p.estado in ('programada', 'error') or exists (select 1 from public.publicaciones x where x.id = any (v_ids) and x.bot_id is distinct from b.id)) then
      raise exception 'Sin el permiso para programar, la llave de % solo cambia lo que cargó ella y todavía no está en la cola', b.nombre using errcode = '42501';
    end if;
  end if;

  if p_herramienta in ('programar_publicacion', 'publicar_ahora') then
    if a -> 'confirmo' is distinct from 'true'::jsonb then
      raise exception 'Falta «confirmo»: true. Solo va si Facundo dio su OK explícito para esta publicación y se revisaron el texto, los archivos y los permisos de las fotos.';
    end if;
    if p_herramienta = 'publicar_ahora' then v_fecha := now();
    else
      if coalesce(a ->> 'fecha', '') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$' then raise exception '«fecha» va con hora y zona horaria, por ejemplo 2027-01-05T20:00:00-03:00'; end if;
      v_fecha := (a ->> 'fecha')::timestamptz;
      if v_fecha < now() - interval '5 minutes' then raise exception 'Esa hora ya pasó. Elige una fecha futura.'; end if;
      v_fecha := greatest(v_fecha, now());
    end if;
    for f in select * from public.publicaciones where id = any (v_ids) loop
      v_mal := private.publicacion_mal(f.tipo, f.medios, f.red);
      if v_mal is not null then raise exception '%', v_mal; end if;
      if exists (select 1 from jsonb_array_elements(f.medios) m join public.activity_media am on am.id = (m ->> 'medio_id')::bigint where not am.apta_redes) then
        raise exception 'Alguna foto del banco ya no está marcada «Apta para redes». Cámbiala con editar_publicacion.';
      end if;
    end loop;
    -- faltan copiar fotos del Drive: las trae el servidor y vuelve a llamar
    if exists (select 1 from public.publicaciones x, jsonb_array_elements(x.medios) m where x.id = any (v_ids) and m ->> 'ruta' is null) then
      return jsonb_build_object('falta_copiar', true);
    end if;
    -- si ya estaba en la cola, se conserva quién la había aprobado
    update public.publicaciones set programada_para = v_fecha, estado = 'programada', aprobada_bot = b.id, aprobada_at = now(),
      aprobada_por = case when estado = 'programada' then aprobada_por end, error = null, contenedor = null, intentos = 0
      where id = any (v_ids);
    r := jsonb_build_object('ok', true, 'ids', to_jsonb(v_ids), 'fecha', v_fecha,
      'mensaje', case p_herramienta when 'publicar_ahora' then 'Sale en los próximos 5 minutos.' else 'En la cola. Sale sola a la hora elegida.' end);

  elsif p_herramienta in ('volver_a_borrador', 'cancelar_publicacion') then
    update public.publicaciones set estado = case p_herramienta when 'volver_a_borrador' then 'borrador' else 'cancelada' end where id = any (v_ids);
    r := jsonb_build_object('ok', true, 'ids', to_jsonb(v_ids), 'mensaje', case p_herramienta when 'volver_a_borrador' then 'Volvió a borrador: ya no sale.' else 'Publicación cancelada.' end);

  elsif p_herramienta = 'editar_publicacion' then
    if not a ?| array['texto', 'textos', 'fotos', 'tipo', 'redes', 'fecha'] then raise exception 'No mandaste ningún cambio'; end if;
    if p.estado = 'programada' and not a ?| array['texto', 'textos', 'fotos', 'tipo', 'redes'] then
      raise exception 'Para cambiar solo la fecha de algo que está en la cola, usa programar_publicacion';
    end if;
    v_tipo := coalesce(a ->> 'tipo', p.tipo);
    if v_tipo not in ('post', 'carrusel', 'reel', 'historia') then raise exception 'Tipo inválido'; end if;
    if a ? 'fecha' then
      if a ->> 'fecha' !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$' then raise exception '«fecha» va con hora y zona horaria, por ejemplo 2027-01-05T20:00:00-03:00'; end if;
      v_fecha := (a ->> 'fecha')::timestamptz;
    end if;
    if a ? 'fotos' then
      if jsonb_typeof(a -> 'fotos') is distinct from 'array' then raise exception '«fotos» es una lista'; end if;
      -- cada una: la que ya tiene la publicación, una del banco «Apta para redes» o un diseño de este bot
      select coalesce(jsonb_agg(x.m order by x.n), '[]'::jsonb) into v_medios from (
        select e.n, coalesce(
          (select m from jsonb_array_elements(p.medios) m where e.id in (m ->> 'ruta', m ->> 'drive_file_id') limit 1),
          (select jsonb_build_object('drive_file_id', am.drive_file_id, 'tipo', 'img', 'origen', 'banco', 'medio_id', am.id)
             from public.activity_media am where am.drive_file_id = e.id and am.apta_redes and am.kind = 'img' limit 1),
          (select jsonb_build_object('drive_file_id', s.drive_file_id, 'tipo', 'img', 'origen', 'subida')
             from private.bot_subidas s where s.drive_file_id = e.id and s.bot_id = b.id)) m
        from jsonb_array_elements_text(a -> 'fotos') with ordinality e(id, n)) x where x.m is not null;
      if jsonb_array_length(v_medios) <> jsonb_array_length(a -> 'fotos') then raise exception 'Algún archivo no existe: usa las «foto» de ver_publicacion, fotos del banco «Apta para redes» o diseños subidos con subir_diseno'; end if;
    end if;
    select array_agg(x.red) into v_redes from public.publicaciones x where x.id = any (v_ids);
    v_grupo := p.grupo;
    if a ? 'redes' then
      if jsonb_typeof(a -> 'redes') is distinct from 'array' or jsonb_array_length(a -> 'redes') = 0 then raise exception '«redes» es la lista completa de redes, con al menos una'; end if;
      select array_agg(distinct x) into v_redes from jsonb_array_elements_text(a -> 'redes') x;
      if not v_redes <@ array['instagram', 'facebook', 'youtube'] then raise exception 'Red inválida: instagram, facebook o youtube'; end if;
      if exists (select 1 from public.publicaciones x where x.grupo = p.grupo and x.id <> all (v_ids) and x.estado <> 'cancelada' and x.red = any (v_redes)) then
        raise exception 'Esa publicación ya existe para una de esas redes, en otro estado';
      end if;
      if array_length(v_redes, 1) > 1 then v_grupo := coalesce(v_grupo, gen_random_uuid()); end if;
    end if;
    -- lo que estaba en la cola vuelve a «Para revisar»: la aprobación era para lo que había antes
    v_estado := case when p.estado = 'borrador' then 'borrador' else 'revisar' end;
    foreach v_red in array v_redes loop
      select * into f from public.publicaciones x where x.id = any (v_ids) and x.red = v_red;
      v_mal := private.publicacion_mal(v_tipo, coalesce(v_medios, f.medios, p.medios), v_red);
      if v_mal is not null then raise exception '%', v_mal; end if;
      if char_length(coalesce(a -> 'textos' ->> v_red, a ->> 'texto', '')) > 2200 then raise exception 'El texto pasa los 2200 caracteres'; end if;
      if f.id is not null then
        update public.publicaciones set tipo = v_tipo, texto = coalesce(a -> 'textos' ->> v_red, a ->> 'texto', texto), medios = coalesce(v_medios, medios),
          programada_para = coalesce(v_fecha, programada_para), estado = v_estado, grupo = v_grupo, error = null, contenedor = null, intentos = 0 where id = f.id;
      else
        insert into public.publicaciones (red, tipo, texto, medios, programada_para, estado, bot_id, creada_por, grupo)
          values (v_red, v_tipo, coalesce(a -> 'textos' ->> v_red, a ->> 'texto', p.texto), coalesce(v_medios, p.medios), coalesce(v_fecha, p.programada_para), v_estado, b.id, null, v_grupo);
      end if;
    end loop;
    update public.publicaciones set estado = 'cancelada' where id = any (v_ids) and red <> all (v_redes);
    r := jsonb_build_object('ok', true, 'estado', v_estado,
      'redes', (select jsonb_agg(jsonb_build_object('id', x.id, 'red', x.red) order by x.id) from public.publicaciones x where (x.id = any (v_ids) or x.grupo = v_grupo) and x.estado = v_estado),
      'mensaje', case when p.estado = 'programada' then 'Cambios guardados. Salió de la cola: hay que revisarla y volver a programarla.' else 'Cambios guardados.' end);
  end if;

  update public.bot_keys set usada_at = now() where id = b.id;
  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta, left((a - 'texto' - 'textos')::text, 300), true);
  return r;
end $$;
revoke all on function public.bot_herramienta(text, text, jsonb) from public;
grant execute on function public.bot_herramienta(text, text, jsonb) to anon, authenticated;
