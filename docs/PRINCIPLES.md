# Principios y convenciones

## Patrones

- Permisos en la base (RLS, funciones), no solo en la pantalla.
- Escrituras en `src/lib/*-actions.ts`; lecturas en `src/lib/data/`.
- Lógica pura en `src/lib/*.ts`, probada en `tests/*.test.mjs` con `node --test`.
- Validaciones de formulario que devuelven **todos** los errores juntos (`event-actions.ts`, `series-actions.ts`).
- Textos en los diccionarios es/en, nunca escritos en el componente.
- Comentarios en español con el porqué y la issue (`KIN-NNN`).
- Commits `tipo(área): descripción (KIN-NNN)`.

## Qué no hacer

- No exponer la llave de servicio al navegador.
- No romper el contrato con la app sin coordinarlo.
- No debilitar pruebas de permisos.
- No usar la raya larga en textos ni documentos (regla de estilo del equipo).

Más reglas (ramas, PR, Human QA): [`AGENTS.md`](../AGENTS.md).
