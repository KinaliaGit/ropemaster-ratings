import test from "node:test";
import assert from "node:assert/strict";
import { eventTab } from "../src/lib/event-tabs.ts";

const all = { live: 1, open: 1, past: 1 };

test("KIN-876: al buscar se ven los eventos en vivo, próximos y finalizados juntos", () => {
  assert.equal(eventTab(undefined, "rodeo", all), "todos");
  assert.equal(eventTab("", "rodeo", { live: 0, open: 1, past: 1 }), "todos");
});

test("KIN-876: la pestaña elegida se respeta al buscar", () => {
  for (const tab of ["vivo", "proximos", "finalizados"]) assert.equal(eventTab(tab, "rodeo", all), tab);
});

test("«En vivo» sin eventos en vivo no se queda elegida", () => {
  assert.equal(eventTab("vivo", "rodeo", { live: 0, open: 1, past: 1 }), "todos");
  assert.equal(eventTab("vivo", "", { live: 0, open: 1, past: 1 }), "proximos");
});

test("sin búsqueda se abre como antes", () => {
  assert.equal(eventTab(undefined, "", all), "vivo");
  assert.equal(eventTab(undefined, "", { live: 0, open: 1, past: 1 }), "proximos");
  assert.equal(eventTab(undefined, "", { live: 0, open: 0, past: 1 }), "finalizados");
  assert.equal(eventTab("todos", "", { live: 0, open: 1, past: 0 }), "proximos");
});
