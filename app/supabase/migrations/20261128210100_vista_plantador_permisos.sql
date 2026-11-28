-- Permisos de las tablas nuevas de la vista del plantador (las reglas de quién ve qué
-- están en las políticas RLS de 20261128210000_vista_plantador.sql).
grant select, insert, update, delete on public.messages, public.person_documents to authenticated;
