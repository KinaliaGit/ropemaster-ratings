-- Actualizar desde la app un evento ya subido (KIN-923, parte B de KIN-912). Solo cambios aditivos.
--
--  * `app_update_event` recibe SOLO los campos que la app cambió, cada uno con `from` (lo que la app creía que había en la web) y `to` (lo nuevo):
--      { "name": { "from": "A", "to": "B" }, "rounds": { "from": 3, "to": 4 } }
--  * Conflicto por campo: si el valor actual de la web ya no es el `from` de la app (y tampoco es ya el `to`), alguien lo cambió en la web después
--    de la última vez que la app lo supo. Sin `p_force` NO se cambia nada y se devuelve `changed_on_web` con los valores de la web; con `p_force`
--    (el organizador eligió sobrescribir) se aplica. Se compara por campo y no con `updated_at`, que también se mueve con cada inscripción o pago.
--  * Con inscritos (o con resultados, en las rondas) NO se cambian el tipo de sorteo, los tiros por paquete, el costo ni las rondas: `fields_locked`.
--    El costo solo se cambia si el evento tiene UNA categoría (la «General» que crea la subida de la app).
--  * Un evento finalizado o con los resultados cerrados no se toca (`event_finished`). Nunca cambia estado, visibilidad, inscripciones ni pagos.
--  * Cada cambio aplicado queda en `event_app_updates_log`.

create table if not exists public.event_app_updates_log (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  organizer_id uuid not null references auth.users(id) on delete cascade,
  fields text[] not null,
  forced boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists event_app_updates_log_event_idx on public.event_app_updates_log (event_id, created_at desc);
alter table public.event_app_updates_log enable row level security;
revoke all on public.event_app_updates_log from anon, authenticated;
grant select on public.event_app_updates_log to authenticated;
create policy "el organizador ve la bitácora de actualizaciones de sus eventos" on public.event_app_updates_log
  for select to authenticated using (organizer_id = (select auth.uid()));

create or replace function public.app_update_event(p_organizer uuid, p_event uuid, p_changes jsonb, p_force boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  v_regs integer; v_results boolean; v_cats integer; v_cat uuid; v_fee integer;
  cur jsonb; k text; v_to jsonb; v_from jsonb;
  v_conflicts jsonb := '[]'::jsonb; v_locked jsonb := '[]'::jsonb; v_changed text[] := '{}';
  v_draw text;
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
    'shots', ev.lazada_shots_per_package, 'entry_fee_cents', v_fee);

  for k in select jsonb_object_keys(p_changes) loop
    v_to := coalesce(p_changes -> k -> 'to', 'null'::jsonb);
    v_from := coalesce(p_changes -> k -> 'from', 'null'::jsonb);
    if (cur -> k) is not distinct from v_to then continue; end if; -- ya está así en la web: nada que cambiar
    if k in ('draw_type', 'shots', 'entry_fee_cents') and v_regs > 0 then
      v_locked := v_locked || jsonb_build_object('field', k, 'reason', 'has_registrations');
    elsif k = 'rounds' and v_results then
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

  v_draw := case when p_changes ? 'draw_type' then p_changes -> 'draw_type' ->> 'to' else ev.draw_type end;
  update public.events e set
    name = case when p_changes ? 'name' then btrim(p_changes -> 'name' ->> 'to') else e.name end,
    event_date = case when p_changes ? 'date' then (p_changes -> 'date' ->> 'to')::date else e.event_date end,
    venue = case when p_changes ? 'venue' then btrim(coalesce(p_changes -> 'venue' ->> 'to', '')) else e.venue end,
    rounds = case when p_changes ? 'rounds' then nullif(p_changes -> 'rounds' ->> 'to', '')::integer else e.rounds end,
    max_roper_rating = case when p_changes ? 'max_roper_rating' then nullif(p_changes -> 'max_roper_rating' ->> 'to', '')::numeric else e.max_roper_rating end,
    max_team_rating = case when p_changes ? 'max_team_rating' then nullif(p_changes -> 'max_team_rating' ->> 'to', '')::numeric else e.max_team_rating end,
    draw_type = v_draw,
    lazada_shots_per_package = case when v_draw <> 'lazada_sorteada' then null
                                    when p_changes ? 'shots' then nullif(p_changes -> 'shots' ->> 'to', '')::integer
                                    else e.lazada_shots_per_package end
  where e.id = p_event;
  if p_changes ? 'entry_fee_cents' and v_cat is not null then
    update public.event_categories set fee_cents = greatest(0, (p_changes -> 'entry_fee_cents' ->> 'to')::integer) where id = v_cat;
  end if;

  insert into public.event_app_updates_log (event_id, organizer_id, fields, forced) values (p_event, p_organizer, v_changed, coalesce(p_force, false));
  return jsonb_build_object('outcome', 'updated', 'fields', to_jsonb(v_changed));
end $$;

revoke all on function public.app_update_event(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.app_update_event(uuid, uuid, jsonb, boolean) to service_role;
