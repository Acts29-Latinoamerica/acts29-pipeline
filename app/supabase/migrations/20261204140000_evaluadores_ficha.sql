-- Evaluadores unidos a la ficha del pastor (4 dic 2026): al agregar un evaluador se lo busca entre
-- los pastores de la red, y queda vinculado a su ficha (nombre, email, iglesia). Sigue pudiéndose
-- agregar a alguien que no está en la app, solo con nombre y email (person_id vacío).
alter table public.assessment_event_evaluators add column if not exists person_id bigint references public.people (id) on delete set null;
create index if not exists assessment_event_evaluators_person_idx on public.assessment_event_evaluators (person_id);
