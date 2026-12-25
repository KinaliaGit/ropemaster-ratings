# Pruebas

| Tipo | Dónde | Comando |
|---|---|---|
| Unitarias | `tests/*.test.mjs` | `npm run test:unit` (un archivo: `node --test tests/ranking.test.mjs`) |
| Permisos de la base (PGlite) | `supabase/tests/permisos.mjs` | `npm run test:db` |
| Lint y tipos | | `npm run lint`, `npm run typecheck` |

Compilar sin Supabase real (bash):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=falsa npm run build
```

CI: cada PR y push a `main`. Ver [CI](CI.md).

## Última verificación local (2026-12-25, Node 24; CI usa 22)

Corrida sobre la rama `edgarolg/kin-931-...` (ya integrada por el PR #106).

| Comando | Resultado |
|---|---|
| `npm run lint` | 0 errores, 1 advertencia (`src/lib/event-poster.ts`) |
| `npm run typecheck` | Sin errores |
| `npm run test:unit` | 427 pasan, 0 fallan |
| `npm run test:db` | Todas las comprobaciones pasan |
| `npm run build` | No ejecutado |

## Sin cobertura

- Pruebas de extremo a extremo en navegador: no hay (registro, publicar evento, inscripción, pago).
- Componentes de React: no hay pruebas de render (inferido por las extensiones `.mjs`).
- Stripe real y envío real de correos.
