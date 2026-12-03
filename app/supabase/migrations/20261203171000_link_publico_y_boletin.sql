-- Link público para sustentadores y reporte anual tipo boletín (3 dic 2026, PRODUCT.md §9d y §9d-bis)
--
-- Link público (sin cuenta): Red, Actividades y Reporte anual.
--   · Red: números del pipeline por etapa y región (nunca nombres de aplicantes) y las
--     iglesias miembro con sus pastores (plantaciones en Cohort 2 y establecidas).
--   · Actividades: todas, con sus fotos y videos. Nunca gastos ni presupuesto.
--   · Reporte: el boletín del año, sin el presupuesto.
-- Cada link es un token que el administrador o Dirección pueden apagar cuando quieran.
-- Todo pasa por funciones `security definer` que revisan el token: las tablas siguen
-- cerradas para quien no tiene cuenta.

create table public.public_links (
  id bigint generated always as identity primary key,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  label text not null default 'Sustentadores',
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index public_links_created_by_idx on public.public_links (created_by);
alter table public.public_links enable row level security;
grant select, insert, update on public.public_links to authenticated;
create policy "links públicos: admin" on public.public_links for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create or replace function private.link_ok(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_token is not null and length(p_token) >= 32
    and exists (select 1 from public.public_links where token = p_token and active);
$$;
revoke all on function private.link_ok(text) from public;
grant execute on function private.link_ok(text) to anon, authenticated;

-- Pastores de una iglesia miembro (nombre y apellido), sin fichas
create or replace function private.pastores_de(p_church bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(p.first_name || ' ' || p.last_name order by p.id), '[]'::jsonb)
  from public.people p
  where p.church_id = p_church and p.pipeline_status = 'active' and (p.stage is null or p.stage = 'c2') and not p.is_example;
$$;
revoke all on function private.pastores_de(bigint) from public, anon;

-- ---------- Red ----------
create or replace function public.publico_red(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.link_ok(p_token) then raise exception 'Link no válido' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pipeline', (select coalesce(jsonb_agg(jsonb_build_object('region_id', region_id, 'stage', stage, 'n', n)), '[]'::jsonb)
      from (select region_id, stage, count(*) n from public.people
            where stage is not null and pipeline_status = 'active' and not is_example and dashboard is distinct from 'anciano'
            group by 1, 2) x),
    'iglesias', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'kind', c.kind, 'region_id', c.region_id, 'city', c.city, 'country', c.country,
        'address_text', c.address_text, 'address_lat', c.address_lat, 'address_lng', c.address_lng,
        'member_since', c.member_since, 'launch_date', c.launch_date,
        'autos', (select count(*) from jsonb_object_keys(c.autos)),
        'pastors', private.pastores_de(c.id)) order by c.name), '[]'::jsonb)
      from public.churches c where c.kind is not null and not c.is_example),
    'actualizado', now()
  );
end $$;
revoke all on function public.publico_red(text) from public;
grant execute on function public.publico_red(text) to anon, authenticated;

-- ---------- Actividades ----------
create or replace function public.publico_actividades(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.link_ok(p_token) then raise exception 'Link no válido' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'name', a.name, 'type', a.type, 'region_id', a.region_id, 'country', a.country, 'city', a.city,
      'venue_name', a.venue_name, 'start_date', a.start_date, 'end_date', a.end_date, 'attendees', a.attendees,
      'description', a.description,
      'cover', (select m.drive_file_id from public.activity_media m where m.id = a.cover_media_id),
      'media', (select coalesce(jsonb_agg(jsonb_build_object('id', m.drive_file_id, 'kind', m.kind, 'name', m.name,
          'width', m.width, 'height', m.height) order by m.id), '[]'::jsonb)
        from public.activity_media m where m.activity_id = a.id)
    ) order by a.start_date desc), '[]'::jsonb)
    from public.activities a where not a.is_example);
end $$;
revoke all on function public.publico_actividades(text) from public;
grant execute on function public.publico_actividades(text) to anon, authenticated;

