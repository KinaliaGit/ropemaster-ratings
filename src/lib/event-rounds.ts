// Rondas y short-go del evento (KIN-777, KIN-844). `rounds` es el TOTAL que se corre e INCLUYE el short-go como última ronda: lo guardado y lo que viaja a la app no cambia
// (3 en total con short-go = 2 normales + 1 short-go). Lo que cambia (KIN-844) es lo que se ESCRIBE en el formulario: «Rondas» son las rondas NORMALES y el short-go se SUMA
// (4 rondas + short-go se guarda como rounds = 5). `shortGo` dice si la última ronda es el short-go. Es la misma regla de la app (`event.rounds` + `event.short_go`, `totalRoundsFor`).
// Un evento sin `shortGo` guardado se entiende con short-go, como los eventos de la app. Sin dependencias para probarlo con `node --test` (ver tests/event-rounds.test.mjs).

export const MAX_ROUNDS = 10;
/** Con short-go, al menos una ronda normal más el short-go: así se interpreta un total guardado (un total de 1 no tiene short-go aparte). */
export const MIN_ROUNDS_WITH_SHORT_GO = 2;

/** Lo máximo que se puede escribir en «Rondas»: el límite de 10 es sobre el TOTAL, así que con short-go (que se suma) quedan 9 normales. */
export const maxRegularRounds = (shortGo: boolean): number => (shortGo ? MAX_ROUNDS - 1 : MAX_ROUNDS);

/** El total que se guarda a partir de las rondas normales escritas: con short-go se suma una. */
export const totalRoundsFor = (regular: number, shortGo: boolean): number => regular + (shortGo ? 1 : 0);

export type RoundsResult = { ok: true; rounds: number | null; shortGo: boolean } | { ok: false; error: "invalidRounds" };

/** El short-go viaja como "true" o "false"; ausente o cualquier otra cosa es activo (el valor por defecto de la app). */
export const parseShortGo = (value: unknown): boolean => value !== "false";

/**
 * Rondas NORMALES escritas en el formulario (KIN-844): vacío = sin definir (la app usa su valor por defecto); si no, un entero de 1 a 10 (a 9 con short-go, que se suma).
 * `rounds` devuelve el TOTAL ya con el short-go sumado, que es lo que se guarda y lo que baja la app.
 */
export function parseRounds(roundsRaw: unknown, shortGoRaw: unknown): RoundsResult {
  const shortGo = parseShortGo(shortGoRaw);
  const raw = typeof roundsRaw === "string" ? roundsRaw.trim() : "";
  if (raw === "") return { ok: true, rounds: null, shortGo };
  if (!/^\d+$/.test(raw)) return { ok: false, error: "invalidRounds" };
  const regular = Number(raw);
  if (regular < 1 || regular > maxRegularRounds(shortGo)) return { ok: false, error: "invalidRounds" };
  return { ok: true, rounds: totalRoundsFor(regular, shortGo), shortGo };
}

/** Rondas normales y si hay short-go, a partir del total guardado. `null` si el evento no define rondas. Un evento de una sola ronda no tiene short-go aparte. */
export function splitRounds(rounds: number | null | undefined, shortGo: boolean | null | undefined): { regular: number; shortGo: boolean } | null {
  if (rounds === null || rounds === undefined) return null;
  const hasShortGo = shortGo !== false && rounds >= MIN_ROUNDS_WITH_SHORT_GO;
  return { regular: hasShortGo ? rounds - 1 : rounds, shortGo: hasShortGo };
}

/** Texto corto de las rondas del evento: "2 rondas + short-go" o "3 rondas". */
export function formatRounds(rounds: number | null | undefined, shortGo: boolean | null | undefined, roundsWord: string, shortGoWord: string): string {
  const split = splitRounds(rounds, shortGo);
  if (!split) return "";
  return `${split.regular} ${roundsWord}${split.shortGo ? ` + ${shortGoWord}` : ""}`;
}
