import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createServerSupabase } from "@/lib/supabase/server";
import type { EventItem } from "@/lib/types";
import { listOrganizerEvents, listPublicEvents } from "@/lib/data/events";

// Series de eventos (KIN-625). La serie y sus eventos se leen con las reglas de la base: la serie es pública si tiene algún evento visible.

export type SeriesItem = {
  id: string; uuid: string; organizerId: string; organizer: string; name: string; description: string; startDate: string; endDate: string; timezone: string;
};
export type SeriesTemplate = { arenaId: string | null; city: string; venue: string; capacity: number | null; capacityHeaders: number | null; capacityHeelers: number | null; disciplines: string[]; categories: { name: string; fee: number }[]; paymentInfo: string;
  rounds: number | null; shortGo: boolean; visibility: "publico" | "privado"; drawType: "round_robin" | "lazada_sorteada"; shotsPerPackage: number | null; maxTeamRating: number | null };

const COLUMNS = "id, slug, organizer_id, organizer_name, name, description, start_date, end_date, timezone";
type Row = { id: string; slug: string; organizer_id: string; organizer_name: string | null; name: string; description: string; start_date: string; end_date: string; timezone: string };
const toItem = (r: Row): SeriesItem => ({
  id: r.slug, uuid: r.id, organizerId: r.organizer_id, organizer: r.organizer_name ?? "", name: r.name, description: r.description, startDate: r.start_date, endDate: r.end_date, timezone: r.timezone,
});
const byDate = (a: EventItem, b: EventItem) => (a.date || "9999").localeCompare(b.date || "9999") || a.name.localeCompare(b.name);

// ---- Pública (en caché; se invalida con updateTag("events") al crear o cambiar series y eventos) ----

export async function getPublicSeries(slug: string): Promise<{ series: SeriesItem; events: EventItem[] } | null> {
  "use cache";
  cacheTag("events", "registrations");
  cacheLife("minutes");
  const { data, error } = await createPublicClient().from("event_series").select(COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`No se pudo leer la serie: ${error.message}`);
  if (!data) return null;
  const events = (await listPublicEvents()).filter((e) => e.series?.slug === slug).sort(byDate);
  // KIN-891: puede no haber eventos públicos; la página decide si hay algo que mostrar (públicos o privados visibles para quien visita).
  return { series: toItem(data as Row), events };
}

/**
 * KIN-891: la serie vista con la sesión de quien visita, sin caché. La base solo la deja leer si esa persona ve algún evento suyo
 * (la política «series visibles» aplica las reglas de `events`), así que sirve para una serie cuyos eventos son todos privados.
 */
export async function getSeriesRowForViewer(slug: string): Promise<SeriesItem | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("event_series").select(COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`No se pudo leer la serie: ${error.message}`);
  return data ? toItem(data as Row) : null;
}

/** KIN-867: todas las series con algún evento visible para el público, con esos eventos. Solo ve lo que ve la llave anónima: nada privado ni borradores. */
export async function listPublicSeries(): Promise<{ series: SeriesItem; events: EventItem[] }[]> {
  "use cache";
  cacheTag("events", "registrations");
  cacheLife("minutes");
  const [{ data, error }, events] = await Promise.all([
    createPublicClient().from("event_series").select(COLUMNS),
    listPublicEvents(),
  ]);
  if (error) throw new Error(`No se pudieron leer las series: ${error.message}`);
  return ((data ?? []) as Row[])
    .map((r) => ({ series: toItem(r), events: events.filter((e) => e.series?.slug === r.slug).sort(byDate) }))
    .filter((x) => x.events.length > 0);
}

// ---- Del organizador (con su sesión; sin caché: ve también sus borradores) ----

/** `loaded`: los eventos del organizador si quien llama ya los está pidiendo, para no leerlos dos veces. */
export async function listOrganizerSeries(organizerId: string, loaded?: Promise<EventItem[]>): Promise<{ series: SeriesItem; events: EventItem[] }[]> {
  const supabase = await createServerSupabase();
  const [{ data, error }, events] = await Promise.all([
    supabase.from("event_series").select(COLUMNS).eq("organizer_id", organizerId).order("start_date", { ascending: false }),
    loaded ?? listOrganizerEvents(organizerId),
  ]);
  if (error) throw new Error(`No se pudieron leer tus series: ${error.message}`);
  return ((data ?? []) as Row[]).map((r) => ({ series: toItem(r), events: events.filter((e) => e.series?.slug === r.slug).sort(byDate) }));
}

export async function getOrganizerSeries(organizerId: string, slug: string): Promise<{ series: SeriesItem; template: SeriesTemplate; events: EventItem[] } | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("event_series").select(COLUMNS).eq("organizer_id", organizerId).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`No se pudo leer la serie: ${error.message}`);
  if (!data) return null;
  const row = data as Row;
  const [{ data: tpl }, events] = await Promise.all([
    supabase.from("event_series_template").select("arena_id, city, venue, capacity, capacity_headers, capacity_heelers, disciplines, categories, payment_info, rounds, short_go, visibility, draw_type, lazada_shots_per_package, max_team_rating").eq("series_id", row.id).maybeSingle(),
    listOrganizerEvents(organizerId),
  ]);
  const t = tpl as { arena_id: string | null; city: string; venue: string; capacity: number | null; capacity_headers: number | null; capacity_heelers: number | null; disciplines: string[]; categories: { name: string; fee_cents: number }[]; payment_info: string; rounds: number | null; short_go: boolean; visibility: string; draw_type: string; lazada_shots_per_package: number | null; max_team_rating: number | null } | null;
  return {
    series: toItem(row),
    template: { arenaId: t?.arena_id ?? null, city: t?.city ?? "", venue: t?.venue ?? "", capacity: t?.capacity ?? null, capacityHeaders: t?.capacity_headers ?? null, capacityHeelers: t?.capacity_heelers ?? null, disciplines: t?.disciplines ?? [], categories: (t?.categories ?? []).map((c) => ({ name: c.name, fee: Math.round(c.fee_cents / 100) })), paymentInfo: t?.payment_info ?? "",
      rounds: t?.rounds ?? null, shortGo: t?.short_go ?? true, visibility: t?.visibility === "privado" ? "privado" : "publico", drawType: t?.draw_type === "lazada_sorteada" ? "lazada_sorteada" : "round_robin", shotsPerPackage: t?.lazada_shots_per_package ?? null, maxTeamRating: t?.max_team_rating == null ? null : Number(t.max_team_rating) },
    events: events.filter((e) => e.series?.slug === slug).sort(byDate),
  };
}
