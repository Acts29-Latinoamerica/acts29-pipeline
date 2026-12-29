-- Avisos del programador (29 dic 2026, PRODUCT.md §9e)
--   · Cada publicación dice si está «lista para programar» o qué le falta (crear, ver y listar).
--   · Alertas, sin bloquear: otra publicación con las mismas imágenes, o el mismo día y hora en la misma red.
--   · Lo que no salió a su hora se avisa por email una vez por fecha (atraso_avisado_para).
--   · La conexión de Instagram se revisa una vez por día: si se cortó o está por vencer, queda en
--     redes_conexion.problema y se avisa por email una vez por problema.
--   · Herramienta nueva para los bots: avisos_programador.
-- La puerta anterior pasa a private.bot_herramienta_programador, sin cambios.

alter table public.publicaciones add column atraso_avisado_para timestamptz;
alter table private.redes_conexion add column revisada_at timestamptz, add column cortada boolean not null default false,
  add column problema text, add column problema_avisado text;

-- De qué archivo del Drive salió cada copia: ahora se guarda mientras alguna publicación la use, para reconocer repetidas
create or replace function public.publicacion_copias_reservar(p_token text, p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  delete from private.publicacion_copias c where c.created_at < now() - interval '1 day'
    and not exists (select 1 from public.publicaciones p, jsonb_array_elements(p.medios) m where m ->> 'ruta' = c.ruta);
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

create function private.red_nombre(p_red text) returns text language sql immutable set search_path = '' as $$
  select case p_red when 'facebook' then 'Facebook' when 'youtube' then 'YouTube' else 'Instagram' end
$$;
create function private.publicacion_cual(p_red text, p_estado text, p_fecha timestamptz) returns text language sql stable set search_path = '' as $$
  select ' (' || private.red_nombre(p_red) || ', ' || case p_estado when 'revisar' then 'para revisar' when 'error' then 'con error' else p_estado end
    || coalesce(', ' || to_char(p_fecha at time zone 'America/Montevideo', 'DD/MM/YYYY HH24:MI') || ' de Uruguay', '') || ').'
$$;

-- Lo que le falta a cada publicación y sus alertas. «lista_para_programar» solo va en lo que todavía no está en la cola.
create function private.publicacion_revision(p_ids bigint[])
returns table (id bigint, r jsonb) language sql stable set search_path = '' as $$
  with vivas as (
    select p.*, jsonb_array_length(p.medios) n from public.publicaciones p where p.estado <> 'cancelada'
  ), claves as materialized (
    -- una imagen se reconoce por la foto del banco, el archivo del Drive, la copia pública o su contenido (eTag)
    select v.id, m.o, k.k from vivas v, jsonb_array_elements(v.medios) with ordinality m(v, o)
      left join private.publicacion_copias c on c.ruta = m.v ->> 'ruta'
      left join storage.objects s on s.bucket_id = 'publicaciones' and s.name = m.v ->> 'ruta',
      lateral (values ('b' || (m.v ->> 'medio_id')), ('d' || coalesce(m.v ->> 'drive_file_id', c.drive_file_id)), ('r' || (m.v ->> 'ruta')), ('e' || (s.metadata ->> 'eTag'))) k(k)
    where k.k is not null
  ), pares as (
    select a.id, b.id otra from vivas a join claves ka on ka.id = a.id join claves kb on kb.k = ka.k and kb.id <> a.id join vivas b on b.id = kb.id
    where a.id = any (p_ids) and a.n = b.n and (a.grupo is null or a.grupo is distinct from b.grupo)
    group by a.id, b.id, a.n having count(distinct ka.o) = a.n
  ), alertas as (
    select x.id, o.id otra, 'Tiene las mismas imágenes que la publicación ' || o.id || private.publicacion_cual(o.red, o.estado, coalesce(o.publicada_at, o.programada_para)) texto
      from pares x join vivas o on o.id = x.otra
    union all
    select a.id, o.id, 'Va el mismo día y a la misma hora que la publicación ' || o.id || private.publicacion_cual(o.red, o.estado, o.programada_para)
      from vivas a join vivas o on o.id <> a.id and o.red = a.red and date_trunc('minute', o.programada_para) = date_trunc('minute', a.programada_para)
      where a.id = any (p_ids) and o.estado in ('borrador', 'revisar', 'programada', 'publicando')
  )
  select p.id, jsonb_strip_nulls(jsonb_build_object(
      'lista_para_programar', case when p.estado in ('borrador', 'revisar', 'error') then cardinality(f.falta) = 0 end,
      'falta', to_jsonb(f.falta),
      'alertas', (select coalesce(jsonb_agg(a.texto order by a.otra, a.texto), '[]'::jsonb) from alertas a where a.id = p.id)))
  from vivas p, lateral (select array_remove(array[
      private.publicacion_mal(p.tipo, p.medios, p.red),
      case when exists (select 1 from jsonb_array_elements(p.medios) m join public.activity_media am on am.id = (m ->> 'medio_id')::bigint where not am.apta_redes)
        then 'Alguna foto del banco ya no está marcada «Apta para redes».' end,
      case when exists (select 1 from jsonb_array_elements(p.medios) m where m ->> 'ruta' is null and (m ->> 'tipo' <> 'img' or m ->> 'drive_file_id' is null))
        then 'Hay un archivo que no se terminó de subir.' end,
      case when not exists (select 1 from private.redes_conexion c where c.red = p.red and c.token <> '') then private.red_nombre(p.red) || ' no está conectado: lo conecta un administrador en Medios › Programador.'
        else (select c.problema from private.redes_conexion c where c.red = p.red and c.cortada) end
    ], null) falta) f
  where p.id = any (p_ids) and p.estado in ('borrador', 'revisar', 'programada', 'error')
$$;

revoke all on function private.publicacion_revision(bigint[]), private.red_nombre(text), private.publicacion_cual(text, text, timestamptz) from public, anon, authenticated;

-- ---------- El publicador ----------
create or replace function public.publicador_estado(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  return jsonb_build_object(
    'conexion', (select jsonb_build_object('red', c.red, 'cuenta_id', c.cuenta_id, 'usuario', c.usuario, 'token', c.token, 'vence', c.vence)
      from private.redes_conexion c where c.red = 'instagram' and c.token <> ''),
    'conexiones', coalesce((select jsonb_object_agg(c.red, jsonb_build_object('red', c.red, 'cuenta_id', c.cuenta_id, 'usuario', c.usuario, 'token', c.token, 'vence', c.vence,
        'revisar', coalesce(c.revisada_at < now() - interval '20 hours', true), 'problema_avisado', c.problema_avisado))
      from private.redes_conexion c where c.token <> ''), '{}'::jsonb),
    'pendientes', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red, 'tipo', p.tipo, 'texto', p.texto, 'medios', p.medios,
        'estado', p.estado, 'contenedor', p.contenedor, 'intentos', p.intentos, 'programada_para', p.programada_para,
        'avisar_atraso', p.programada_para < now() - interval '30 minutes' and p.atraso_avisado_para is distinct from p.programada_para) order by p.programada_para), '[]'::jsonb)
      from public.publicaciones p where p.estado in ('programada', 'publicando') and p.programada_para <= now()),
    'admins', (select coalesce(jsonb_agg(distinct pr.email), '[]'::jsonb)
      from public.user_roles ur join public.profiles pr on pr.id = ur.user_id where ur.role = 'admin' and pr.email is not null)
  );
