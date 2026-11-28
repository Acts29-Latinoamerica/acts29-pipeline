-- =====================================================================
-- Pipeline A29 · Presupuesto por región (§9c)
--   · expenses.receipt_path: el recibo (foto o PDF) en el almacenamiento privado
--     «recibos», en una carpeta por región ({region}/…). Los administradores ven
--     todos; cada líder ve y sube solo los de su región.
--   · La app solo registra: no paga, no transfiere, no reembolsa.
-- =====================================================================

alter table public.expenses add column receipt_path text, add column receipt_name text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recibos', 'recibos', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "recibos: admin" on storage.objects for all to authenticated
  using (bucket_id = 'recibos' and (select private.has_role('admin')))
  with check (bucket_id = 'recibos' and (select private.has_role('admin')));
create policy "recibos: líder ve los de su región" on storage.objects for select to authenticated
  using (bucket_id = 'recibos' and (select private.leads_region((storage.foldername(name))[1])));
create policy "recibos: líder sube en su región" on storage.objects for insert to authenticated
  with check (bucket_id = 'recibos' and (select private.leads_region((storage.foldername(name))[1])));
