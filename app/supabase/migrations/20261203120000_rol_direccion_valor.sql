-- Rol «Dirección» (3 dic 2026, PRODUCT.md §3): Francisco, Mariana y Alex.
-- Va en su propia migración porque Postgres no deja usar un valor nuevo de un
-- enum en la misma transacción en que se crea.
alter type public.app_role add value if not exists 'direction' after 'admin';
