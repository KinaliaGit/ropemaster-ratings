// KIN-747: la actividad del organizador (quién, qué, en qué evento y cuándo). Puro: filtros de la URL, mezcla y fecha, para poder probarlo.
// Los cambios de rol se guardan desde la migración 0068 (no hay historial anterior). De los pagos solo queda el estado actual:
// si se deshace un pago, deja de aparecer.

export const ACTIVITY_TYPES = ["inscripcion", "pago", "rol", "baja"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export type ActivityItem = {
  id: string; type: ActivityType; at: string;
  who: string; roperId: string;
  eventSlug: string; eventName: string; timezone: string;
  /** Quién hizo el cambio (cuenta). Se guarda para cuando haya varios organizadores; hoy no se muestra. */
  by: string | null;
  amountCents: number | null; method: string | null;
  /** Solo en cambios de rol. */
  roles: { from: "header" | "heeler"; to: "header" | "heeler" } | null;
};

export const ACTIVITY_PAGE = 30;
export const ACTIVITY_MAX = 300;

export const parseActivityType = (v: unknown): ActivityType | "" => ACTIVITY_TYPES.find((t) => t === v) ?? "";

/** `?n=` cuántos renglones mostrar: de una tanda al tope. */
export function parseActivityShown(v: unknown): number {
  const n = typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : ACTIVITY_PAGE;
  return Math.min(Math.max(n, ACTIVITY_PAGE), ACTIVITY_MAX);
}

/** Junta las listas (cada una ya recortada a `shown + 1`), de lo más nuevo a lo más viejo, y dice si queda algo por ver. */
export function mergeActivity(lists: ActivityItem[][], shown: number): { items: ActivityItem[]; more: boolean } {
  const all = lists.flat().sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id));
  return { items: all.slice(0, shown), more: all.length > shown };
}

/** «hoy 10:42», «ayer 18:03» o «3 nov, 10:42», con la hora del lugar del evento. */
export function activityWhen(iso: string, timeZone: string, lang: "es" | "en", labels: { today: string; yesterday: string }, now: number = Date.now()): string {
  const locale = lang === "es" ? "es-MX" : "en-US";
  const day = (t: number) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(t);
  const t = Date.parse(iso);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(t);
  if (day(t) === day(now)) return `${labels.today} ${time}`;
  if (day(t) === day(now - 86_400_000)) return `${labels.yesterday} ${time}`;
  return `${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone }).format(t).replace(".", "")}, ${time}`;
}
