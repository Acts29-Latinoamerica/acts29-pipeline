-- =====================================================================
-- Pipeline A29 · Reloj semanal de la sincronización con el Sheet.
-- Cloudflare Pages no tiene reloj propio: lo pone Supabase (pg_cron) y llama a
-- la app (pg_net) los lunes a las 6:00 de Uruguay (9:00 UTC).
--
-- El token se genera acá adentro y queda en Vault: no pasa por GitHub ni por
-- ninguna conversación. Después de aplicar esta migración, Facundo lo copia una
-- vez desde el SQL Editor y lo carga en Cloudflare como secreto SHEET_SYNC_TOKEN:
--   select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token';
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(
  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  'sheet_sync_token',
  'Token con el que el reloj semanal llama a /api/sheet/semanal (también va en Cloudflare: SHEET_SYNC_TOKEN)'
)
where not exists (select 1 from vault.secrets where name = 'sheet_sync_token');

select cron.schedule(
  'sincronizar-sheet-semanal',
  '0 9 * * 1',
  $$
  select net.http_post(
    url := 'https://pipeline-a29.pages.dev/api/sheet/semanal',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
