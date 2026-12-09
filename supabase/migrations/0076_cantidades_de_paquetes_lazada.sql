-- Cantidades de paquetes que se venden en Lazada Sorteada, con medios paquetes (KIN-890). Espejo de lo que la app de escritorio ya hace
-- (`event.lazada_allowed_halves`, `*_halves`, migración 0073 de la app).
--
-- Decisiones (2026-12-07):
--  * «½» es MEDIO paquete: la mitad de los tiros de un paquete, y cuesta la mitad. Las cantidades se cuentan en MEDIOS paquetes (2 = un paquete, 1 = medio).
--  * El organizador elige una lista cerrada de cantidades permitidas (`events.lazada_allowed_halves`). Sin lista (null) se permite cualquiera, como hasta hoy.
--  * Con tiros por paquete IMPARES no se permiten cantidades con medio paquete (no se pueden partir los tiros).
--  * El cupo sigue contando inscripciones (una por lado), sin importar cuántos paquetes se compren.
--
-- Qué agrega (aditivo; los datos y las firmas que ya existen se conservan):
--  * `events.lazada_allowed_halves integer[]` (null = cualquier cantidad). Solo en Lazada Sorteada.
--  * `registrations.package_halves` y `event_waitlist.package_halves`: medios paquetes comprados. Null en lo anterior: valen `packages * 2`.
--    `packages` sigue guardando los paquetes redondeados hacia arriba, para que una app anterior vea algo coherente.
--  * `register_for_event_by_side_halves` y `join_waitlist_by_side_halves`: reciben medios paquetes por lado. Las funciones `..._by_side` de siempre
--    (en paquetes enteros) ahora llaman a estas con el doble, así hay una sola implementación y la lista de cantidades vale para las dos.
--  * `promote_waitlist_entry` conserva los medios paquetes de quien estaba esperando.
-- El monto de cada inscripción es costo * medios paquetes / 2, lo calcula la base (nunca el navegador).
-- Se puede ejecutar más de una vez sin efecto extra.

alter table public.events add column if not exists lazada_allowed_halves integer[]
  check (lazada_allowed_halves is null or (cardinality(lazada_allowed_halves) between 1 and 40 and 0 < all (lazada_allowed_halves) and 198 >= all (lazada_allowed_halves)));
alter table public.events drop constraint if exists events_lazada_allowed_halves_draw;
alter table public.events add constraint events_lazada_allowed_halves_draw check (lazada_allowed_halves is null or draw_type = 'lazada_sorteada');
grant insert (lazada_allowed_halves) on public.events to authenticated;
grant update (lazada_allowed_halves) on public.events to authenticated;

alter table public.registrations add column if not exists package_halves integer check (package_halves is null or (package_halves >= 1 and package_halves <= 198));
alter table public.event_waitlist add column if not exists package_halves integer check (package_halves is null or (package_halves >= 1 and package_halves <= 198));

-- ¿Se puede comprar `p_halves` medios paquetes? 0 siempre; con lista, solo las de la lista; con tiros impares, nunca un medio paquete.
create or replace function private.half_package_ok(p_shots integer, p_allowed integer[], p_halves integer) returns boolean
  language sql immutable set search_path = ''
  as $$
  select p_halves = 0 or ((p_allowed is null or p_halves = any (p_allowed)) and not (p_halves % 2 = 1 and p_shots is not null and p_shots % 2 = 1))
$$;

