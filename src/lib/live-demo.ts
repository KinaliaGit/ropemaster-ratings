// Datos INVENTADOS para diseñar la pantalla en vivo (KIN-558). Solo se usan en desarrollo (LIVE_DEMO), nunca en producción.
import type { LiveRun, LiveSnapshot, LiveTeam } from "./live.ts";

const FIRST = ["Diego", "Pablo", "Hugo", "Julián", "Luis", "Andrés", "Marco", "Saúl", "Fabián", "Sergio", "Víctor"];
const LAST = ["Mora", "Cano", "Lara", "Pérez", "Soto", "Vega", "Ibarra", "Núñez", "Gil", "Ríos", "Paz", "Ruiz", "Díaz"];
const TOTAL = 90;
const ROPERS = 61;

// 61 lazadores para 90 equipos: cada quien tiene varios turnos, como en una competencia real.
const person = (i: number) => `${FIRST[(i % ROPERS) % FIRST.length]} ${LAST[(i % ROPERS) % LAST.length]}`;
// Con más equipos que lazadores, la pareja cambia para que ningún equipo se repita.
const heelerOf = (n: number) => person(2 * n + 1 + Math.floor(n / ROPERS));
const timeOf = (n: number, round: number) => 5000 + ((n * 7919 * round) % 6000);
// `rounds`: cuántas rondas lleva sumadas el equipo.
const team = (n: number, rounds: number): LiveTeam => ({
  n, header: person(2 * n), heeler: heelerOf(n), totalMs: Array.from({ length: rounds }, (_, i) => timeOf(n, i + 1)).reduce((a, b) => a + b, 0),
});
const run = (n: number, round: number): LiveRun => ({ n, header: person(2 * n), heeler: heelerOf(n), timeMs: timeOf(n, round), status: "ok" });

/** La foto de la ronda 2 cuando ya pasaron `done` equipos. */
export function demoSnapshot(done: number, now: number): LiveSnapshot {
  const passed = Math.min(Math.max(done, 0), TOTAL);
  const numbers = (count: number, from = 1) => Array.from({ length: Math.max(count, 0) }, (_, i) => from + i);
  return {
    name: "Roping de ejemplo", venue: "Las Tunas", round: 2, rounds: 3, total: TOTAL, done: passed,
    current: passed < TOTAL ? team(passed + 1, 1) : null,
    pending: numbers(TOTAL - passed - 1, passed + 2).map((n) => team(n, 1)),
    standings: numbers(passed).map((n) => team(n, 2)).sort((a, b) => a.totalMs! - b.totalMs!),
    last: passed > 0 ? { ...run(passed, 2), round: 2, totalMs: team(passed, 2).totalMs } : null,
    results: [{ round: 1, runs: numbers(TOTAL).map((n) => run(n, 1)) }, ...(passed > 0 ? [{ round: 2, runs: numbers(passed).map((n) => run(n, 2)) }] : [])],
    updatedAt: new Date(now).toISOString(),
  };
}
