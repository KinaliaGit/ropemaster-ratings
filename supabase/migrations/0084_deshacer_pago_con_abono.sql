-- «Deshacer» un pago en la web cuando hay abonos subidos por la app (KIN-943). Solo cambia una función: no toca tablas, datos ni permisos.
--
-- La web ahora muestra `registrations.amount_paid_cents` (0053) como abonado en las inscripciones pendientes. Marcar pagado en la web no
-- toca esa columna, así que al deshacer hay que distinguir dos casos:
--  * La app había reportado un abono PARCIAL (alguna inscripción de esa persona en el evento tiene menos abonado que su costo): se conserva,
--    porque deshacer el cobro de la web no borra lo que ya se había recibido.
--  * La app había reportado TODO pagado: se borra, para que un pago deshecho no siga contando como abonado.
-- La regla mira todas las inscripciones de la persona (la app reparte su pago entre ellas) y no cambia con el orden en que se deshagan.
-- `private.set_person_payment` (0077) usa esta misma función. Se puede ejecutar más de una vez sin efecto extra.

create or replace function private.set_registration_payment(p_registration uuid, p_method text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); reg record;
begin
  if uid is null or not (select private.organizer_active()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select r.id, r.payment_status, r.payment_method, e.organizer_id into reg
    from public.registrations r join public.events e on e.id = r.event_id where r.id = p_registration for update of r;
  if not found or reg.organizer_id <> uid then raise exception 'not_found' using errcode = 'P0002'; end if;
  if reg.payment_status = 'reembolsado' then raise exception 'refunded' using errcode = 'P0001'; end if;
  if p_method is null then
    if reg.payment_method = 'stripe' then raise exception 'online_payment' using errcode = 'P0001'; end if;  -- un pago en línea no se deshace a mano
    update public.registrations r
       set payment_status = 'pendiente', payment_method = null, paid_at = null, marked_by = uid,
           amount_paid_cents = case when exists (select 1 from public.registrations s
                                                  where s.event_id = r.event_id and s.roper_id = r.roper_id and s.payment_status <> 'reembolsado'
                                                    and s.amount_paid_cents < s.amount_cents)
                                    then r.amount_paid_cents end
     where r.id = p_registration;
  elsif p_method in ('efectivo', 'transferencia') then
    if reg.payment_method = 'stripe' then raise exception 'online_payment' using errcode = 'P0001'; end if;
    update public.registrations set payment_status = 'pagado', payment_method = p_method, paid_at = now(), marked_by = uid where id = p_registration;
  else
    raise exception 'invalid_method' using errcode = '22023';
  end if;
end $$;
