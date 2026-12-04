import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSeries, seriesState } from "../src/lib/series-list.ts";
import { eventPhase, statusByDate } from "../src/lib/event-time.ts";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const TODAY = "2026-12-10";
const isOpen = (e) => eventPhase({ status: statusByDate(e, NOW), enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed }, NOW) === "open";
const ev = (id, date, over = {}) => ({ id, name: `Evento ${id}`, date, timezone: "America/Mexico_City", status: "publicado", enrolled: 0, capacity: 10, registrationOpensAt: null, registrationClosesAt: null, registrationClosed: false, ...over });
const serie = (id, start, end) => ({ id, name: `Serie ${id}`, organizer: "Org", startDate: start, endDate: end });

test("el estado de la serie sale de sus fechas", () => {
  assert.equal(seriesState("2026-12-20", "2027-01-20", TODAY), "upcoming");
  assert.equal(seriesState("2026-12-01", "2026-12-31", TODAY), "ongoing");
  assert.equal(seriesState("2026-12-10", "2026-12-10", TODAY), "ongoing");
  assert.equal(seriesState("2026-10-01", "2026-11-30", TODAY), "finished");
});

test("una serie sin eventos visibles no aparece (igual que su pagina de detalle)", () => {
  const cards = summarizeSeries([{ series: serie("a", "2026-12-01", "2026-12-31"), events: [] }, { series: serie("b", "2026-12-01", "2026-12-31"), events: [ev("e1", "2026-12-20")] }], TODAY, isOpen);
  assert.deepEqual(cards.map((c) => c.slug), ["b"]);
});

test("cuenta eventos, abiertos y el proximo evento", () => {
  const events = [ev("e1", "2026-12-05", { status: "finalizado" }), ev("e2", "2026-12-20"), ev("e3", "2026-12-15", { enrolled: 10 }), ev("e4", "2026-12-28", { registrationClosed: true })];
  const [card] = summarizeSeries([{ series: serie("a", "2026-12-01", "2026-12-31"), events }], TODAY, isOpen);
  assert.equal(card.eventsCount, 4);
  assert.equal(card.openCount, 1, "solo e2 esta abierto: e3 esta lleno, e4 cerrado, e1 finalizado");
  assert.deepEqual(card.next, { id: "e3", name: "Evento e3", date: "2026-12-15" });
});

test("una serie con todos sus eventos pasados no tiene proximo evento", () => {
  const [card] = summarizeSeries([{ series: serie("a", "2026-10-01", "2026-11-30"), events: [ev("e1", "2026-10-05", { status: "finalizado" })] }], TODAY, isOpen);
  assert.equal(card.next, null);
  assert.equal(card.state, "finished");
});

test("orden: en curso, luego proximas (la mas cercana primero) y al final las finalizadas (la mas reciente primero)", () => {
  const one = [ev("e", "2026-12-20")];
  const cards = summarizeSeries([
    { series: serie("vieja", "2026-01-01", "2026-02-01"), events: one },
    { series: serie("lejana", "2027-03-01", "2027-04-01"), events: one },
    { series: serie("reciente", "2026-10-01", "2026-11-01"), events: one },
    { series: serie("curso", "2026-12-01", "2026-12-31"), events: one },
    { series: serie("cercana", "2026-12-20", "2027-01-10"), events: one },
  ], TODAY, isOpen);
  assert.deepEqual(cards.map((c) => c.slug), ["curso", "cercana", "lejana", "reciente", "vieja"]);
});

test("series con muchos eventos no rompen el resumen", () => {
  const many = Array.from({ length: 60 }, (_, i) => ev(`e${i}`, `2026-12-${String(11 + (i % 18)).padStart(2, "0")}`));
  const [card] = summarizeSeries([{ series: serie("a", "2026-12-01", "2026-12-31"), events: many }], TODAY, isOpen);
  assert.equal(card.eventsCount, 60);
  assert.equal(card.next.date, "2026-12-11");
});

