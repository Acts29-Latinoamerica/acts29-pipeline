-- «Fecha miembro A29» (4 dic 2026, PRODUCT.md §5 y §11)
-- La fecha en que una iglesia pasó a ser miembro de pacto se carga en Notion, en la ficha
-- de cada pastor (propiedad «Fecha miembro A29»). La app la guarda en la iglesia:
--   · churches.member_on: la fecha completa.
--   · churches.member_since: el año. Es el que usan el mapa («Miembro desde») y el reporte
--     anual («Nuevas iglesias miembro»).
--   · churches.member_on_base: lo último que se vio en Notion. Sirve para saber de qué lado
--     cambió: si cambió Notion, gana Notion; si cambió la app (desde la ficha), se escribe en
--     Notion. Se compara por iglesia (una iglesia puede tener varios pastores en Notion).

alter table public.churches add column member_on date, add column member_on_base date;

-- p_items: [{page_id, fecha}] de todas las páginas de Notion vinculadas (fecha '' si está vacía)
-- Devuelve: actualizadas (iglesias cambiadas en la app), sin_iglesia (personas con fecha en
-- Notion pero sin iglesia en la app) y para_notion ([{page_id, fecha}] para escribir en Notion).
create or replace function public.notion_fechas_miembro(p_items jsonb, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r record;
  final date;
  actualizadas jsonb := '[]'::jsonb;
  para_notion jsonb := '[]'::jsonb;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar Notion' using errcode = '42501';
  end if;

  create temp table _fm on commit drop as
  select x->>'page_id' page_id, p.id person_id, p.first_name || ' ' || p.last_name nombre, p.church_id,
    case when coalesce(x->>'fecha', '') ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'fecha')::date end fecha
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
  join public.notion_links l on l.page_id = x->>'page_id'
  join public.people p on p.id = l.person_id;

  for r in
    select c.id, c.name, c.member_on a, c.member_on_base b, max(f.fecha) n
    from _fm f join public.churches c on c.id = f.church_id
    group by c.id
  loop
    final := r.a;
    if r.n is not null and r.n is distinct from r.b then
      -- cambió en Notion (o es la primera vez que se ve): manda Notion
      final := r.n;
      update public.churches set member_on_base = r.n where id = r.id;
      if r.a is distinct from r.n then
        update public.churches set member_on = r.n, member_since = extract(year from r.n)::smallint, updated_at = now() where id = r.id;
        actualizadas := actualizadas || jsonb_build_object('church_id', r.id, 'iglesia', r.name, 'fecha', r.n);
      end if;
    end if;
    -- si cambió la app, la base no se toca: cuando Notion ya tenga la fecha nueva, la próxima corrida la da por vista
    -- las páginas de esa iglesia que no tienen la fecha de la app (cambio desde la app, o co-pastores vacíos)
    if final is not null then
      para_notion := para_notion || coalesce((select jsonb_agg(jsonb_build_object('page_id', f.page_id, 'fecha', final))
        from _fm f where f.church_id = r.id and f.fecha is distinct from final), '[]'::jsonb);
    end if;
  end loop;

  return jsonb_build_object(
    'actualizadas', actualizadas,
    'sin_iglesia', (select coalesce(jsonb_agg(jsonb_build_object('person_id', person_id, 'nombre', nombre, 'fecha', fecha)), '[]'::jsonb)
      from _fm where church_id is null and fecha is not null),
    'para_notion', para_notion);
end $$;
revoke all on function public.notion_fechas_miembro(jsonb, text) from public;
grant execute on function public.notion_fechas_miembro(jsonb, text) to anon, authenticated;

-- Desde la ficha (administrador o Dirección): fecha en que la iglesia pasó a ser miembro.
-- Llega a Notion en la próxima sincronización.
create or replace function public.fijar_fecha_miembro(p_church bigint, p_fecha date)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede cambiar la fecha de membresía' using errcode = '42501';
  end if;
  if p_fecha is null then raise exception 'Elige la fecha.'; end if;
  update public.churches set member_on = p_fecha, member_since = extract(year from p_fecha)::smallint, updated_at = now()
  where id = p_church;
end $$;
revoke all on function public.fijar_fecha_miembro(bigint, date) from public, anon;
grant execute on function public.fijar_fecha_miembro(bigint, date) to authenticated;
