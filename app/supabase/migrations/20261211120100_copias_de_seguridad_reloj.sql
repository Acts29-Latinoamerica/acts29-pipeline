-- =====================================================================
-- Pipeline A29 · Reloj de las copias de seguridad (11 dic 2026).
-- Va aparte porque usa pg_cron y pg_net (las pruebas locales no los tienen).
--   · cada día a las 6:30 UTC (3:30 en Uruguay) le pide a la app la copia al Drive.
-- =====================================================================

select cron.unschedule('copia-de-seguridad-diaria')
where exists (select 1 from cron.job where jobname = 'copia-de-seguridad-diaria');

select cron.schedule('copia-de-seguridad-diaria', '30 6 * * *', $$ select private.respaldo_disparar() $$);
