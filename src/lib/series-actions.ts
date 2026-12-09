"use server";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { getSession } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { DEFAULT_DISCIPLINE } from "@/lib/disciplines";
import { DEFAULT_TIMEZONE, startOfDayIso } from "@/lib/event-time";
import { serializeFormValues, type EventFormState } from "@/lib/event-form-state";
import { parseCapacityFields } from "@/lib/event-capacity";
import { dbErrorCode } from "@/lib/event-required";
import { missingSeriesBasics } from "@/lib/series-required";
import { slugify } from "@/lib/slug";
import { missingForPublish } from "@/lib/event-publish";
import { parseRounds } from "@/lib/event-rounds";
import { resolveArena } from "@/lib/arena-resolve";
import { parseTemplateExtras } from "@/lib/series-template";

const lang = (v: FormDataEntryValue | null) => (v === "en" ? "en" : "es");
const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EVENTS = 30; // el mismo tope que impone la base

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;
const KNOWN = ["outside_series", "open_after_event", "open_after_close", "series_full", "template_incomplete", "events_outside_range", "has_registrations", "has_results", "closed", "not_in_series", "not_found"];
const codeOf = (message: string) => KNOWN.find((k) => message.includes(k)) ?? "failed";

// Datos de la serie y de su plantilla (lo que se copia a cada evento nuevo). KIN-798: sin zona horaria (dato interno), siempre Lazo, el costo en lugar de las categorías y el cupo opcional
// (igual por lado o por lado). Devuelve TODOS los problemas juntos, cada uno con su código.
function parseSeries(formData: FormData) {
  const name = text(formData.get("name"), 120);
  const startDate = text(formData.get("startDate"), 10);
  const endDate = text(formData.get("endDate"), 10);
  const city = text(formData.get("city"), 80);
  const venue = text(formData.get("venue"), 120);
  const cap = parseCapacityFields((n) => formData.get(n));
  const names = formData.getAll("catName").map((v) => text(v, 60));
  const fees = formData.getAll("catFee").map((v) => Math.max(0, Math.floor(Number(v)) || 0));
  const categories = names.map((n, i) => ({ name: n, fee_cents: (fees[i] ?? 0) * 100 })).filter((c) => c.name);
  const errors: string[] = [...missingSeriesBasics({ name, startDate, endDate, city, venue, categories: categories.length })];
  if (!cap.ok) errors.push(cap.error);
  const extras = parseTemplateExtras((n) => formData.get(n) ?? undefined, parseRounds);
  if (!extras.ok) errors.push(extras.error);
  return {
    errors, cap, name, startDate, endDate, description: text(formData.get("description"), 1000),
    template: {
      city, venue, capacity: cap.ok ? cap.capacity : null, capacity_headers: cap.ok ? cap.headers : null, capacity_heelers: cap.ok ? cap.heelers : null,
      disciplines: [DEFAULT_DISCIPLINE], categories, payment_info: text(formData.get("paymentInfo"), 1000),
      ...(extras.ok ? extras.value : {}),
    },
  };
}

async function organizer(l: string) {
  const session = await getSession();
  if (session?.role !== "organizador") redirect(`/${l}/entrar?role=organizador`);
  if (!session.verified) redirect(`/${l}/organizador`); // sin licencia vigente ni aprobación no se crean series (la base también lo impone)
  return session;
}

