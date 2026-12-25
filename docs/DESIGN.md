# Diseño visual

Tailwind 4. Los tokens viven en `src/app/globals.css` (`:root` y `@theme inline`). Solo tema claro (inferido).

## Color

| Token | Valor | Uso |
|---|---|---|
| `--ink` | `#141311` | Texto y acción primaria |
| `--paper` / `--sand` | `#fbfaf7` / `#f2f0ea` | Fondo y superficies suaves |
| `--line` | `#e9e6df` | Bordes |
| `--muted` | `#706c63` | Texto secundario |
| `--orange` / `--orange-hot` / `--orange-soft` | `#c2410c` / `#9a3412` / `#fff1e5` | Marca, hover, fondo |
| `--ok`, `--warn`, `--danger` | `#15803d`, `#92400e`, `#b91c1c` | Estados |

## Tipografía y forma

- Inter para todo (`--font-display`, `--font-sans`, `--font-mono`). Cifras tabulares en `.font-mono`.
- Títulos: peso 600, interletrado -0.03em.
- Botones en píldora: `btn` (44 px) y `btn-sm` (36 px), con `btn-primary`, `btn-brand`, `btn-secondary`, `btn-outline`, `btn-danger`.
- Tarjetas `.card`: blancas, borde fino, radio 20 px, sin sombra. Avisos `notice-{ok,error,warn,info}`.

## Componentes y guías

- `src/components/`; estilos compartidos en `dialog-styles.ts`, `menu-styles.ts`, `form-controls.tsx`.
- Anchos y toque: [RESPONSIVO](RESPONSIVO.md). Textos: [GUIA_TEXTOS](GUIA_TEXTOS.md) (propuesta por aprobar).

## Inconsistencias

- El naranja de la web (`#c2410c`, texto blanco) difiere del de la app de escritorio (`#F4781A`, texto oscuro). Cuál manda: PENDING.

## Paleta oficial

La que se ve hoy en la web. Unificarla en tokens, junto con la app, es KIN-956.
