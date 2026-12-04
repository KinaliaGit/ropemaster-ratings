-- Más configuración en la plantilla de las series (KIN-869). Cambios aditivos: columnas con valor por defecto y un reemplazo de private.add_series_events.
--  * La plantilla guarda ahora también lo que antes se capturaba evento por evento: rondas (`rounds` es el TOTAL e incluye el short-go, igual que events.rounds) y `short_go`,
--    la visibilidad por defecto de los eventos nuevos (`visibility`: 'publico' o 'privado'; una serie PRIVADA es la que tiene 'privado' aquí) y lo avanzado
--    (tipo de sorteo, tiros por paquete y rating máximo por equipo, con las mismas reglas que events).
--  * Las series que ya existían quedan como estaban: rondas sin definir, con short-go, públicas y con sorteo round_robin.
--  * add_series_events copia todo eso a cada evento nuevo. Mismo nombre, firma, errores y permisos que la 0064.
-- Se puede ejecutar más de una vez sin efecto extra.

alter table public.event_series_template add column if not exists rounds integer check (rounds is null or (rounds >= 1 and rounds <= 10));
alter table public.event_series_template add column if not exists short_go boolean not null default true;
alter table public.event_series_template add column if not exists visibility text not null default 'publico';
alter table public.event_series_template drop constraint if exists event_series_template_visibility_check;
alter table public.event_series_template add constraint event_series_template_visibility_check check (visibility in ('publico', 'privado'));
alter table public.event_series_template add column if not exists draw_type text not null default 'round_robin';
alter table public.event_series_template drop constraint if exists event_series_template_draw_type_check;
alter table public.event_series_template add constraint event_series_template_draw_type_check check (draw_type in ('round_robin', 'lazada_sorteada'));
alter table public.event_series_template add column if not exists lazada_shots_per_package integer check (lazada_shots_per_package is null or (lazada_shots_per_package >= 1 and lazada_shots_per_package <= 999));
alter table public.event_series_template add column if not exists max_team_rating numeric(3,1) check (max_team_rating is null or (max_team_rating >= 0 and max_team_rating <= 20));
alter table public.event_series_template drop constraint if exists event_series_template_shots_only_lazada;
alter table public.event_series_template add constraint event_series_template_shots_only_lazada check (lazada_shots_per_package is null or draw_type = 'lazada_sorteada');
grant insert (rounds, short_go, visibility, draw_type, lazada_shots_per_package, max_team_rating) on public.event_series_template to authenticated;
grant update (rounds, short_go, visibility, draw_type, lazada_shots_per_package, max_team_rating) on public.event_series_template to authenticated;

create or replace function private.add_series_events(p_series uuid, p_events jsonb, p_publish boolean) returns uuid[]
  language plpgsql security definer set search_path = ''
  as $$
declare uid uuid := (select auth.uid()); s record; tpl record; item jsonb; ids uuid[] := '{}'; eid uuid; ename text; cat jsonb;
begin
  if uid is null or not (select private.organizer_active()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, organizer_id, organizer_name, timezone into s from public.event_series where id = p_series for update;
  if not found or s.organizer_id <> uid then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 30 then
    raise exception 'invalid_events' using errcode = '22023';
  end if;
  select * into tpl from public.event_series_template where series_id = p_series;
  if not found or coalesce(tpl.city, '') = '' or coalesce(tpl.venue, '') = '' or cardinality(tpl.disciplines) = 0
     or jsonb_array_length(tpl.categories) = 0 then
    raise exception 'template_incomplete' using errcode = 'P0001';
  end if;

  for item in select * from jsonb_array_elements(p_events) loop
    eid := (item ->> 'id')::uuid;
    ename := btrim(coalesce(item ->> 'name', ''));
    if length(ename) < 1 or length(ename) > 120 or coalesce(item ->> 'slug', '') !~ '^[a-z0-9-]{3,60}$' then
      raise exception 'invalid_events' using errcode = '22023';
    end if;
    insert into public.events (id, slug, name, event_date, city, venue, description, disciplines, capacity, capacity_headers, capacity_heelers, status, organizer_id, organizer_name,
                               timezone, registration_opens_at, series_id, rounds, short_go, visibility, draw_type, lazada_shots_per_package, max_team_rating)
      values (eid, item ->> 'slug', ename, (item ->> 'date')::date, tpl.city, tpl.venue, '', tpl.disciplines, tpl.capacity, tpl.capacity_headers, tpl.capacity_heelers,
              case when p_publish then 'publicado' else 'borrador' end, uid, s.organizer_name,
              s.timezone, nullif(item ->> 'opens_at', '')::timestamptz, p_series,
              tpl.rounds, tpl.short_go, tpl.visibility, tpl.draw_type, tpl.lazada_shots_per_package, tpl.max_team_rating);
    for cat in select * from jsonb_array_elements(tpl.categories) loop
      insert into public.event_categories (event_id, name, fee_cents)
        values (eid, btrim(cat ->> 'name'), greatest(0, coalesce((cat ->> 'fee_cents')::integer, 0)));
    end loop;
    if btrim(tpl.payment_info) <> '' then
      insert into public.event_payment_info (event_id, instructions) values (eid, btrim(tpl.payment_info));
    end if;
    ids := ids || eid;
  end loop;
  return ids;
end $$;
