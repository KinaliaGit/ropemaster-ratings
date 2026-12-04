// Qué pestaña de «Eventos» se ve (KIN-876). Sin dependencias, para probarlo con `node --test`.
export type EventTab = "todos" | "vivo" | "proximos" | "finalizados";

type Counts = { live: number; open: number; past: number };

/**
 * Al buscar sin haber elegido pestaña se ve «Todos»: un evento en vivo o finalizado no queda escondido detrás de otra pestaña.
 * Una pestaña elegida (?ver=) se respeta. Sin búsqueda: «En vivo» si hay; si no, próximos, salvo que no haya y sí finalizados.
 */
export function eventTab(asked: unknown, query: string, { live, open, past }: Counts): EventTab {
  if (asked === "proximos" || asked === "finalizados" || (asked === "vivo" && live > 0)) return asked;
  if (query) return "todos";
  return live > 0 ? "vivo" : open === 0 && past > 0 ? "finalizados" : "proximos";
}
