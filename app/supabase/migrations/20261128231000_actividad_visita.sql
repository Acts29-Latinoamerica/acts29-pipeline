-- §9b: tipo «Visita a la región» (decisión de Facundo, 28 nov 2026). Las carpetas del Drive
-- que solo dicen mes y país («Ago - Colombia») son viajes del equipo a la región.
alter type public.activity_type add value if not exists 'visit';
