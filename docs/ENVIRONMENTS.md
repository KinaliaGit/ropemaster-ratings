# Entornos

| | Local | Pruebas / CI | Producción |
|---|---|---|---|
| Base | La que diga `.env.local` | PGlite en memoria; build con valores falsos | Proyecto Supabase de producción |
| Claves | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Falsas, sin secretos | Variables en Vercel (ver [LANZAMIENTO](LANZAMIENTO.md)) |
| URL | `http://localhost:3000` | No aplica | `NEXT_PUBLIC_SITE_URL` |
| Despliegue | `npm run dev` | GitHub Actions | Vercel |

> **Aviso:** `npm run dev` usa el Supabase que esté en `.env.local`. Si ese archivo apunta a producción, desarrollo escribe en datos
> reales y puede enviar correos reales. Todavía no hay un proyecto separado de pruebas.

## Plan acordado (pendiente de definir)

- Igual que en la app: primero un entorno de pruebas (staging) y después producción, sobre todo cuando haya usuarios reales.
- Separar la base de datos de cada entorno: cómo hacerlo está por definir.

- `npm run test:unit` y `npm run test:db` no tocan servicios reales.
- El README pedía `cp .env.example .env.local`, pero ese archivo no existe: crea `.env.local` a mano con los nombres de [SECURITY](SECURITY.md).
- `next.config.ts` permite abrir el servidor de desarrollo desde la red local (para probar en celular).
- Vista previa por PR y cómo se aplican las migraciones: PENDING.
