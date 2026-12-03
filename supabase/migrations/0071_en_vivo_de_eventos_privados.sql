-- Resultados en vivo de eventos PRIVADOS (KIN-859). Cambio aditivo: se reemplaza UNA función (mismo nombre, firma y permisos). Nada se guarda ni se altera.
--
-- PROBLEMA: la app de un evento privado ya publica sus resultados y su foto en vivo (`app_upload_results` y `app_put_live_snapshot` los aceptan), pero
-- `get_live_snapshot` solo contestaba para eventos PÚBLICOS. Resultado: el organizador y las personas inscritas, que SÍ ven el evento y sus resultados finales
-- (por la regla de visibilidad, KIN-769), recibían «nada» en la vista en vivo: el evento parecía no publicar.
--
-- REGLA NUEVA: la foto de un evento privado la ve exactamente quien puede ver el evento (`public.can_view_event`, el único lugar de la regla: su organizador,
-- inscritos, lista de espera e invitados). Para cualquier otra persona (sin sesión, otro lazador, otro organizador) un evento privado, un borrador o uno que
-- no existe siguen contestando lo mismo: vacío. NO se hace público nada.
--
-- IMPORTANTE para quien la llama: `can_view_event` decide con `auth.uid()`, o sea con la sesión de QUIEN VISITA. Llamarla con la llave de servicio (que no tiene
-- uid) sigue sin ver nada de un evento privado: es a propósito, así una llamada olvidada con la llave de servicio nunca abre un privado.
-- Y como la respuesta depende de quién pregunta, la web NO la guarda en caché compartida ni en la CDN cuando el evento es privado.

create or replace function public.get_live_snapshot(p_event uuid)
returns table (revision bigint, snapshot jsonb, updated_at timestamptz, event_name text, venue text, city text)
language sql stable security definer set search_path = '' as $$
  select s.revision, s.snapshot, s.updated_at, e.name, e.venue, e.city
  from public.event_live_snapshots s
  join public.events e on e.id = s.event_id
  where s.event_id = p_event and e.status in ('publicado', 'finalizado')
    and (e.visibility = 'publico' or public.can_view_event(e.organizer_id, e.status, e.visibility, e.id))
$$;

revoke all on function public.get_live_snapshot(uuid) from public;
grant execute on function public.get_live_snapshot(uuid) to anon, authenticated, service_role;
