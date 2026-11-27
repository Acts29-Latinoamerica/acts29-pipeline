-- =====================================================================
-- Pipeline A29 · «Mi cuenta»: cada persona del equipo edita su perfil.
--   · profiles: WhatsApp, cargo e idioma preferido (es / en, §14).
--   · Fotos de perfil en Supabase Storage (carpeta «avatars»): cada cuenta solo
--     puede subir, cambiar o borrar la suya (dentro de una carpeta con su id).
--     Las fotos se ven con un enlace público difícil de adivinar; no son datos
--     sensibles. Tope de 2 MB; la app las achica antes de subirlas.
-- La regla «cada uno edita solo su perfil» ya existe (perfil: editar el propio).
-- =====================================================================

alter table public.profiles
  add column phone text,
  add column title text,
  add column language text not null default 'es' check (language in ('es', 'en'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars: ver las propias" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: subir la propia" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: cambiar la propia" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: borrar la propia" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
