-- =====================================================================
-- Pipeline A29 · Emails tipo desde la ficha (PRODUCT.md §8)
--   · registrar_email(): deja en el historial de la persona el email tipo
--     que se preparó (borrador en Gmail), se envió o se marcó como enviado.
--     Si se envió, cuenta como contacto (last_contact_on), así no salta la
--     alerta «sin contacto».
-- =====================================================================

create or replace function public.registrar_email(p_person bigint, p_plantilla text, p_como text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede registrar emails' using errcode = '42501';
  end if;
  if p_como not in ('borrador', 'enviado', 'manual') then raise exception 'Forma de envío desconocida'; end if;
  if nullif(trim(p_plantilla), '') is null then raise exception 'Falta el nombre de la plantilla'; end if;
  if not exists (select 1 from public.people where id = p_person) then raise exception 'No encuentro esa ficha'; end if;

  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, current_date, 'email',
    'Email «' || left(trim(p_plantilla), 120) || '»: ' ||
    case p_como when 'borrador' then 'borrador creado en Gmail' when 'enviado' then 'enviado desde la app' else 'marcado como enviado' end || '.',
    auth.uid());

  if p_como in ('enviado', 'manual') then
    update public.people set last_contact_on = current_date where id = p_person;
  end if;
end $$;
revoke all on function public.registrar_email(bigint, text, text) from public, anon;
grant execute on function public.registrar_email(bigint, text, text) to authenticated;