// Crea la serie (con su plantilla) y lleva al organizador a su pantalla, donde agrega los eventos. Si algo no cumple NO se redirige: se devuelve cada problema con lo que se escribió (KIN-798).
export async function createSeries(prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const l = lang(formData.get("lang"));
  const session = await organizer(l);
  const back = (error: string | string[]): EventFormState => {
    const errors = Array.isArray(error) ? error : [error];
    return { attempt: prev.attempt + 1, error: errors[0], errors, values: serializeFormValues(formData) };
  };
  const p = parseSeries(formData);
  if (p.errors.length) return back(p.errors);

  const supabase = await createServerSupabase();
  const id = crypto.randomUUID();
  const seriesSlug = slugify(p.name, "serie");
  const arena = await resolveArena(supabase, session.id, formData);
  if (!arena) return back("arena");
  const { error } = await supabase.from("event_series").insert({
    id, slug: seriesSlug, organizer_id: session.id, organizer_name: session.name, name: p.name, description: p.description, start_date: p.startDate, end_date: p.endDate, timezone: DEFAULT_TIMEZONE,
  });
  if (error) {
    console.error("createSeries: no se pudo crear la serie", error.code, error.message);
    return back(dbErrorCode(error));
  }
  const { error: tplError } = await supabase.from("event_series_template").insert({ series_id: id, ...p.template, city: arena.city || p.template.city, venue: arena.name, arena_id: arena.id });
  if (tplError) {
    console.error("createSeries: no se pudo crear la plantilla", tplError.code, tplError.message);
    await supabase.from("event_series").delete().eq("id", id); // no dejar una serie sin plantilla
    return back(dbErrorCode(tplError));
  }
  updateTag("events");
  redirect(`/${l}/organizador/series/${seriesSlug}?nueva=1`);
}

// Edita la serie y su plantilla. La plantilla solo aplica a los eventos que se creen después: los ya creados no cambian.
// No se puede acortar el rango dejando fuera a un evento (la base lo rechaza). La zona horaria de la serie ya no se edita: se conserva la que tiene.
export async function updateSeries(prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const session = await organizer(l);
  const back = (error: string | string[]): EventFormState => {
    const errors = Array.isArray(error) ? error : [error];
    return { attempt: prev.attempt + 1, error: errors[0], errors, values: serializeFormValues(formData) };
  };
  const p = parseSeries(formData);
  if (p.errors.length) return back(p.errors);

  const supabase = await createServerSupabase();
  const { data: s } = await supabase.from("event_series").select("id").eq("slug", seriesSlug).eq("organizer_id", session.id).maybeSingle();
  if (!s) redirect(`/${l}/organizador?ver=series`);
  const { error } = await supabase.from("event_series").update({ name: p.name, description: p.description, start_date: p.startDate, end_date: p.endDate }).eq("id", s.id);
  if (error) return back(error.message.includes("events_outside_range") ? "outsideRange" : dbErrorCode(error));
  const arena = await resolveArena(supabase, session.id, formData);
  if (!arena) return back("arena");
  const { error: tplError } = await supabase.from("event_series_template").upsert({ series_id: s.id, ...p.template, city: arena.city || p.template.city, venue: arena.name, arena_id: arena.id });
  if (tplError) {
    console.error("updateSeries: no se pudo guardar la plantilla", tplError.code, tplError.message);
    return back(dbErrorCode(tplError));
  }
  updateTag("events");
  redirect(`/${l}/organizador/series/${seriesSlug}?editada=1`);
}

// Borra la serie (KIN-660): solo cuando ya no tiene eventos (primero se borran los eventos, como en la app) y escribiendo la palabra de confirmación.
// La base valida el dueño y que no queden eventos.
export async function deleteSeries(formData: FormData) {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const session = await organizer(l);
  const back = (code: string) => redirect(`/${l}/organizador/series/${seriesSlug}?borrarError=${code}`);
  if (!["eliminar", "borrar", "delete"].includes(text(formData.get("confirmWord"), 20).toLowerCase())) return back("confirm");
  const supabase = await createServerSupabase();
  const found = await ownSeries(supabase, seriesSlug, session.id);
  if (!found) return back("not_found");
  const { error } = await supabase.rpc("delete_series", { p_series: found.id });
  if (error) return back(["has_events", "not_found"].find((k) => error.message.includes(k)) ?? "failed");
  updateTag("events");
  redirect(`/${l}/organizador?ver=series&serieBorrada=1`);
}