end $$;

create function public.publicador_atraso_avisado(p_token text, p_ids bigint[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update public.publicaciones set atraso_avisado_para = programada_para where id = any (p_ids);
end $$;

-- Resultado de revisar la conexión. p_llave es la que se revisó: si mientras tanto la reconectaron, no pisa nada.
create function public.publicador_conexion(p_token text, p_red text, p_llave text, p_vence timestamptz, p_cortada boolean, p_problema text, p_avisado text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update private.redes_conexion set revisada_at = now(), vence = p_vence, cortada = p_cortada, problema = p_problema, problema_avisado = p_avisado
    where red = p_red and token = p_llave;
end $$;
revoke all on function public.publicador_atraso_avisado(text, bigint[]), public.publicador_conexion(text, text, text, timestamptz, boolean, text, text) from public;
grant execute on function public.publicador_atraso_avisado(text, bigint[]), public.publicador_conexion(text, text, text, timestamptz, boolean, text, text) to anon, authenticated;

-- Al reconectar o desconectar se olvida el problema anterior
create function private.redes_conexion_antes() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revisada_at := null; new.cortada := false; new.problema := null; new.problema_avisado := null;
  return new;
end $$;
create trigger redes_conexion_antes before update of token on private.redes_conexion
  for each row execute function private.redes_conexion_antes();

create or replace function public.redes_estado()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then raise exception 'Sin permiso' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('red', c.red, 'usuario', c.usuario, 'vence', c.vence, 'actualizado', c.actualizado, 'problema', c.problema)) from private.redes_conexion c where c.token <> ''), '[]'::jsonb);
end $$;