import { filterSeries, parseSeriesState } from "../src/lib/series-list.ts";
import { matchesName } from "../src/lib/search.ts";

test("filterSeries: busca por nombre u organizador (sin acentos) y filtra por estado", () => {
  const c = (name, organizer, state) => ({ slug: name, name, organizer, startDate: "", endDate: "", state, eventsCount: 1, openCount: 0, next: null });
  const cards = [c("Circuito Norte", "Ana Pérez", "ongoing"), c("Copa Sur", "Luis Gómez", "finished"), c("Serie Norte 2", "Luis Gómez", "upcoming")];
  assert.equal(filterSeries(cards, { q: "", state: "" }, matchesName).length, 3);
  assert.deepEqual(filterSeries(cards, { q: "norte", state: "" }, matchesName).map((x) => x.name), ["Circuito Norte", "Serie Norte 2"]);
  assert.deepEqual(filterSeries(cards, { q: "perez", state: "" }, matchesName).map((x) => x.name), ["Circuito Norte"]);
  assert.deepEqual(filterSeries(cards, { q: "gomez", state: "finished" }, matchesName).map((x) => x.name), ["Copa Sur"]);
  assert.equal(filterSeries(cards, { q: "zzz", state: "" }, matchesName).length, 0);
});

test("parseSeriesState: solo acepta los tres estados", () => {
  assert.equal(parseSeriesState("ongoing"), "ongoing");
  assert.equal(parseSeriesState("otro"), "");
  assert.equal(parseSeriesState(undefined), "");
});

import { filterSeriesEvents, countSeriesEvents, parseSeriesEventFilter } from "../src/lib/series-events-list.ts";
import { paginate } from "../src/lib/pagination.ts";
import { matchesEvent } from "../src/lib/search.ts";

const evs = [
  { name: "Liga Fecha 1", date: "2026-10-25", city: "Monterrey", venue: "Lienzo", status: "finalizado", visibility: "publico" },
  { name: "Liga Fecha 2", date: "2026-11-08", city: "Monterrey", venue: "Lienzo", status: "publicado", visibility: "privado" },
  { name: "Liga Fecha 3", date: "2026-11-22", city: "Saltillo", venue: "Arena Norte", status: "borrador", visibility: "publico" },
  { name: "Liga Final", date: "2027-02-12", city: "Saltillo", venue: "Arena Norte", status: "borrador", visibility: "privado" },
];

test("filterSeriesEvents: por estado, privados y búsqueda (nombre, ciudad o mes)", () => {
  const names = (f) => filterSeriesEvents(evs, f, matchesEvent).map((e) => e.name);
  assert.equal(names({ q: "", state: "" }).length, 4);
  assert.deepEqual(names({ q: "", state: "borrador" }), ["Liga Fecha 3", "Liga Final"]);
  assert.deepEqual(names({ q: "", state: "privado" }), ["Liga Fecha 2", "Liga Final"]);
  assert.deepEqual(names({ q: "saltillo", state: "" }), ["Liga Fecha 3", "Liga Final"]);
  assert.deepEqual(names({ q: "saltillo", state: "privado" }), ["Liga Final"]);
  assert.deepEqual(names({ q: "zzz", state: "" }), []);
});

test("countSeriesEvents y parseSeriesEventFilter", () => {
  assert.deepEqual(countSeriesEvents(evs), { "": 4, borrador: 2, publicado: 1, finalizado: 1, privado: 2 });
  assert.equal(parseSeriesEventFilter("privado"), "privado");
  assert.equal(parseSeriesEventFilter("otro"), "");
});

test("paginate con tamaño propio: cinco por página, y diez si no se dice", () => {
  const p = paginate(12, 3, 5);
  assert.deepEqual([p.pages, p.start, p.end, p.from, p.to], [3, 10, 12, 11, 12]);
  assert.equal(paginate(12, 9, 5).page, 3);
  assert.equal(paginate(25, 1).pages, 3);
});
