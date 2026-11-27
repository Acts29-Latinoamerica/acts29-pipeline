-- =====================================================================
-- Pipeline A29 · Paso 1 · Base de datos
-- Personas, iglesias (con varios pastores), etapas, evaluaciones
-- presenciales, actividades, presupuesto y gastos, y perfiles con su rol.
-- Permisos por rol (PRODUCT.md §3) con RLS en todas las tablas.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------- Tipos ----------
create type public.app_role as enum ('admin', 'region_leader', 'evaluator', 'member', 'planter');
create type public.stage as enum ('rec', 'ent', 'ass', 'c1', 'c2');
create type public.pipeline_status as enum ('active', 'paused', 'not_recommended', 'former_member', 'archived');
create type public.action_owner as enum ('coordinator', 'planter', 'mentor', 'evaluator', 'team');
create type public.church_kind as enum ('plantation', 'established');
create type public.form_status as enum ('pending', 'following', 'approved');
create type public.assessment_type as enum ('planter', 'existing_church', 'cross_cultural', 'established_church');
create type public.recommendation as enum ('recommended', 'recommended_with_conditions', 'not_recommended');
create type public.event_status as enum ('draft', 'planned', 'done', 'cancelled');
create type public.venue_type as enum ('church', 'hotel', 'rented', 'retreat_center', 'other');
create type public.activity_type as enum ('conference', 'training', 'retreat', 'cohort_meeting', 'acts_en_tu_ciudad', 'simeon_trust', 'rlt_meeting', 'appointment', 'internship', 'residency', 'other');
create type public.expense_category as enum ('venue', 'lodging', 'meals', 'travel', 'materials', 'honoraria', 'other');

-- ---------- Catálogos ----------
create table public.regions (
  id text primary key,
  name text not null,
  color text not null,
  position smallint not null
);

create table public.stages (
  id public.stage primary key,
  name text not null,
  color text not null,
  position smallint not null
);

-- ---------- Perfiles y roles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Una persona puede tener varios roles (p. ej. administrador y líder de región).
create table public.user_roles (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  region_id text references public.regions (id),
  created_at timestamptz not null default now(),
  constraint user_roles_leader_region check ((role = 'region_leader') = (region_id is not null)),
  constraint user_roles_unique unique nulls not distinct (user_id, role, region_id)
);
create index user_roles_user_id_idx on public.user_roles (user_id);
create index user_roles_region_id_idx on public.user_roles (region_id);

-- Invitaciones: al entrar por primera vez con ese email, la cuenta recibe el rol.
create table public.role_invites (
  id bigint generated always as identity primary key,
  email text not null check (email = lower(email)),
  role public.app_role not null,
  region_id text references public.regions (id),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  constraint role_invites_leader_region check ((role = 'region_leader') = (region_id is not null)),
  constraint role_invites_unique unique nulls not distinct (email, role, region_id)
);
create index role_invites_region_id_idx on public.role_invites (region_id);
create index role_invites_invited_by_idx on public.role_invites (invited_by);

-- ---------- Iglesias ----------
create table public.churches (
  id bigint generated always as identity primary key,
  name text not null,
  kind public.church_kind,               -- null: todavía no es miembro de pacto
  region_id text not null references public.regions (id),
  country text not null,
  city text not null,
  address_text text,
  address_lat double precision,
  address_lng double precision,
  address_place_id text,                 -- id de la sugerencia elegida (Geoapify)
  member_since smallint,
  launch_date date,
  phone text,
  website text,
  social jsonb not null default '{}'::jsonb,
  meeting_schedule text,
  avg_attendance integer check (avg_attendance >= 0),
  elders_count integer check (elders_count >= 0),
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint churches_located check ((address_lat is null) = (address_lng is null))
);
create index churches_region_id_idx on public.churches (region_id);

-- ---------- Cohorts ----------
create table public.cohorts (
  id bigint generated always as identity primary key,
  name text not null,
  region_id text references public.regions (id),
  year smallint,
  mentor_name text,
  is_example boolean not null default false
);
create index cohorts_region_id_idx on public.cohorts (region_id);

