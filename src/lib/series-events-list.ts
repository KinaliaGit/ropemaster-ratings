// KIN-869: lista de eventos de una serie para el organizador: filtro por estado, búsqueda y trozo de página. Puro, para poder probarlo.
export const SERIES_EVENTS_PAGE_SIZE = 5;

export type SeriesEventFilter = "" | "borrador" | "publicado" | "finalizado" | "privado";
export const SERIES_EVENT_FILTERS: SeriesEventFilter[] = ["", "borrador", "publicado", "finalizado", "privado"];
export const parseSeriesEventFilter = (v: unknown): SeriesEventFilter => SERIES_EVENT_FILTERS.find((f) => f !== "" && f === v) ?? "";

export type SeriesEventRow = { name: string; date: string; city: string; venue: string; status: string; visibility?: string };

/** `match(texto, búsqueda)` lo pone quien llama (sin acentos y por inicio de palabra vive en `search.ts`). */
export function filterSeriesEvents<T extends SeriesEventRow>(events: T[], f: { q: string; state: SeriesEventFilter }, match: (e: SeriesEventRow, q: string) => boolean): T[] {
  return events.filter((e) => {
    if (f.state === "privado" ? e.visibility !== "privado" : f.state && e.status !== f.state) return false;
    return !f.q || match(e, f.q);
  });
}

/** Cuántos hay de cada estado (para mostrarlo en los filtros). */
export function countSeriesEvents(events: SeriesEventRow[]): Record<SeriesEventFilter, number> {
  return {
    "": events.length,
    borrador: events.filter((e) => e.status === "borrador").length,
    publicado: events.filter((e) => e.status === "publicado").length,
    finalizado: events.filter((e) => e.status === "finalizado").length,
    privado: events.filter((e) => e.visibility === "privado").length,
  };
}
