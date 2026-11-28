-- =====================================================================
-- Pipeline A29 · Programador de publicaciones (§9e), primera parte: Instagram
--   · publicaciones: lo que se arma en Medios › Programador (solo administradores).
--     Estados: borrador → programada (con la confirmación «Revisé…») → publicando →
--     publicada / error. Lo que crean los bots queda en «revisar».
--   · private.redes_conexion: la llave de Instagram de la red. Nadie la lee desde la app:
--     la guarda el administrador al conectar y solo la usa el publicador (con el token).
--   · Bucket público «publicaciones»: Instagram necesita bajar las fotos y videos desde una
--     dirección pública. Los nombres son aleatorios y solo un administrador sube o borra.
--   · Reloj cada 5 minutos: publica lo que llegó a su hora.
--   · Las funciones comprueban adentro quién llama (administrador o token del reloj).
--     Se aplicó en 4 partes: programador_tabla, programador_conexion, programador_funciones y
--     programador_archivos_reloj.
-- =====================================================================

create table public.publicaciones (
  id bigint generated always as identity primary key,
  red text not null default 'instagram' check (red in ('instagram')),
  tipo text not null check (tipo in ('post', 'carrusel', 'reel', 'historia')),
  texto text not null default '' check (char_length(texto) <= 2200),
  medios jsonb not null default '[]'::jsonb,
  programada_para timestamptz,
  estado text not null default 'borrador' check (estado in ('borrador', 'revisar', 'programada', 'publicando', 'publicada', 'error', 'cancelada')),
  aprobada_por uuid references public.profiles (id) on delete set null,
  aprobada_at timestamptz,
  contenedor jsonb,
  intentos int not null default 0,
  error text,
  ig_media_id text,
  permalink text,
  publicada_at timestamptz,
  creada_por uuid references public.profiles (id) on delete set null default auth.uid(),
  bot_id bigint references public.bot_keys (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publicaciones_programada_con_fecha check (estado not in ('programada', 'publicando') or programada_para is not null),
  constraint publicaciones_programada_aprobada check (estado not in ('programada', 'publicando', 'publicada') or aprobada_at is not null)
);
create index publicaciones_pendientes_idx on public.publicaciones (programada_para) where estado in ('programada', 'publicando');
create index publicaciones_fecha_idx on public.publicaciones (coalesce(programada_para, created_at) desc);
create index publicaciones_aprobada_por_idx on public.publicaciones (aprobada_por);
create index publicaciones_creada_por_idx on public.publicaciones (creada_por);
create index publicaciones_bot_idx on public.publicaciones (bot_id);
alter table public.publicaciones enable row level security;
grant select, insert, update, delete on public.publicaciones to authenticated;
create policy "publicaciones: admin" on public.publicaciones for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Al aprobar desde la app, queda quién y cuándo (no se confía en lo que manda la pantalla)
create or replace function private.publicaciones_antes() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.estado = 'programada' and (tg_op = 'INSERT' or old.estado is distinct from 'programada') and auth.uid() is not null then
    new.aprobada_por := auth.uid();
    new.aprobada_at := now();
    new.error := null;
    new.contenedor := null;
    new.intentos := 0;
  end if;
  if new.estado in ('borrador', 'revisar') then
    new.aprobada_por := null;
    new.aprobada_at := null;
  end if;
  return new;
end $$;
create trigger publicaciones_antes before insert or update on public.publicaciones
  for each row execute function private.publicaciones_antes();

-- La llave de Instagram: tabla privada, sin acceso directo desde la app
create table private.redes_conexion (
  red text primary key check (red in ('instagram')),
  cuenta_id text not null,
  usuario text not null,
  token text not null,
  vence timestamptz,
  conectada_por uuid references public.profiles (id) on delete set null,
  actualizado timestamptz not null default now()
);
alter table private.redes_conexion enable row level security;
create index redes_conexion_conectada_por_idx on private.redes_conexion (conectada_por);
-- sin permisos para anon ni authenticated: solo la leen las funciones de abajo

-- Estado de la conexión para la pantalla (sin la llave)
create or replace function public.redes_estado()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then raise exception 'Sin permiso' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('red', c.red, 'usuario', c.usuario, 'vence', c.vence, 'actualizado', c.actualizado)) from private.redes_conexion c where c.token <> ''), '[]'::jsonb);
end $$;
grant execute on function public.redes_estado() to authenticated;