-- ---------- Personas ----------
-- Plantadores en el pipeline y pastores miembro. Cada pastor apunta a su iglesia
-- (church_id); una iglesia puede tener varios pastores.
create table public.people (
  id bigint generated always as identity primary key,
  user_id uuid unique references public.profiles (id) on delete set null,  -- cuenta vinculada
  first_name text not null,
  last_name text not null,
  region_id text not null references public.regions (id),
  country text not null,
  city text not null,
  church_id bigint references public.churches (id) on delete set null,
  church_name text,                      -- nombre previsto si todavía no hay iglesia registrada
  -- Pipeline (stage null = no está en el pipeline: pastor de iglesia establecida)
  stage public.stage,
  assessment_step smallint check (assessment_step between 1 and 3),
  pipeline_status public.pipeline_status not null default 'active',
  stage_since date,
  next_action text,
  action_owner public.action_owner,
  due_date date,
  last_contact_on date,
  origin text,
  programs text[] not null default '{}',
  assessment_type public.assessment_type,
  recommendation public.recommendation,
  recommendation_conditions text,
  reevaluation_date date,
  mentor_name text,
  cohort_id bigint references public.cohorts (id) on delete set null,
  sending_church text,
  -- Contacto y familia
  birth_date date,
  email text,
  whatsapp text,
  personal_address text,
  social jsonb not null default '{}'::jsonb,
  spouse_name text,
  spouse_email text,
  spouse_phone text,
  children jsonb not null default '[]'::jsonb,
  consent_at timestamptz,
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint people_step_only_in_assessment check (assessment_step is null or stage = 'ass')
);
create index people_region_id_idx on public.people (region_id);
create index people_church_id_idx on public.people (church_id);
create index people_cohort_id_idx on public.people (cohort_id);
create index people_stage_idx on public.people (stage) where stage is not null;

-- Formularios del paso 2 de Assessment
create table public.person_forms (
  person_id bigint not null references public.people (id) on delete cascade,
  form text not null,
  status public.form_status not null default 'pending',
  updated_at timestamptz not null default now(),
  primary key (person_id, form)
);

-- «Solo equipo»: lo ven solo administradores y evaluadores. El plantador nunca.
create table public.person_private (
  person_id bigint primary key references public.people (id) on delete cascade,
  bio_summary text,
  form_highlights text[] not null default '{}',
  strengths text[] not null default '{}',
  growth_areas text[] not null default '{}',
  questions_call text[] not null default '{}',
  questions_forms text[] not null default '{}',
  questions_eval text[] not null default '{}',
  red_flags text[] not null default '{}',
  internal_notes text,
  ai_prepared boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index person_private_updated_by_idx on public.person_private (updated_by);

-- Historial: cambios de etapa, reuniones, mensajes, emails, documentos
create table public.person_events (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.people (id) on delete cascade,
  occurred_on date not null default current_date,
  kind text not null check (kind in ('stage', 'meeting', 'message', 'email', 'document', 'contact', 'note')),
  summary text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index person_events_person_id_idx on public.person_events (person_id, occurred_on desc);
create index person_events_created_by_idx on public.person_events (created_by);

-- ---------- Evaluaciones presenciales ----------
create table public.assessment_events (
  id bigint generated always as identity primary key,
  city text not null,
  country text not null,
  region_id text not null references public.regions (id),
  start_date date not null,
  end_date date not null,
  status public.event_status not null default 'draft',
  venue_type public.venue_type,
  venue_name text,
  venue_address text,
  notes text,
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  constraint assessment_events_dates check (end_date >= start_date)
);
create index assessment_events_region_id_idx on public.assessment_events (region_id);
create index assessment_events_start_idx on public.assessment_events (start_date);

create table public.assessment_event_applicants (
  event_id bigint not null references public.assessment_events (id) on delete cascade,
  person_id bigint not null references public.people (id) on delete cascade,
  recommendation public.recommendation,
  primary key (event_id, person_id)
);
create index assessment_event_applicants_person_idx on public.assessment_event_applicants (person_id);

create table public.assessment_event_evaluators (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.assessment_events (id) on delete cascade,
  name text not null,
  user_id uuid references public.profiles (id) on delete set null,
  status text not null default 'invited' check (status in ('invited', 'confirmed', 'declined'))
);
create index assessment_event_evaluators_event_idx on public.assessment_event_evaluators (event_id);
create index assessment_event_evaluators_user_idx on public.assessment_event_evaluators (user_id);

-- ---------- Actividades ----------
create table public.activities (
  id bigint generated always as identity primary key,
  name text not null,
  type public.activity_type not null,
  region_id text not null references public.regions (id),
  country text not null,
  city text not null,
  venue_type public.venue_type,
  venue_name text,
  venue_address text,
  start_date date not null,
  end_date date,
  attendees integer check (attendees >= 0),
  description text,
  drive_folder_url text,
  assessment_event_id bigint references public.assessment_events (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);
create index activities_region_id_idx on public.activities (region_id, start_date desc);
create index activities_assessment_event_idx on public.activities (assessment_event_id);
create index activities_created_by_idx on public.activities (created_by);

-- ---------- Presupuesto y gastos (USD) ----------
create table public.budgets (
  year smallint not null,
  region_id text not null references public.regions (id),
  amount_usd numeric(12, 2) not null check (amount_usd >= 0),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (year, region_id)
);
create index budgets_region_id_idx on public.budgets (region_id);
create index budgets_updated_by_idx on public.budgets (updated_by);

create table public.expenses (
  id bigint generated always as identity primary key,
  region_id text not null references public.regions (id),
  activity_id bigint references public.activities (id) on delete set null,
  spent_on date not null,
  category public.expense_category not null,
  amount_usd numeric(12, 2) not null check (amount_usd > 0),
  detail text,
  receipt_url text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);
create index expenses_region_id_idx on public.expenses (region_id, spent_on);
create index expenses_activity_id_idx on public.expenses (activity_id);
create index expenses_created_by_idx on public.expenses (created_by);

-- =====================================================================
-- Funciones de permisos (esquema privado, no expuesto por la API)
-- =====================================================================
create or replace function private.has_role(r public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = r);
$$;

-- Ve el pipeline completo: administradores, evaluadores y líderes de región
create or replace function private.is_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'evaluator', 'region_leader'));
$$;

-- Ve «Solo equipo»: administradores y evaluadores
create or replace function private.sees_private()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'evaluator'));
$$;

