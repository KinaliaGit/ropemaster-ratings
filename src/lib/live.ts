// KIN-558 y KIN-787: los datos de la pantalla de un evento en vivo, tal como los manda la app. Lo que se deriva de ellos está en live-board.ts.
/** Un equipo en la ronda: `n` es su número de turno; `totalMs`, su tiempo acumulado (null si aún no tiene). */
/** KIN-908: `kind` etiqueta una ayuda o una corrida extra; NO dice si cuenta o no (eso lo decide `standings`, que la web no recalcula). Ausente = regular. */
export type LiveKind = "extra" | "help";
export type LiveTeam = { n: number; header: string; heeler: string; totalMs: number | null; kind?: LiveKind };

/** Un tiempo ya capturado. `timeMs` es el de ESA corrida (no el acumulado); sin tiempo (null) si fue No Time o descalificación (`status`). */
/** `penaltyMs` (KIN-815): el castigo que `timeMs` ya lleva dentro; ausente = sin castigo (o una app anterior que no lo manda). */
export type LiveRun = { n: number; header: string; heeler: string; timeMs: number | null; status: "ok" | "no_time" | "dq"; penaltyMs?: number; kind?: LiveKind };
/** La corrida capturada más recientemente: la ronda en que fue y lo que lleva acumulado el equipo. */
export type LiveLast = LiveRun & { round: number; totalMs: number | null };
/** Lo capturado en una ronda, en orden de turno. */
export type LiveRound = { round: number; shortGo?: boolean; runs: LiveRun[] };

export type LiveSnapshot = {
  name: string;
  venue: string;
  round: number;
  rounds: number;
  /** `true` cuando la ronda que se corre es el short-go (la última, con short-go). Ausente = una ronda normal (app anterior). */
  shortGo?: boolean;
  /** Equipos de la ronda y cuántos ya pasaron. */
  total: number;
  done: number;
  /** Quien está lazando; null antes de empezar y al terminar la ronda. */
  current: LiveTeam | null;
  /** TODOS los que faltan, en orden de turno: cada quien necesita ver sus turnos, aunque estén lejos. */
  pending: LiveTeam[];
  /** Los que ya pasaron, de la mejor posición a la peor (sin tiempo, al final), como las calcula quien manda los datos: la web no las reordena. */
  standings: LiveTeam[];
  /** El último tiempo capturado (ausente en una app anterior o si aún no hay ninguno). */
  last?: LiveLast | null;
  /** Los tiempos de cada ronda por equipo, de la primera a la última (ausente en una app anterior). */
  results?: LiveRound[];
  updatedAt: string;
};
