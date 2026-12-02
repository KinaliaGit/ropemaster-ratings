-- Invitaciones a eventos privados (KIN-753). Cambios aditivos: una tabla nueva, dos disparadores, funciones nuevas y el reemplazo de `public.can_view_event`
-- (mismo nombre y firma: los permisos se conservan).
--
-- DECISIONES (Edgar, 2026-12-01):
--  * Mecanismo: iniciar sesión y que el CORREO de la cuenta esté en la lista de invitados del evento. El enlace es la dirección normal del evento, sin token:
--    si se reenvía, no le sirve a quien no esté invitado.
--  * SIN paso de «aceptar»: estar invitado ya da acceso para ver el evento e inscribirse. La persona puede inscribirse, solo mirar o rechazar.
--  * Rechazar quita el acceso (la fila queda «rechazada»); el organizador puede reenviar y vuelve a «pendiente». «Quitar» borra la fila y quita el acceso.
--  * Para ver un evento PRIVADO hace falta (además del organizador) una invitación vigente a TU correo, con el correo confirmado. Antes también lo veía quien
--    estuviera inscrito o en espera; ahora esas personas reciben su invitación automáticamente al inscribirse (disparador) y se rellenó para los privados que
--    ya existían. Así «tiene que estar tu correo» se cumple en la base y quitar la invitación quita el acceso.
--  * Sin expiración: la invitación vale hasta que el organizador la quite o la persona la rechace. Hasta 200 invitados por evento y 50 correos por envío.
--  * Reenviar: un reenvío por correo cada 24 horas (sin límite si el correo falló).
--  * La visibilidad se puede cambiar DESPUÉS de crear el evento, solo con `set_event_visibility` (no hay permiso de UPDATE sobre la columna).
--
-- SEGURIDAD: nadie escribe en la tabla directamente (solo `select` del organizador, con RLS). Todo pasa por funciones `security definer` que comprueban que quien llama
-- es el organizador del evento (o, en las del invitado, que la invitación es de SU correo confirmado). Un evento ajeno o inexistente contesta siempre `not_found`.
-- Se puede ejecutar más de una vez sin efecto extra.

-- ---- Tabla ----
create table if not exists public.event_invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  email text not null,                                   -- siempre en minúsculas y sin espacios
  status text not null default 'pendiente',              -- 'pendiente' (vigente) | 'rechazada'
  mail_status text not null default 'pendiente',         -- 'pendiente' | 'enviado' | 'fallido' | 'omitido' (no se mandó correo: la persona ya estaba inscrita)
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz not null default now(),
  send_count integer not null default 1,
  seen_at timestamptz,                                   -- ya se le mostró el aviso emergente (queda en la campana hasta que responda)
  declined_at timestamptz,
  constraint event_invitations_email_check check (email = lower(btrim(email)) and char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint event_invitations_status_check check (status in ('pendiente', 'rechazada')),
  constraint event_invitations_mail_status_check check (mail_status in ('pendiente', 'enviado', 'fallido', 'omitido')),
  constraint event_invitations_unique unique (event_id, email)
);
create index if not exists event_invitations_email_idx on public.event_invitations (email);

alter table public.event_invitations enable row level security;
revoke all on public.event_invitations from anon, authenticated;
grant select on public.event_invitations to authenticated;
drop policy if exists "invitaciones de mis eventos" on public.event_invitations;
create policy "invitaciones de mis eventos" on public.event_invitations for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_invitations.event_id and e.organizer_id = (select auth.uid())));

-- ---- Ayudas privadas ----
-- El correo CONFIRMADO de quien llama (en minúsculas); null sin sesión o con el correo sin confirmar.
create or replace function private.current_email() returns text
  language sql stable security definer set search_path = ''
  as $$ select lower(u.email) from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null $$;
revoke all on function private.current_email() from public, anon, authenticated;

-- ¿Ese correo ya está inscrito o en espera en el evento? ('inscrita' | 'en_espera' | null)
create or replace function private.invitee_enrollment(p_event uuid, p_email text) returns text
  language sql stable security definer set search_path = ''
  as $$
    select case
      when exists (select 1 from public.registrations r join public.ropers p on p.id = r.roper_id join auth.users u on u.id = p.user_id
                   where r.event_id = p_event and lower(u.email) = p_email) then 'inscrita'
      when exists (select 1 from public.event_waitlist w join public.ropers p on p.id = w.roper_id join auth.users u on u.id = p.user_id
                   where w.event_id = p_event and lower(u.email) = p_email) then 'en_espera'
    end
  $$;
