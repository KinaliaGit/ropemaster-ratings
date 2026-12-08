// Lo que muestra la pantalla en vivo, derivado de la foto que manda la app (ver src/lib/live.ts y docs/SYNC_API.md). Puro, para probarlo con
// `node --test` (tests/live-board.test.mjs). La web NO reordena el promedio: usa el orden de `standings` tal como lo calculó la app.
// La app solo manda nombres, así que un equipo se reconoce por la pareja y un lazador por su nombre.
import type { LiveKind, LiveRun, LiveSnapshot, LiveTeam } from "./live.ts";

type Pair = { header: string; heeler: string };
export const teamKey = (t: Pair) => `${t.header}\n${t.heeler}`;
export const isInTeam = (t: Pair, roper: string) => roper !== "" && (t.header === roper || t.heeler === roper);

/** `draw`: ya hay turnos pero nadie ha lazado. `final`: terminó la última ronda. */
export type LivePhase = "draw" | "live" | "final";

export function phaseOf(s: LiveSnapshot): LivePhase {
  if (!s.current && s.pending.length === 0 && s.round >= s.rounds && s.total > 0 && s.done >= s.total) return "final";
  if (s.round === 1 && s.done === 0 && !s.last && !s.results?.some((r) => r.runs.length > 0) && s.standings.length === 0) return "draw";
  return "live";
}

/** KIN-815/KIN-878: la vista por equipos de un evento TERMINADO. Solo con la foto final de la app; si no, null (se muestra por lazador).
 * La usan la ficha pública y el panel del organizador para que ambos enseñen siempre lo mismo. */
export const finalBoardOf = (eventStatus: string, snapshot: LiveSnapshot | null): LiveSnapshot | null =>
  eventStatus === "finalizado" && snapshot && phaseOf(snapshot) === "final" ? snapshot : null;

/** KIN-889: ¿el panel del organizador lleva la pestaña «Sorteo y en vivo»? Mientras el evento está publicado; con la fecha ya pasada, solo si la app
 * sigue mandando una ronda sin terminar (lo demás ya está en «Resultados»). */
export const showsLiveTab = (eventStatus: string, statusByDate: string, snapshot: LiveSnapshot | null): boolean =>
  eventStatus === "publicado" && (statusByDate === "publicado" || (snapshot !== null && phaseOf(snapshot) !== "final"));

export type TurnState = { state: "done"; run: LiveRun } | { state: "current" } | { state: "pending"; ahead: number };
export type Turn = { n: number; header: string; heeler: string; kind?: LiveKind } & TurnState;

/** Las rondas de las que hay algo que mostrar: las capturadas y la que se está corriendo. */
export const roundsWithTurns = (s: LiveSnapshot) =>
  [...new Set([...(s.results ?? []).map((r) => r.round), s.round])].sort((a, b) => a - b);

/** Los turnos de una ronda en orden de número. En la ronda que se corre incluye a quien está lazando y a los que faltan. */
export function turnsOf(s: LiveSnapshot, round: number): Turn[] {
  const turns: Turn[] = (s.results?.find((r) => r.round === round)?.runs ?? []).map((run) => ({ n: run.n, header: run.header, heeler: run.heeler, ...(run.kind ? { kind: run.kind } : {}), state: "done", run }));
  if (round === s.round) {
    const seen = new Set(turns.map((t) => t.n)); // el número de turno es único en la ronda
    const add = (team: LiveTeam, rest: TurnState) => { if (!seen.has(team.n)) turns.push({ n: team.n, header: team.header, heeler: team.heeler, ...(team.kind ? { kind: team.kind } : {}), ...rest }); };
    if (s.current) add(s.current, { state: "current" });
    s.pending.forEach((team, i) => add(team, { state: "pending", ahead: i + 1 }));
  }
  return turns.sort((a, b) => a.n - b.n);
}

/** Cada nombre que aparece en el evento, por apellido. */
export function ropersOf(s: LiveSnapshot): string[] {
  const names = new Set<string>();
  for (const t of [...roundsWithTurns(s).flatMap((r) => turnsOf(s, r)), ...s.standings]) names.add(t.header).add(t.heeler);
  const last = (name: string) => name.split(" ").at(-1) ?? name;
  return [...names].sort((a, b) => last(a).localeCompare(last(b), "es") || a.localeCompare(b, "es"));
}

