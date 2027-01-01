-- =====================================================================
-- Pipeline A29 · Bots: saber si una llave sirve antes de contestar
--   bot_llave_estado(): «activa», «revocada» o «inexistente». La usan /api/mcp y
--   /api/v1 para rechazar con 401 y un motivo claro. Hay que tener la llave completa
--   para preguntar; no cuenta como uso, no deja registro y no devuelve nada más.
--   Los permisos los sigue revisando bot_herramienta().
-- =====================================================================
create or replace function public.bot_llave_estado(p_llave text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case when k.activa then 'activa' else 'revocada' end from public.bot_keys k
      where k.huella = encode(extensions.digest(coalesce(p_llave, ''), 'sha256'), 'hex')),
    'inexistente');
$$;
revoke all on function public.bot_llave_estado(text) from public;
grant execute on function public.bot_llave_estado(text) to anon, authenticated;
