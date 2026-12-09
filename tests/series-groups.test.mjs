import test from "node:test";
import assert from "node:assert/strict";
import { groupSeriesEvents } from "../src/lib/series-groups.ts";
import { statusByDate } from "../src/lib/event-time.ts";

const NOW_MS = Date.parse("2027-03-10T18:00:00Z");
const NOW = (e) => statusByDate(e, NOW_MS) === "finalizado";
const ev = (id, date = "2027-04-01", status = "publicado") => ({ id, name: id, date, status, timezone: "America/Mexico_City" });

test("KIN-891: solo públicos, sin sección de privados", () => {
  const g = groupSeriesEvents([ev("a"), ev("b")], [], NOW);
  assert.deepEqual(g.main.map((e) => e.id), ["a", "b"]);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 2);
});

test("KIN-891: solo privados visibles ocupan la sección principal", () => {
  const g = groupSeriesEvents([], [ev("p1"), ev("p2")], NOW);
  assert.deepEqual(g.main.map((e) => e.id), ["p1", "p2"]);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 2);
});

test("KIN-891: mezcla, dos secciones", () => {
  const g = groupSeriesEvents([ev("a")], [ev("p1")], NOW);
  assert.deepEqual(g.main.map((e) => e.id), ["a"]);
  assert.deepEqual(g.privates.map((e) => e.id), ["p1"]);
  assert.equal(g.total, 2);
});

test("KIN-891: nada visible, nada que mostrar; un evento repetido cuenta una vez", () => {
  assert.deepEqual(groupSeriesEvents([], [], NOW), { main: [], privates: [], total: 0 });
  const g = groupSeriesEvents([ev("a")], [ev("a")], NOW);
  assert.equal(g.privates.length, 0);
  assert.equal(g.total, 1);
});

test("KIN-891: primero lo que falta (el más cercano) y después lo que ya terminó (el más reciente)", () => {
  const list = [
    ev("pasado-viejo", "2027-01-10"),
    ev("futuro-lejano", "2027-08-01"),
    ev("pasado-reciente", "2027-03-01"),
    ev("futuro-cercano", "2027-03-20"),
    ev("cerrado-a-mano", "2027-06-01", "finalizado"),
    ev("sin-fecha", ""),
  ];
  const g = groupSeriesEvents(list, [], NOW);
  assert.deepEqual(g.main.map((e) => e.id), ["futuro-cercano", "futuro-lejano", "sin-fecha", "cerrado-a-mano", "pasado-reciente", "pasado-viejo"]);
});

test("KIN-891: los privados siguen la misma regla de orden", () => {
  const g = groupSeriesEvents([ev("a", "2027-05-01")], [ev("p-pasado", "2027-02-01"), ev("p-futuro", "2027-04-01")], NOW);
  assert.deepEqual(g.privates.map((e) => e.id), ["p-futuro", "p-pasado"]);
});
