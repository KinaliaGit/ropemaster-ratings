import { test } from "node:test";
import assert from "node:assert/strict";
import { pageRefreshes } from "../src/lib/auto-refresh.ts";
import { isEventDay } from "../src/lib/event-time.ts";

test("las pantallas con datos se actualizan solas", () => {
  for (const path of ["/es", "/en", "/es/eventos/roping", "/es/eventos/roping/en-vivo", "/es/organizador", "/es/organizador/eventos/roping", "/es/organizador/pagos", "/es/series/copa", "/es/participantes/1", "/es/mi-cuenta", "/en/notificaciones"])
    assert.equal(pageRefreshes(path), true, path);
});

test("formularios, acceso y textos legales no se tocan", () => {
  for (const path of ["/es/entrar", "/es/registro", "/es/recuperar", "/es/recuperar/nueva", "/es/terminos", "/en/privacidad", "/es/eventos/roping/inscribirse", "/es/organizador/eventos/nuevo", "/es/organizador/eventos/roping/editar", "/es/organizador/series/nueva", "/es/organizador/arenas", "/es/organizador/arenas/1"])
    assert.equal(pageRefreshes(path), false, path);
});

test("un evento es de hoy según SU zona horaria; un borrador no cuenta", () => {
  const now = Date.parse("2026-12-08T03:00:00Z"); // en Hermosillo todavía es día 7
  const e = { status: "publicado", date: "2026-12-07", timezone: "America/Hermosillo" };
  assert.equal(isEventDay(e, now), true);
  assert.equal(isEventDay({ ...e, status: "finalizado" }, now), true);
  assert.equal(isEventDay({ ...e, status: "borrador" }, now), false);
  assert.equal(isEventDay({ ...e, date: "2026-12-08" }, now), false);
});
