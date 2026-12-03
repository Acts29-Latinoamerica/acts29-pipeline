-- Rol «Dirección» (3 dic 2026, PRODUCT.md §3)
--   · Dirección (Francisco, Mariana, Alex) puede lo mismo que un administrador con los
--     datos: ver todo, «Solo equipo» incluido, y editar fichas, etapas y evaluaciones.
--   · Lo único que queda solo para el administrador (Facundo) en la base es dar
--     accesos: roles e invitaciones del equipo.
--   · El seguimiento del coordinador (próxima acción, «Te toca a ti», vencidos,
--     alertas) se oculta en la app (src/lib/access.js → caps.seguimiento).
--
-- Para no reescribir decenas de políticas, has_role('admin') también es verdadero
-- para Dirección. Lo exclusivo del administrador usa private.is_owner().

create or replace function private.has_role(r public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid())
      and (role = r or (r = 'admin' and role = 'direction'))
  );
$$;

-- El administrador de la app (da accesos): solo el rol «admin», sin Dirección
create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin');
$$;
revoke all on function private.is_owner() from public, anon;
grant execute on function private.is_owner() to authenticated;

create or replace function private.is_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'direction', 'evaluator', 'region_leader'));
$$;

create or replace function private.sees_private()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'direction', 'evaluator'));
$$;

create or replace function private.sees_network()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'direction', 'evaluator', 'region_leader', 'member'));
$$;

create or replace function private.sees_activities()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'direction', 'region_leader', 'member'));
$$;

-- Roles e invitaciones del equipo: solo el administrador
drop policy "roles: admin" on public.user_roles;
create policy "roles: admin" on public.user_roles for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
drop policy "invitaciones: admin" on public.role_invites;
create policy "invitaciones: admin" on public.role_invites for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
-- Dirección sí puede invitar evaluadores al armar una evaluación presencial
-- (src/routes/evaluaciones: insert … on conflict do nothing), pero no otros roles
create policy "invitaciones: evaluadores" on public.role_invites for insert to authenticated
  with check ((select private.has_role('admin')) and role = 'evaluator' and region_id is null);