-- El administrador conecta (o reconecta) la cuenta al volver del ingreso de Instagram
create or replace function public.redes_guardar(p_red text, p_cuenta text, p_usuario text, p_token text, p_vence timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then raise exception 'Sin permiso' using errcode = '42501'; end if;
  insert into private.redes_conexion (red, cuenta_id, usuario, token, vence, conectada_por, actualizado)
  values (p_red, p_cuenta, p_usuario, p_token, p_vence, auth.uid(), now())
  on conflict (red) do update set cuenta_id = excluded.cuenta_id, usuario = excluded.usuario, token = excluded.token,
    vence = excluded.vence, conectada_por = excluded.conectada_por, actualizado = now();
end $$;
grant execute on function public.redes_guardar(text, text, text, text, timestamptz) to authenticated;

create or replace function public.redes_desconectar(p_red text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update private.redes_conexion set token = '', vence = null, actualizado = now() where red = p_red;
end $$;
grant execute on function public.redes_desconectar(text) to authenticated;

-- Para el publicador (con el token del reloj): lo que toca publicar y la llave
create or replace function public.publicador_estado(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  return jsonb_build_object(
    'conexion', (select jsonb_build_object('red', c.red, 'cuenta_id', c.cuenta_id, 'usuario', c.usuario, 'token', c.token, 'vence', c.vence)
      from private.redes_conexion c where c.red = 'instagram' and c.token <> ''),
    'pendientes', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'tipo', p.tipo, 'texto', p.texto, 'medios', p.medios,
        'estado', p.estado, 'contenedor', p.contenedor, 'intentos', p.intentos, 'programada_para', p.programada_para) order by p.programada_para), '[]'::jsonb)
      from public.publicaciones p where p.estado in ('programada', 'publicando') and p.programada_para <= now()),
    'admins', (select coalesce(jsonb_agg(distinct pr.email), '[]'::jsonb)
      from public.user_roles ur join public.profiles pr on pr.id = ur.user_id where ur.role = 'admin' and pr.email is not null)
  );
end $$;
grant execute on function public.publicador_estado(text) to anon, authenticated;

-- El publicador deja el resultado de cada paso
create or replace function public.publicador_marcar(p_token text, p_id bigint, p_estado text, p_contenedor jsonb, p_error text, p_media text, p_permalink text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  if p_estado not in ('publicando', 'publicada', 'error') then raise exception 'Estado inválido'; end if;
  update public.publicaciones set
    estado = p_estado,
    contenedor = coalesce(p_contenedor, contenedor),
    error = left(p_error, 500),
    intentos = intentos + 1,
    ig_media_id = coalesce(p_media, ig_media_id),
    permalink = coalesce(p_permalink, permalink),
    publicada_at = case when p_estado = 'publicada' then now() else publicada_at end
  where id = p_id and estado in ('programada', 'publicando');
end $$;
grant execute on function public.publicador_marcar(text, bigint, text, jsonb, text, text, text) to anon, authenticated;

-- El publicador renueva la llave antes de que venza (dura 60 días)
create or replace function public.publicador_renovar(p_token text, p_red text, p_nuevo text, p_vence timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  update private.redes_conexion set token = p_nuevo, vence = p_vence, actualizado = now() where red = p_red;
end $$;
grant execute on function public.publicador_renovar(text, text, text, timestamptz) to anon, authenticated;

-- Archivos para publicar: públicos para que Instagram los baje; solo un administrador sube o borra
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('publicaciones', 'publicaciones', true, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;
create policy "publicaciones: admin sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'publicaciones' and (select private.has_role('admin')));
create policy "publicaciones: admin quita" on storage.objects for delete to authenticated
  using (bucket_id = 'publicaciones' and (select private.has_role('admin')));
create policy "publicaciones: admin lista" on storage.objects for select to authenticated
  using (bucket_id = 'publicaciones' and (select private.has_role('admin')));

-- Reloj cada 5 minutos
select cron.schedule(
  'publicador-redes',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://app.acts29latinos.com/api/publicaciones/cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.publicaciones where estado in ('programada', 'publicando') and programada_para <= now());
  $$
);

-- Una vez por día, aunque no haya nada para publicar: renueva la llave de Instagram si está por vencer
select cron.schedule(
  'publicador-renovar-llave',
  '30 9 * * *',
  $$
  select net.http_post(
    url := 'https://app.acts29latinos.com/api/publicaciones/cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from private.redes_conexion where token <> '');
  $$
);
