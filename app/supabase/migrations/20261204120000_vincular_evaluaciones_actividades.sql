-- Evaluaciones presenciales ↔ actividades (4 dic 2026, PRODUCT.md §9b)
-- Una evaluación presencial y su actividad (con fotos) son lo mismo visto desde dos lados.
-- Si no quedan vinculadas, en Actividades aparece una tarjeta duplicada sin fotos (pasó con
-- Monterrey 2026: actividad 8043 y evaluación 7007, unidas a mano el 4 dic 2026).
-- Ahora se vinculan solas cuando coinciden el país y las fechas (±3 días):
--   · al crear o importar una actividad de tipo «assessment» sin evaluación vinculada;
--   · al crear o editar una evaluación presencial que todavía no tiene actividad.

create or replace function private.vincular_actividad_evaluacion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'assessment' and new.assessment_event_id is null then
    select e.id into new.assessment_event_id
    from public.assessment_events e
    where e.country = new.country
      and new.start_date between e.start_date - 3 and coalesce(e.end_date, e.start_date) + 3
      and not exists (select 1 from public.activities x where x.assessment_event_id = e.id and x.id is distinct from new.id)
    order by abs(new.start_date - e.start_date), (lower(e.city) = lower(new.city)) desc
    limit 1;
  end if;
  return new;
end $$;
revoke all on function private.vincular_actividad_evaluacion() from public, anon, authenticated;

create trigger activities_vincular_evaluacion before insert or update of type, country, start_date, assessment_event_id
  on public.activities for each row execute function private.vincular_actividad_evaluacion();

create or replace function private.vincular_evaluacion_actividad()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.activities x where x.assessment_event_id = new.id) then
    update public.activities a set assessment_event_id = new.id
    where a.id = (
      select a2.id from public.activities a2
      where a2.type = 'assessment' and a2.assessment_event_id is null and a2.country = new.country
        and a2.start_date between new.start_date - 3 and coalesce(new.end_date, new.start_date) + 3
      order by abs(a2.start_date - new.start_date), (lower(a2.city) = lower(new.city)) desc
      limit 1);
  end if;
  return null;
end $$;
revoke all on function private.vincular_evaluacion_actividad() from public, anon, authenticated;

create trigger assessment_events_vincular_actividad after insert or update of country, start_date, end_date
  on public.assessment_events for each row execute function private.vincular_evaluacion_actividad();