-- Inscribirse con medios paquetes por lado (mismo cuerpo que register_for_event_by_side de 0062, con medios). Devuelve el id de la (primera) inscripción.
create or replace function private.register_for_event_by_side_halves(p_event uuid, p_category uuid, p_header_halves integer, p_heeler_halves integer) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); rid uuid; ev record; fee integer; reg uuid; roles text[] := array[]::text[]; r text; pk integer; first_reg uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into rid from public.ropers where user_id = uid;
  if rid is null then raise exception 'forbidden' using errcode = '42501'; end if;

  select id, capacity, draw_type, lazada_shots_per_package, lazada_allowed_halves, registration_closed, registration_closes_at, registration_opens_at, event_date, timezone into ev
    from public.events where id = p_event and status = 'publicado' for update;
  if not found then raise exception 'closed' using errcode = 'P0001'; end if;
  if ev.draw_type <> 'lazada_sorteada'
     or p_header_halves is null or p_heeler_halves is null
     or p_header_halves < 0 or p_header_halves > 198 or p_heeler_halves < 0 or p_heeler_halves > 198
     or p_header_halves + p_heeler_halves < 1
     or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, p_header_halves)
     or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, p_heeler_halves) then
    raise exception 'invalid_packages' using errcode = 'P0001';
  end if;
  if ev.registration_opens_at is not null and now() < ev.registration_opens_at then raise exception 'not_open_yet' using errcode = 'P0001'; end if;
  if ev.registration_closed or (ev.registration_closes_at is not null and now() >= ev.registration_closes_at) then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if ev.event_date is not null and ev.event_date < (now() at time zone ev.timezone)::date then raise exception 'registration_closed' using errcode = 'P0001'; end if;
  if exists (select 1 from public.registration_removals where event_id = p_event and roper_id = rid and not can_reenroll) then
    raise exception 'removed' using errcode = 'P0001';
  end if;
  select fee_cents into fee from public.event_categories where id = p_category and event_id = p_event;
  if not found then raise exception 'invalid_category' using errcode = 'P0001'; end if;
  if p_header_halves > 0 then roles := array_append(roles, 'header'::text); end if;
  if p_heeler_halves > 0 then roles := array_append(roles, 'heeler'::text); end if;
  if exists (select 1 from public.registrations where event_id = p_event and roper_id = rid and category_id = p_category and (role is null or role = any (roles))) then
    raise exception 'already' using errcode = 'P0001';
  end if;
  if not private.has_room(p_event, roles) then raise exception 'full' using errcode = 'P0001'; end if;

  foreach r in array roles loop
    pk := case r when 'header' then p_header_halves else p_heeler_halves end;
    insert into public.registrations (event_id, roper_id, category_id, amount_cents, role, packages, package_halves)
      values (p_event, rid, p_category, (fee * pk + 1) / 2, r, (pk + 1) / 2, pk) returning id into reg;
    first_reg := coalesce(first_reg, reg);
  end loop;
  return first_reg;
end $$;
revoke all on function private.register_for_event_by_side_halves(uuid, uuid, integer, integer) from public, anon;
grant execute on function private.register_for_event_by_side_halves(uuid, uuid, integer, integer) to authenticated;
create or replace function public.register_for_event_by_side_halves(p_event uuid, p_category uuid, p_header_halves integer, p_heeler_halves integer) returns uuid
  language sql set search_path = '' as $$ select private.register_for_event_by_side_halves(p_event, p_category, p_header_halves, p_heeler_halves) $$;
revoke all on function public.register_for_event_by_side_halves(uuid, uuid, integer, integer) from public, anon;
grant execute on function public.register_for_event_by_side_halves(uuid, uuid, integer, integer) to authenticated;

-- La función de siempre (paquetes enteros) llama a la nueva con el doble: una sola implementación.
create or replace function private.register_for_event_by_side(p_event uuid, p_category uuid, p_header_packages integer, p_heeler_packages integer) returns uuid
  language sql security definer set search_path = ''
  as $$ select private.register_for_event_by_side_halves(p_event, p_category, p_header_packages * 2, p_heeler_packages * 2) $$;

-- Entrar a la lista de espera con medios paquetes por lado (mismo cuerpo que join_waitlist_by_side de 0062, con medios).
create or replace function private.join_waitlist_by_side_halves(p_event uuid, p_category uuid, p_header_halves integer, p_heeler_halves integer) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); rid uuid; ev record; roles text[] := array[]::text[]; r text; pk integer; entry uuid; first_entry uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into rid from public.ropers where user_id = uid;
  if rid is null then raise exception 'forbidden' using errcode = '42501'; end if;

  select id, capacity, draw_type, lazada_shots_per_package, lazada_allowed_halves, registration_closed, registration_closes_at, registration_opens_at, event_date, timezone into ev
    from public.events where id = p_event and status = 'publicado' for update;
  if not found then raise exception 'closed' using errcode = 'P0001'; end if;
  if ev.draw_type <> 'lazada_sorteada'
     or p_header_halves is null or p_heeler_halves is null
     or p_header_halves < 0 or p_header_halves > 198 or p_heeler_halves < 0 or p_heeler_halves > 198
     or p_header_halves + p_heeler_halves < 1
     or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, p_header_halves)
     or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, p_heeler_halves) then
    raise exception 'invalid_packages' using errcode = 'P0001';
  end if;
  if ev.registration_opens_at is not null and now() < ev.registration_opens_at then raise exception 'not_open_yet' using errcode = 'P0001'; end if;
  if ev.registration_closed or (ev.registration_closes_at is not null and now() >= ev.registration_closes_at) then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if ev.event_date is not null and ev.event_date < (now() at time zone ev.timezone)::date then raise exception 'registration_closed' using errcode = 'P0001'; end if;
  if exists (select 1 from public.registration_removals where event_id = p_event and roper_id = rid and not can_reenroll) then
    raise exception 'removed' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.event_categories where id = p_category and event_id = p_event) then raise exception 'invalid_category' using errcode = 'P0001'; end if;
  if p_header_halves > 0 then roles := array_append(roles, 'header'::text); end if;
  if p_heeler_halves > 0 then roles := array_append(roles, 'heeler'::text); end if;
  if exists (select 1 from public.registrations where event_id = p_event and roper_id = rid and category_id = p_category and (role is null or role = any (roles)))
     or exists (select 1 from public.event_waitlist where event_id = p_event and roper_id = rid and category_id = p_category and (role is null or role = any (roles))) then
    raise exception 'already' using errcode = 'P0001';
  end if;
  if private.has_room(p_event, roles) then raise exception 'not_full' using errcode = 'P0001'; end if;

  foreach r in array roles loop
    pk := case r when 'header' then p_header_halves else p_heeler_halves end;
    insert into public.event_waitlist (event_id, roper_id, category_id, role, packages, package_halves) values (p_event, rid, p_category, r, (pk + 1) / 2, pk) returning id into entry;
    first_entry := coalesce(first_entry, entry);
  end loop;
  return first_entry;
