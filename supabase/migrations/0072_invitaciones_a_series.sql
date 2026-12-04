-- Invitaciones a una serie (KIN-886). Cambios aditivos: una tabla nueva, una columna nueva (nullable), un disparador y funciones nuevas.
-- NO cambia `can_view_event`: la regla de acceso sigue leyendo solo las invitaciones por evento (`event_invitations`).
--
-- IDEA: invitar a la serie deja a esa persona invitada en TODOS los eventos privados de la serie (los de ahora y los que se agreguen o se hagan privados después).
--  * `series_invitations` es la lista de invitados de la serie. Cada invitación a la serie se reparte como una invitación por evento privado, marcada con
--    `event_invitations.via_series_id` para saber cuáles vinieron de la serie.
--  * Lo repartido no manda correo por evento ('omitido') ni abre aviso emergente por evento (`seen_at` puesto): la web manda UN correo por serie.
--  * Una invitación que ya existía en el evento (hecha a mano, de quien se inscribió o de quien rechazó) NO se toca: no se marca como de la serie.
--  * Quitar a alguien de la serie borra solo lo repartido (`via_series_id`) y nunca a quien ya está inscrito o en espera en ese evento.
--  * Mismos topes que en un evento: hasta 200 invitados por serie (y por evento) y 50 correos por envío.
--
-- SEGURIDAD: igual que en 0067, nadie escribe en la tabla directamente (solo `select` del organizador de la serie, con RLS). Todo pasa por funciones
-- `security definer` que comprueban que quien llama es el organizador de la serie. Una serie ajena o inexistente contesta siempre `not_found`.
-- Se puede ejecutar más de una vez sin efecto extra.

