import test from "node:test";
import assert from "node:assert/strict";
import { aggregateAt, finalBoardOf, goalFor, headCount, phaseOf, placeOf, ropersOf, roundBest, roundsWithTurns, showsLiveTab, teamKey, teamRounds, turnsOf } from "../src/lib/live-board.ts";
import { demoSnapshot } from "../src/lib/live-demo.ts";

const team = (n, header, heeler, totalMs = null) => ({ n, header, heeler, totalMs });
const run = (n, header, heeler, timeMs, status = "ok") => ({ n, header, heeler, timeMs, status });
const A = ["Hugo Lara", "Luis Soto"], B = ["Andrés Vega", "Saúl Gil"], C = ["Marco Ríos", "Víctor Paz"], D = ["Julián Cruz", "Saúl Gil"];

// Ronda 2 de 2: pasaron A, B y C; D está lazando.
const live = {
  name: "x", venue: "y", round: 2, rounds: 2, total: 4, done: 3, updatedAt: "2026-11-30T00:00:00Z",
  current: team(4, ...D, 17600), pending: [],
  standings: [team(1, ...A, 24800), team(2, ...B, 25600), team(3, ...C, 27300)],
  results: [
    { round: 1, runs: [run(1, ...A, 17000), run(2, ...B, 16200), run(3, ...C, 18400), run(4, ...D, 17600)] },
    { round: 2, runs: [run(1, ...A, 7800), run(2, ...B, 9400), run(3, ...C, 8900)] },
  ],
};

test("el momento del evento: sorteo listo, en vivo y finalizado", () => {
  const draw = { ...live, round: 1, done: 0, standings: [], results: [], current: team(1, ...A), pending: [team(2, ...B)] };
  assert.equal(phaseOf(draw), "draw");
  assert.equal(phaseOf(live), "live");
  assert.equal(phaseOf({ ...live, done: 4, current: null }), "final");
  assert.equal(phaseOf({ ...live, round: 1, done: 4, current: null }), "live"); // terminó una ronda que no es la última
});

test("los turnos de la ronda juntan a los que ya pasaron, a quien laza y a los que faltan", () => {
  assert.deepEqual(roundsWithTurns(live), [1, 2]);
  assert.deepEqual(turnsOf(live, 2).map((t) => [t.n, t.state]), [[1, "done"], [2, "done"], [3, "done"], [4, "current"]]);
  assert.ok(turnsOf(live, 1).every((t) => t.state === "done"));
  assert.equal(ropersOf(live).filter((n) => n === "Saúl Gil").length, 1);
});

test("reses con tiempo, lugar en el promedio y mejor tiempo de la ronda", () => {
  assert.equal(headCount(live, live.standings[0]), 2);
  assert.equal(headCount({ ...live, results: undefined }, live.standings[0]), 0);
  const twice = { ...live, results: [{ round: 1, runs: [run(1, ...A, 8000), run(5, ...A, 9000)] }] };
  assert.equal(headCount(twice, live.standings[0]), 0); // la misma pareja dos veces en una ronda: no se adivina
  assert.equal(placeOf(live, live.standings[1]), 2);
  assert.equal(placeOf(live, live.current), null);
  assert.equal(roundBest(live), 7800);
  assert.equal(roundBest({ ...live, results: [] }), null);
});

test("el acumulado por ronda solo aparece desde la segunda y se pierde con un No Time", () => {
  assert.equal(aggregateAt(live, live.standings[0], 1), null);
  assert.deepEqual(aggregateAt(live, live.standings[0], 2), { ms: 24800 });
  assert.deepEqual(aggregateAt(live, live.current, 2), { ms: null }); // aún no corre la ronda 2
  const missed = { ...live, results: [{ round: 1, runs: [run(1, ...A, null, "no_time")] }, live.results[1]] };
  assert.deepEqual(aggregateAt(missed, live.standings[0], 2), { ms: null });
  assert.equal(aggregateAt({ ...live, results: undefined }, live.standings[0], 2), null);
});

