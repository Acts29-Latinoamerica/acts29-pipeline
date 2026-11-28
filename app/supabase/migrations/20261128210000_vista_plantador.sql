-- =====================================================================
-- Pipeline A29 · Vista del plantador (PRODUCT.md §7) y documentos de la ficha (§6)
--   · messages: conversación entre el equipo y cada plantador. El plantador ve
--     solo la suya; el equipo (admin) ve y escribe en todas. Cada mensaje queda
--     en el historial y cuenta como contacto.
--   · person_documents + bucket privado «documentos»:
--       - «pedido»: lo pide el equipo y lo sube el plantador (carpeta {persona}/).
--       - «portal», «informe», «otro»: solo equipo (carpeta {persona}/equipo/).
--     El plantador nunca ve los documentos del equipo.
--   · people.shared_growth y people.planter_note: lo que el coordinador decide
--     compartir con alguien no recomendado o en pausa (§7).
--   · Invitar al plantador: role_invites.person_id vincula la cuenta con su ficha
--     al entrar por primera vez (o al momento, si ya tiene cuenta).
--   · mi_direccion_iglesia(): el plantador carga dónde se reúnen (§5).
-- =====================================================================

alter table public.people
  add column shared_growth text[] not null default '{}',
  add column planter_note text;

-- ---------- Mensajes ----------
create table public.messages (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.people (id) on delete cascade,
  from_team boolean not null,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  author_name text,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_person_idx on public.messages (person_id, created_at);
create index messages_unread_idx on public.messages (person_id) where read_at is null;
create index messages_author_idx on public.messages (author_id);
alter table public.messages enable row level security;
grant select, insert, update, delete on public.messages to authenticated;

-- la ficha propia de la cuenta (plantador)
create or replace function private.my_person()
returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.people where user_id = (select auth.uid()) limit 1;
$$;
revoke all on function private.my_person() from public, anon;
grant execute on function private.my_person() to authenticated;

create policy "mensajes: admin" on public.messages for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')) and from_team);
create policy "mensajes: el plantador lee los suyos" on public.messages for select to authenticated
  using (person_id = (select private.my_person()));
create policy "mensajes: el plantador escribe" on public.messages for insert to authenticated
  with check (person_id = (select private.my_person()) and not from_team and author_id = (select auth.uid()) and read_at is null);

-- nombre del autor, historial y contacto
create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(nullif(full_name, ''), split_part(email, '@', 1)) into new.author_name from public.profiles where id = new.author_id;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (new.person_id, current_date, 'message',
    case when new.from_team then 'Mensaje del equipo' else 'Mensaje del plantador' end || coalesce(' (' || new.author_name || ')', '') || ': '
      || left(regexp_replace(trim(new.body), '\s+', ' ', 'g'), 140) || case when length(trim(new.body)) > 140 then '…' else '' end,
    new.author_id);
  update public.people set last_contact_on = current_date where id = new.person_id;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages for each row execute function private.on_message();

-- Marca como leídos los mensajes del otro lado de la conversación
create or replace function public.marcar_leidos(p_person bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select private.has_role('admin')) then
    update public.messages set read_at = now() where person_id = p_person and not from_team and read_at is null;
  elsif p_person = (select private.my_person()) then
    update public.messages set read_at = now() where person_id = p_person and from_team and read_at is null;
  else
    raise exception 'No tienes acceso a esta conversación' using errcode = '42501';
  end if;
end $$;
revoke all on function public.marcar_leidos(bigint) from public, anon;
grant execute on function public.marcar_leidos(bigint) to authenticated;

-- ---------- Documentos ----------
create table public.person_documents (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.people (id) on delete cascade,
  kind text not null check (kind in ('pedido', 'portal', 'informe', 'otro')),
  title text not null check (length(trim(title)) between 1 and 160),
  path text,
  file_name text,
  size_bytes integer,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz,
  constraint person_documents_file check ((path is null) = (uploaded_at is null))
);
create index person_documents_person_idx on public.person_documents (person_id);
create index person_documents_requested_by_idx on public.person_documents (requested_by);
create index person_documents_uploaded_by_idx on public.person_documents (uploaded_by);
alter table public.person_documents enable row level security;
grant select, insert, update, delete on public.person_documents to authenticated;

create policy "documentos: equipo lee" on public.person_documents for select to authenticated
  using ((select private.sees_private()));
create policy "documentos: admin" on public.person_documents for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));
create policy "documentos: el plantador ve lo que se le pidió" on public.person_documents for select to authenticated
  using (kind = 'pedido' and person_id = (select private.my_person()));

-- El plantador sube un documento pedido (el archivo ya está en su carpeta)
create or replace function public.entregar_documento(p_doc bigint, p_path text, p_nombre text, p_tamano integer)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.person_documents;
begin
  select * into d from public.person_documents where id = p_doc;
  if d.id is null or d.kind <> 'pedido' or d.person_id is distinct from (select private.my_person()) then
    raise exception 'Ese documento no es tuyo' using errcode = '42501';
  end if;
  if split_part(p_path, '/', 1) <> d.person_id::text or split_part(p_path, '/', 2) = 'equipo' then
    raise exception 'Ruta de archivo inválida';
  end if;
  update public.person_documents set path = p_path, file_name = left(p_nombre, 200), size_bytes = p_tamano,
    uploaded_by = (select auth.uid()), uploaded_at = now() where id = p_doc;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (d.person_id, current_date, 'document', 'El plantador subió «' || d.title || '».', (select auth.uid()));
