-- Las «3 autos» de las plantaciones en Cohort 2 (3 dic 2026, PRODUCT.md §4.1)
--   autosustentable · autogobernada · autorreplicante
-- Se evalúan con criterio (es relativo), así que cada una se marca a mano con fecha y
-- una nota opcional. Al cumplirse las tres, la plantación pasa sola a iglesia
-- establecida: sus pastores salen del pipeline (como registrar_salida 'establecida').
-- Si después se desmarca una, vuelve a Cohort 2.

alter table public.churches add column autos jsonb not null default '{}'::jsonb;
comment on column public.churches.autos is
  'Las 3 autos: {"sustentable": {"fecha": "2026-12-03", "nota": "..."}, "gobernada": {...}, "replicante": {...}}';
-- cuándo pasó de plantación a establecida (para el reporte anual)
alter table public.churches add column established_on date;

create or replace function public.marcar_auto(p_church bigint, p_auto text, p_cumplida boolean, p_nota text default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  ch public.churches;
  nuevas jsonb;
  hoy date := current_date;
  marca constant text := '3 autos cumplidas';
  p record;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede marcar las 3 autos' using errcode = '42501';
  end if;
  if p_auto not in ('sustentable', 'gobernada', 'replicante') then raise exception 'Auto inválida: %', p_auto; end if;
  select * into ch from public.churches where id = p_church;
  if not found then raise exception 'No encuentro esa iglesia'; end if;

  nuevas := case when p_cumplida
    then ch.autos || jsonb_build_object(p_auto, jsonb_build_object('fecha', hoy, 'nota', nullif(trim(coalesce(p_nota, '')), '')))
    else ch.autos - p_auto end;
  update public.churches set autos = nuevas where id = p_church;

  -- las tres cumplidas: la plantación pasa a establecida
  if p_cumplida and nuevas ?& array['sustentable', 'gobernada', 'replicante'] and ch.kind = 'plantation' then
    for p in select id from public.people where church_id = p_church and stage = 'c2' and pipeline_status = 'active' loop
      update public.people set stage = null, assessment_step = null, left_on = hoy, left_note = marca where id = p.id;
      insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
      values (p.id, hoy, 'stage', 'Salió del pipeline: su iglesia cumplió las 3 autos y pasó a iglesia establecida.', auth.uid());
    end loop;
    update public.churches set kind = 'established', established_on = hoy, member_since = coalesce(member_since, extract(year from hoy)::smallint) where id = p_church;
    return 'establecida';
  end if;

  -- se desmarcó una en una iglesia que había pasado por las 3 autos: vuelve a Cohort 2
  if not p_cumplida and ch.kind = 'established'
     and exists (select 1 from public.people where church_id = p_church and stage is null and left_note = marca) then
    for p in select id from public.people where church_id = p_church and stage is null and left_note = marca loop
      update public.people set stage = 'c2', left_on = null, left_note = null, stage_since = hoy where id = p.id;
      insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
      values (p.id, hoy, 'stage', 'Volvió a Cohort 2: se desmarcó una de las 3 autos de su iglesia.', auth.uid());
    end loop;
    update public.churches set kind = 'plantation', established_on = null where id = p_church;
    return 'cohort2';
  end if;
  return 'ok';
end $$;
revoke all on function public.marcar_auto(bigint, text, boolean, text) from public, anon;
grant execute on function public.marcar_auto(bigint, text, boolean, text) to authenticated;
