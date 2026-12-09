// KIN-867: el listado público de series. Puro, para poder probarlo. Solo entran las series con al menos un evento visible
// (igual que la página de detalle, que sin eventos visibles no existe), así que un evento privado o un borrador nunca se cuenta aquí.
export type SeriesEventLike = {
  id: string; name: string; date: string; timezone: string; status: "publicado" | "borrador" | "finalizado"; enrolled: number; capacity: number;
  registrationOpensAt: string | null; registrationClosesAt: string | null; registrationClosed: boolean;
};
export type SeriesLike = { id: string; name: string; organizer: string; startDate: string; endDate: string };
export type SeriesState = "upcoming" | "ongoing" | "finished";
export type SeriesCard = {
  slug: string; name: string; organizer: string; startDate: string; endDate: string; state: SeriesState;
  eventsCount: number; finishedCount: number; openCount: number; next: { id: string; name: string; date: string } | null;
};

/** `today`: AAAA-MM-DD. Antes de empezar = próxima; después de terminar = finalizada; en medio = en curso. */
export const seriesState = (startDate: string, endDate: string, today: string): SeriesState =>
  today < startDate ? "upcoming" : today > endDate ? "finished" : "ongoing";

const RANK: Record<SeriesState, number> = { ongoing: 0, upcoming: 1, finished: 2 };

/** En curso primero, luego las próximas (la más cercana arriba) y al final las finalizadas (la más reciente arriba). */
/** `isOpen`: si el evento tiene las inscripciones abiertas ahora (lo decide quien llama con `eventPhase`, para que este archivo no dependa de nada más). */
export function summarizeSeries(entries: { series: SeriesLike; events: SeriesEventLike[] }[], today: string, isOpen: (e: SeriesEventLike) => boolean): SeriesCard[] {
  return entries
    .filter((x) => x.events.length > 0)
    .map(({ series, events }): SeriesCard => {
      const upcoming = events
        .filter((e) => e.status !== "finalizado" && e.date !== "" && e.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
      const openCount = events.filter(isOpen).length;
      const finishedCount = events.filter((e) => e.status === "finalizado" || (e.date !== "" && e.date < today)).length;
      return {
        slug: series.id, name: series.name, organizer: series.organizer, startDate: series.startDate, endDate: series.endDate,
        state: seriesState(series.startDate, series.endDate, today), eventsCount: events.length, finishedCount, openCount,
        next: upcoming[0] ? { id: upcoming[0].id, name: upcoming[0].name, date: upcoming[0].date } : null,
      };
    })
    .sort((a, b) =>
      RANK[a.state] - RANK[b.state]
      || (a.state === "finished" ? b.endDate.localeCompare(a.endDate) : a.startDate.localeCompare(b.startDate))
      || a.name.localeCompare(b.name));
}

export type SeriesFilter = { q: string; state: SeriesState | "" };
export const SERIES_STATES: SeriesState[] = ["ongoing", "upcoming", "finished"];
/** Estado pedido en la dirección: solo los tres válidos, cualquier otra cosa es «todas». */
export const parseSeriesState = (v: unknown): SeriesState | "" => (SERIES_STATES.find((s) => s === v) ?? "");

/** KIN-867: buscador y filtro de estado. `match(texto, búsqueda)` lo pone quien llama (la búsqueda sin acentos y por inicio de palabra vive en `search.ts`). */
export function filterSeries(cards: SeriesCard[], f: SeriesFilter, match: (text: string, query: string) => boolean): SeriesCard[] {
  return cards.filter((c) => (!f.state || c.state === f.state) && (!f.q || match(`${c.name} ${c.organizer}`, f.q)));
}