async function ownSeries(supabase: Supabase, seriesSlug: string, organizerId: string) {
  const { data } = await supabase.from("event_series").select("id, start_date, end_date, timezone, name").eq("slug", seriesSlug).eq("organizer_id", organizerId).maybeSingle();
  return data;
}

// Agrega eventos a la serie, uno o varios de golpe (todos o ninguno). Cada uno copia la plantilla de la serie; se elige cuándo abren sus
// inscripciones: vacío = desde que se publica el evento, o una fecha y hora (en la zona de la serie) en que se abren solas.
export async function addSeriesEvents(formData: FormData) {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const session = await organizer(l);
  const back = (error: string) => redirect(`/${l}/organizador/series/${seriesSlug}?error=${error}#agregar`);
  const supabase = await createServerSupabase();
  const s = await ownSeries(supabase, seriesSlug, session.id);
  if (!s) redirect(`/${l}/organizador?ver=series`);

  const names = formData.getAll("evName").map((v) => text(v, 120));
  const dates = formData.getAll("evDate").map((v) => text(v, 10));
  const opens = formData.getAll("evOpens").map((v) => text(v, 10));
  const rows = names.map((name, i) => ({ name, date: dates[i] ?? "", opens: opens[i] ?? "" })).filter((r) => r.name || r.date);
  if (rows.length === 0 || rows.length > MAX_EVENTS) return back("noEvents");
  const items = [];
  for (const r of rows) {
    if (!r.name || !DATE.test(r.date)) return back("invalidRow");
    if (r.date < s.start_date || r.date > s.end_date) return back("outsideRange");
    let opensAt: string | null = null;
    if (r.opens) {
      opensAt = startOfDayIso(r.opens, s.timezone); // por día, sin hora: abren al empezar ese día (KIN-798)
      if (!opensAt) return back("invalidRow");
    }
    items.push({ id: crypto.randomUUID(), slug: slugify(r.name), name: r.name, date: r.date, opens_at: opensAt });
  }
  // KIN-869: rondas, short-go, visibilidad y lo avanzado vienen de la plantilla de la serie (add_series_events lo copia). KIN-834: las rondas son obligatorias para publicar,
  // así que si la plantilla no las trae los eventos se quedan como borrador y se avisa cuántos faltan.
  const { error } = await supabase.rpc("add_series_events", { p_series: s.id, p_events: items, p_publish: false });
  if (error) return back(codeOf(error.message));
  const ids = items.map((i) => i.id);
  let incomplete = 0;
  if (formData.get("intent") === "publish") {
    const { data: ready } = await supabase.from("events").select("id").in("id", ids).not("rounds", "is", null);
    const okIds = (ready ?? []).map((r: { id: string }) => r.id);
    incomplete = ids.length - okIds.length;
    if (okIds.length) await supabase.from("events").update({ status: "publicado" }).in("id", okIds);
  }
  updateTag("events");
  if (incomplete > 0) redirect(`/${l}/organizador/series/${seriesSlug}?agregados=${items.length}&incompletos=${incomplete}#eventos`);
  redirect(`/${l}/organizador/series/${seriesSlug}?agregados=${items.length}#eventos`);
}

// Borra un evento de la serie (solo sin inscritos ni resultados y sin finalizar; la base lo decide).
export async function deleteSeriesEvent(formData: FormData) {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const id = text(formData.get("id"), 40);
  await organizer(l);
  if (!UUID.test(id)) redirect(`/${l}/organizador/series/${seriesSlug}`);
  const { error } = await (await createServerSupabase()).rpc("delete_series_event", { p_event: id });
  if (!error) updateTag("events");
  redirect(`/${l}/organizador/series/${seriesSlug}?${error ? `error=del_${codeOf(error.message)}` : "borrado=1"}#eventos`);
}

