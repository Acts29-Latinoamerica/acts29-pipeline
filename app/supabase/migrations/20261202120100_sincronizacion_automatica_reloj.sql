-- =====================================================================
-- Pipeline A29 · Relojes de la sincronización automática (2 dic 2026).
-- Va aparte porque usa pg_cron y pg_net (las pruebas locales no los tienen).
--
--   · cada minuto: si quedó algo en la cola (llegó mientras corría otra, o falló), reintenta.
--     No llama a nadie si la cola está vacía.
--   · cada hora (minuto 7): sincroniza aunque no haya cambios en la app, para traer lo que
--     alguien editó a mano en el Sheet o en Notion. Reemplaza a la corrida de los lunes.
--   · cada día: borra el historial de los relojes de más de 7 días (si no, crece sin fin).
-- =====================================================================

select cron.unschedule('sincronizar-sheet-semanal')
where exists (select 1 from cron.job where jobname = 'sincronizar-sheet-semanal');

select cron.schedule('sincronizar-cola', '* * * * *', $$ select private.sync_disparar('reloj') $$);
select cron.schedule('sincronizar-cada-hora', '7 * * * *', $$ select private.sync_disparar('hora') $$);
select cron.schedule('limpiar-historial-relojes', '15 4 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
