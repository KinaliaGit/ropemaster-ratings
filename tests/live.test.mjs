import test from "node:test";
import assert from "node:assert/strict";
import { filterTurns, turnsOf } from "../src/lib/live-board.ts";
import { demoSnapshot } from "../src/lib/live-demo.ts";
import { matchesName } from "../src/lib/search.ts";

test("buscar un nombre muestra todos sus turnos en orden, y cuánto falta para cada uno", () => {
  const t = (n, header, heeler) => ({ n, header, heeler, totalMs: 9000 + n });
  const run = (n, header, heeler) => ({ n, header, heeler, timeMs: 9000 + n, status: "ok" });
  const s = {
    round: 1, current: t(3, "Julián Pérez", "Mario Ruiz"), pending: [t(4, "Luis Soto", "Raúl Díaz"), t(5, "Ana Ruiz", "Sergio Ríos")],
    results: [{ round: 1, runs: [run(1, "Ana Ruiz", "Pablo Paz"), run(2, "Diego Mora", "Fabián Gil")] }],
  };
  const find = (q) => filterTurns(turnsOf(s, 1), q, matchesName).map((m) => [m.n, m.state, m.ahead]);
  assert.deepEqual(find("ruiz"), [[1, "done", undefined], [3, "current", undefined], [5, "pending", 2]]);
  assert.deepEqual(find("diaz"), [[4, "pending", 1]]);
  assert.equal(find("  ").length, 5);
  assert.deepEqual(find("zzzz"), []);
});

test("escribiendo solo un número se busca ese turno, no un nombre", () => {
  const turns = turnsOf(demoSnapshot(24, 0), 2);
  assert.deepEqual(filterTurns(turns, "78", matchesName).map((m) => [m.n, m.state, m.ahead]), [[78, "pending", 53]]);
  assert.deepEqual(filterTurns(turns, "999", matchesName), []);
});

test("el ejemplo avanza de forma coherente, desde antes de empezar hasta terminar la ronda", () => {
  const start = demoSnapshot(0, 0);
  assert.equal(start.standings.length, 0);
  assert.equal(start.current.n, 1);
  const end = demoSnapshot(start.total, 0);
  assert.ok(end.standings.every((x) => x.header !== x.heeler));
  assert.ok(filterTurns(turnsOf(end, 2), end.standings[0].header, matchesName).length >= 2); // en el ejemplo la gente tiene varios turnos
});
