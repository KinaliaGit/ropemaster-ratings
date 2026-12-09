-- Rol elegido al inscribirse (KIN-887): quien se inscribe elige con qué rol compite en ESTE evento, sea cual sea el rol de su perfil.
--
-- Antes (0034), `private.roles_for_registration` solo dejaba elegir libremente a quien tenía el rol «Ambos» en el perfil: un perfil de cabecero o de
-- pialador que mandaba otro rol recibía `invalid_role`, y un perfil sin rol no podía mandar ninguno. El rol ya vive en cada inscripción
-- (`registrations.role`, 0034) y el perfil no cambia al inscribirse, así que esa restricción ya no hace falta.
--
-- Qué cambia (solo esta función; no toca tablas, datos ni firmas):
--  * Con un rol elegido ('header', 'heeler' o 'both'), se usa ese rol. 'both' son DOS inscripciones (un lugar por lado). Cualquier otro valor sigue siendo `invalid_role`.
--  * Sin rol elegido todo queda igual que antes, para que una web o una app anteriores sigan funcionando:
--      - perfil sin rol: una inscripción sin rol (null);
--      - perfil de un solo rol: ese rol;
--      - perfil «Ambos»: el favorito si quien llama lo permite (p_default_favorite, organizer_enroll y por lado) o `role_required`.
--  * Lo usan `register_for_event`, `join_waitlist`, `organizer_enroll` y sus variantes por lado: todas heredan la regla sin cambiar su cuerpo. El cupo por lado,
--    la categoría, el rating máximo y los duplicados siguen validándose igual, ahora con el rol elegido.
-- Se puede ejecutar más de una vez sin efecto extra.

create or replace function private.roles_for_registration(p_roper uuid, p_role text, p_default_favorite boolean) returns text[]
  language plpgsql stable set search_path = ''
  as $$
declare pr text; fav text;
begin
  if p_role is not null and p_role not in ('header', 'heeler', 'both') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  if p_role = 'both' then return array['header', 'heeler']; end if;
  if p_role is not null then return array[p_role]; end if;

  -- Sin rol elegido: el del perfil, como antes.
  select primary_role, favorite_role into pr, fav from public.ropers where id = p_roper;
  if pr is null then return array[null]::text[]; end if;
  if pr <> 'both' then return array[pr]; end if;
  if p_default_favorite then return array[fav]; end if;
  raise exception 'role_required' using errcode = 'P0001';
end $$;