create or replace function private.leads_region(rid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'region_leader' and region_id = rid);
$$;

-- Ve las iglesias miembro (modo «Miembros activos»)
create or replace function private.sees_network()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'evaluator', 'region_leader', 'member'));
$$;

revoke all on function private.has_role(public.app_role), private.is_team(), private.sees_private(), private.leads_region(text), private.sees_network() from public, anon;
grant execute on function private.has_role(public.app_role), private.is_team(), private.sees_private(), private.leads_region(text), private.sees_network() to authenticated;

-- Pastores de cada iglesia, solo nombres: los miembros de la red los ven en las
-- tarjetas de las iglesias sin acceder a las fichas (que son internas).
create or replace function public.church_pastors()
returns table (church_id bigint, person_id bigint, first_name text, last_name text)
language sql stable security definer set search_path = '' as $$
  select p.church_id, case when (select private.is_team()) then p.id end, p.first_name, p.last_name
  from public.people p
  join public.churches c on c.id = p.church_id
  where c.kind is not null
    and p.pipeline_status = 'active'
    and (p.stage is null or p.stage = 'c2')
    and (select private.sees_network())
  order by p.church_id, p.id;
$$;
revoke all on function public.church_pastors() from public, anon;
grant execute on function public.church_pastors() to authenticated;

-- ---------- Alta de cuentas ----------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;

  -- Roles por invitación (el email lo verifica Supabase al entrar)
  insert into public.user_roles (user_id, role, region_id)
  select new.id, i.role, i.region_id from public.role_invites i
  where i.email = lower(new.email)
  on conflict do nothing;
  update public.role_invites set accepted_at = now() where email = lower(new.email) and accepted_at is null;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger churches_touch before update on public.churches for each row execute function private.touch_updated_at();
create trigger people_touch before update on public.people for each row execute function private.touch_updated_at();
create trigger person_forms_touch before update on public.person_forms for each row execute function private.touch_updated_at();
create trigger person_private_touch before update on public.person_private for each row execute function private.touch_updated_at();

-- =====================================================================
-- Acceso: nada para anónimos; RLS decide qué filas ve cada rol
-- =====================================================================
revoke all on all tables in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.regions enable row level security;
alter table public.stages enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_invites enable row level security;
alter table public.churches enable row level security;
alter table public.cohorts enable row level security;
alter table public.people enable row level security;
alter table public.person_forms enable row level security;
alter table public.person_private enable row level security;
alter table public.person_events enable row level security;
alter table public.assessment_events enable row level security;
alter table public.assessment_event_applicants enable row level security;
alter table public.assessment_event_evaluators enable row level security;
alter table public.activities enable row level security;
alter table public.budgets enable row level security;
alter table public.expenses enable row level security;

-- Catálogos: los lee cualquier cuenta; los cambia un administrador
create policy "catálogo: leer" on public.regions for select to authenticated using (true);
create policy "catálogo: admin" on public.regions for all to authenticated using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "catálogo: leer" on public.stages for select to authenticated using (true);
create policy "catálogo: admin" on public.stages for all to authenticated using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Perfiles: cada uno ve el suyo; los administradores ven todos
create policy "perfil: leer" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.has_role('admin')));
create policy "perfil: editar el propio" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Roles e invitaciones: los asignan los administradores
create policy "roles: leer" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role('admin')));
create policy "roles: admin" on public.user_roles for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "invitaciones: admin" on public.role_invites for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Iglesias: las ve el equipo y los miembros de la red; las cambia un administrador
create policy "iglesias: leer" on public.churches for select to authenticated
  using ((select private.sees_network()));
