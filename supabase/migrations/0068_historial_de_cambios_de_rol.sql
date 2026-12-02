-- Historial de cambios de rol de una inscripción (KIN-747), para la «Actividad» del organizador. Aditiva: una tabla y un disparador nuevos; no cambia datos ni funciones.
--  * Se anota con un disparador, así queda registrado venga de donde venga el cambio (web, app o la base). Solo cuando se pasa de un rol a otro (no al ponerlo por primera vez).
--  * No hay historial hacia atrás: empieza a contar desde que se aplica.
--  * Nadie escribe en la tabla directamente; solo la lee el organizador del evento (RLS).
--  * La fila se conserva aunque la inscripción se retire (por eso `registration_id` no tiene llave foránea).
-- Se puede ejecutar más de una vez sin efecto extra.

create table if not exists public.registration_role_changes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  registration_id uuid not null,
  roper_id uuid not null references public.ropers(id) on delete cascade,
  from_role text not null,
  to_role text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists registration_role_changes_event_idx on public.registration_role_changes (event_id, changed_at desc);

alter table public.registration_role_changes enable row level security;
revoke all on public.registration_role_changes from anon, authenticated;
grant select on public.registration_role_changes to authenticated;
drop policy if exists "cambios de rol de mis eventos" on public.registration_role_changes;
create policy "cambios de rol de mis eventos" on public.registration_role_changes for select to authenticated
  using (exists (select 1 from public.events e where e.id = registration_role_changes.event_id and e.organizer_id = (select auth.uid())));

create or replace function private.log_role_change() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
begin
  insert into public.registration_role_changes (event_id, registration_id, roper_id, from_role, to_role, changed_by)
  values (new.event_id, new.id, new.roper_id, old.role, new.role, (select auth.uid()));
  return null;
end $$;
revoke all on function private.log_role_change() from public, anon, authenticated;

drop trigger if exists registrations_log_role_change on public.registrations;
create trigger registrations_log_role_change after update of role on public.registrations
  for each row when (old.role is not null and new.role is not null and old.role is distinct from new.role)
  execute function private.log_role_change();