test("qué necesita un equipo para ir primero o entrar al top 3", () => {
  assert.deepEqual(goalFor(live, live.current, 1), { kind: "time", ms: 7200 });
  assert.deepEqual(goalFor(live, live.current, 3), { kind: "time", ms: 9700 });
  assert.deepEqual(goalFor(live, team(4, ...D, 25000), 1), { kind: "out" });
  assert.deepEqual(goalFor(live, team(4, ...D, null), 1), { kind: "none" }); // No Time antes: sin promedio
  assert.deepEqual(goalFor({ ...live, standings: live.standings.slice(0, 2) }, live.current, 3), { kind: "any" });
  assert.deepEqual(goalFor({ ...live, done: 0 }, live.current, 1), { kind: "first" });
});

test("en la primera ronda nadie trae acumulado: se compara contra el mejor tiempo", () => {
  const first = { ...live, round: 1, rounds: 2, done: 1, standings: [team(1, ...A, 8000)] };
  assert.deepEqual(goalFor(first, team(2, ...B), 1), { kind: "time", ms: 8000 });
});

test("el ejemplo no repite equipos, así que cada quien cuenta solo sus reses", () => {
  const s = demoSnapshot(24, 0);
  assert.equal(new Set(turnsOf(s, 2).map(teamKey)).size, s.total);
  assert.equal(headCount(s, s.standings[0]), 2);
});

test("KIN-849: los tiempos por ronda de un equipo; nada si la pareja corre dos veces en una ronda", () => {
  assert.deepEqual(teamRounds(live, live.standings[0]).map((x) => [x.round, x.run.timeMs]), [[1, 17000], [2, 7800]]);
  assert.deepEqual(teamRounds({ ...live, results: undefined }, live.standings[0]), []);
  const twice = { ...live, results: [{ round: 1, runs: [run(1, ...A, 17000), run(9, ...A, 16000)] }] };
  assert.deepEqual(teamRounds(twice, live.standings[0]), []);
});

test("KIN-878: la vista por equipos solo sale con el evento terminado y la foto final", () => {
  const final = { ...live, done: 4, current: null };
  assert.equal(finalBoardOf("finalizado", final), final);
  assert.equal(finalBoardOf("publicado", final), null);
  assert.equal(finalBoardOf("finalizado", live), null); // la foto se quedó a medias
  assert.equal(finalBoardOf("finalizado", null), null); // evento individual o sin foto
});

test("KIN-889: la pestaña «Sorteo y en vivo» del organizador sale mientras hay algo que seguir", () => {
  const final = { ...live, done: 4, current: null };
  assert.equal(showsLiveTab("publicado", "publicado", null), true); // aún sin sorteo: se ve el estado vacío
  assert.equal(showsLiveTab("publicado", "publicado", live), true);
  assert.equal(showsLiveTab("publicado", "finalizado", live), true); // pasó la medianoche y la app sigue capturando
  assert.equal(showsLiveTab("publicado", "finalizado", final), false);
  assert.equal(showsLiveTab("publicado", "finalizado", null), false);
  assert.equal(showsLiveTab("finalizado", "finalizado", final), false);
  assert.equal(showsLiveTab("borrador", "borrador", null), false);
});

test("KIN-908: los turnos conservan la etiqueta de ayuda o extra sin cambiar el orden ni los números", async () => {
  const { turnsOf } = await import("../src/lib/live-board.ts");
  const snap = { name: "E", venue: "", round: 1, rounds: 1, total: 3, done: 1, updatedAt: "",
    current: { n: 1, header: "A", heeler: "B", totalMs: null },
    pending: [{ n: 2, header: "C", heeler: "D", totalMs: null }, { n: 3, header: "A", heeler: "D", totalMs: null, kind: "help" }],
    standings: [], results: [{ round: 1, runs: [{ n: 4, header: "E", heeler: "F", timeMs: 9000, status: "ok", kind: "extra" }] }] };
  const turns = turnsOf(snap, 1);
  assert.deepEqual(turns.map((t) => [t.n, t.kind ?? null]), [[1, null], [2, null], [3, "help"], [4, "extra"]]);
});
