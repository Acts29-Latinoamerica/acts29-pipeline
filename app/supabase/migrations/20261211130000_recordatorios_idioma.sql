-- Recordatorios en el idioma del plantador (PRODUCT.md §8): recordatorios_estado suma `language`,
-- el idioma que el plantador eligió en Mi cuenta. Si nunca entró a la app (sin cuenta), va 'es'.
-- Mismo contenido que en 20261128220000_recordatorios.sql, más esa columna.
create or replace function public.recordatorios_estado(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'ajustes', coalesce((select value from public.app_settings where key = 'recordatorios'), '{}'::jsonb),
    'personas', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email, 'region_id', p.region_id,
        'city', p.city, 'country', p.country, 'stage', p.stage, 'assessment_step', p.assessment_step, 'pipeline_status', p.pipeline_status,
        'next_action', p.next_action, 'action_owner', p.action_owner, 'due_date', p.due_date, 'stage_since', p.stage_since,
        'pipeline_since', p.pipeline_since, 'last_contact_on', p.last_contact_on, 'dashboard', p.dashboard, 'is_example', p.is_example,
        'language', coalesce(pr.language, 'es'))), '[]'::jsonb)
      from public.people p left join public.profiles pr on pr.id = p.user_id
      where p.stage is not null and p.pipeline_status = 'active'),
    'enviados', (select coalesce(jsonb_agg(jsonb_build_object('person_id', l.person_id, 'kind', l.kind, 'due_date', l.due_date)), '[]'::jsonb)
      from public.reminders_log l where l.status = 'enviado' and l.person_id is not null and l.created_at > now() - interval '120 days'),
    'reporte_hecho', exists (select 1 from public.reminders_log l where l.kind = 'reporte' and l.status = 'enviado' and l.created_at > now() - interval '5 days'),
    'admins', (select coalesce(jsonb_agg(distinct pr.email), '[]'::jsonb)
      from public.user_roles ur join public.profiles pr on pr.id = ur.user_id where ur.role = 'admin' and pr.email is not null)
  );
end $$;
revoke all on function public.recordatorios_estado(text) from public, anon;
grant execute on function public.recordatorios_estado(text) to anon, authenticated;
