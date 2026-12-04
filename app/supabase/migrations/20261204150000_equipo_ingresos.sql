-- Gestión › Equipo y accesos (4 dic 2026): la última vez que entró cada cuenta.
-- auth.users no se lee desde la app: esta función lo devuelve solo al administrador (is_owner).
create or replace function public.equipo_ingresos()
returns table (user_id uuid, ultimo_ingreso timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.last_sign_in_at from auth.users u where (select private.is_owner());
$$;
grant execute on function public.equipo_ingresos() to authenticated;
