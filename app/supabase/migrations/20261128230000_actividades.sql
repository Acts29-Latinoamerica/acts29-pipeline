-- =====================================================================
-- Pipeline A29 · Actividades y eventos (PRODUCT.md §9b)
--   · Las fotos y videos viven en el Drive de Acts 29 (una carpeta por actividad,
--     «Año / MM - País Ciudad Tipo»); la app guarda solo la referencia
--     (activity_media) y muestra miniaturas a través del servidor.
--   · drive_import_items: lo que encontró la app al recorrer la carpeta de eventos,
--     con lo que entendió del nombre; el administrador revisa y confirma.
--   · Tipo nuevo «assessment»: carpetas de evaluaciones presenciales, vinculadas a
--     la evaluación (no se duplican).
-- =====================================================================

alter type public.activity_type add value if not exists 'assessment';

alter table public.activities
  add column drive_folder_id text,
  add column source text not null default 'app' check (source in ('app', 'drive')),
  add column drive_path text,
  add column cover_media_id bigint,
  add column updated_at timestamptz not null default now();
create unique index activities_drive_folder_idx on public.activities (drive_folder_id) where drive_folder_id is not null;

create table public.activity_media (
  id bigint generated always as identity primary key,
  activity_id bigint not null references public.activities (id) on delete cascade,
  drive_file_id text not null unique,
  name text not null,
  mime_type text not null,
  kind text not null check (kind in ('img', 'video')),
  width integer,
  height integer,
  apta_redes boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index activity_media_activity_idx on public.activity_media (activity_id);
create index activity_media_created_by_idx on public.activity_media (created_by);
alter table public.activities add constraint activities_cover_fk foreign key (cover_media_id) references public.activity_media (id) on delete set null;
create index activities_cover_idx on public.activities (cover_media_id);

alter table public.activity_media enable row level security;
grant select, insert, update, delete on public.activity_media to authenticated;

-- ve las actividades: administradores, líderes de región y miembros (§3)
create or replace function private.sees_activities()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'region_leader', 'member'));
$$;
revoke all on function private.sees_activities() from public, anon;
grant execute on function private.sees_activities() to authenticated;

create policy "medios de actividades: leer" on public.activity_media for select to authenticated
  using ((select private.sees_activities()));
create policy "medios de actividades: admin" on public.activity_media for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "medios de actividades: líder sube en su región" on public.activity_media for insert to authenticated
  with check (exists (select 1 from public.activities a where a.id = activity_id and (select private.leads_region(a.region_id))));

-- ---------- Importación desde el Drive ----------
create table public.drive_import_items (
  id bigint generated always as identity primary key,
  drive_folder_id text not null unique,
  path text not null,
  name text not null,
  year smallint,
  parsed jsonb not null default '{}'::jsonb,
  files_count integer not null default 0,
  status text not null default 'revisar' check (status in ('listo', 'revisar', 'importada', 'ignorada')),
  activity_id bigint references public.activities (id) on delete set null,
  scanned_at timestamptz not null default now()
);
create index drive_import_items_activity_idx on public.drive_import_items (activity_id);
alter table public.drive_import_items enable row level security;
grant select, insert, update, delete on public.drive_import_items to authenticated;
create policy "importación: admin" on public.drive_import_items for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
