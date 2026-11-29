-- Banco general de fotos: fotos aptas para redes que no son de una actividad
-- (stock, fotos que mandan las iglesias, Unsplash…). Se agrupan por «colección».
alter table public.activity_media alter column activity_id drop not null;
alter table public.activity_media add column coleccion text check (coleccion is null or length(coleccion) between 1 and 120);
alter table public.activity_media add constraint activity_media_actividad_o_coleccion check (activity_id is not null or coleccion is not null);
create index activity_media_coleccion_idx on public.activity_media (coleccion) where coleccion is not null;
