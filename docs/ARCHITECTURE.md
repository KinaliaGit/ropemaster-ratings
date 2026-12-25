# Arquitectura

```mermaid
graph LR
  B[Navegador] --> P[src/proxy.ts: idioma y sesión]
  P --> R[src/app/lang: páginas]
  R --> A[Acciones de servidor: src/lib/*-actions.ts]
  R --> D[Consultas: src/lib/data]
  APP[App de escritorio] --> API[src/app/api/app]
  A --> SB[(Supabase: Auth, Postgres RLS, Storage)]
  D --> SB
  API --> SB
  A --> ST[Stripe]
  A --> BR[Brevo]
```

## Módulos

| Ruta | Qué hace |
|---|---|
| `src/proxy.ts` | Elige idioma y renueva la sesión |
| `src/app/[lang]/` | `eventos`, `series`, `participantes`, `organizador`, `mi-cuenta`, `notificaciones`, `entrar`, `registro`, `recuperar`, legales |
| `src/app/api/app/` | API de la app de escritorio |
| `src/app/api/` (resto) | `avisos`, `checkout`, `directorio`, `eventos`, `organizador`, `participantes`, `ranking`, `stripe` |
| `src/app/auth/` | Confirmación de correo |
| `src/lib/*-actions.ts` | Escrituras desde la web |
| `src/lib/app-*.ts` | Lógica de la sincronización con la app |
| `src/lib/supabase/` | Clientes: `server`, `public`, `admin` (llave de servicio), `client`, `proxy` |
| `src/components/` | Componentes |
| `src/dictionaries/`, `src/legal/` | Textos es/en |
| `supabase/migrations/`, `supabase/tests/`, `supabase/pendientes/` | Base, pruebas de permisos, SQL sin aplicar |

## Flujo con la app

La app inicia sesión o usa un enlace de evento, baja sus eventos e inscritos, y sube eventos, series, resultados, foto en vivo y pagos.
Detalle: [SYNC_API](SYNC_API.md) y [`sync-examples/`](sync-examples/). Del lado de la app: repo privado de Rope Master.

## Configuración de Next

`next.config.ts`: `cacheComponents`, imágenes solo desde Supabase Storage, acciones de servidor hasta 2 MB, Turbopack con Tailwind.
