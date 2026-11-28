-- =====================================================================
-- Pipeline A29 · Programador: también el canal de YouTube (§9e)
--   · Una publicación de tipo «reel» (un video) puede ir también a YouTube. El título es la
--     primera línea del texto; el resto, la descripción.
--   · La conexión guarda la llave de renovación de Google (refresh token) del canal, con red = 'youtube'.
--   · Mientras Google no apruebe la auditoría del proyecto, YouTube deja los videos en «privado».
-- =====================================================================

alter table public.publicaciones drop constraint publicaciones_red_check;
alter table public.publicaciones add constraint publicaciones_red_check check (red in ('instagram', 'facebook', 'youtube'));
alter table private.redes_conexion drop constraint redes_conexion_red_check;
alter table private.redes_conexion add constraint redes_conexion_red_check check (red in ('instagram', 'facebook', 'youtube'));