-- ---- Tabla ----
create table if not exists public.series_invitations (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.event_series(id) on delete cascade,
  email text not null,                                   -- siempre en minúsculas y sin espacios
  mail_status text not null default 'pendiente',         -- 'pendiente' | 'enviado' | 'fallido'
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint series_invitations_email_check check (email = lower(btrim(email)) and char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint series_invitations_mail_status_check check (mail_status in ('pendiente', 'enviado', 'fallido')),
  constraint series_invitations_unique unique (series_id, email)
);

alter table public.series_invitations enable row level security;
revoke all on public.series_invitations from anon, authenticated;
grant select on public.series_invitations to authenticated;
drop policy if exists "invitados de mis series" on public.series_invitations;
create policy "invitados de mis series" on public.series_invitations for select to authenticated
  using (exists (select 1 from public.event_series s where s.id = series_invitations.series_id and s.organizer_id = (select auth.uid())));

-- De qué serie vino una invitación de evento (null = hecha a mano o por inscripción). Si la serie se borra, la invitación queda como suelta.
alter table public.event_invitations add column if not exists via_series_id uuid references public.event_series(id) on delete set null;
create index if not exists event_invitations_via_series_idx on public.event_invitations (via_series_id) where via_series_id is not null;

-- ---- Ayudas privadas ----
-- Reparte la invitación de la serie a un correo en todos sus eventos privados (respeta el tope de 200 por evento y no toca lo que ya existía).
create or replace function private.fan_out_series_invitation(p_series uuid, p_email text, p_by uuid) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_event uuid;
begin
  for v_event in select e.id from public.events e where e.series_id = p_series and e.visibility = 'privado' loop
    if (select count(*) from public.event_invitations i where i.event_id = v_event) < 200 then
      insert into public.event_invitations (event_id, email, invited_by, mail_status, seen_at, via_series_id)
        values (v_event, p_email, p_by, 'omitido', now(), p_series)
        on conflict (event_id, email) do nothing;
    end if;
  end loop;
end $$;
revoke all on function private.fan_out_series_invitation(uuid, text, uuid) from public, anon, authenticated;

-- En cuántos eventos de la serie está inscrita o en espera esa persona.
create or replace function private.series_enrolled_count(p_series uuid, p_email text) returns integer
  language sql stable security definer set search_path = ''
  as $$
    select count(distinct x.event_id)::integer from (
      select r.event_id from public.registrations r join public.events e on e.id = r.event_id and e.series_id = p_series
        join public.ropers p on p.id = r.roper_id join auth.users u on u.id = p.user_id where lower(u.email) = p_email
      union
      select w.event_id from public.event_waitlist w join public.events e on e.id = w.event_id and e.series_id = p_series
        join public.ropers p on p.id = w.roper_id join auth.users u on u.id = p.user_id where lower(u.email) = p_email
    ) x
  $$;
revoke all on function private.series_enrolled_count(uuid, text) from public, anon, authenticated;

-- ---- Un evento que pasa a ser privado dentro de una serie (nuevo, o que cambia de visibilidad o de serie) hereda las invitaciones de la serie ----
create or replace function private.inherit_series_invitations() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
declare inv record;
begin
  if new.series_id is null or new.visibility is distinct from 'privado' then return new; end if;
  if tg_op = 'UPDATE' and old.series_id is not distinct from new.series_id and old.visibility is not distinct from new.visibility then return new; end if;
  for inv in select s.email, s.invited_by from public.series_invitations s where s.series_id = new.series_id order by s.created_at loop
    if (select count(*) from public.event_invitations i where i.event_id = new.id) >= 200 then exit; end if;
    insert into public.event_invitations (event_id, email, invited_by, mail_status, seen_at, via_series_id)
      values (new.id, inv.email, inv.invited_by, 'omitido', now(), new.series_id)
      on conflict (event_id, email) do nothing;
  end loop;
  return new;
end $$;
revoke all on function private.inherit_series_invitations() from public, anon, authenticated;
drop trigger if exists events_inherit_series_invitations on public.events;
create trigger events_inherit_series_invitations after insert or update of visibility, series_id on public.events for each row execute function private.inherit_series_invitations();

-- ---- Organizador: invitar, ver, quitar ----
-- Invitar uno o varios correos a la serie. Devuelve por correo: 'creada', 'ya_invitada', 'invalida' o 'limite'. Errores: not_found, invalid_input.
-- También a quien ya estaba invitado se le vuelve a repartir (rellena los eventos privados que le faltaran).
create or replace function public.invite_to_series(p_series uuid, p_emails text[]) returns table(invited_email text, outcome text)
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); v_email text; v_count integer;
begin
  if v_uid is null or not exists (select 1 from public.event_series s where s.id = p_series and s.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_emails is null or cardinality(p_emails) = 0 or cardinality(p_emails) > 50 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  for v_email in select distinct lower(btrim(x)) from unnest(p_emails) x where btrim(coalesce(x, '')) <> '' order by 1 loop
    invited_email := v_email;
    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then outcome := 'invalida'; return next; continue; end if;
    if exists (select 1 from public.series_invitations i where i.series_id = p_series and i.email = v_email) then
      perform private.fan_out_series_invitation(p_series, v_email, v_uid);
      outcome := 'ya_invitada'; return next; continue;
    end if;
    select count(*) into v_count from public.series_invitations i where i.series_id = p_series;
    if v_count >= 200 then outcome := 'limite'; return next; continue; end if;
    insert into public.series_invitations (series_id, email, invited_by) values (p_series, v_email, v_uid);
    perform private.fan_out_series_invitation(p_series, v_email, v_uid);
    outcome := 'creada'; return next;
  end loop;
end $$;

-- La lista de invitados de la serie con su estado: 'inscrita' (en al menos un evento), 'rechazo' (rechazó algún evento y no está inscrita) o 'sin_responder'.
create or replace function public.list_series_invitations(p_series uuid)
  returns table(email text, state text, mail_status text, created_at timestamptz, enrolled_events integer)
  language plpgsql stable security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.event_series s where s.id = p_series and s.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  return query
    select s.email,
           case when private.series_enrolled_count(s.series_id, s.email) > 0 then 'inscrita'
                when exists (select 1 from public.event_invitations i where i.via_series_id = s.series_id and i.email = s.email and i.status = 'rechazada') then 'rechazo'
                else 'sin_responder' end,
           s.mail_status, s.created_at, private.series_enrolled_count(s.series_id, s.email)
    from public.series_invitations s where s.series_id = p_series order by s.created_at desc, s.email;
end $$;

-- Quitar de la serie: borra la invitación de la serie y solo lo repartido por ella; no toca a quien ya está inscrito o en espera en ese evento.
create or replace function public.remove_series_invitation(p_series uuid, p_email text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_uid is null or not exists (select 1 from public.event_series s where s.id = p_series and s.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  delete from public.event_invitations i
    where i.via_series_id = p_series and i.email = v_email and private.invitee_enrollment(i.event_id, i.email) is null;
  delete from public.series_invitations where series_id = p_series and email = v_email;
end $$;

-- Anota si el correo de la serie salió o falló (lo llama el servidor después de intentar mandarlo).
create or replace function public.set_series_invitation_mail_status(p_series uuid, p_email text, p_sent boolean) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.event_series s where s.id = p_series and s.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.series_invitations set mail_status = case when p_sent then 'enviado' else 'fallido' end
    where series_id = p_series and email = lower(btrim(coalesce(p_email, '')));
end $$;

-- Permisos: solo con sesión.
revoke all on function public.invite_to_series(uuid, text[]), public.list_series_invitations(uuid), public.remove_series_invitation(uuid, text),
  public.set_series_invitation_mail_status(uuid, text, boolean) from public, anon;
grant execute on function public.invite_to_series(uuid, text[]), public.list_series_invitations(uuid), public.remove_series_invitation(uuid, text),
  public.set_series_invitation_mail_status(uuid, text, boolean) to authenticated;