-- Un archivo del Drive solo se sirve por el link si es de una actividad
create or replace function public.publico_medio(p_token text, p_drive text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', m.kind, 'mime_type', m.mime_type)
  from public.activity_media m join public.activities a on a.id = m.activity_id
  where private.link_ok(p_token) and m.drive_file_id = p_drive and not a.is_example;
$$;
revoke all on function public.publico_medio(text, text) from public;
grant execute on function public.publico_medio(text, text) to anon, authenticated;

-- ---------- Reporte anual (boletín) ----------
-- Textos del año que escribe el equipo (carta de apertura y cierre, en español e inglés):
-- app_settings 'reporte_textos' = {"2026": {"es": {"intro": "...", "cierre": "..."}, "en": {...}}}
-- Lo usan la pantalla Gestión › Reporte anual (equipo, con presupuesto) y el link público (sin presupuesto).
create or replace function public.reporte_datos(p_anio integer, p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  publico boolean;
  desde date := make_date(p_anio, 1, 1);
  hasta date := make_date(p_anio, 12, 31);
begin
  if (select private.has_role('admin')) and p_token is null then publico := false;
  elsif private.link_ok(p_token) then publico := true;
  else raise exception 'Sin permiso' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'anio', p_anio,
    'publico', publico,
    'textos', coalesce((select value -> p_anio::text from public.app_settings where key = 'reporte_textos'), '{}'::jsonb),
    'contactos', (select count(*) from public.people where not is_example and pipeline_since between desde and hasta),
    'activos', (select coalesce(jsonb_agg(jsonb_build_object('stage', stage, 'region_id', region_id)), '[]'::jsonb)
      from public.people where stage is not null and pipeline_status = 'active' and not is_example and dashboard is distinct from 'anciano'),
    -- avances de etapa registrados en la app durante el año (a qué etapa pasaron)
    'avances', (select coalesce(jsonb_object_agg(etapa, n), '{}'::jsonb) from (
        select case
          when split_part(e.summary, ' → ', 2) like 'Entrenamiento%' then 'ent'
          when split_part(e.summary, ' → ', 2) like 'Assessment%' then 'ass'
          when split_part(e.summary, ' → ', 2) like 'Cohort 1%' then 'c1'
          when split_part(e.summary, ' → ', 2) like 'Cohort 2%' then 'c2' end etapa,
          count(distinct e.person_id) n
        from public.person_events e join public.people p on p.id = e.person_id
        where e.kind = 'stage' and e.summary like 'Etapa: % → %' and not p.is_example
          and e.occurred_on between desde and hasta
          and split_part(split_part(e.summary, ' → ', 1), ' (', 1) <> split_part(split_part(e.summary, ' → ', 2), ' (', 1)
        group by 1) x where etapa is not null),
    'evaluaciones', (select coalesce(jsonb_agg(jsonb_build_object('id', ev.id, 'city', ev.city, 'country', ev.country,
        'start_date', ev.start_date, 'end_date', ev.end_date,
        'n', (select count(*) from public.assessment_event_applicants x where x.event_id = ev.id),
        'rec', (select count(*) from public.assessment_event_applicants x where x.event_id = ev.id
                and x.recommendation is not null and x.recommendation <> 'not_recommended')) order by ev.start_date), '[]'::jsonb)
      from public.assessment_events ev where ev.status = 'done' and ev.start_date between desde and hasta),
    'iglesias', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind, 'city', c.city,
        'country', c.country, 'region_id', c.region_id, 'pastores', private.pastores_de(c.id)) order by c.name), '[]'::jsonb)
      from public.churches c where c.kind is not null and not c.is_example and c.member_since = p_anio),
    'establecidas', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city,
        'country', c.country, 'region_id', c.region_id, 'pastores', private.pastores_de(c.id), 'fecha', c.established_on) order by c.established_on), '[]'::jsonb)
      from public.churches c where c.kind = 'established' and not c.is_example and c.established_on between desde and hasta),
    'plantaciones', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city,
        'country', c.country, 'region_id', c.region_id, 'launch_date', c.launch_date,
        'autos', (select count(*) from jsonb_object_keys(c.autos)), 'pastores', private.pastores_de(c.id)) order by c.name), '[]'::jsonb)
      from public.churches c where c.kind = 'plantation' and not c.is_example),
    'actividades', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'type', a.type,
        'region_id', a.region_id, 'city', a.city, 'country', a.country, 'start_date', a.start_date, 'end_date', a.end_date,
        'attendees', a.attendees, 'description', a.description,
        'cover', coalesce((select m.drive_file_id from public.activity_media m where m.id = a.cover_media_id),
                          (select m.drive_file_id from public.activity_media m where m.activity_id = a.id and m.kind = 'img' order by m.apta_redes desc, m.id limit 1)),
        'fotos', (select count(*) from public.activity_media m where m.activity_id = a.id)) order by a.start_date), '[]'::jsonb)
      from public.activities a where not a.is_example and a.start_date between desde and hasta),
    'presupuesto', case when publico then null else (select coalesce(jsonb_object_agg(region_id, amount_usd), '{}'::jsonb)
      from public.budgets where year = p_anio) end,
    'gastos', case when publico then null else (select coalesce(jsonb_object_agg(region_id, total), '{}'::jsonb)
      from (select region_id, sum(amount_usd) total from public.expenses where spent_on between desde and hasta group by 1) g) end
  );
end $$;
revoke all on function public.reporte_datos(integer, text) from public;
grant execute on function public.reporte_datos(integer, text) to anon, authenticated;
