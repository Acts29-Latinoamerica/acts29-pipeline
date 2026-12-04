-- =====================================================================
-- Pipeline A29 · Avisos instantáneos del Sheet y de Notion (4 dic 2026).
-- Hasta ahora lo editado a mano en el Sheet o en Notion se traía con la vuelta de cada hora.
-- Ahora los dos avisan solos cuando alguien edita:
--   · Google Drive avisa a /api/sync/drive cuando cambia el archivo del Sheet
--     (suscripción «files.watch» que Google vence a las 24 h: un reloj la renueva cada 12 h);
--   · Notion avisa a /api/sync/notion (webhook de la integración, firmado).
-- El aviso solo anota «cambio externo» en la misma cola de siempre y pide una corrida:
-- cada corrida ya sincroniza en los dos sentidos. La vuelta de cada hora queda de respaldo.
-- =====================================================================

-- Claves que mandan los servicios externos (hoy, la de verificación del webhook de Notion).
-- Esquema privado: solo se tocan con las funciones de abajo, con el token de la sincronización.
create table if not exists private.sync_secretos (
  fuente text primary key,
  secreto text not null,
  actualizado_at timestamptz not null default now()
);
alter table private.sync_secretos enable row level security;

-- Un aviso externo: se anota en la cola y se pide una corrida (si ya hay una o se llamó
-- hace menos de 10 segundos, el reloj de cada minuto la levanta).
create or replace function public.sync_aviso_externo(p_fuente text, p_token text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar' using errcode = '42501';
  end if;
  if p_fuente not in ('sheet', 'notion') then raise exception 'Fuente inválida: %', p_fuente; end if;
  -- muchos avisos seguidos (alguien editando varias celdas) dejan una sola fila en la cola
  if not exists (select 1 from public.sync_cola where motivo = 'externo:' || p_fuente) then
    insert into public.sync_cola (motivo) values ('externo:' || p_fuente);
  end if;
  return private.sync_disparar('cambio');
end $$;

-- Guarda (si viene) y devuelve la clave de una fuente.
create or replace function public.sync_secreto(p_fuente text, p_token text default null, p_secreto text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s text;
begin
  if not private.sheet_sync_allowed(p_token) then
    raise exception 'Sin permiso para sincronizar' using errcode = '42501';
  end if;
  if p_secreto is not null and length(p_secreto) between 16 and 500 then
    insert into private.sync_secretos (fuente, secreto) values (p_fuente, p_secreto)
    on conflict (fuente) do update set secreto = excluded.secreto, actualizado_at = now();
  end if;
  select secreto into s from private.sync_secretos where fuente = p_fuente;
  return s;
end $$;

grant execute on function public.sync_aviso_externo(text, text), public.sync_secreto(text, text, text) to anon, authenticated;

-- Reloj: renueva la suscripción de Google Drive cada 12 horas (y una vez al aplicar esto).
create or replace function private.sync_renovar_avisos()
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.sync_control;
begin
  select * into c from public.sync_control where id = 1;
  perform net.http_post(
    url := regexp_replace(c.url, '/api/sync$', '/api/sync/drive'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token')),
    body := jsonb_build_object('accion', 'renovar'),
    timeout_milliseconds := 30000);
end $$;

select cron.schedule('sync-avisos-renovar', '23 */12 * * *', $$ select private.sync_renovar_avisos() $$);
