-- =====================================================================
-- Pipeline A29 · Evaluaciones presenciales, primera parte (PRODUCT.md §9)
--   · assessment_events: checklist, logística (necesidad + estado + detalle) y
--     seguimiento de las realizadas.
--   · assessment_event_evaluators.email: para saber si ya tiene acceso a la app.
--   · registrar_recomendacion(): guarda la recomendación de un aplicante y, si
--     el coordinador lo confirma, lo pasa a Cohort 1 o lo saca del pipeline
--     como «no recomendado» (§4.1: el cambio de etapa siempre es a mano).
-- =====================================================================

alter table public.assessment_events
  add column checklist jsonb not null default '[
    {"t": "Aplicantes con formularios terminados", "hecho": false},
    {"t": "Fecha", "hecho": false},
    {"t": "Lugar", "hecho": false},
    {"t": "Comunicación con evaluadores", "hecho": false},
    {"t": "Comunicación con aplicantes", "hecho": false},
    {"t": "Reporte y condiciones", "hecho": false}]'::jsonb,
  add column logistica jsonb not null default '[
    {"n": "Reserva del lugar", "estado": "pendiente", "detalle": ""},
    {"n": "Alojamiento", "estado": "pendiente", "detalle": ""},
    {"n": "Comidas", "estado": "pendiente", "detalle": ""},
    {"n": "Traslados", "estado": "pendiente", "detalle": ""},
    {"n": "Cuidado de niños", "estado": "pendiente", "detalle": ""},
    {"n": "Traducción", "estado": "pendiente", "detalle": ""}]'::jsonb,
  add column seguimiento jsonb not null default '{}'::jsonb;

-- las que ya se hicieron tienen el checklist completo
update public.assessment_events
set checklist = (select jsonb_agg(x || '{"hecho": true}'::jsonb) from jsonb_array_elements(checklist) x)
where status = 'done';

alter table public.assessment_event_evaluators add column email text;

create or replace function public.registrar_recomendacion(p_event bigint, p_person bigint, p_rec public.recommendation,
  p_condiciones text default null, p_mover boolean default true, p_reevaluacion date default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  ev public.assessment_events;
  per public.people;
  lugar text;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede registrar recomendaciones' using errcode = '42501';
  end if;
  select * into ev from public.assessment_events where id = p_event;
  select * into per from public.people where id = p_person;
  if ev.id is null or per.id is null then raise exception 'No encuentro la evaluación o la ficha'; end if;
  update public.assessment_event_applicants set recommendation = p_rec where event_id = p_event and person_id = p_person;
  if not found then raise exception 'Esa persona no está en la lista de aplicantes de esta evaluación'; end if;
  lugar := ev.city || ', ' || ev.country;

  update public.people set recommendation = p_rec,
    recommendation_conditions = case when p_rec = 'recommended_with_conditions' then nullif(trim(p_condiciones), '') end,
    reevaluation_date = case when p_rec = 'not_recommended' then p_reevaluacion end
  where id = p_person;

  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, least(current_date, ev.end_date), 'note',
    'Evaluación presencial en ' || lugar || ': ' ||
    case p_rec when 'recommended' then 'recomendado' when 'recommended_with_conditions' then 'recomendado con condiciones'
      else 'no recomendado' end || '.', auth.uid());

  if p_mover and per.pipeline_status = 'active' then
    if p_rec in ('recommended', 'recommended_with_conditions') and per.stage is distinct from 'c1' and per.stage is distinct from 'c2' then
      perform public.mover_etapa(p_person, 'c1', null, 'recomendado en la evaluación presencial de ' || lugar);
    elsif p_rec = 'not_recommended' then
      perform public.registrar_salida(p_person, 'no_recomendado', current_date, 'evaluación presencial en ' || lugar);
    end if;
  end if;
end $$;
revoke all on function public.registrar_recomendacion(bigint, bigint, public.recommendation, text, boolean, date) from public, anon;
grant execute on function public.registrar_recomendacion(bigint, bigint, public.recommendation, text, boolean, date) to authenticated;
