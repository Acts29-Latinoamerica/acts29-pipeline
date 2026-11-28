-- =====================================================================
-- Pipeline A29 · Programador: también la página de Facebook (§9e)
--   · Cada publicación sigue siendo una fila por red. Si se elige Instagram y Facebook, se crean
--     dos filas con el mismo «grupo», y cada una sale (o falla) por su cuenta.
--   · La conexión de la página se guarda en la misma tabla privada, con red = 'facebook'
--     (cuenta_id = id de la página, usuario = nombre de la página, token = llave de la página).
--   · El publicador recibe todas las conexiones en «conexiones» (se deja «conexion» por compatibilidad).
-- =====================================================================

alter table public.publicaciones drop constraint publicaciones_red_check;
alter table public.publicaciones add constraint publicaciones_red_check check (red in ('instagram', 'facebook'));
alter table public.publicaciones add column grupo uuid;
create index publicaciones_grupo_idx on public.publicaciones (grupo);
alter table private.redes_conexion drop constraint redes_conexion_red_check;
alter table private.redes_conexion add constraint redes_conexion_red_check check (red in ('instagram', 'facebook'));

create or replace function public.publicador_estado(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then raise exception 'Sin permiso' using errcode = '42501'; end if;
  return jsonb_build_object(
    'conexion', (select jsonb_build_object('red', c.red, 'cuenta_id', c.cuenta_id, 'usuario', c.usuario, 'token', c.token, 'vence', c.vence)
      from private.redes_conexion c where c.red = 'instagram' and c.token <> ''),
    'conexiones', coalesce((select jsonb_object_agg(c.red, jsonb_build_object('red', c.red, 'cuenta_id', c.cuenta_id, 'usuario', c.usuario, 'token', c.token, 'vence', c.vence))
      from private.redes_conexion c where c.token <> ''), '{}'::jsonb),
    'pendientes', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'red', p.red, 'tipo', p.tipo, 'texto', p.texto, 'medios', p.medios,
        'estado', p.estado, 'contenedor', p.contenedor, 'intentos', p.intentos, 'programada_para', p.programada_para) order by p.programada_para), '[]'::jsonb)
      from public.publicaciones p where p.estado in ('programada', 'publicando') and p.programada_para <= now()),
    'admins', (select coalesce(jsonb_agg(distinct pr.email), '[]'::jsonb)
      from public.user_roles ur join public.profiles pr on pr.id = ur.user_id where ur.role = 'admin' and pr.email is not null)
  );
end $$;