revoke all on function private.invitee_enrollment(uuid, text) from public, anon, authenticated;

-- ---- La regla de acceso: ahora con invitaciones. Sigue siendo el único lugar ----
create or replace function public.can_view_event(p_organizer uuid, p_status text, p_visibility text, p_event uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select case
      when coalesce(p_organizer = (select auth.uid()), false) then true                    -- su organizador, siempre
      when p_status not in ('publicado', 'finalizado') then false                          -- un borrador solo lo ve su organizador
      when p_visibility = 'publico' then true
      else exists (select 1 from public.event_invitations i                               -- privado: invitación vigente a TU correo confirmado
                   where i.event_id = p_event and i.status = 'pendiente' and i.email = (select private.current_email()))
    end
  $$;

-- ---- Quien se inscribe o entra a la lista de espera de un evento privado queda invitado ----
-- Cubre al organizador que inscribe a mano y a quien se inscribe desde la web. Sin correo de cuenta no hay invitación posible (esa persona tampoco puede entrar).
create or replace function private.ensure_invitation_on_enroll() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
declare v_vis text; v_org uuid; v_email text;
begin
  select e.visibility, e.organizer_id into v_vis, v_org from public.events e where e.id = new.event_id;
  if v_vis is distinct from 'privado' then return new; end if;
  select lower(u.email) into v_email from public.ropers p join auth.users u on u.id = p.user_id where p.id = new.roper_id;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then return new; end if;
  insert into public.event_invitations (event_id, email, invited_by, mail_status, seen_at)
    values (new.event_id, v_email, v_org, 'omitido', now())
    on conflict (event_id, email) do update
      set status = 'pendiente', declined_at = null, seen_at = coalesce(public.event_invitations.seen_at, now());
  return new;
end $$;
revoke all on function private.ensure_invitation_on_enroll() from public, anon, authenticated;
drop trigger if exists registrations_ensure_invitation on public.registrations;
create trigger registrations_ensure_invitation after insert on public.registrations for each row execute function private.ensure_invitation_on_enroll();
drop trigger if exists event_waitlist_ensure_invitation on public.event_waitlist;
create trigger event_waitlist_ensure_invitation after insert on public.event_waitlist for each row execute function private.ensure_invitation_on_enroll();

-- Los eventos privados que ya existían: quien estaba inscrito o en espera recibe su invitación (sin correo) para no perder el acceso.
insert into public.event_invitations (event_id, email, invited_by, mail_status, seen_at)
select distinct e.id, lower(u.email), e.organizer_id, 'omitido', now()
from public.events e
join (select event_id, roper_id from public.registrations union select event_id, roper_id from public.event_waitlist) x on x.event_id = e.id
join public.ropers p on p.id = x.roper_id
join auth.users u on u.id = p.user_id
where e.visibility = 'privado' and u.email is not null and char_length(u.email) <= 254 and lower(u.email) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
on conflict (event_id, email) do nothing;

-- ---- Organizador: invitar, ver, reenviar, quitar ----
-- Invitar uno o varios correos. Devuelve el resultado por correo: 'creada', 'ya_invitada', 'invalida' o 'limite'. Errores: not_found, not_private, invalid_input.
create or replace function public.invite_to_event(p_event uuid, p_emails text[]) returns table(invited_email text, outcome text)
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); ev record; v_email text; v_count integer;
begin
  select e.organizer_id, e.visibility into ev from public.events e where e.id = p_event;
  if v_uid is null or not found or ev.organizer_id <> v_uid then raise exception 'not_found' using errcode = 'P0002'; end if;
  if ev.visibility <> 'privado' then raise exception 'not_private' using errcode = 'P0001'; end if;
  if p_emails is null or cardinality(p_emails) = 0 or cardinality(p_emails) > 50 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  for v_email in select distinct lower(btrim(x)) from unnest(p_emails) x where btrim(coalesce(x, '')) <> '' order by 1 loop
    invited_email := v_email;
    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then outcome := 'invalida'; return next; continue; end if;
    if exists (select 1 from public.event_invitations i where i.event_id = p_event and i.email = v_email) then outcome := 'ya_invitada'; return next; continue; end if;
    select count(*) into v_count from public.event_invitations i where i.event_id = p_event;
    if v_count >= 200 then outcome := 'limite'; return next; continue; end if;
    insert into public.event_invitations (event_id, email, invited_by) values (p_event, v_email, v_uid);
    outcome := 'creada'; return next;
  end loop;
