# Problemas conocidos

Registro al 2026-12-25 (`9283ac0`). Nada se corrigió. Como el repositorio es público, lo sensible no se anota aquí.

| # | Problema | Evidencia | Severidad | Sugerencia |
|---|---|---|---|---|
| 1 | Sin entorno de pruebas documentado: desarrollo puede apuntar a producción | [ENVIRONMENTS](ENVIRONMENTS.md) | Media | Proyecto Supabase de pruebas y decirlo aquí |
| 2 | El cobro con Stripe usa la cuenta conectada de prueba y no guarda la del organizador | `src/app/api/checkout/route.ts`, `src/app/api/organizador/stripe/route.ts` (TODO) | Media | Completar antes de encender `STRIPE_ENABLED` |
| 3 | Endurecimiento de Storage pendiente, ya anotado | [DISENO](DISENO.md) | Media | Resolver antes del lanzamiento |
| 4 | No hay `.env.example` | `README.md`, `AGENTS.md` | Media | Agregarlo sin valores |
| 5 | Sin pruebas de extremo a extremo | [CI](CI.md) | Media | Playwright con Supabase de pruebas |
| 6 | Pendientes de lanzamiento | [LANZAMIENTO](LANZAMIENTO.md) | Media | Revisar y actualizar la lista |
| 7 | `DISENO.md` se contradice (celular como llave frente a correo desde la migración `0013`) | [DISENO](DISENO.md) | Baja | Limpiar lo superado |
| 8 | Dependencias: `npm audit` reporta 1 crítica (`cross-spawn`, indirecta) y 7 moderadas | `package-lock.json` | Media | `npm audit fix` y revisar |
| 9 | Versiones atrasadas (`next` 16.4.6 frente a 16.5.3, `stripe`, `@supabase/supabase-js`) | `package.json` | Baja | Actualizar por tandas |
| 10 | Variable sin usar | `src/lib/event-poster.ts` | Baja | Quitarla |
| 11 | Prueba de permisos en un solo archivo de miles de líneas | `supabase/tests/permisos.mjs` | Baja | Dividir por área |
