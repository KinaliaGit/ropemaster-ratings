import { test } from "node:test";
import assert from "node:assert/strict";
import { pageRefreshes } from "../src/lib/auto-refresh.ts";

test("las pantallas con datos se actualizan al volver", () => {
  for (const path of ["/es", "/en", "/es/eventos/roping", "/es/eventos/roping/en-vivo", "/es/organizador", "/es/organizador/eventos/roping", "/es/organizador/pagos", "/es/series/copa", "/es/participantes/1", "/es/mi-cuenta", "/en/notificaciones"])
    assert.equal(pageRefreshes(path), true, path);
});

test("formularios, acceso y textos legales no se tocan", () => {
  for (const path of ["/es/entrar", "/es/registro", "/es/recuperar", "/es/recuperar/nueva", "/es/terminos", "/en/privacidad", "/es/eventos/roping/inscribirse", "/es/organizador/eventos/nuevo", "/es/organizador/eventos/roping/editar", "/es/organizador/series/nueva", "/es/organizador/arenas", "/es/organizador/arenas/1"])
    assert.equal(pageRefreshes(path), false, path);
});
