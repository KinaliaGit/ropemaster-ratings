-- Cobro por persona (KIN-888). Solo agrega funciones: no cambia tablas ni datos.
--
-- Quien corre los dos lados tiene DOS inscripciones en el evento. El organizador cobra (o deshace) con UNA acción:
--  * Todo ocurre en una sola transacción: o quedan todas, o ninguna.
--  * Cobrar toca solo las pendientes, así que repetir la acción (doble clic, página vieja) no vuelve a cobrar ni cambia la forma de pago.
--  * Las que se cobran juntas comparten `paid_at` (es la hora de la transacción): con eso la pantalla sabe qué marcó cada clic y
--    «Deshacer» manda solo esas.
--  * Un pago en línea (Stripe) y una inscripción reembolsada no se tocan.
--  * Cada inscripción se marca con `private.set_registration_payment` (0018): mismos permisos y mismas reglas que marcarla sola.
-- Devuelve cuántas inscripciones cambiaron.

create or replace function private.set_person_payment(p_registrations uuid[], p_method text) returns integer
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); reg record; found_rows integer; people integer; changed integer := 0;
begin
  if uid is null or not (select private.organizer_active()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_method is not null and p_method not in ('efectivo', 'transferencia') then raise exception 'invalid_method' using errcode = '22023'; end if;
  if coalesce(cardinality(p_registrations), 0) not between 1 and 20 then raise exception 'invalid_registrations' using errcode = '22023'; end if;
  -- Se bloquean en orden antes de decidir (el mismo orden que usa la subida de pagos de la app).
  perform 1 from public.registrations r where r.id = any(p_registrations) order by r.id for update;
  select count(*), count(distinct (r.event_id, r.roper_id)) into found_rows, people
    from public.registrations r join public.events e on e.id = r.event_id
   where r.id = any(p_registrations) and e.organizer_id = uid;
  if found_rows <> (select count(distinct x) from unnest(p_registrations) as x) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if people <> 1 then raise exception 'invalid_registrations' using errcode = '22023'; end if;
  for reg in select r.id, r.payment_status, r.payment_method from public.registrations r where r.id = any(p_registrations) order by r.id loop
    continue when reg.payment_method is not distinct from 'stripe';
    continue when reg.payment_status <> (case when p_method is null then 'pagado' else 'pendiente' end);
    perform private.set_registration_payment(reg.id, p_method);
    changed := changed + 1;
  end loop;
  return changed;
end $$;
revoke all on function private.set_person_payment(uuid[], text) from public, anon;
grant execute on function private.set_person_payment(uuid[], text) to authenticated;
create or replace function public.set_person_payment(p_registrations uuid[], p_method text) returns integer
  language sql set search_path = '' as $$ select private.set_person_payment(p_registrations, p_method) $$;
revoke all on function public.set_person_payment(uuid[], text) from public, anon;
grant execute on function public.set_person_payment(uuid[], text) to authenticated;
