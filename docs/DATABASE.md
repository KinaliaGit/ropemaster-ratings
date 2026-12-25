# Base de datos

Postgres de Supabase. Esquema en `supabase/migrations/` (`0001` a `0082`; la siguiente es `0083`).

## Tablas y relaciones

| Área | Tabla (apunta a) |
|---|---|
| Lazadores | `ropers` (usuario), `roper_aliases`, `roper_contacts`, `roper_ratings` (`ropers`), `roper_rating_history` (`ropers`, `events`), `claim_disputes` |
| Eventos | `events` (usuario), `event_categories`, `event_photos`, `event_payment_info`, `event_live_snapshots` (`events`), `deleted_events`, `arenas` |
| Series | `event_series` (usuario), `event_series_template` (`event_series`) |
| Inscripciones | `registrations`, `event_waitlist` (`events`, `ropers`, `event_categories`), `registration_removals`, `registration_role_changes` |
| Invitaciones y enlaces | `event_invitations` (`events`), `series_invitations` (`event_series`), `event_connections` (`events`) |
| Resultados y pagos | `event_results` (`events`, `ropers`), `event_results_log`, `result_uploads`, `payment_uploads` |
| App | `api_tokens` (usuario), `api_auth_failures`, `event_app_updates_log`, `series_app_updates_log` |
| Cuentas | `profiles`, `admins`, `admin_audit`, `consents`, `notifications` |

## Reglas de acceso

- Todas las tablas tienen RLS.
- Algunas columnas se ocultan con permisos por columna: no uses `select=*`.
- Muchas reglas viven en funciones `security definer`.
- El cliente con llave de servicio (`src/lib/supabase/admin.ts`) se salta RLS: solo en servidor.
- `npm run test:db` comprueba quién ve y escribe qué.

## Migraciones

- Archivos `NNNN_nombre.sql`. Reserva el número revisando los PR abiertos.
- No edites migraciones aplicadas; corrige con una nueva.
- `supabase/pendientes/` **no** son migraciones: ver su [LEEME](../supabase/pendientes/LEEME.md).
- Cómo y cuándo se aplican a producción: PENDING.