end $$;
revoke all on function private.join_waitlist_by_side_halves(uuid, uuid, integer, integer) from public, anon;
grant execute on function private.join_waitlist_by_side_halves(uuid, uuid, integer, integer) to authenticated;
create or replace function public.join_waitlist_by_side_halves(p_event uuid, p_category uuid, p_header_halves integer, p_heeler_halves integer) returns uuid
  language sql set search_path = '' as $$ select private.join_waitlist_by_side_halves(p_event, p_category, p_header_halves, p_heeler_halves) $$;
revoke all on function public.join_waitlist_by_side_halves(uuid, uuid, integer, integer) from public, anon;
grant execute on function public.join_waitlist_by_side_halves(uuid, uuid, integer, integer) to authenticated;

create or replace function private.join_waitlist_by_side(p_event uuid, p_category uuid, p_header_packages integer, p_heeler_packages integer) returns uuid
  language sql security definer set search_path = ''
  as $$ select private.join_waitlist_by_side_halves(p_event, p_category, p_header_packages * 2, p_heeler_packages * 2) $$;

-- promote_waitlist_entry: mismo cuerpo de 0062; ahora conserva los medios paquetes de quien esperaba (monto = costo * medios / 2).
create or replace function private.promote_waitlist_entry(p_entry uuid) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); is_admin boolean; w record; ev record; fee integer; reg uuid; halves integer;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  is_admin := exists (select 1 from public.admins a where a.user_id = uid);
  if not is_admin and not (select private.organizer_active()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select event_id into w from public.event_waitlist where id = p_entry;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select id, name, event_date, capacity, organizer_id, status, draw_type into ev from public.events where id = w.event_id for update;
  if ev.organizer_id <> uid and not is_admin then raise exception 'not_found' using errcode = 'P0002'; end if;
  select id, roper_id, category_id, role, packages, package_halves into w from public.event_waitlist where id = p_entry for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if ev.status <> 'publicado' then raise exception 'closed' using errcode = 'P0001'; end if;
  if not private.has_room(ev.id, array[w.role]) then raise exception 'full' using errcode = 'P0001'; end if;
  select fee_cents into fee from public.event_categories where id = w.category_id and event_id = ev.id;
  if not found then raise exception 'invalid_category' using errcode = 'P0001'; end if;
  if exists (select 1 from public.registrations where event_id = ev.id and roper_id = w.roper_id and category_id = w.category_id and role is not distinct from w.role) then
    raise exception 'already' using errcode = 'P0001';
  end if;
  halves := coalesce(w.package_halves, w.packages * 2);
  insert into public.registrations (event_id, roper_id, category_id, amount_cents, role, packages, package_halves)
    values (ev.id, w.roper_id, w.category_id, (fee * halves + 1) / 2, w.role, w.packages, w.package_halves) returning id into reg;
  insert into public.notifications (user_id, kind, event_id, event_name, event_date)
    select ro.user_id, 'promoted', ev.id, ev.name, ev.event_date from public.ropers ro where ro.id = w.roper_id and ro.user_id is not null;
  return reg;
end $$;
