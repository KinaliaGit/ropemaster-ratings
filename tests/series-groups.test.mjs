import test from "node:test";
import assert from "node:assert/strict";
import { groupSeriesEvents } from "../src/lib/series-groups.ts";

const ev = (id) => ({ id });

test("KIN-891: solo públicos, sin sección de privados", () => {
  const g = groupSeriesEvents([ev("a"), ev("b")], []);
  assert.deepEqual(g.main.map((e) => e.id), ["a", "b"]);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 2);
});

test("KIN-891: solo privados visibles ocupan la sección principal", () => {
  const g = groupSeriesEvents([], [ev("p1"), ev("p2")]);
  assert.deepEqual(g.main.map((e) => e.id), ["p1", "p2"]);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 2);
});

test("KIN-891: mezcla, dos secciones", () => {
  const g = groupSeriesEvents([ev("a")], [ev("p1")]);
  assert.deepEqual(g.main.map((e) => e.id), ["a"]);
  assert.deepEqual(g.privates.map((e) => e.id), ["p1"]);
  assert.equal(g.total, 2);
});

test("KIN-891: nada visible, nada que mostrar; un evento repetido cuenta una vez", () => {
  assert.deepEqual(groupSeriesEvents([], []), { main: [], privates: [], total: 0 });
  const g = groupSeriesEvents([ev("a")], [ev("a")]);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 1);
});