// Publica de una vez todos los borradores de la serie.
export async function publishSeriesDrafts(formData: FormData) {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const session = await organizer(l);
  const supabase = await createServerSupabase();
  const s = await ownSeries(supabase, seriesSlug, session.id);
  if (!s) redirect(`/${l}/organizador?ver=series`);
  // Solo se publican los borradores completos (KIN-659): los subidos desde la app llegan sin ciudad ni cupo y se completan a mano.
  const { data: drafts } = await supabase.from("events").select("id, city, venue, rounds, event_categories(id)").eq("series_id", s.id).eq("status", "borrador").eq("organizer_id", session.id);
  const ready = (drafts ?? []).filter((d) => missingForPublish({ city: d.city, venue: d.venue, categories: d.event_categories?.length ?? 0, rounds: d.rounds }).length === 0);
  const incomplete = (drafts ?? []).length - ready.length;
  if (ready.length) await supabase.from("events").update({ status: "publicado" }).in("id", ready.map((d) => d.id)).eq("organizer_id", session.id);
  updateTag("events");
  redirect(`/${l}/organizador/series/${seriesSlug}?${ready.length ? "publicados=1" : "publicados=0"}${incomplete ? `&incompletos=${incomplete}` : ""}#eventos`);
}

// KIN-869: acciones en bloque sobre los eventos que el organizador marcó en la lista de la serie. Cada evento se revisa por separado: los que no
// aplican (ya publicados, finalizados, con inscritos al eliminar...) se omiten y se cuentan, sin detener a los demás.
export async function bulkSeriesEvents(formData: FormData) {
  const l = lang(formData.get("lang"));
  const seriesSlug = text(formData.get("slug"), 80);
  const op = text(formData.get("op"), 12);
  const ids = [...new Set(formData.getAll("ids").map(String).filter((v) => UUID.test(v)))].slice(0, MAX_EVENTS);
  const session = await organizer(l);
  const back = (query: string) => redirect(`/${l}/organizador/series/${seriesSlug}?${query}#eventos`);
  if (!["publish", "private", "public", "delete"].includes(op) || ids.length === 0) return back("masivo=ninguno");
  const supabase = await createServerSupabase();
  const s = await ownSeries(supabase, seriesSlug, session.id);
  if (!s) redirect(`/${l}/organizador?ver=series`);
  const { data } = await supabase.from("events").select("id, status, city, venue, rounds, visibility, event_categories(id)").eq("series_id", s.id).eq("organizer_id", session.id).in("id", ids);
  const rows = data ?? [];
  let ok = 0;
  if (op === "publish") {
    // Solo borradores completos (KIN-659), igual que «publicar todos».
    const ready = rows.filter((d) => d.status === "borrador" && missingForPublish({ city: d.city, venue: d.venue, categories: d.event_categories?.length ?? 0, rounds: d.rounds }).length === 0);
    if (ready.length) await supabase.from("events").update({ status: "publicado" }).in("id", ready.map((d) => d.id)).eq("organizer_id", session.id);
    ok = ready.length;
  } else if (op === "private" || op === "public") {
    const target = op === "private" ? "privado" : "publico";
    for (const e of rows.filter((r) => r.status !== "finalizado" && (r.visibility === "privado" ? "privado" : "publico") !== target)) {
      // Al pasar a privado, quienes ya están inscritos o en espera quedan invitados para no perder el acceso (sin correo: ya están dentro).
      const { error } = await supabase.rpc("set_event_visibility", { p_event: e.id, p_visibility: target, p_invite_enrolled: op === "private" });
      if (!error) ok++;
    }
  } else {
    for (const e of rows.filter((r) => r.status !== "finalizado")) {
      const { error } = await supabase.rpc("delete_series_event", { p_event: e.id });
      if (!error) ok++;
    }
  }
  updateTag("events");
  updateTag("registrations");
  back(`masivo=${op}&ok=${ok}&omitidos=${ids.length - ok}`);
}
