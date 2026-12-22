-- Lo confidencial, solo para el coordinador (22 dic 2026, PRODUCT.md §3)
--   · person_confidential: lo que sale del cuestionario confidencial y del financiero. No va más en
--     «Solo equipo», que leen Dirección y los evaluadores. Entra sola en la copia de seguridad diaria.
--   · Bots (llaves y registro): solo el administrador también en la base, no solo en pantalla.
--     has_role('admin') es verdadero para Dirección; is_owner() no.
create table public.person_confidential (
  person_id bigint primary key references public.people (id) on delete cascade,
  notas text[] not null default '{}',
  updated_at timestamptz not null default now()
);
revoke all on public.person_confidential from public, anon, authenticated;
grant select, insert, update, delete on public.person_confidential to authenticated;
alter table public.person_confidential enable row level security;
create policy "confidencial: solo el administrador" on public.person_confidential for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

alter policy "bots: admin" on public.bot_keys
  using ((select private.is_owner())) with check ((select private.is_owner()));
alter policy "bots: admin lee el registro" on public.bot_log
  using ((select private.is_owner()));
