# Instrucciones para Claude

**Ropemaster Ratings**: web con el registro global de lazadores (perfil, rating, historial), eventos, inscripciones y la API
`/api/app/*` que usa la app de escritorio Roping Manager. Next.js 16 (App Router, es/en), React 19, TypeScript, Tailwind 4,
Supabase (Auth, Postgres con RLS, Storage) y Stripe (apagado salvo `STRIPE_ENABLED`).

Lee [`AGENTS.md`](AGENTS.md): protocolo de Linear, ficha del proyecto y comandos. Aplica tal cual.

@AGENTS.md

## Comandos

| Qué | Comando |
|---|---|
| Instalar | `npm ci` |
| Desarrollo (puerto 3000) | `npm run dev` |
| Revisión antes de PR | `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:db` |
| Compilar sin Supabase real | ver [TESTING](docs/TESTING.md) |

## Reglas que siempre aplican

- **Este repositorio es público.** No escribas secretos, datos personales ni detalles explotables en código, docs, commits o PR.
- Antes de escribir código de Next, lee la guía en `node_modules/next/dist/docs/`.
- Rama por issue, PR a `main`; CI en verde. Sin push ni merge sin autorización.
- Permisos o migraciones: número nuevo, no editar aplicadas, actualizar `supabase/tests/permisos.mjs`.
- Cambios en `/api/app/*` se coordinan con la app y actualizan `docs/SYNC_API.md` y `docs/sync-examples/` en el mismo PR.
- Textos en español e inglés (`src/dictionaries`).
- No leas ni imprimas `.env.local`.

## Documentación (qué leer y cuándo)

| Documento | Cuándo |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Primera vez, o al cruzar módulos |
| [DATABASE](docs/DATABASE.md) | Antes de tocar tablas, RLS o migraciones |
| [PRINCIPLES](docs/PRINCIPLES.md) | Antes de escribir código |
| [DESIGN](docs/DESIGN.md), [RESPONSIVO](docs/RESPONSIVO.md), [GUIA_TEXTOS](docs/GUIA_TEXTOS.md) | Antes de tocar pantallas o textos |
| [SECURITY](docs/SECURITY.md) | Sesiones, tokens, permisos |
| [ENVIRONMENTS](docs/ENVIRONMENTS.md) | Antes de ejecutar o desplegar |
| [TESTING](docs/TESTING.md), [CI](docs/CI.md) | Antes de probar |
| [SYNC_API](docs/SYNC_API.md) | Contrato con la app |
| [STATUS](docs/STATUS.md) | Estado. Riesgos, deuda y lanzamiento: `KinaliaGit/kinalia-ops` (privado), carpeta `projects/ropemaster-ratings/` |
| [FLUJOS](docs/FLUJOS.md), [EVENTOS_ESTADOS](docs/EVENTOS_ESTADOS.md), [NOTIFICACIONES](docs/NOTIFICACIONES.md), [DISENO](docs/DISENO.md) | Reglas de negocio |