end $$;

-- La lista de invitados con su estado: 'inscrita', 'en_espera', 'rechazo' o 'sin_responder'. `can_resend` dice si «Reenviar» está disponible ahora.
create or replace function public.list_event_invitations(p_event uuid)
  returns table(email text, state text, mail_status text, created_at timestamptz, last_sent_at timestamptz, can_resend boolean)
  language plpgsql stable security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  return query
    select i.email,
           coalesce(private.invitee_enrollment(i.event_id, i.email), case when i.status = 'rechazada' then 'rechazo' else 'sin_responder' end),
           i.mail_status, i.created_at, i.last_sent_at,
           private.invitee_enrollment(i.event_id, i.email) is null and (i.mail_status = 'fallido' or i.last_sent_at <= now() - interval '24 hours')
    from public.event_invitations i where i.event_id = p_event order by i.created_at desc, i.email;
end $$;

-- Reenviar: vuelve a «pendiente» (si había rechazado recupera el acceso) y el aviso vuelve a salir. Un reenvío cada 24 h salvo que el correo haya fallado.
-- Errores: not_found, too_soon, already_enrolled.
create or replace function public.resend_event_invitation(p_event uuid, p_email text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); v_email text := lower(btrim(coalesce(p_email, ''))); inv record;
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into inv from public.event_invitations i where i.event_id = p_event and i.email = v_email;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if private.invitee_enrollment(p_event, v_email) is not null then raise exception 'already_enrolled' using errcode = 'P0001'; end if;
  if inv.mail_status <> 'fallido' and inv.last_sent_at > now() - interval '24 hours' then raise exception 'too_soon' using errcode = 'P0001'; end if;
  update public.event_invitations set status = 'pendiente', declined_at = null, seen_at = null, mail_status = 'pendiente', last_sent_at = now(), send_count = send_count + 1
    where id = inv.id;
end $$;

-- Anota si el correo salió o falló (lo llama el servidor después de intentar mandarlo).
create or replace function public.set_event_invitation_mail_status(p_event uuid, p_email text, p_sent boolean) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.event_invitations set mail_status = case when p_sent then 'enviado' else 'fallido' end
    where event_id = p_event and email = lower(btrim(coalesce(p_email, ''))) and mail_status in ('pendiente', 'fallido', 'enviado');
end $$;

-- Las inscripciones y esperas de esa persona en el evento: la web las usa para retirarlas ANTES de quitar la invitación (si el retiro falla, por ejemplo porque ya
-- tiene resultados, no se queda la persona inscrita y sin acceso). Devuelve ('registration' | 'waitlist', id).
create or replace function public.invitation_enrollments(p_event uuid, p_email text) returns table(kind text, id uuid)
  language plpgsql stable security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  return query
    select 'registration'::text, r.id from public.registrations r join public.ropers p on p.id = r.roper_id join auth.users u on u.id = p.user_id
      where r.event_id = p_event and lower(u.email) = v_email
    union all
    select 'waitlist'::text, w.id from public.event_waitlist w join public.ropers p on p.id = w.roper_id join auth.users u on u.id = p.user_id
      where w.event_id = p_event and lower(u.email) = v_email;
end $$;