end $$;
revoke all on function public.entregar_documento(bigint, text, text, integer) from public, anon;
grant execute on function public.entregar_documento(bigint, text, text, integer) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create policy "documentos: equipo ve archivos" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (select private.sees_private()));
create policy "documentos: admin sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (select private.has_role('admin')));
create policy "documentos: admin borra" on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and (select private.has_role('admin')));
create policy "documentos: el plantador ve los suyos" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select private.my_person())::text
    and coalesce((storage.foldername(name))[2], '') <> 'equipo');
create policy "documentos: el plantador sube los suyos" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select private.my_person())::text
    and coalesce((storage.foldername(name))[2], '') <> 'equipo');

-- ---------- Invitación del plantador ----------
alter table public.role_invites add column person_id bigint references public.people (id) on delete cascade;
create index role_invites_person_id_idx on public.role_invites (person_id);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;

  -- Roles por invitación (el email lo verifica Supabase al entrar)
  insert into public.user_roles (user_id, role, region_id)
  select new.id, i.role, i.region_id from public.role_invites i
  where i.email = lower(new.email)
  on conflict do nothing;
  -- Plantador invitado: su cuenta queda vinculada a su ficha
  update public.people p set user_id = new.id
  from public.role_invites i
  where i.email = lower(new.email) and i.person_id = p.id and p.user_id is null;
  update public.role_invites set accepted_at = now() where email = lower(new.email) and accepted_at is null;
  return new;
end;
$$;

-- Devuelve 'vinculada' (ya tenía cuenta: queda con acceso ahora) o 'invitada'
create or replace function public.invitar_plantador(p_person bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare per public.people; mail text; uid uuid;
begin
  if not (select private.has_role('admin')) then
    raise exception 'Solo un administrador puede invitar' using errcode = '42501';
  end if;
  select * into per from public.people where id = p_person;
  if per.id is null then raise exception 'No encuentro esa ficha'; end if;
  mail := lower(trim(per.email));
  if mail is null or mail = '' then raise exception 'La ficha no tiene email: cárgalo en «Editar datos»'; end if;
  if per.user_id is not null then return 'vinculada'; end if;
  select id into uid from public.profiles where email = mail;
  if uid is not null then
    if exists (select 1 from public.people where user_id = uid) then
      raise exception 'Esa cuenta ya está vinculada a otra ficha';
    end if;
    update public.people set user_id = uid where id = p_person;
    insert into public.user_roles (user_id, role) values (uid, 'planter') on conflict do nothing;
    insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
    values (p_person, current_date, 'note', 'Acceso a la app: cuenta vinculada (' || mail || ').', auth.uid());
    return 'vinculada';
  end if;
  insert into public.role_invites (email, role, person_id, invited_by) values (mail, 'planter', p_person, auth.uid())
  on conflict (email, role, region_id) do update set person_id = excluded.person_id;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (p_person, current_date, 'note', 'Invitado a la app con ' || mail || '.', auth.uid());
  return 'invitada';
end $$;
revoke all on function public.invitar_plantador(bigint) from public, anon;
grant execute on function public.invitar_plantador(bigint) to authenticated;

-- ---------- Dirección de la iglesia, cargada por el plantador ----------
create policy "iglesias: la propia" on public.churches for select to authenticated
  using (id = (select church_id from public.people where id = (select private.my_person())));

create or replace function public.mi_direccion_iglesia(p_texto text, p_lat double precision, p_lng double precision, p_place text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare per public.people; cid bigint;
begin
  select * into per from public.people where id = (select private.my_person());
  if per.id is null then raise exception 'Tu cuenta no está vinculada a una ficha' using errcode = '42501'; end if;
  if nullif(trim(p_texto), '') is null or p_lat is null or p_lng is null then raise exception 'Elige una dirección de la lista'; end if;
  cid := per.church_id;
  if cid is null then
    insert into public.churches (name, region_id, country, city)
    values (coalesce(nullif(trim(per.church_name), ''), 'Iglesia de ' || per.first_name || ' ' || per.last_name), per.region_id, per.country, per.city)
    returning id into cid;
    update public.people set church_id = cid where id = per.id;
  end if;
  update public.churches set address_text = left(trim(p_texto), 300), address_lat = p_lat, address_lng = p_lng, address_place_id = left(p_place, 200)
  where id = cid;
  insert into public.person_events (person_id, occurred_on, kind, summary, created_by)
  values (per.id, current_date, 'note', 'El plantador cargó dónde se reúnen: ' || left(trim(p_texto), 200) || '.', (select auth.uid()));
  return cid;
end $$;
revoke all on function public.mi_direccion_iglesia(text, double precision, double precision, text) from public, anon;
grant execute on function public.mi_direccion_iglesia(text, double precision, double precision, text) to authenticated;
