-- =====================================================================
-- Pipeline A29 · Alertas (PRODUCT.md §4.2)
-- people.pipeline_since: desde cuándo está en el pipeline. Sirve para la
-- alerta de «más de 18 meses sin llegar a Cohort 2» y para el tiempo en
-- Reclutamiento (la primera etapa). Las demás alertas usan datos que ya
-- existen (stage_since, last_contact_on, due_date). Las reglas viven en la
-- app (src/lib/alertas.js) para poder ajustar los plazos sin tocar la base.
-- =====================================================================

alter table public.people add column pipeline_since date not null default current_date;

-- Arranque: la fecha «Date added to the Pipeline» del Sheet, que la importación
-- dejó en el historial; si no está, el día en que se creó la ficha.
update public.people p set pipeline_since = coalesce(
  (select min(e.occurred_on) from public.person_events e
    where e.person_id = p.id and e.summary like 'Entró al Pipeline Dashboard%'),
  p.created_at::date);
