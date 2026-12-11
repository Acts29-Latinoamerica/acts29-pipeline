-- =====================================================================
-- Pipeline A29 · Copias de seguridad de la base al Drive de Acts 29 (11 dic 2026).
-- El plan gratis de Supabase no guarda copias. Cada día la app pide a la base todo su
-- contenido, lo comprime y lo sube a una carpeta privada del Drive (PRODUCT.md §15).
--
--   · public.respaldo_datos(token): todas las tablas del esquema public (las nuevas entran
--     solas), el mapa de la importación, los usuarios (solo id y email) y la lista de
--     archivos guardados. NO lleva las claves del esquema private (Instagram, bots, avisos).
--   · public.respaldo_registrar(resultado, token): anota cómo salió cada copia.
--   · public.respaldos: el historial que se ve en Gestión › Sincronización (solo admin).
-- El reloj va aparte (…_reloj.sql) porque usa pg_cron y pg_net.
-- =====================================================================

create table public.respaldos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  origen text not null check (origen in ('reloj', 'boton')),
  ok boolean not null,
  archivo_id text,
  archivo_nombre text,
  bytes bigint,
  tablas integer,
  filas bigint,
  error text,
  aviso text
);
create index respaldos_created_at_idx on public.respaldos (created_at desc);

revoke all on public.respaldos from public, anon, authenticated;
grant select on public.respaldos to authenticated;
alter table public.respaldos enable row level security;
create policy "respaldos: admin lee" on public.respaldos for select to authenticated using ((select private.has_role('admin')));

-- ---------- Todo el contenido, en un solo JSON ----------
-- Formato 1:
--   { formato, creado, migraciones: [versión…],
--     tablas: { "public.people": { columnas: [cols que se pueden insertar], filas: [ {…} ] }, … },
--     usuarios: [ { id, email, created_at } ], archivos: [ { bucket, nombre, tamano, creado } ] }
-- Para volver a cargarlo: app/scripts/restaurar-respaldo.mjs (ver docs/copias-de-seguridad.md).
create or replace function public.respaldo_datos(p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t record;
  tablas jsonb := '{}'::jsonb;
  filas jsonb;
  cols jsonb;
  mig jsonb := '[]'::jsonb;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para hacer la copia de seguridad' using errcode = '42501';
  end if;
  -- puede tardar más que lo normal para una consulta de la API
  set local statement_timeout = '120s';

  for t in
    select c.table_schema as esquema, c.table_name as tabla
    from information_schema.tables c
    where c.table_type = 'BASE TABLE'
      and (c.table_schema = 'public' or (c.table_schema = 'private' and c.table_name = 'import_map'))
    order by c.table_schema, c.table_name
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from %I.%I x', t.esquema, t.tabla) into filas;
    select coalesce(jsonb_agg(k.column_name::text order by k.ordinal_position), '[]'::jsonb) into cols
    from information_schema.columns k
    where k.table_schema = t.esquema and k.table_name = t.tabla and coalesce(k.is_generated, 'NEVER') = 'NEVER';
    tablas := tablas || jsonb_build_object(t.esquema || '.' || t.tabla, jsonb_build_object('columnas', cols, 'filas', filas));
  end loop;

  if to_regclass('supabase_migrations.schema_migrations') is not null then
    execute 'select coalesce(jsonb_agg(version order by version), ''[]''::jsonb) from supabase_migrations.schema_migrations' into mig;
  end if;

  return jsonb_build_object(
    'formato', 1,
    'creado', now(),
    'migraciones', mig,
    'tablas', tablas,
    'usuarios', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'created_at', to_jsonb(u)->'created_at') order by u.email), '[]'::jsonb) from auth.users u),
    'archivos', (select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'nombre', o.name,
        'tamano', to_jsonb(o)->'metadata'->'size', 'creado', to_jsonb(o)->'created_at') order by o.bucket_id, o.name), '[]'::jsonb) from storage.objects o)
  );
end $$;
revoke all on function public.respaldo_datos(text) from public, anon;
grant execute on function public.respaldo_datos(text) to anon, authenticated;

-- ---------- Cómo salió cada copia ----------
--   p_resultado = { origen, ok, archivo_id, archivo_nombre, bytes, error, aviso }
-- Cuántas tablas y filas llevó lo cuenta la base (la app no lee el contenido, solo lo comprime).
create or replace function public.respaldo_registrar(p_resultado jsonb, p_token text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  n bigint;
  v_tablas integer := 0;
  v_filas bigint := 0;
  v_ok boolean := coalesce((p_resultado->>'ok')::boolean, false);
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para registrar la copia de seguridad' using errcode = '42501';
  end if;
  if v_ok then
    for t in
      select c.table_schema as esquema, c.table_name as tabla from information_schema.tables c
      where c.table_type = 'BASE TABLE'
        and (c.table_schema = 'public' or (c.table_schema = 'private' and c.table_name = 'import_map'))
    loop
      execute format('select count(*) from %I.%I', t.esquema, t.tabla) into n;
      v_tablas := v_tablas + 1;
      v_filas := v_filas + n;
    end loop;
  end if;
  insert into public.respaldos (origen, ok, archivo_id, archivo_nombre, bytes, tablas, filas, error, aviso)
  values (
    case when p_resultado->>'origen' = 'boton' then 'boton' else 'reloj' end,
    v_ok, p_resultado->>'archivo_id', p_resultado->>'archivo_nombre', (p_resultado->>'bytes')::bigint,
    case when v_ok then v_tablas end, case when v_ok then v_filas end,
    left(p_resultado->>'error', 2000), left(p_resultado->>'aviso', 2000));
  -- el historial no crece sin fin: quedan los últimos 400 registros
  delete from public.respaldos where id not in (select id from public.respaldos order by id desc limit 400);
end $$;
revoke all on function public.respaldo_registrar(jsonb, text) from public, anon;
grant execute on function public.respaldo_registrar(jsonb, text) to anon, authenticated;

-- ---------- El reloj le pide a la app que haga la copia ----------
-- Usa la misma dirección que la sincronización, cambiando /api/sync por /api/respaldo.
create or replace function private.respaldo_disparar()
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  base text;
begin
  select regexp_replace(url, '/api/.*$', '') into base from public.sync_control where id = 1;
  return net.http_post(
    url := coalesce(base, 'https://pipeline-a29.pages.dev') || '/api/respaldo',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')),
    body := jsonb_build_object('origen', 'reloj'),
    timeout_milliseconds := 120000);
end $$;
revoke all on function private.respaldo_disparar() from public, anon, authenticated;
