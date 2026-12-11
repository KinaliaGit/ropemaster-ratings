-- Cancelar de una sola vez las inscripciones de un lazador con rol «Ambos» (KIN-931). Solo cambios aditivos: una función nueva.
--
--  * «Ambos» son DOS inscripciones del mismo evento y categoría (una por rol, 0034). `cancel_registration` borra una por id, así que había que cancelar dos veces.
--  * `cancel_registration_all_roles(p_registration)` recibe cualquiera de las dos y borra TODAS las de esa persona en ese evento y categoría, en una sola
--    operación: o se cancelan todas o no se cancela ninguna. Borrar libera los cupos (el cupo se cuenta sobre `registrations`).
--  * Misma regla que `cancel_registration`: solo la propia persona, y si ALGUNA de las inscripciones ya se pagó no se cancela nada (`paid`): un reembolso es
--    otro trámite. Devuelve cuántas inscripciones canceló.
--  * La lista de espera NO entra aquí (sigue siendo `leave_waitlist`). El contrato con la app no cambia: la cancelación es que la inscripción deja de venir (KIN-907).

create or replace function private.cancel_registration_all_roles(p_registration uuid) returns integer
  language plpgsql security definer set search_path = ''
  as $$
declare rid uuid := (select private.current_roper_id()); base record; n integer;
begin
  if rid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select event_id, category_id into base from public.registrations where id = p_registration and roper_id = rid;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Se bloquean todas las hermanas antes de mirar el pago, para que un pago que llega a la vez no se cuele entre la revisión y el borrado.
  perform 1 from public.registrations where event_id = base.event_id and roper_id = rid and category_id = base.category_id for update;
  if exists (select 1 from public.registrations where event_id = base.event_id and roper_id = rid and category_id = base.category_id and payment_status <> 'pendiente') then
    raise exception 'paid' using errcode = 'P0001';
  end if;
  delete from public.registrations where event_id = base.event_id and roper_id = rid and category_id = base.category_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.cancel_registration_all_roles(uuid) from public, anon;
grant execute on function private.cancel_registration_all_roles(uuid) to authenticated;
create or replace function public.cancel_registration_all_roles(p_registration uuid) returns integer
  language sql set search_path = '' as $$ select private.cancel_registration_all_roles(p_registration) $$;
revoke all on function public.cancel_registration_all_roles(uuid) from public, anon;
grant execute on function public.cancel_registration_all_roles(uuid) to authenticated;
