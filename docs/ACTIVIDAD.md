# Actividad del organizador (retirada de la interfaz, KIN-852)

La web **ya no muestra** la actividad reciente («quién hizo qué»): se retiró la página `/organizador/actividad`, su enlace en el panel y el
resumen del dashboard. La ruta vieja redirige al panel (`redirects()` en `next.config.ts`), así que un enlace guardado no da error.

**Lo que se conserva** (es registro interno para soporte y auditoría; no se borró ninguna tabla ni dato):

- La migración `0068_historial_de_cambios_de_rol.sql` (tabla `registration_role_changes`, su trigger y sus reglas de acceso). Si esa migración aún no se
  aplicó en una base, conviene aplicarla para no perder el historial de cambios de rol desde ahora.
- Las inscripciones, pagos y bajas siguen guardándose con sus fechas en sus propias tablas.

**Cómo volver a mostrarla** (por ejemplo si un evento llega a tener varios organizadores, KIN-734): revertir el commit de KIN-852
(`git log --grep KIN-852`). Trae de vuelta la página, `src/lib/activity.ts`, `src/lib/data/activity.ts`, sus pruebas y los textos ES/EN.
