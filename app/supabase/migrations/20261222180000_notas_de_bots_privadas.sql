-- Notas de los bots: solo para el coordinador (22 dic 2026, PRODUCT.md §3)
-- Hasta ahora «agregar_nota» y «guardar_resumen» escribían en el historial de la ficha, que lee
-- todo el equipo (Dirección, líderes de región y evaluadores). Ahora esas líneas las lee solo el
-- administrador (private.is_owner(); has_role('admin') también es verdadero para Dirección).
-- El resto del historial (etapas, emails, documentos) sigue igual.

alter table public.person_events add column solo_coordinador boolean not null default false;

-- ¿La escribió un bot? Lo que inserta bot_herramienta() no tiene autor y empieza con su nombre.
create or replace function private.es_nota_de_bot(p_kind text, p_autor uuid, p_texto text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_kind = 'note' and p_autor is null and exists (
    select 1 from public.bot_keys k
    where starts_with(p_texto, k.nombre || ': ')
       or starts_with(p_texto, 'Resumen preparado con IA por ' || k.nombre || ' '));
$$;
revoke all on function private.es_nota_de_bot(text, uuid, text) from public, anon;

create or replace function private.marcar_nota_de_bot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.es_nota_de_bot(new.kind, new.created_by, new.summary) then new.solo_coordinador := true; end if;
  return new;
end $$;
revoke all on function private.marcar_nota_de_bot() from public, anon;
create trigger person_events_nota_de_bot before insert on public.person_events
  for each row execute function private.marcar_nota_de_bot();

-- Las que ya están
update public.person_events set solo_coordinador = true
where private.es_nota_de_bot(kind, created_by, summary);

-- El candado: las dos políticas, porque se suman (con una sola, Dirección seguiría leyendo)
alter policy "historial: leer" on public.person_events
  using ((select private.is_team()) and (not solo_coordinador or (select private.is_owner())));
alter policy "historial: admin" on public.person_events
  using ((select private.has_role('admin')) and (not solo_coordinador or (select private.is_owner())))
  with check ((select private.has_role('admin')) and (not solo_coordinador or (select private.is_owner())));
