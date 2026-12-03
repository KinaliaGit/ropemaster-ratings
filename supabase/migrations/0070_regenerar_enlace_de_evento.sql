-- Regenerar el enlace privado de conexión de un evento (KIN-843). Aditiva: una función nueva; no cambia tablas, datos ni funciones existentes.
--
-- Hoy se logra revocando y luego generando, en dos pasos y con errores de por medio: si la App ya está conectada (o hay otra invitación sin canjear), crear uno nuevo falla con
-- `writer_exists` porque solo puede haber un enlace con `results:write` por evento. Esta función hace el reemplazo en UNA transacción:
--   * revoca el enlace elegido (invitación sin canjear o token ya canjeado: quien lo tenga pierde el acceso al instante) y crea otra invitación con las mismas reglas de siempre
--     (72 h de vigencia, permisos acotados, hasta 5 activos, un solo escritor);
--   * si algo falla (límite, otro escritor, evento sin publicar), no se revoca nada: la transacción completa se deshace y el enlace anterior sigue como estaba;
--   * se conserva el nombre del enlace si no se da uno nuevo;
--   * límite de frecuencia: a lo más 10 enlaces nuevos por evento en una hora (`rate_limited`), para que regenerar no sea un ciclo sin freno;
--   * un enlace ya revocado no se regenera (`not_found`): así un doble clic no crea dos.
-- Solo la ejecuta el servidor (service_role), igual que las demás de enlaces; el servidor ya comprobó que quien llama es un organizador activo.
-- Errores: not_found (no existe, ya se revocó o no es del organizador), not_published, invalid_scopes, limit, writer_exists, rate_limited.
-- Se puede ejecutar más de una vez sin efecto extra.

create or replace function public.regenerate_event_connection(p_organizer uuid, p_old uuid, p_invite_hash text, p_label text, p_scopes text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare old record; v_recent integer;
begin
  select c.event_id, c.organizer_id, c.revoked_at, c.label into old from public.event_connections c where c.id = p_old;
  if not found or old.organizer_id <> p_organizer or old.revoked_at is not null then raise exception 'not_found' using errcode = 'P0002'; end if;

  -- Mismo candado por evento que usa create_event_connection (se puede tomar dos veces en la misma transacción).
  perform pg_advisory_xact_lock(hashtextextended('event_connections:' || old.event_id::text, 0));
  select count(*) into v_recent from public.event_connections c where c.event_id = old.event_id and c.created_at > now() - interval '1 hour';
  if v_recent >= 10 then raise exception 'rate_limited' using errcode = 'P0001'; end if;

  update public.event_connections set revoked_at = now() where id = p_old and revoked_at is null;
  return public.create_event_connection(p_organizer, old.event_id, p_invite_hash, coalesce(nullif(btrim(p_label), ''), old.label), p_scopes);
end $$;

revoke all on function public.regenerate_event_connection(uuid, uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.regenerate_event_connection(uuid, uuid, text, text, text[]) to service_role;