-- ---------- La puerta ----------
alter function public.bot_herramienta(text, text, jsonb) rename to bot_herramienta_programador;
alter function public.bot_herramienta_programador(text, text, jsonb) set schema private;
revoke all on function private.bot_herramienta_programador(text, text, jsonb) from public, anon, authenticated;

create function public.bot_herramienta(p_llave text, p_herramienta text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.bot_keys;
  v_ids bigint[];
  r jsonb;
begin
  if p_herramienta is distinct from 'avisos_programador' then
    r := private.bot_herramienta_programador(p_llave, p_herramienta, p_args);
    if p_herramienta = 'listar_publicaciones' then
      select array_agg((x ->> 'id')::bigint) into v_ids from jsonb_array_elements(r) x;
      select coalesce(jsonb_agg(x.v || coalesce(q.r, '{}'::jsonb) order by x.n), '[]'::jsonb) into r
        from jsonb_array_elements(r) with ordinality x(v, n) left join private.publicacion_revision(v_ids) q on q.id = (x.v ->> 'id')::bigint;
    elsif p_herramienta in ('crear_publicacion', 'ver_publicacion', 'editar_publicacion', 'programar_publicacion', 'publicar_ahora') and not r ? 'falta_copiar' then
      if r ? 'ids' then select array_agg(x::bigint) into v_ids from jsonb_array_elements_text(r -> 'ids') x;
      else select array_agg((x ->> 'id')::bigint) into v_ids from jsonb_array_elements(r -> 'redes') x; end if;
      r := r || jsonb_build_object('revision', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red) || q.r order by p.id), '[]'::jsonb)
        from private.publicacion_revision(v_ids) q join public.publicaciones p on p.id = q.id));
    end if;
    return r;
  end if;

  select * into b from public.bot_keys where huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex') and activa;
  if b.id is null then raise exception 'Llave inválida o revocada' using errcode = '42501'; end if;
  if (select count(*) from public.bot_log where bot_id = b.id and created_at > now() - interval '1 minute') >= 120 then
    raise exception 'Demasiadas llamadas: espera un minuto';
  end if;
  select coalesce(array_agg(p.id), '{}') into v_ids from public.publicaciones p where p.estado in ('borrador', 'revisar', 'programada', 'error');
  r := jsonb_build_object(
    'con_error', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red, 'fecha', p.programada_para, 'motivo', p.error) order by p.programada_para), '[]'::jsonb)
      from public.publicaciones p where p.estado = 'error'),
    'atrasadas', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red, 'fecha', p.programada_para,
        'motivo', case p.estado when 'publicando' then private.red_nombre(p.red) || ' todavía está procesando los archivos.' else 'El publicador todavía no la tomó.' end) order by p.programada_para), '[]'::jsonb)
      from public.publicaciones p where p.estado in ('programada', 'publicando') and p.programada_para < now() - interval '30 minutes'),
    'conexiones', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('red', c.red, 'cuenta', c.usuario, 'conectada', c.token <> '' and not c.cortada, 'problema', c.problema, 'vence', c.vence, 'revisada', c.revisada_at)) order by c.red), '[]'::jsonb)
      from private.redes_conexion c),
    'en_cola_con_problemas', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red, 'fecha', p.programada_para) || q.r order by p.programada_para), '[]'::jsonb)
      from private.publicacion_revision(v_ids) q join public.publicaciones p on p.id = q.id
      where p.estado = 'programada' and (q.r -> 'falta' <> '[]'::jsonb or q.r -> 'alertas' <> '[]'::jsonb)));
  update public.bot_keys set usada_at = now() where id = b.id;
  insert into public.bot_log (bot_id, herramienta, detalle, ok) values (b.id, p_herramienta, '{}', true);
  return r;
end $$;
revoke all on function public.bot_herramienta(text, text, jsonb) from public;
grant execute on function public.bot_herramienta(text, text, jsonb) to anon, authenticated;
