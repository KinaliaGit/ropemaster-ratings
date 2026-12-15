import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createServerSupabase } from "@/lib/supabase/server";
import type { EventItem } from "@/lib/types";
import { EVENT_PHOTOS_BUCKET, publicStorageUrl } from "@/lib/storage";
import { getEnrollmentCounts, getEnrollmentCountsForViewer, getEventEnrolled } from "@/lib/data/registrations";
import { formatEventTime } from "@/lib/event-time";

// Columnas que se piden (siempre por nombre) y su forma. El evento se identifica en las URLs por su `slug`.
const COLUMNS = "id, slug, visibility, name, event_date, event_time, city, venue, description, disciplines, capacity, capacity_headers, capacity_heelers, status, organizer_id, organizer_name, cover_url, updated_at, results_closed_at, max_roper_rating, draw_type, lazada_shots_per_package, lazada_allowed_halves, lazada_halves_enabled, max_team_rating, rounds, short_go, arena_id, timezone, registration_opens_at, registration_closes_at, registration_closed, event_series(slug, name), event_categories(id, name, fee_cents), event_photos(id, storage_path, position)";

type Row = {
  id: string; slug: string | null; visibility?: string | null; name: string; event_date: string | null; event_time: string | null; city: string | null; venue: string | null; description: string | null;
  disciplines: string[] | null; capacity: number | null; capacity_headers: number | null; capacity_heelers: number | null; status: string; organizer_id: string | null; organizer_name: string | null;
  cover_url: string | null; updated_at: string; results_closed_at: string | null; max_roper_rating: number | null; draw_type: "round_robin" | "lazada_sorteada"; lazada_shots_per_package: number | null; lazada_allowed_halves: number[] | null; lazada_halves_enabled: boolean; max_team_rating: number | null; rounds: number | null; short_go: boolean; arena_id: string | null; timezone: string; registration_opens_at: string | null; registration_closes_at: string | null; registration_closed: boolean; event_series: { slug: string; name: string } | null; event_categories: { id: string; name: string; fee_cents: number }[] | null;
  event_photos: { id: string; storage_path: string; position: number }[] | null;
};

const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

function toItem(r: Row, enrolled: number): EventItem {
  const id = r.slug ?? r.id;
  return {
    id, uuid: r.id, organizerId: r.organizer_id ?? undefined, name: r.name, date: r.event_date ?? "", time: formatEventTime(r.event_time), city: r.city ?? "", venue: r.venue ?? "",
    disciplines: r.disciplines ?? [], capacity: r.capacity ?? 0, capacityHeaders: r.capacity_headers ?? null, capacityHeelers: r.capacity_heelers ?? null, description: r.description ?? "", organizer: r.organizer_name ?? "",
    categories: (r.event_categories ?? []).map((c) => ({ id: c.id, name: c.name, fee: Math.round(c.fee_cents / 100) })),
    status: r.status as EventItem["status"], timezone: r.timezone, registrationOpensAt: r.registration_opens_at, registrationClosesAt: r.registration_closes_at, registrationClosed: r.registration_closed, series: r.event_series, cover: r.cover_url ?? undefined, updatedAt: r.updated_at, resultsClosed: r.results_closed_at !== null, maxRoperRating: r.max_roper_rating === null ? null : Number(r.max_roper_rating),
    drawType: r.draw_type, lazadaShotsPerPackage: r.lazada_shots_per_package, lazadaAllowedHalves: r.lazada_allowed_halves, lazadaHalvesEnabled: !!r.lazada_halves_enabled, maxTeamRating: r.max_team_rating === null ? null : Number(r.max_team_rating),
    rounds: r.rounds, shortGo: r.short_go !== false, arenaId: r.arena_id, visibility: r.visibility === "privado" ? "privado" : "publico",
    tone: hash(id) % 3,
    photos: (r.event_photos ?? []).sort((a, b) => a.position - b.position).map((p) => ({ id: p.id, url: publicStorageUrl(EVENT_PHOTOS_BUCKET, p.storage_path) })),
    enrolled,
  };
}

// ---- Públicas (en caché; se invalidan con updateTag("events") al crear o cambiar un evento) ----

export async function listPublicEvents(): Promise<EventItem[]> {
  "use cache";
  cacheTag("events", "registrations");
  cacheLife("minutes");
  const [{ data, error }, counts] = await Promise.all([
    createPublicClient().from("events").select(COLUMNS).in("status", ["publicado", "finalizado"]).order("event_date", { ascending: true }),
    getEnrollmentCounts(),
  ]);
  if (error) throw new Error(`No se pudieron leer los eventos: ${error.message}`);
  return (data as unknown as Row[]).map((r) => toItem(r, counts[r.id] ?? 0));
}

