-- La app sube el evento completo y su roster (KIN-944). Solo cambios aditivos: no toca tablas ni filas existentes; se puede ejecutar más de una vez.
--  * `app_upload_event` guarda además ciudad, cupos (total y por lado), Short Go y las cantidades de paquetes de Lazada. Sin esos campos (app anterior)
--    el evento nace como siempre.
--  * `app_update_event` (KIN-923) acepta esos mismos campos en `changes`.
--  * `app_register_roster`: el organizador inscribe en SU evento a la gente que capturó en la app. La identidad es el correo (o el `global_id` que la app
--    ya conocía). Nunca modifica ni borra una inscripción existente, así que reenviar el mismo roster no duplica nada.
--  * `private.registration_exits` (tabla nueva) y su disparador: anota quién dejó de estar inscrito (también si canceló por su cuenta, que hasta ahora
--    no dejaba rastro) para que el roster de la app no lo vuelva a meter.

create or replace function public.app_upload_event(p_organizer uuid, p_series jsonb, p_event jsonb)
returns table (r_event_id uuid, r_event_slug text, r_event_created boolean, r_series_id uuid, r_series_slug text, r_series_created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_app_event uuid := (p_event ->> 'app_id')::uuid;
  v_app_series uuid;
  v_name text; v_org_name text; v_series_tz text; v_series public.event_series; v_event public.events;
  v_serie_creada boolean := false; v_halves integer[];
begin
  if p_organizer is null then raise exception 'forbidden' using errcode = '42501'; end if;
  -- Dos envíos a la vez del mismo evento (reintento mientras el primero sigue en vuelo) se atienden uno tras otro.
  perform pg_advisory_xact_lock(hashtextextended('app_upload_event:' || p_organizer::text || ':' || v_app_event::text, 0));

  select * into v_event from public.events where organizer_id = p_organizer and app_event_id = v_app_event;
  if found then
    select * into v_series from public.event_series where id = v_event.series_id;
    return query select v_event.id, v_event.slug, false, v_series.id, v_series.slug, false;
    return;
  end if;

  if p_series is not null and jsonb_typeof(p_series) = 'object' then
    v_app_series := (p_series ->> 'app_id')::uuid;
    if nullif(p_series ->> 'id', '') is not null then
      select * into v_series from public.event_series where id = (p_series ->> 'id')::uuid and organizer_id = p_organizer for update;
      if not found then raise exception 'series_not_found' using errcode = 'P0002'; end if;
    else
      select * into v_series from public.event_series where organizer_id = p_organizer and app_series_id = v_app_series for update;
    end if;
    if not found then
      select display_name into v_org_name from public.profiles where user_id = p_organizer and role = 'organizador';
      insert into public.event_series (id, slug, organizer_id, organizer_name, name, description, start_date, end_date, app_series_id)
        values (gen_random_uuid(), p_series ->> 'slug', p_organizer, v_org_name, btrim(p_series ->> 'name'), '',
                (p_series ->> 'start_date')::date, (p_series ->> 'end_date')::date, v_app_series)
        returning * into v_series;
      -- Plantilla vacía: el organizador la completa en la web antes de agregar eventos desde allá.
      insert into public.event_series_template (series_id, city, venue, capacity, disciplines, categories)
        values (v_series.id, '', '', null, '{}', '[]'::jsonb);
      v_serie_creada := true;
    end if;
    v_series_tz := v_series.timezone;
  end if;

  if jsonb_typeof(p_event -> 'lazada_allowed_halves') = 'array' and p_event ->> 'draw_type' = 'lazada_sorteada' then
    v_halves := array(select (value)::integer from jsonb_array_elements_text(p_event -> 'lazada_allowed_halves'));
    if cardinality(v_halves) = 0 then v_halves := null; end if;
  end if;

  select display_name into v_org_name from public.profiles where user_id = p_organizer and role = 'organizador';
  v_name := btrim(p_event ->> 'name');
  insert into public.events (id, slug, name, event_date, city, venue, description, disciplines, capacity, status, organizer_id, organizer_name,
                             draw_type, lazada_shots_per_package, max_roper_rating, max_team_rating, rounds, series_id, app_event_id, timezone,
                             capacity_headers, capacity_heelers, short_go, lazada_allowed_halves, lazada_halves_enabled)
    values (gen_random_uuid(), p_event ->> 'slug', v_name, (p_event ->> 'date')::date, coalesce(btrim(p_event ->> 'city'), ''),
            coalesce(btrim(p_event ->> 'venue'), ''), '',
            array(select jsonb_array_elements_text(p_event -> 'disciplines')), nullif(p_event ->> 'capacity', '')::integer, 'borrador', p_organizer, v_org_name,
            p_event ->> 'draw_type', nullif(p_event ->> 'shots', '')::integer, nullif(p_event ->> 'max_roper_rating', '')::numeric,
            nullif(p_event ->> 'max_team_rating', '')::numeric, nullif(p_event ->> 'rounds', '')::integer, v_series.id, v_app_event,
            coalesce(v_series_tz, 'America/Mexico_City'),
            nullif(p_event ->> 'capacity_headers', '')::integer, nullif(p_event ->> 'capacity_heelers', '')::integer,
            coalesce((p_event ->> 'short_go')::boolean, true), v_halves,
            p_event ->> 'draw_type' = 'lazada_sorteada' and coalesce((p_event ->> 'lazada_halves_enabled')::boolean, false))
    returning * into v_event;
  insert into public.event_categories (event_id, name, fee_cents)
    values (v_event.id, 'General', greatest(0, coalesce((p_event ->> 'entry_fee_cents')::integer, 0)));

  return query select v_event.id, v_event.slug, true, v_series.id, v_series.slug, v_serie_creada;
end $$;
revoke all on function public.app_upload_event(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.app_upload_event(uuid, jsonb, jsonb) to service_role;

create or replace function public.app_update_event(p_organizer uuid, p_event uuid, p_changes jsonb, p_force boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  v_regs integer; v_results boolean; v_cats integer; v_cat uuid; v_fee integer;
  cur jsonb; k text; v_to jsonb; v_from jsonb;
  v_conflicts jsonb := '[]'::jsonb; v_locked jsonb := '[]'::jsonb; v_changed text[] := '{}';
  v_draw text; v_halves integer[];
begin
  if p_organizer is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into ev from public.events where id = p_event and organizer_id = p_organizer for update;
  if not found then return jsonb_build_object('outcome', 'not_found'); end if;
  if ev.status = 'finalizado' or ev.results_closed_at is not null then return jsonb_build_object('outcome', 'event_finished'); end if;

  select count(*)::integer into v_regs from public.registrations where event_id = p_event;
  select exists (select 1 from public.event_results where event_id = p_event) into v_results;
  select count(*)::integer into v_cats from public.event_categories where event_id = p_event;
  if v_cats = 1 then select id, fee_cents into v_cat, v_fee from public.event_categories where event_id = p_event; end if;

  cur := jsonb_build_object('name', ev.name, 'date', ev.event_date::text, 'venue', coalesce(ev.venue, ''), 'rounds', ev.rounds,
    'max_roper_rating', ev.max_roper_rating, 'max_team_rating', ev.max_team_rating, 'draw_type', ev.draw_type,
    'shots', ev.lazada_shots_per_package, 'entry_fee_cents', v_fee, 'city', coalesce(ev.city, ''), 'capacity', ev.capacity,
    'capacity_headers', ev.capacity_headers, 'capacity_heelers', ev.capacity_heelers, 'short_go', ev.short_go,
    'allowed_halves', to_jsonb(ev.lazada_allowed_halves));
  -- Un arreglo SQL nulo se vuelve SQL NULL dentro de jsonb_build_object como JSON null; se compara igual que los demás campos.

  for k in select jsonb_object_keys(p_changes) loop
    v_to := coalesce(p_changes -> k -> 'to', 'null'::jsonb);
    v_from := coalesce(p_changes -> k -> 'from', 'null'::jsonb);
    if (cur -> k) is not distinct from v_to then continue; end if; -- ya está así en la web: nada que cambiar
    if k in ('draw_type', 'shots', 'entry_fee_cents', 'allowed_halves') and v_regs > 0 then
      v_locked := v_locked || jsonb_build_object('field', k, 'reason', 'has_registrations');
    elsif k in ('rounds', 'short_go') and v_results then
      v_locked := v_locked || jsonb_build_object('field', k, 'reason', 'has_results');
    elsif k = 'entry_fee_cents' and v_cats <> 1 then
      v_locked := v_locked || jsonb_build_object('field', k, 'reason', 'several_categories');
    elsif (cur -> k) is distinct from v_from then
      v_conflicts := v_conflicts || jsonb_build_object('field', k, 'current', cur -> k);
    end if;
  end loop;

  if jsonb_array_length(v_locked) > 0 then return jsonb_build_object('outcome', 'fields_locked', 'fields', v_locked); end if;
  if jsonb_array_length(v_conflicts) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('outcome', 'changed_on_web', 'conflicts', v_conflicts);
  end if;

  for k in select jsonb_object_keys(p_changes) loop
    if (cur -> k) is distinct from coalesce(p_changes -> k -> 'to', 'null'::jsonb) then v_changed := v_changed || k; end if;
  end loop;
  if cardinality(v_changed) = 0 then return jsonb_build_object('outcome', 'unchanged'); end if;

  -- La tabla no deja un cupo por lado mayor que el total (0062). Se avisa antes de que la restricción tumbe la petición sin explicación.
  if (case when p_changes ? 'capacity' then nullif(p_changes -> 'capacity' ->> 'to', '')::integer else ev.capacity end) < greatest(
       case when p_changes ? 'capacity_headers' then nullif(p_changes -> 'capacity_headers' ->> 'to', '')::integer else ev.capacity_headers end,
       case when p_changes ? 'capacity_heelers' then nullif(p_changes -> 'capacity_heelers' ->> 'to', '')::integer else ev.capacity_heelers end) then
    return jsonb_build_object('outcome', 'capacity_sides');
  end if;

  v_draw := case when p_changes ? 'draw_type' then p_changes -> 'draw_type' ->> 'to' else ev.draw_type end;
  v_halves := ev.lazada_allowed_halves;
  if p_changes ? 'allowed_halves' then
    v_halves := null;
    if jsonb_typeof(p_changes -> 'allowed_halves' -> 'to') = 'array' then
      v_halves := array(select (value)::integer from jsonb_array_elements_text(p_changes -> 'allowed_halves' -> 'to'));
      if cardinality(v_halves) = 0 then v_halves := null; end if;
    end if;
  end if;
  if v_draw <> 'lazada_sorteada' then v_halves := null; end if;

  update public.events e set
    name = case when p_changes ? 'name' then btrim(p_changes -> 'name' ->> 'to') else e.name end,
    event_date = case when p_changes ? 'date' then (p_changes -> 'date' ->> 'to')::date else e.event_date end,
    venue = case when p_changes ? 'venue' then btrim(coalesce(p_changes -> 'venue' ->> 'to', '')) else e.venue end,
    city = case when p_changes ? 'city' then btrim(coalesce(p_changes -> 'city' ->> 'to', '')) else e.city end,
    rounds = case when p_changes ? 'rounds' then nullif(p_changes -> 'rounds' ->> 'to', '')::integer else e.rounds end,
    max_roper_rating = case when p_changes ? 'max_roper_rating' then nullif(p_changes -> 'max_roper_rating' ->> 'to', '')::numeric else e.max_roper_rating end,
    max_team_rating = case when p_changes ? 'max_team_rating' then nullif(p_changes -> 'max_team_rating' ->> 'to', '')::numeric else e.max_team_rating end,
    capacity = case when p_changes ? 'capacity' then nullif(p_changes -> 'capacity' ->> 'to', '')::integer else e.capacity end,
    capacity_headers = case when p_changes ? 'capacity_headers' then nullif(p_changes -> 'capacity_headers' ->> 'to', '')::integer else e.capacity_headers end,
    capacity_heelers = case when p_changes ? 'capacity_heelers' then nullif(p_changes -> 'capacity_heelers' ->> 'to', '')::integer else e.capacity_heelers end,
    short_go = case when p_changes ? 'short_go' then (p_changes -> 'short_go' ->> 'to')::boolean else e.short_go end,
    draw_type = v_draw,
    lazada_shots_per_package = case when v_draw <> 'lazada_sorteada' then null
                                    when p_changes ? 'shots' then nullif(p_changes -> 'shots' ->> 'to', '')::integer
                                    else e.lazada_shots_per_package end,
    lazada_allowed_halves = v_halves,
    -- Con lista nueva, los medios paquetes se venden si la lista trae alguno; al quitar Lazada Sorteada se apagan (lo exige la tabla).
    lazada_halves_enabled = case when v_draw <> 'lazada_sorteada' then false
                                 when p_changes ? 'allowed_halves' then coalesce((select bool_or(h % 2 = 1) from unnest(v_halves) as h), false)
                                 else e.lazada_halves_enabled end
  where e.id = p_event;
  if p_changes ? 'entry_fee_cents' and v_cat is not null then
    update public.event_categories set fee_cents = greatest(0, (p_changes -> 'entry_fee_cents' ->> 'to')::integer) where id = v_cat;
  end if;

  insert into public.event_app_updates_log (event_id, organizer_id, fields, forced) values (p_event, p_organizer, v_changed, coalesce(p_force, false));
  return jsonb_build_object('outcome', 'updated', 'fields', to_jsonb(v_changed));
end $$;
revoke all on function public.app_update_event(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.app_update_event(uuid, uuid, jsonb, boolean) to service_role;

-- Quién dejó de estar inscrito en un evento. Sin llaves foráneas: se borra en cascada junto con el evento y no debe estorbar.
create table if not exists private.registration_exits (
  event_id uuid not null,
  roper_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (event_id, roper_id)
);
alter table private.registration_exits enable row level security;
revoke all on private.registration_exits from public, anon, authenticated;

create or replace function private.log_registration_exit() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
begin
  insert into private.registration_exits (event_id, roper_id) values (old.event_id, old.roper_id) on conflict do nothing;
  return old;
end $$;
revoke all on function private.log_registration_exit() from public, anon, authenticated;
drop trigger if exists registrations_log_exit on public.registrations;
create trigger registrations_log_exit after delete on public.registrations for each row execute function private.log_registration_exit();

-- Nombre comparable: sin mayúsculas, acentos ni signos, en palabras.
create or replace function private.name_words(p_name text) returns text[]
  language sql immutable set search_path = ''
  as $$
  select coalesce(array_remove(regexp_split_to_array(
    regexp_replace(translate(lower(btrim(coalesce(p_name, ''))), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g'), ' '), ''), '{}')
$$;
revoke all on function private.name_words(text) from public, anon, authenticated;

-- ¿Son el mismo nombre? Iguales, o el corto (de dos palabras o más) va completo dentro del largo («Juan Pérez» y «Juan Pérez García»).
create or replace function private.same_person_name(p_a text, p_b text) returns boolean
  language sql immutable set search_path = ''
  as $$
  select case
    when private.name_words(p_a) = private.name_words(p_b) then cardinality(private.name_words(p_a)) > 0
    when cardinality(private.name_words(p_a)) >= 2 and private.name_words(p_a) <@ private.name_words(p_b) then true
    when cardinality(private.name_words(p_b)) >= 2 and private.name_words(p_b) <@ private.name_words(p_a) then true
    else false end
$$;
revoke all on function private.same_person_name(text, text) from public, anon, authenticated;

create or replace function public.app_register_roster(p_organizer uuid, p_event uuid, p_ropers jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ev public.events; v_cat uuid; v_fee integer; v_cats integer;
  item jsonb; v_results jsonb := '[]'::jsonb;
  v_app_id text; v_name text; v_mail text; v_role text; v_roles text[]; v_add text[]; r text;
  v_header integer; v_heeler integer; v_halves integer; v_roper uuid; v_known boolean; v_current_name text; v_code text; v_web_name text;
begin
  if p_organizer is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into ev from public.events where id = p_event and organizer_id = p_organizer for update;
  if not found then return jsonb_build_object('outcome', 'not_found'); end if;
  if ev.status not in ('borrador', 'publicado') or ev.results_closed_at is not null then return jsonb_build_object('outcome', 'event_finished'); end if;
  select count(*)::integer into v_cats from public.event_categories where event_id = p_event;
  if v_cats <> 1 then return jsonb_build_object('outcome', 'several_categories'); end if;
  select id, fee_cents into v_cat, v_fee from public.event_categories where event_id = p_event;

  for item in select value from jsonb_array_elements(p_ropers) loop
    v_app_id := item ->> 'app_id'; v_code := null; v_web_name := null; v_roper := null;
    v_name := btrim(coalesce(item ->> 'name', ''));
    v_mail := lower(btrim(coalesce(item ->> 'email', '')));
    v_role := item ->> 'role';
    v_header := coalesce((item ->> 'header_halves')::integer, 0);
    v_heeler := coalesce((item ->> 'heeler_halves')::integer, 0);

    -- Cada persona va en su propio bloque: si una no pasa una regla de la base, se deshace lo suyo (también el perfil recién creado) y siguen las demás.
    begin
      v_roles := case v_role when 'header' then array['header'] when 'heeler' then array['heeler'] else array['header', 'heeler'] end;
      if ev.draw_type = 'lazada_sorteada' then
        v_roles := array(select x from unnest(v_roles) as x where case x when 'header' then v_header else v_heeler end > 0);
        if cardinality(v_roles) = 0 then raise exception 'no_packages' using errcode = 'P0001'; end if;
        if v_header > 198 or v_heeler > 198
           or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, v_header)
           or not private.half_package_ok(ev.lazada_shots_per_package, ev.lazada_allowed_halves, v_heeler) then
          raise exception 'invalid_packages' using errcode = 'P0001';
        end if;
      end if;

      -- Quién es: el global_id que la app ya conocía y, si no, el correo. Un perfil fusionado lleva al que quedó.
      if nullif(item ->> 'global_id', '') is not null then
        select coalesce(x.merged_into, x.id) into v_roper from public.ropers x where x.id = (item ->> 'global_id')::uuid;
      end if;
      v_known := v_roper is not null;
      if not v_known then
        if v_mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'email_required' using errcode = 'P0001'; end if;
        select coalesce(x.merged_into, x.id) into v_roper
          from public.roper_contacts c join public.ropers x on x.id = c.roper_id where c.email = v_mail;
        if v_roper is not null then
          select x.full_name into v_current_name from public.ropers x where x.id = v_roper;
          -- El correo es de alguien con otro nombre: no se inscribe a ciegas (una familia puede compartir correo); decide el organizador.
          if not private.same_person_name(v_name, v_current_name) then
            v_web_name := v_current_name;
            raise exception 'name_mismatch' using errcode = 'P0001';
          end if;
        else
          if length(v_name) < 2 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
          insert into public.ropers (full_name) values (v_name) returning id into v_roper;
          insert into public.roper_contacts (roper_id, email) values (v_roper, v_mail);
        end if;
      end if;

      -- Ya inscrito (por lo que sea, en cualquiera de sus roles): no se toca. La web es la fuente de verdad de las inscripciones.
      if exists (select 1 from public.registrations where event_id = p_event and roper_id = v_roper) then
        v_results := v_results || jsonb_build_object('app_id', v_app_id, 'status', 'already', 'global_id', v_roper);
        continue;
      end if;
      -- Si el organizador lo sacó o canceló en la web, reenviar el roster no lo devuelve.
      if exists (select 1 from public.registration_removals where event_id = p_event and roper_id = v_roper)
         or exists (select 1 from private.registration_exits where event_id = p_event and roper_id = v_roper) then
        raise exception 'removed' using errcode = 'P0001';
      end if;
      if not private.has_room(p_event, v_roles) then raise exception 'full' using errcode = 'P0001'; end if;

      foreach r in array v_roles loop
        if ev.draw_type = 'lazada_sorteada' then
          v_halves := case r when 'header' then v_header else v_heeler end;
          insert into public.registrations (event_id, roper_id, category_id, amount_cents, role, packages, package_halves)
            values (p_event, v_roper, v_cat, (v_fee * v_halves + 1) / 2, r, (v_halves + 1) / 2, v_halves);
        else
          insert into public.registrations (event_id, roper_id, category_id, amount_cents, role, packages)
            values (p_event, v_roper, v_cat, v_fee, r, 1);
        end if;
      end loop;
      v_results := v_results || jsonb_build_object('app_id', v_app_id, 'status', 'registered', 'global_id', v_roper);
    exception
      when sqlstate 'P0001' then
        v_code := sqlerrm;
        v_results := v_results || jsonb_strip_nulls(jsonb_build_object('app_id', v_app_id, 'status', 'rejected', 'code', v_code, 'web_name', v_web_name));
      when unique_violation then
        v_results := v_results || jsonb_build_object('app_id', v_app_id, 'status', 'rejected', 'code', 'temporary_error');
    end;
  end loop;
  return jsonb_build_object('outcome', 'ok', 'results', v_results);
end $$;
revoke all on function public.app_register_roster(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.app_register_roster(uuid, uuid, jsonb) to service_role;
