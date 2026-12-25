# Seguridad

Este repositorio es público: aquí van reglas, no detalles explotables. No se hizo una auditoría de seguridad.

## Acceso

| Quién | Cómo |
|---|---|
| Visitante | Solo lo público |
| Usuario | Correo y contraseña (Supabase Auth) |
| Organizador | Activo con licencia vigente o verificación |
| Administrador | Tabla `admins` |
| App de escritorio | Token por equipo (se guarda su hash, máximo 3, vence a los 30 días sin uso) o enlace de evento con alcance limitado; límite de intentos fallidos |

## Secretos (solo nombres)

| Variable | Dónde | Tipo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clientes de Supabase | Pública |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/admin.ts` | Secreta, solo servidor |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL` | `src/lib/email.ts` | Secreta / configuración |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_TEST_CONNECTED_ACCOUNT` | Stripe | Secretas |
| `STRIPE_ENABLED`, `PLATFORM_FEE_BPS`, `NEXT_PUBLIC_SITE_URL` | configuración | No secretas |
| `APP_SYNC_TOKEN`, `APP_SYNC_ORGANIZER` | solo desarrollo | Secreta / configuración |

## Datos sensibles

Correos, teléfonos, consentimientos, invitaciones y pagos de lazadores.

## Reglas que siempre se cumplen

1. RLS en toda tabla nueva, con su prueba en `supabase/tests/permisos.mjs`.
2. La llave de servicio nunca llega al navegador.
3. La app solo recibe inscritos de eventos del organizador, nunca el directorio completo.
4. Un evento privado solo lo ven organizador, inscritos, en espera e invitados.
5. Los tokens se guardan con hash, nunca en claro.
