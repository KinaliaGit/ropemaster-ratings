import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createServerSupabase } from "@/lib/supabase/server";
import { EVENT_RESULTS_PAGE_SIZE, isUuid, toEventResultsPage, type EventResultsPage } from "@/lib/event-results";
import { toRounds, type Round } from "@/lib/results-history";
import { matchesName } from "@/lib/search";

// Lecturas de los resultados de un evento (KIN-608). Los resultados solo se ven si el evento es visible (migración 0029 y 0071), así que los de
// un borrador no salen aunque se pidan por su id.
// KIN-859: hay DOS caminos con la MISMA lógica (`read*`), y lo único que cambia es quién pregunta:
//   - PÚBLICO (`getEventResults`...): llave anónima y caché compartida. Solo ve lo público.
//   - DEL ESPECTADOR (`...ForViewer`): con la sesión de quien visita y SIN caché. La base decide con `can_view_event`, así que un evento
//     privado lo leen únicamente su organizador, sus inscritos, quienes esperan y los invitados. NUNCA se mete un evento privado en la caché compartida.

type Db = Pick<Awaited<ReturnType<typeof createServerSupabase>>, "rpc" | "from">;

async function readEventResults(db: Db, eventUuid: string, discipline: string, after: number | null): Promise<EventResultsPage> {
  if (!isUuid(eventUuid)) return { rows: [], next: null, total: 0 };
  const { data, error } = await db.rpc("public_event_results", {
    p_event: eventUuid, p_discipline: discipline, p_after: after, p_limit: EVENT_RESULTS_PAGE_SIZE + 1,
  });
  if (error) throw new Error(`No se pudieron leer los resultados: ${error.message}`);
  return toEventResultsPage((data ?? []) as Parameters<typeof toEventResultsPage>[0], EVENT_RESULTS_PAGE_SIZE);
}

async function readRoundsOfResults(db: Db, eventUuid: string, resultIds: string[]): Promise<Record<string, Round[]>> {
  const ids = resultIds.filter(isUuid);
  if (!isUuid(eventUuid) || ids.length === 0) return {};
  const out: Record<string, Round[]> = {};
  for (let i = 0; i < ids.length; i += 100) { // por tandas, para que la dirección de la consulta no crezca sin límite
    const { data, error } = await db.from("event_results").select("id,rounds").eq("event_id", eventUuid).in("id", ids.slice(i, i + 100));
    if (error) throw new Error(`No se pudieron leer las rondas: ${error.message}`);
    for (const row of data ?? []) out[row.id as string] = toRounds(row.rounds);
  }
  return out;
}

async function readEventResultRounds(db: Db, eventUuid: string, resultId: string): Promise<Round[] | null> {
  if (!isUuid(eventUuid) || !isUuid(resultId)) return null;
  const { data, error } = await db.from("event_results").select("rounds").eq("id", resultId).eq("event_id", eventUuid).maybeSingle();
  if (error) throw new Error(`No se pudieron leer las rondas: ${error.message}`);
  return data ? toRounds(data.rounds) : null;
}

// KIN-768: los resultados de quienes coinciden con un nombre, con su lugar real. Recorre las páginas y se detiene en un tope para que un
// evento enorme no dispare consultas sin fin.
const SEARCH_MAX_PAGES = 100;
async function searchPages(readPage: (after: number | null) => Promise<EventResultsPage>, query: string): Promise<EventResultsPage> {
  const rows: EventResultsPage["rows"] = [];
  let after: number | null = null;
  for (let i = 0; i < SEARCH_MAX_PAGES; i++) {
    const page: EventResultsPage = await readPage(after);
    rows.push(...page.rows.filter((r) => matchesName(r.name, query)));
    after = page.next;
    if (after === null) break;
  }
  return { rows, next: null, total: rows.length };
}

// ---- Públicas (caché compartida, llave anónima) ----

// Resultados de UNA modalidad del evento, UNA PÁGINA a la vez y ordenados por lugar. `after` es la última posición de la página anterior.
export async function getEventResults(eventUuid: string, discipline: string, after: number | null = null): Promise<EventResultsPage> {
  "use cache";
  cacheTag("events", "ropers");
  cacheLife("minutes");
  return readEventResults(createPublicClient(), eventUuid, discipline, after);
}

export async function searchEventResults(eventUuid: string, discipline: string, query: string): Promise<EventResultsPage> {
  return searchPages((after) => getEventResults(eventUuid, discipline, after), query); // recorre las páginas ya en caché
}

// Las rondas de los resultados que se van a pintar, en una sola consulta: la lista las muestra junto a cada total.
export async function getRoundsOfResults(eventUuid: string, resultIds: string[]): Promise<Record<string, Round[]>> {
  "use cache";
  cacheTag("events", "ropers");
  cacheLife("minutes");
  return readRoundsOfResults(createPublicClient(), eventUuid, resultIds);
}

// Rondas de UN resultado de ese evento (null si no existe, es de otro evento o el evento no es público).
export async function getEventResultRounds(eventUuid: string, resultId: string): Promise<Round[] | null> {
  "use cache";
  cacheTag("events", "ropers");
  cacheLife("minutes");
  return readEventResultRounds(createPublicClient(), eventUuid, resultId);
}

// ---- Del espectador (su sesión, SIN caché): eventos privados (KIN-859) ----

export async function getEventResultsForViewer(eventUuid: string, discipline: string, after: number | null = null): Promise<EventResultsPage> {
  return readEventResults(await createServerSupabase(), eventUuid, discipline, after);
}

export async function searchEventResultsForViewer(eventUuid: string, discipline: string, query: string): Promise<EventResultsPage> {
  const db = await createServerSupabase();
  return searchPages((after) => readEventResults(db, eventUuid, discipline, after), query);
}

export async function getRoundsOfResultsForViewer(eventUuid: string, resultIds: string[]): Promise<Record<string, Round[]>> {
  return readRoundsOfResults(await createServerSupabase(), eventUuid, resultIds);
}

export async function getEventResultRoundsForViewer(eventUuid: string, resultId: string): Promise<Round[] | null> {
  return readEventResultRounds(await createServerSupabase(), eventUuid, resultId);
}

// KIN-628: lo que solo necesita el organizador del evento: cuántos resultados llegaron de la app, cuándo fue el último envío y si ya cerró el evento.
// Sin caché (es de su sesión). La base solo deja leer resultados de eventos visibles y el evento ya se leyó como suyo.
export type ResultsSyncInfo = { count: number; lastSyncAt: string | null; closedAt: string | null };

export async function getResultsSyncInfo(eventUuid: string): Promise<ResultsSyncInfo> {
  if (!isUuid(eventUuid)) return { count: 0, lastSyncAt: null, closedAt: null };
  const supabase = await createServerSupabase();
  const [{ count }, { data: last }, { data: ev }] = await Promise.all([
    supabase.from("event_results").select("id", { count: "exact", head: true }).eq("event_id", eventUuid),
    supabase.from("event_results").select("updated_at").eq("event_id", eventUuid).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("events").select("results_closed_at").eq("id", eventUuid).maybeSingle(),
  ]);
  return { count: count ?? 0, lastSyncAt: last?.updated_at ?? null, closedAt: ev?.results_closed_at ?? null };
}