export async function getPublicEvent(slug: string): Promise<EventItem | null> {
  "use cache";
  cacheTag("events", "registrations");
  cacheLife("minutes");
  // Solo se cuentan los inscritos de ESTE evento (antes se calculaban los de todos), en paralelo con la lectura del evento.
  const [{ data, error }, enrolled] = await Promise.all([
    createPublicClient().from("events").select(COLUMNS).eq("slug", slug).in("status", ["publicado", "finalizado"]).maybeSingle(),
    getEventEnrolled(slug),
  ]);
  if (error) throw new Error(`No se pudo leer el evento: ${error.message}`);
  return data ? toItem(data as unknown as Row, enrolled) : null;
}

// Un evento PRIVADO no existe para la llave anónima con la que se lee lo público (y se guarda en caché). Su organizador y quienes están inscritos o en lista de espera SÍ lo ven (KIN-769),
// pero con SU sesión: esta lectura corre con quien visita y sin caché. Solo eventos publicados o finalizados (un borrador sigue sin abrirse por esta dirección).
export async function getEventForViewer(slug: string): Promise<EventItem | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("events").select(COLUMNS).eq("slug", slug).in("status", ["publicado", "finalizado"]).maybeSingle();
  if (error) throw new Error(`No se pudo leer el evento: ${error.message}`);
  if (!data) return null;
  const { data: enrolled } = await supabase.rpc("event_enrolled", { p_slug: slug });
  return toItem(data as unknown as Row, typeof enrolled === "number" ? enrolled : 0);
}

// KIN-846: los eventos PRIVADOS que quien visita sí puede ver (su organizador, inscritos, en espera e invitados) para sumarlos al listado de «Eventos».
// No hay filtro propio: se lee con SU sesión y la base decide con `can_view_event` (la misma regla que el detalle); para cualquier otra persona no devuelve nada.
// Sin caché (depende de quién visita). Solo publicados o finalizados: un borrador no sale en ningún listado. Si falla, el listado público sigue sin ellos.
export async function listPrivateEventsForViewer(): Promise<EventItem[]> {
  const supabase = await createServerSupabase();
  const [{ data, error }, counts] = await Promise.all([
    supabase.from("events").select(COLUMNS).eq("visibility", "privado").in("status", ["publicado", "finalizado"]).order("event_date", { ascending: true }),
    getEnrollmentCountsForViewer(),
  ]);
  if (error) return [];
  return (data as unknown as Row[]).map((r) => toItem(r, counts[r.id] ?? 0));
}

// Para inscribirse: el evento público, y si no existe para la llave anónima, el que ve esta persona con SU sesión (un evento privado al que la invitaron; KIN-753).
// La base vuelve a comprobar el acceso al inscribir (la guarda de `registrations`), así que esto solo evita decirle «no encontrado» a un invitado.
export async function getEventForEnrollment(slug: string): Promise<EventItem | null> {
  return (await getPublicEvent(slug)) ?? (await getEventForViewer(slug));
}

// ---- Del organizador (con su sesión; sin caché: ve también sus borradores) ----

export async function listOrganizerEvents(organizerId: string): Promise<EventItem[]> {
  const supabase = await createServerSupabase();
  const [{ data, error }, regs] = await Promise.all([
    supabase.from("events").select(COLUMNS).eq("organizer_id", organizerId).order("event_date", { ascending: false }),
    supabase.from("registrations").select("event_id"), // las reglas solo devuelven las de sus eventos
  ]);
  if (error) throw new Error(`No se pudieron leer tus eventos: ${error.message}`);
  const counts: Record<string, number> = {};
  for (const r of regs.data ?? []) counts[r.event_id] = (counts[r.event_id] ?? 0) + 1;
  return (data as unknown as Row[]).map((r) => toItem(r, counts[r.id] ?? 0));
}

export async function getOrganizerEvent(organizerId: string, slug: string): Promise<EventItem | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("events").select(COLUMNS).eq("organizer_id", organizerId).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`No se pudo leer el evento: ${error.message}`);
  if (!data) return null;
  const { count } = await supabase.from("registrations").select("id", { count: "exact", head: true }).eq("event_id", (data as unknown as Row).id);
  return toItem(data as unknown as Row, count ?? 0);
}