create policy "iglesias: admin" on public.churches for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "cohorts: leer" on public.cohorts for select to authenticated using ((select private.is_team()));
create policy "cohorts: admin" on public.cohorts for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Personas: el pipeline lo ve el equipo; cada cuenta vinculada ve su propia ficha
create policy "personas: leer" on public.people for select to authenticated
  using ((select private.is_team()) or user_id = (select auth.uid()));
create policy "personas: admin" on public.people for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "formularios: leer" on public.person_forms for select to authenticated
  using ((select private.is_team()) or person_id in (select id from public.people where user_id = (select auth.uid())));
create policy "formularios: admin" on public.person_forms for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- «Solo equipo»: administradores y evaluadores
create policy "solo equipo: leer" on public.person_private for select to authenticated
  using ((select private.sees_private()));
create policy "solo equipo: admin" on public.person_private for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "historial: leer" on public.person_events for select to authenticated using ((select private.is_team()));
create policy "historial: admin" on public.person_events for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Evaluaciones presenciales: las ve el equipo; las organiza un administrador
create policy "evaluaciones: leer" on public.assessment_events for select to authenticated using ((select private.is_team()));
create policy "evaluaciones: admin" on public.assessment_events for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "aplicantes: leer" on public.assessment_event_applicants for select to authenticated using ((select private.is_team()));
create policy "aplicantes: admin" on public.assessment_event_applicants for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "evaluadores: leer" on public.assessment_event_evaluators for select to authenticated using ((select private.is_team()));
create policy "evaluadores: admin" on public.assessment_event_evaluators for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Actividades: administradores, líderes de región y miembros las ven;
-- cargan los administradores y cada líder en su región
create policy "actividades: leer" on public.activities for select to authenticated
  using ((select private.has_role('admin')) or (select private.has_role('region_leader')) or (select private.has_role('member')));
create policy "actividades: admin" on public.activities for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "actividades: líder agrega en su región" on public.activities for insert to authenticated
  with check ((select private.leads_region(region_id)) and created_by = (select auth.uid()));
create policy "actividades: líder edita lo suyo" on public.activities for update to authenticated
  using ((select private.leads_region(region_id)) and created_by = (select auth.uid()))
  with check ((select private.leads_region(region_id)) and created_by = (select auth.uid()));

-- Presupuesto: el monto anual lo fijan los administradores; cada líder ve el de su región
create policy "presupuesto: leer" on public.budgets for select to authenticated
  using ((select private.has_role('admin')) or (select private.leads_region(region_id)));
create policy "presupuesto: admin" on public.budgets for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- Gastos: cada líder ve y registra los de su región
create policy "gastos: leer" on public.expenses for select to authenticated
  using ((select private.has_role('admin')) or (select private.leads_region(region_id)));
create policy "gastos: admin" on public.expenses for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "gastos: líder registra en su región" on public.expenses for insert to authenticated
  with check ((select private.leads_region(region_id)) and created_by = (select auth.uid()));
create policy "gastos: líder edita lo suyo" on public.expenses for update to authenticated
  using ((select private.leads_region(region_id)) and created_by = (select auth.uid()))
  with check ((select private.leads_region(region_id)) and created_by = (select auth.uid()));
create policy "gastos: líder borra lo suyo" on public.expenses for delete to authenticated
  using ((select private.leads_region(region_id)) and created_by = (select auth.uid()));

-- ---------- Datos fijos de catálogo ----------
insert into public.regions (id, name, color, position) values
  ('mex', 'México', '#CF6A4C', 1),
  ('car', 'Caribe', '#3FA9C9', 2),
  ('cam', 'Centroamérica', '#6FB36F', 3),
  ('atl', 'Atlántico', '#9C86DA', 4),
  ('and', 'Andina', '#D9A25F', 5),
  ('cs', 'Cono Sur', '#5B8FE3', 6);

insert into public.stages (id, name, color, position) values
  ('rec', 'Reclutamiento', '#8FA6B5', 1),
  ('ent', 'Entrenamiento', '#4FB0A8', 2),
  ('ass', 'Assessment', '#E2B85F', 3),
  ('c1', 'Condiciones · Cohort 1', '#DE8550', 4),
  ('c2', 'Cohort 2', '#CF5A4E', 5);