-- Quitar: borra la invitación y, con ella, el acceso. Retirar la inscripción de quien ya estaba inscrito lo hace la web con su flujo de salida.
create or replace function public.remove_event_invitation(p_event uuid, p_email text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  delete from public.event_invitations where event_id = p_event and email = lower(btrim(coalesce(p_email, '')));
end $$;

-- Cambiar la visibilidad de un evento ya creado. Devuelve cuántos inscritos o en espera se invitaron (solo al pasar a privado con `p_invite_enrolled`).
-- Errores: not_found, finalized, invalid_input.
create or replace function public.set_event_visibility(p_event uuid, p_visibility text, p_invite_enrolled boolean default false) returns integer
  language plpgsql security definer set search_path = ''
  as $$
declare v_uid uuid := (select auth.uid()); ev record; v_added integer := 0;
begin
  if p_visibility not in ('publico', 'privado') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select e.organizer_id, e.visibility, e.status into ev from public.events e where e.id = p_event;
  if v_uid is null or not found or ev.organizer_id <> v_uid then raise exception 'not_found' using errcode = 'P0002'; end if;
  if ev.status = 'finalizado' then raise exception 'finalized' using errcode = 'P0001'; end if;
  if ev.visibility = p_visibility then return 0; end if;
  update public.events set visibility = p_visibility, updated_at = now() where id = p_event;
  if p_visibility = 'privado' and coalesce(p_invite_enrolled, false) then
    insert into public.event_invitations (event_id, email, invited_by, mail_status, seen_at)
    select p_event, x.email, v_uid, 'omitido', now()
    from (select distinct lower(u.email) as email
          from (select roper_id from public.registrations where event_id = p_event union select roper_id from public.event_waitlist where event_id = p_event) q
          join public.ropers p on p.id = q.roper_id join auth.users u on u.id = p.user_id
          where u.email is not null and char_length(u.email) <= 254 and lower(u.email) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') x
    where (select count(*) from public.event_invitations i where i.event_id = p_event) < 200
    on conflict (event_id, email) do nothing;
    get diagnostics v_added = row_count;
  end if;
  return v_added;
end $$;

-- ---- Invitado: ver mis invitaciones, marcarlas vistas y rechazar ----
-- Las invitaciones pendientes a MI correo confirmado, de eventos privados publicados donde todavía no estoy inscrito. Alimentan el aviso emergente y la campana.
create or replace function public.my_event_invitations()
  returns table(event_id uuid, slug text, name text, event_date date, city text, venue text, organizer_name text, invited_at timestamptz, seen_at timestamptz)
  language sql stable security definer set search_path = ''
  as $$
    select e.id, e.slug, e.name, e.event_date, e.city, e.venue,
           coalesce(e.organizer_name, (select pr.display_name from public.profiles pr where pr.user_id = e.organizer_id)),
           i.last_sent_at, i.seen_at
    from public.event_invitations i join public.events e on e.id = i.event_id
    where (select private.current_email()) is not null and i.email = (select private.current_email())
      and i.status = 'pendiente' and e.visibility = 'privado' and e.status = 'publicado'
      and private.invitee_enrollment(i.event_id, i.email) is null
    order by i.last_sent_at desc
  $$;

create or replace function public.mark_event_invitation_seen(p_event uuid) returns void
  language sql security definer set search_path = ''
  as $$ update public.event_invitations set seen_at = coalesce(seen_at, now())
        where event_id = p_event and email = (select private.current_email()) $$;

-- Rechazar: quita mi acceso. Errores: not_found, already_enrolled.
create or replace function public.decline_event_invitation(p_event uuid) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare v_email text := (select private.current_email());
begin
  if v_email is null or not exists (select 1 from public.event_invitations i where i.event_id = p_event and i.email = v_email and i.status = 'pendiente') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if private.invitee_enrollment(p_event, v_email) is not null then raise exception 'already_enrolled' using errcode = 'P0001'; end if;
  update public.event_invitations set status = 'rechazada', declined_at = now(), seen_at = coalesce(seen_at, now()) where event_id = p_event and email = v_email;
end $$;

-- Permisos: solo con sesión.
revoke all on function public.invite_to_event(uuid, text[]), public.list_event_invitations(uuid), public.resend_event_invitation(uuid, text), public.invitation_enrollments(uuid, text),
  public.set_event_invitation_mail_status(uuid, text, boolean), public.remove_event_invitation(uuid, text), public.set_event_visibility(uuid, text, boolean),
  public.my_event_invitations(), public.mark_event_invitation_seen(uuid), public.decline_event_invitation(uuid) from public, anon;
grant execute on function public.invite_to_event(uuid, text[]), public.list_event_invitations(uuid), public.resend_event_invitation(uuid, text), public.invitation_enrollments(uuid, text),
  public.set_event_invitation_mail_status(uuid, text, boolean), public.remove_event_invitation(uuid, text), public.set_event_visibility(uuid, text, boolean),
  public.my_event_invitations(), public.mark_event_invitation_seen(uuid), public.decline_event_invitation(uuid) to authenticated;
