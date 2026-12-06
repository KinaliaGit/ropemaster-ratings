-- Reemplazar el enlace de conexión de un evento en UN paso (KIN-866). Aditiva: una función nueva; no cambia tablas, datos ni funciones existentes.
--
-- PROBLEMA: el panel siempre crea enlaces con los tres permisos, así que un evento solo puede tener UN enlace que escribe resultados. Si el organizador cerraba el
-- código sin copiarlo (solo se muestra una vez) y volvía a pulsar «Generar enlace», fallaba con `writer_exists` y tenía que revocar a mano; y en un evento terminado hace
-- más de una semana el código se generaba bien pero la app no podía canjearlo (`redeem_event_connection` exige que la vigencia del token no haya pasado), sin ningún aviso.
--
-- SOLUCIÓN: `replace_event_connection` es la única operación del panel: en una transacción revoca el enlace escritor activo del evento (invitación sin canjear o app ya
-- conectada: pierde el acceso al instante) y crea la invitación nueva con las reglas de siempre (72 h, permisos acotados, solo el hash). Si algo falla no se revoca nada.
--   * Sin enlace previo funciona igual que crear. Se puede repetir sin errores: cada vez queda un solo escritor activo.
--   * Solo revoca enlaces escritores (`results:write`) y solo si el enlace nuevo también lo es: los de solo lectura no estorban y no se tocan.
--   * `event_closed`: el evento ya no se puede conectar (pasaron 7 días de su fecha). Se avisa ANTES de generar un código que no serviría.
--   * Límite de frecuencia como en `regenerate_event_connection`: a lo más 10 enlaces nuevos por evento en una hora (`rate_limited`).
-- Solo la ejecuta el servidor (service_role); el servidor ya comprobó que quien llama es un organizador activo.
-- Errores: not_found (no existe o no es del organizador), not_published, event_closed, invalid_scopes, limit, writer_exists (solo si otro escritor no se pudo revocar), rate_limited.
-- `create_event_connection` y `regenerate_event_connection` siguen como estaban.

create or replace function public.replace_event_connection(p_organizer uuid, p_event uuid, p_invite_hash text, p_label text, p_scopes text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare ev record; v_recent integer;
begin
  -- Mismo candado por evento que usa create_event_connection (se puede tomar dos veces en la misma transacción).
  perform pg_advisory_xact_lock(hashtextextended('event_connections:' || p_event::text, 0));
  select e.organizer_id, e.status, e.event_date into ev from public.events e where e.id = p_event;
  if not found or ev.organizer_id <> p_organizer then raise exception 'not_found' using errcode = 'P0002'; end if;
  if ev.status not in ('publicado', 'finalizado') then raise exception 'not_published' using errcode = 'P0001'; end if;
  if private.event_token_expires_at(now(), null, ev.event_date) <= now() then raise exception 'event_closed' using errcode = 'P0001'; end if;

  select count(*) into v_recent from public.event_connections c where c.event_id = p_event and c.created_at > now() - interval '1 hour';
  if v_recent >= 10 then raise exception 'rate_limited' using errcode = 'P0001'; end if;

  if 'results:write' = any (coalesce(p_scopes, array[]::text[])) then
    update public.event_connections c set revoked_at = now()
    where c.event_id = p_event and c.organizer_id = p_organizer and c.revoked_at is null and 'results:write' = any (c.scopes);
  end if;
  return public.create_event_connection(p_organizer, p_event, p_invite_hash, p_label, p_scopes);
end $$;

revoke all on function public.replace_event_connection(uuid, uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.replace_event_connection(uuid, uuid, text, text, text[]) to service_role;
