-- Pasar a alguien de la lista de espera a inscrito DESDE LA APP (KIN-920). Solo cambios aditivos: una función nueva, sin tocar tablas ni funciones existentes.
--
--  * La web ya lo hace desde su pantalla del organizador con `promote_waitlist_entry` (0049/0062/0076). Esa función usa `auth.uid()` (sesión del navegador) y
--    la app entra con su propio token por la ruta `/api/app/*`, que usa `service_role`. Por eso esta es una función aparte para `service_role`: recibe al
--    organizador y valida que el evento y la fila de espera sean suyos. Las reglas son LAS MISMAS que las de `promote_waitlist_entry` (versión de 0076):
--    evento publicado, cupo total y por lado (`private.has_room`), categoría vigente, no estar ya inscrito, paquetes y medios paquetes conservados y monto
--    calculado por la base. Si cambia una regla allá, hay que cambiarla aquí.
--  * No lanza errores de negocio: devuelve un `outcome` (`promoted`, `not_found`, `closed`, `full`, `invalid_category`, `already`) para que la ruta responda
--    con un código claro. `not_found` también es lo que ve un reintento: al inscribirse, `drop_waitlist_on_register` (0049) borra la fila de espera.
--  * Deja el mismo aviso dentro de la web (`notifications`, tipo `promoted`) que la promoción desde la web. El correo lo manda la ruta (igual que en la web).
--  * `registrations` mueve `events.updated_at` (0049), así que la app ve el cambio en su siguiente descarga con `since`.

create or replace function public.app_promote_waitlist_entry(p_organizer uuid, p_event uuid, p_entry uuid)
returns table (outcome text, registration_id uuid, roper_id uuid)
language plpgsql security definer set search_path = '' as $$
declare ev record; w record; fee integer; reg uuid; halves integer;
begin
  select e.id, e.name, e.event_date, e.organizer_id, e.status into ev from public.events e where e.id = p_event for update;
  if not found or ev.organizer_id is distinct from p_organizer then
    outcome := 'not_found'; registration_id := null; roper_id := null; return next; return;
  end if;
  select ew.id, ew.roper_id, ew.category_id, ew.role, ew.packages, ew.package_halves into w
    from public.event_waitlist ew where ew.id = p_entry and ew.event_id = ev.id for update;
  if not found then
    outcome := 'not_found'; registration_id := null; roper_id := null; return next; return;
  end if;
  roper_id := w.roper_id;
  if ev.status <> 'publicado' then
    outcome := 'closed'; registration_id := null; return next; return;
  end if;
  if not private.has_room(ev.id, array[w.role]) then
    outcome := 'full'; registration_id := null; return next; return;
  end if;
  select ec.fee_cents into fee from public.event_categories ec where ec.id = w.category_id and ec.event_id = ev.id;
  if not found then
    outcome := 'invalid_category'; registration_id := null; return next; return;
  end if;
  if exists (select 1 from public.registrations r where r.event_id = ev.id and r.roper_id = w.roper_id and r.category_id = w.category_id and r.role is not distinct from w.role) then
    outcome := 'already'; registration_id := null; return next; return;
  end if;
  halves := coalesce(w.package_halves, w.packages * 2);
  insert into public.registrations (event_id, roper_id, category_id, amount_cents, role, packages, package_halves)
    values (ev.id, w.roper_id, w.category_id, (fee * halves + 1) / 2, w.role, w.packages, w.package_halves) returning id into reg;
  insert into public.notifications (user_id, kind, event_id, event_name, event_date)
    select ro.user_id, 'promoted', ev.id, ev.name, ev.event_date from public.ropers ro where ro.id = w.roper_id and ro.user_id is not null;
  outcome := 'promoted'; registration_id := reg; return next;
end $$;

revoke all on function public.app_promote_waitlist_entry(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_promote_waitlist_entry(uuid, uuid, uuid) to service_role;
