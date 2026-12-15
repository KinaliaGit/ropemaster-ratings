-- Interruptor «Permitir medios paquetes» en Lazada Sorteada (KIN-932). Reemplaza las casillas por cantidad de KIN-890 en el formulario del evento.
--
-- Decisiones (2026-12-15):
--  * Los paquetes enteros siempre se venden. Los medios paquetes (cantidades impares en medios: 1, 3, 5...) solo si el organizador enciende el interruptor.
--  * Un evento nuevo nace con el interruptor apagado.
--  * Aditivo: una columna nueva y un disparador. No se reescribe ninguna función ni ninguna fila existente.
--  * Los eventos que ya existían conservan su configuración: una lista de cantidades sigue valiendo tal cual (si trae medios, el interruptor aparece encendido);
--    un evento sin lista (null) ya se vendía en paquetes enteros desde la pantalla, y ahora la base también deja de aceptar medios en él.
--
-- Qué agrega:
--  * `events.lazada_halves_enabled boolean not null default false`: «con lista null, ¿se venden medios paquetes?». Solo Lazada Sorteada.
--  * Un disparador `before insert` en `registrations` y `event_waitlist`: una cantidad impar (en medios paquetes) solo entra si el evento la permite, es decir,
--    si tiene lista y la incluye, o si no tiene lista y el interruptor está encendido. Con tiros por paquete impares las funciones `..._by_side_halves`
--    ya rechazan los medios (0076). Mismo error que ellas: `invalid_packages`.
-- Se puede ejecutar más de una vez sin efecto extra.

alter table public.events add column if not exists lazada_halves_enabled boolean not null default false;
alter table public.events drop constraint if exists events_lazada_halves_enabled_draw;
alter table public.events add constraint events_lazada_halves_enabled_draw check (not lazada_halves_enabled or draw_type = 'lazada_sorteada');
grant insert (lazada_halves_enabled) on public.events to authenticated;
grant update (lazada_halves_enabled) on public.events to authenticated;

create or replace function private.enforce_half_packages() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
declare ev record;
begin
  if new.package_halves is null or new.package_halves % 2 = 0 then return new; end if;
  select lazada_allowed_halves, lazada_halves_enabled into ev from public.events where id = new.event_id;
  if found and (
       (ev.lazada_allowed_halves is null and ev.lazada_halves_enabled)
       or (ev.lazada_allowed_halves is not null and new.package_halves = any (ev.lazada_allowed_halves))
     ) then
    return new;
  end if;
  raise exception 'invalid_packages' using errcode = 'P0001';
end $$;
revoke all on function private.enforce_half_packages() from public, anon, authenticated;

drop trigger if exists registrations_half_packages on public.registrations;
create trigger registrations_half_packages before insert on public.registrations
  for each row execute function private.enforce_half_packages();
drop trigger if exists event_waitlist_half_packages on public.event_waitlist;
create trigger event_waitlist_half_packages before insert on public.event_waitlist
  for each row execute function private.enforce_half_packages();
