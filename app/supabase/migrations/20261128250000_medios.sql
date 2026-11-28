-- §9e Medios y marca: la lista de plantillas de Canva (app_settings «canva») la ven todos los que
-- entran a Medios; la editan los administradores (política «ajustes: admin», que ya existe).
create policy "ajustes: leer plantillas de Canva" on public.app_settings for select to authenticated
  using (key = 'canva');
