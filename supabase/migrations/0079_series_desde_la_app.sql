-- Subir y actualizar series desde la app (KIN-924, parte C de KIN-912). Solo cambios aditivos.
--
--  * `app_upload_series` crea una serie SOLA (sin su primer evento) con plantilla vacía y la vincula por `app_series_id` (el uuid de la app).
--    Es idempotente: reenviar el mismo `app_id` devuelve la misma serie sin tocarla. La plantilla es solo de la web: nunca viaja.
--  * `app_update_series` cambia nombre y fechas con el mismo manejo de conflictos que los eventos (KIN-923): cada campo llega con `from` (lo que la
--    app creía que había en la web) y `to`; si la web ya no tiene el `from` (y tampoco el `to`), sin `p_force` no se cambia nada y se devuelve
--    `changed_on_web` con los valores de la web. Las fechas nuevas nunca pueden dejar fuera a un evento de la serie (`events_outside_range`).
--  * Nunca cambia visibilidad, plantilla ni eventos. Cada cambio aplicado queda en `series_app_updates_log`.

create table if not exists public.series_app_updates_log (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.event_series(id) on delete cascade,
  organizer_id uuid not null references auth.users(id) on delete cascade,
  fields text[] not null,
  forced boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists series_app_updates_log_series_idx on public.series_app_updates_log (series_id, created_at desc);
alter table public.series_app_updates_log enable row level security;
revoke all on public.series_app_updates_log from anon, authenticated;
grant select on public.series_app_updates_log to authenticated;
create policy "el organizador ve la bitácora de actualizaciones de sus series" on public.series_app_updates_log
  for select to authenticated using (organizer_id = (select auth.uid()));

create or replace function public.app_upload_series(p_organizer uuid, p_series jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_app uuid := (p_series ->> 'app_id')::uuid;
  v_org_name text; v_series public.event_series;
begin
  if p_organizer is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app_upload_series:' || p_organizer::text || ':' || v_app::text, 0));
  select * into v_series from public.event_series where organizer_id = p_organizer and app_series_id = v_app;
  if found then
    return jsonb_build_object('id', v_series.id, 'slug', v_series.slug, 'created', false);
  end if;
  select display_name into v_org_name from public.profiles where user_id = p_organizer and role = 'organizador';
  insert into public.event_series (id, slug, organizer_id, organizer_name, name, description, start_date, end_date, app_series_id)
    values (gen_random_uuid(), p_series ->> 'slug', p_organizer, v_org_name, btrim(p_series ->> 'name'), '',
            (p_series ->> 'start_date')::date, (p_series ->> 'end_date')::date, v_app)
    returning * into v_series;
  insert into public.event_series_template (series_id, city, venue, capacity, disciplines, categories)
    values (v_series.id, '', '', null, '{}', '[]'::jsonb);
  return jsonb_build_object('id', v_series.id, 'slug', v_series.slug, 'created', true);
end $$;

create or replace function public.app_update_series(p_organizer uuid, p_series uuid, p_changes jsonb, p_force boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.event_series;
  cur jsonb; k text; v_to jsonb; v_from jsonb;
  v_conflicts jsonb := '[]'::jsonb; v_changed text[] := '{}';
  v_start date; v_end date; v_min date; v_max date;
begin
  if p_organizer is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.event_series where id = p_series and organizer_id = p_organizer for update;
  if not found then return jsonb_build_object('outcome', 'not_found'); end if;

  cur := jsonb_build_object('name', s.name, 'start_date', s.start_date::text, 'end_date', s.end_date::text);
  for k in select jsonb_object_keys(p_changes) loop
    v_to := coalesce(p_changes -> k -> 'to', 'null'::jsonb);
    v_from := coalesce(p_changes -> k -> 'from', 'null'::jsonb);
    if (cur -> k) is not distinct from v_to then continue; end if; -- ya está así en la web
    v_changed := v_changed || k;
    if (cur -> k) is distinct from v_from then
      v_conflicts := v_conflicts || jsonb_build_object('field', k, 'current', cur -> k);
    end if;
  end loop;

  if jsonb_array_length(v_conflicts) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('outcome', 'changed_on_web', 'conflicts', v_conflicts);
  end if;
  if cardinality(v_changed) = 0 then return jsonb_build_object('outcome', 'unchanged'); end if;

  v_start := case when p_changes ? 'start_date' then (p_changes -> 'start_date' ->> 'to')::date else s.start_date end;
  v_end := case when p_changes ? 'end_date' then (p_changes -> 'end_date' ->> 'to')::date else s.end_date end;
  if v_end < v_start then raise exception 'invalid_range' using errcode = '22023'; end if;
  select min(event_date), max(event_date) into v_min, v_max from public.events where series_id = p_series;
  if v_min is not null and (v_min < v_start or v_max > v_end) then
    return jsonb_build_object('outcome', 'events_outside_range', 'first_event', v_min, 'last_event', v_max);
  end if;

  update public.event_series e set
    name = case when p_changes ? 'name' then btrim(p_changes -> 'name' ->> 'to') else e.name end,
    start_date = v_start, end_date = v_end, updated_at = now()
  where e.id = p_series;
  insert into public.series_app_updates_log (series_id, organizer_id, fields, forced) values (p_series, p_organizer, v_changed, coalesce(p_force, false));
  return jsonb_build_object('outcome', 'updated', 'fields', to_jsonb(v_changed));
end $$;

revoke all on function public.app_upload_series(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.app_update_series(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.app_upload_series(uuid, jsonb) to service_role;
grant execute on function public.app_update_series(uuid, uuid, jsonb, boolean) to service_role;
