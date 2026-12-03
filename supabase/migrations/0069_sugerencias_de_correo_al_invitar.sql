-- Sugerencias de correo al invitar a un evento privado (KIN-845). Aditiva: una tabla privada y una función nuevas; no cambia datos ni funciones existentes.
--
-- DECISIÓN DE FUENTES (2026-12-02). Las sugerencias salen SOLO de:
--   1. correos de personas inscritas o en espera en eventos del PROPIO organizador, y
--   2. correos que ese organizador ya invitó antes a algún evento privado suyo.
-- No se usa el directorio global, ni inscritos de eventos de otros organizadores, ni cuentas sin relación con él.
--
-- REGLAS: la consulta se resuelve aquí, con el alcance de quien llama (la función comprueba que el evento sea SUYO); mínimo 3 caracteres; coincidencia por prefijo del correo o de
-- cualquier palabra del nombre; máximo 8 resultados; límite de 30 consultas por minuto por organizador (un uso normal, escribiendo, queda muy por debajo). Quien ya está invitado
-- a ESE evento no se sugiere. Una consulta de menos de 3 caracteres no devuelve nada y no cuenta para el límite.
-- Errores: not_found (el evento no es suyo o no hay sesión), rate_limited.
-- Se puede ejecutar más de una vez sin efecto extra.

-- ---- Conteo de consultas por organizador (nadie la lee ni la escribe desde fuera: solo la función de abajo) ----
create table if not exists private.invite_suggest_hits (
  user_id uuid not null,
  hit_at timestamptz not null default now()
);
create index if not exists invite_suggest_hits_user_idx on private.invite_suggest_hits (user_id, hit_at desc);
revoke all on private.invite_suggest_hits from public, anon, authenticated;

-- ---- La función ----
create or replace function public.suggest_invitee_emails(p_event uuid, p_query text)
  returns table(email text, full_name text, source text)
  language plpgsql volatile security definer set search_path = ''
  as $$
declare
  v_uid uuid := (select auth.uid());
  v_q text := lower(btrim(coalesce(p_query, '')));
  v_prefix text;
  v_hits integer;
begin
  if v_uid is null or not exists (select 1 from public.events e where e.id = p_event and e.organizer_id = v_uid) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if char_length(v_q) < 3 or char_length(v_q) > 100 then return; end if;

  delete from private.invite_suggest_hits h where h.user_id = v_uid and h.hit_at < now() - interval '1 hour';
  select count(*) into v_hits from private.invite_suggest_hits h where h.user_id = v_uid and h.hit_at > now() - interval '1 minute';
  if v_hits >= 30 then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  insert into private.invite_suggest_hits (user_id) values (v_uid);

  -- Lo escrito se busca como texto, no como patrón: se escapan \ % _
  v_prefix := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
    with mine as (select e.id from public.events e where e.organizer_id = v_uid),
    cand as (
      select lower(u.email) as em, p.full_name as nm, 'inscrito'::text as src
        from public.registrations r join mine on mine.id = r.event_id
        join public.ropers p on p.id = r.roper_id join auth.users u on u.id = p.user_id
       where u.email is not null
      union all
      select lower(u.email), p.full_name, 'inscrito'::text
        from public.event_waitlist w join mine on mine.id = w.event_id
        join public.ropers p on p.id = w.roper_id join auth.users u on u.id = p.user_id
       where u.email is not null
      union all
      select i.email, null::text, 'invitado'::text
        from public.event_invitations i join mine on mine.id = i.event_id
    )
    select c.em, max(c.nm), case when bool_or(c.src = 'inscrito') then 'inscrito' else 'invitado' end
      from cand c
     where (c.em like v_prefix escape '\' or lower(c.nm) like v_prefix escape '\' or lower(c.nm) like '% ' || v_prefix escape '\')
       and not exists (select 1 from public.event_invitations i where i.event_id = p_event and i.email = c.em)
     group by c.em
     order by (case when bool_or(c.src = 'inscrito') then 0 else 1 end), c.em
     limit 8;
end $$;

-- Permisos: solo con sesión.
revoke all on function public.suggest_invitee_emails(uuid, text) from public, anon;
grant execute on function public.suggest_invitee_emails(uuid, text) to authenticated;
