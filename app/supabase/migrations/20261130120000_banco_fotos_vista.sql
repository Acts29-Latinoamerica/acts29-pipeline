-- Banco de fotos para Medios: cada foto con los datos de su actividad, para paginar y contar en la base
-- (antes la app traía todas las fotos, más de 3.000, para mostrar 60).
create or replace view public.banco_fotos with (security_invoker = true) as
select m.id, m.drive_file_id, m.name, m.apta_redes, m.activity_id, m.coleccion,
       a.name as act_name, a.region_id, a.city, a.country, a.start_date,
       extract(year from a.start_date)::int as anio
from public.activity_media m
left join public.activities a on a.id = m.activity_id
where m.kind = 'img';
grant select on public.banco_fotos to authenticated;
