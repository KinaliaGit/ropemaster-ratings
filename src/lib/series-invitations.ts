// KIN-886: lista de invitados de una serie para el organizador. Puro: sin red ni base, para poder probarlo.
export type SeriesInviteState = "sin_responder" | "inscrita" | "rechazo";
export type SeriesInviteFilter = "" | SeriesInviteState;
export const SERIES_INVITE_FILTERS: SeriesInviteFilter[] = ["", "sin_responder", "inscrita", "rechazo"];
export const SERIES_INVITES_PAGE_SIZE = 10;
export const parseSeriesInviteFilter = (v: unknown): SeriesInviteFilter => SERIES_INVITE_FILTERS.find((f) => f !== "" && f === v) ?? "";
export const parseSeriesInviteState = (v: unknown): SeriesInviteState => (v === "inscrita" || v === "rechazo" ? v : "sin_responder");

export type SeriesInvitee = { email: string; state: SeriesInviteState; mailFailed: boolean; enrolledEvents: number; createdAt: string };

/** Búsqueda por correo (sin mayúsculas, por inicio de palabra o de la parte antes de la @) y filtro de estado. */
export function filterInvitees<T extends SeriesInvitee>(rows: T[], f: { q: string; state: SeriesInviteFilter }): T[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter((r) => (!f.state || r.state === f.state) && (!q || r.email.startsWith(q) || r.email.split(/[.@_+-]/).some((w) => w.startsWith(q))));
}

export function countInvitees(rows: SeriesInvitee[]): Record<SeriesInviteFilter, number> {
  return {
    "": rows.length,
    sin_responder: rows.filter((r) => r.state === "sin_responder").length,
    inscrita: rows.filter((r) => r.state === "inscrita").length,
    rechazo: rows.filter((r) => r.state === "rechazo").length,
  };
}