/** Los turnos que coinciden con un nombre, o con un número si solo se escriben cifras. */
export function filterTurns<T extends Pair & { n: number }>(turns: T[], query: string, matches: (name: string, query: string) => boolean): T[] {
  const q = query.trim();
  if (!q) return turns;
  const n = /^\d+$/.test(q) ? Number(q) : null;
  return turns.filter((t) => (n === null ? matches(`${t.header} ${t.heeler}`, q) : t.n === n));
}

/**
 * Cuántas reses lleva un equipo con tiempo. 0 (no se muestra) si la foto no trae los tiempos por ronda o si la misma pareja corre más de una
 * vez en una ronda: con solo los nombres no se sabe cuál corrida es de cuál.
 */
export function headCount(s: LiveSnapshot, team: Pair): number {
  const perRound = (s.results ?? []).map((r) => r.runs.filter((run) => teamKey(run) === teamKey(team)));
  if (perRound.some((runs) => runs.length > 1)) return 0;
  return perRound.filter(([run]) => run?.status === "ok").length;
}

/** El tiempo de un equipo en cada ronda que corrió. Vacío si la foto no los trae o la misma pareja corre más de una vez en una ronda. */
export function teamRounds(s: LiveSnapshot, team: Pair): { round: number; run: LiveRun }[] {
  const perRound = (s.results ?? []).map((r) => ({ round: r.round, runs: r.runs.filter((run) => teamKey(run) === teamKey(team)) }));
  if (perRound.some(({ runs }) => runs.length > 1)) return [];
  return perRound.flatMap(({ round, runs: [run] }) => (run ? [{ round, run }] : [])).sort((a, b) => a.round - b.round);
}

/**
 * Lo que un equipo acumula al terminar la ronda `round`. `ms` null: no tiene promedio (le falta una res o tuvo No Time o descalificación).
 * Devuelve null si no hay que mostrarlo: primera ronda (es el mismo tiempo), foto sin los tiempos por ronda, o la misma pareja dos veces.
 */
export function aggregateAt(s: LiveSnapshot, team: Pair, round: number): { ms: number | null } | null {
  if (round < 2) return null;
  let ms: number | null = 0;
  for (let r = 1; r <= round; r++) {
    const captured = s.results?.find((x) => x.round === r);
    if (!captured) return null;
    const runs = captured.runs.filter((run) => teamKey(run) === teamKey(team));
    if (runs.length > 1) return null;
    ms = ms !== null && runs[0]?.status === "ok" && runs[0].timeMs !== null ? ms + runs[0].timeMs : null;
  }
  return { ms };
}

/** Lugar en el promedio (1 = primero); null si no está o no tiene tiempo. */
export function placeOf(s: LiveSnapshot, team: Pair & { n: number }): number | null {
  const same = (x: LiveTeam) => teamKey(x) === teamKey(team);
  const exact = s.standings.findIndex((x) => same(x) && x.n === team.n); // la misma pareja puede estar más de una vez
  const i = exact >= 0 ? exact : s.standings.findIndex(same);
  return i >= 0 && s.standings[i].totalMs !== null ? i + 1 : null;
}

/** El mejor tiempo capturado en la ronda que se corre. */
export function roundBest(s: LiveSnapshot): number | null {
  const times = (s.results?.find((r) => r.round === s.round)?.runs ?? []).flatMap((run) => (run.status === "ok" && run.timeMs !== null ? [run.timeMs] : []));
  return times.length ? Math.min(...times) : null;
}

/**
 * Qué necesita un equipo que falta por lazar para quedar en `place` del promedio, con las posiciones de este momento.
 * - `time`: tiene que hacer MENOS de `ms`. `any`: cualquier tiempo le alcanza. `out`: ya no alcanza.
 * - `none`: no tiene promedio (un No Time o descalificación antes). `first`: nadie ha pasado en la ronda, no hay con quién comparar.
 */
export type Goal = { kind: "time"; ms: number } | { kind: "any" | "out" | "none" | "first" };

export function goalFor(s: LiveSnapshot, team: LiveTeam, place: number): Goal {
  if (s.done === 0) return { kind: "first" };
  const base = s.round === 1 ? 0 : team.totalMs;
  if (base === null) return { kind: "none" };
  const rival = s.standings.filter((x) => x.totalMs !== null)[place - 1]; // quien falta por lazar aún no está en estas posiciones
  if (!rival) return { kind: "any" };
  const ms = rival.totalMs! - base;
  return ms > 0 ? { kind: "time", ms } : { kind: "out" };
}
