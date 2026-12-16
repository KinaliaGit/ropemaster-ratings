import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/lib/supabase/public";
import { createServerSupabase } from "@/lib/supabase/server";
import { INITIAL_RATING } from "@/lib/rating";
import { ownRows } from "@/lib/data/own-rows";
import { ENROLLED_PAGE_SIZE, decodeEnrolledCursor, toEnrolledPage, type EnrolledPage } from "@/lib/enrolled";

// ---- Públicas (en caché; se invalidan con updateTag("registrations") al inscribirse o cancelar) ----
// Salen de funciones de la base que solo responden por eventos publicados y no exponen pagos ni la tabla.

// Los conteos solo cambian al inscribirse, cancelar o editar un evento, y esas acciones invalidan la etiqueta: pueden guardarse varios minutos.
export async function getEnrollmentCounts(): Promise<Record<string, number>> {
  "use cache";
  cacheTag("registrations");
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("event_registration_counts");
  if (error) throw new Error(`No se pudieron leer los inscritos: ${error.message}`);
  return Object.fromEntries((data ?? []).map((r: { event_id: string; n: number }) => [r.event_id, r.n]));
}

// Lo mismo con la sesión de quien visita y sin caché: incluye los conteos de los privados que esa persona puede ver (KIN-846). Si falla, no hay conteos.
export async function getEnrollmentCountsForViewer(): Promise<Record<string, number>> {
  const { data, error } = await (await createServerSupabase()).rpc("event_registration_counts");
  if (error) return {};
  return Object.fromEntries((data ?? []).map((r: { event_id: string; n: number }) => [r.event_id, r.n]));
}

// Inscritos de UN evento (el del slug), sin calcular los de los demás (KIN-612).
export async function getEventEnrolled(slug: string): Promise<number> {
  "use cache";
  cacheTag("registrations");
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("event_enrolled", { p_slug: slug });
  if (error) throw new Error(`No se pudieron leer los inscritos: ${error.message}`);
  return typeof data === "number" ? data : 0;
}

// Inscritos de un evento, UNA PÁGINA a la vez y ya con nombre, foto y rating de su modalidad (sin repetir a quien está en dos categorías).
// `cursor` es el que entregó la página anterior (ya validado por quien llama). Se invalida con los inscritos y con los perfiles.
async function readRegistrantsPage(db: SupabaseClient, eventUuid: string, discipline: string, cursor: string | null): Promise<EnrolledPage> {
  const decoded = decodeEnrolledCursor(cursor);
  const at = decoded.ok ? decoded.cursor : null;
  const { data, error } = await db.rpc("event_registrants_page", {
    p_event: eventUuid, p_discipline: discipline, p_initial: INITIAL_RATING, p_after_at: at?.at ?? null, p_after_id: at?.id ?? null, p_limit: ENROLLED_PAGE_SIZE + 1,
  });
  if (error) throw new Error(`No se pudo leer la lista de inscritos: ${error.message}`);
  return toEnrolledPage((data ?? []) as Parameters<typeof toEnrolledPage>[0], ENROLLED_PAGE_SIZE);
}

export async function getEventRegistrants(eventUuid: string, discipline: string, cursor: string | null = null): Promise<EnrolledPage> {
  "use cache";
  cacheTag("registrations", "ropers");
  cacheLife("minutes");
  return readRegistrantsPage(createPublicClient(), eventUuid, discipline, cursor);
}

// Lo mismo para un evento privado que quien visita sí puede ver (organizador, inscrito o en espera): con SU sesión y sin caché (KIN-769).
export async function getEventRegistrantsForViewer(eventUuid: string, discipline: string, cursor: string | null = null): Promise<EnrolledPage> {
  return readRegistrantsPage(await createServerSupabase(), eventUuid, discipline, cursor);
}

// ---- Con sesión (las reglas de la base deciden qué ve cada quien) ----

export type MyRegistration = {
  id: string; paymentStatus: string; paymentMethod: string | null; amountCents: number; category: string; categoryId: string | null; role: string | null;
  event: { uuid: string; slug: string | null; name: string; date: string | null; city: string | null; paymentInfo: string | null; closesAt: string | null; timezone: string; registrationClosed: boolean; status: string; visibility: "publico" | "privado" } | null;
};

export async function listMyRegistrations(roperId: string): Promise<MyRegistration[]> {
  const { data, error } = await ownRows(await createServerSupabase(), "registrations",
    "id, payment_status, payment_method, amount_cents, role, category_id, event_categories(name), events(id, slug, name, event_date, city, registration_closes_at, registration_closed, status, visibility, timezone, event_payment_info(instructions))",
    roperId, "created_at");
  if (error) throw new Error(`No se pudieron leer tus inscripciones: ${error.message}`);
  type Info = { instructions: string } | { instructions: string }[] | null;
  type Row = { id: string; payment_status: string; payment_method: string | null; amount_cents: number; role: string | null; category_id: string | null; event_categories: { name: string } | null; events: { id: string; slug: string | null; name: string; event_date: string | null; city: string | null; registration_closes_at: string | null; registration_closed: boolean; status: string; visibility: string | null; timezone: string; event_payment_info: Info } | null };
  const info = (i: Info | undefined) => (Array.isArray(i) ? i[0]?.instructions : i?.instructions) ?? null; // solo lo ven los inscritos (la base lo decide)
  return (data as unknown as Row[]).map((r) => ({
    id: r.id, paymentStatus: r.payment_status, paymentMethod: r.payment_method, amountCents: r.amount_cents, category: r.event_categories?.name ?? "", categoryId: r.category_id, role: r.role,
    event: r.events ? { uuid: r.events.id, slug: r.events.slug, name: r.events.name, date: r.events.event_date, city: r.events.city, paymentInfo: info(r.events.event_payment_info), closesAt: r.events.registration_closes_at, timezone: r.events.timezone, registrationClosed: r.events.registration_closed, status: r.events.status, visibility: r.events.visibility === "privado" ? "privado" : "publico" } : null,
  }));
}

// KIN-841: ¿esta persona ya está inscrita (o en la lista de espera) de ESTE evento? Dos lecturas mínimas y en paralelo, sin los datos de pago ni el detalle
// del evento que traen listMyRegistrations y listMyWaitlist (la página de inscribirse solo necesita un sí o no). Se filtra por mi perfil de lazador porque al
// organizador de un evento las reglas también le dejan leer las filas de todos sus inscritos. Si una lectura falla se trata como «no», y la base vuelve a
// rechazar la repetición al inscribir (register_for_event: «already»).
export async function isEnrolledOrWaiting(eventUuid: string, roperId: string): Promise<boolean> {
  const supabase = await createServerSupabase();
  const [reg, wait] = await Promise.all([
    supabase.from("registrations").select("id").eq("event_id", eventUuid).eq("roper_id", roperId).limit(1),
    supabase.from("event_waitlist").select("id").eq("event_id", eventUuid).eq("roper_id", roperId).limit(1),
  ]);
  return (reg.data?.length ?? 0) > 0 || (wait.data?.length ?? 0) > 0;
}

// ¿Cabe una inscripción más en cada lado (cabecero y pialador)? Solo sí o no por lado, nunca cuántos hay (0066, `events_role_room`): sirve para ofrecer «Cambiar rol» solo si el lado
// de destino tiene lugar. Un evento que no se puede ver (borrador, privado ajeno) no aparece en el resultado. Hasta 50 eventos por llamada. Si la consulta falla, no se bloquea
// nada: devuelve un mapa vacío y quien llama decide (la base vuelve a comprobar el cupo al cambiar).
export type RoleRoom = { header: boolean; heeler: boolean };

export async function getEventsRoleRoom(eventUuids: string[]): Promise<Record<string, RoleRoom>> {
  const ids = [...new Set(eventUuids)].slice(0, 50);
  if (ids.length === 0) return {};
  const { data, error } = await (await createServerSupabase()).rpc("events_role_room", { p_events: ids });
  if (error) return {};
  const out: Record<string, RoleRoom> = {};
  for (const r of (data ?? []) as { event_id: string; side: string; has_room: boolean }[]) {
    out[r.event_id] ??= { header: false, heeler: false };
    if (r.side === "header" || r.side === "heeler") out[r.event_id][r.side] = r.has_room;
  }
  return out;
}

export type EventRegistration = { id: string; roperId: string; name: string; category: string; role: string | null; packages: number; paymentStatus: string; paymentMethod: string | null; amountCents: number; amountPaidCents: number | null; paidAt: string | null; email: string | null };

// Inscritos de un evento del organizador. El correo solo llega si es organizador verificado (la base lo decide).
export async function listEventRegistrations(eventUuid: string): Promise<EventRegistration[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("registrations")
    .select("id, roper_id, payment_status, payment_method, amount_cents, amount_paid_cents, paid_at, role, packages, package_halves, event_categories(name), ropers!roper_id(full_name)")
    .eq("event_id", eventUuid).order("created_at", { ascending: true });
  if (error) throw new Error(`No se pudieron leer los inscritos: ${error.message}`);
  type Row = { id: string; roper_id: string; payment_status: string; payment_method: string | null; amount_cents: number; amount_paid_cents: number | null; paid_at: string | null; role: string | null; packages: number; package_halves: number | null; event_categories: { name: string } | null; ropers: { full_name: string } | null };
  const rows = data as unknown as Row[];
  const ids = [...new Set(rows.map((r) => r.roper_id))];
  const { data: contacts } = ids.length ? await supabase.from("roper_contacts").select("roper_id, email").in("roper_id", ids) : { data: [] };
  const emails = new Map((contacts ?? []).map((c) => [c.roper_id, c.email]));
  return rows.map((r) => ({
    id: r.id, roperId: r.roper_id, name: r.ropers?.full_name ?? "—", category: r.event_categories?.name ?? "", role: r.role, packages: (r.package_halves ?? (r.packages ?? 1) * 2) / 2, // KIN-890: con medios paquetes puede ser 1.5
    paymentStatus: r.payment_status, paymentMethod: r.payment_method, amountCents: r.amount_cents, amountPaidCents: r.amount_paid_cents, paidAt: r.paid_at, email: emails.get(r.roper_id) ?? null,
  }));
}

// ---- Lista de espera de un evento lleno (KIN-726) ----

// Cuántas personas esperan en un evento público (solo el número). Se invalida con las inscripciones.
export async function getEventWaitlistCount(eventUuid: string): Promise<number> {
  "use cache";
  cacheTag("registrations");
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("event_waitlist_counts");
  if (error) throw new Error(`No se pudo leer la lista de espera: ${error.message}`);
  return Number((data ?? []).find((r: { event_id: string; n: number }) => r.event_id === eventUuid)?.n ?? 0);
}

// Lo mismo para un evento privado que quien visita sí puede ver: con su sesión y sin caché (KIN-769).
export async function getEventWaitlistCountForViewer(eventUuid: string): Promise<number> {
  const { data, error } = await (await createServerSupabase()).rpc("event_waitlist_counts");
  if (error) throw new Error(`No se pudo leer la lista de espera: ${error.message}`);
  return Number((data ?? []).find((r: { event_id: string; n: number }) => r.event_id === eventUuid)?.n ?? 0);
}

// Cuántos esperan en cada evento, de una sola lectura (panel del organizador, KIN-763). Solo números; la misma función pública de arriba.
export async function listWaitlistCounts(): Promise<Record<string, number>> {
  const { data, error } = await createPublicClient().rpc("event_waitlist_counts");
  if (error) throw new Error(`No se pudo leer la lista de espera: ${error.message}`);
  return Object.fromEntries((data ?? []).map((r: { event_id: string; n: number }) => [r.event_id, Number(r.n)]));
}

export type MyWaitlistEntry = { id: string; place: number; role: string | null; packages: number; category: string; event: { slug: string | null; name: string; date: string | null; city: string | null; status: string; visibility: "publico" | "privado" } | null };

// Mis lugares en listas de espera, con mi lugar en la fila de cada evento (la base solo devuelve los míos y un número: no revela a nadie).
export async function listMyWaitlist(): Promise<MyWaitlistEntry[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("my_waitlist");
  if (error) throw new Error(`No se pudo leer tu lista de espera: ${error.message}`);
  const rows = (data ?? []) as { id: string; event_id: string; category_id: string; role: string | null; packages: number; place: number }[];
  if (rows.length === 0) return [];
  const { data: events } = await supabase.from("events").select("id, slug, name, event_date, city, status, visibility, event_categories(id, name)").in("id", [...new Set(rows.map((r) => r.event_id))]);
  type EventRow = { id: string; slug: string | null; name: string; event_date: string | null; city: string | null; status: string; visibility: string | null; event_categories: { id: string; name: string }[] | null };
  const byId = new Map(((events ?? []) as unknown as EventRow[]).map((e) => [e.id, e]));
  return rows.map((r) => {
    const e = byId.get(r.event_id);
    return {
      id: r.id, place: Number(r.place), role: r.role, packages: r.packages, category: e?.event_categories?.find((c) => c.id === r.category_id)?.name ?? "",
      event: e ? { slug: e.slug, name: e.name, date: e.event_date, city: e.city, status: e.status, visibility: e.visibility === "privado" ? "privado" : "publico" } : null,
    };
  });
}

export type EventWaitlistEntry = { id: string; roperId: string; place: number; name: string; category: string; role: string | null; packages: number; joinedAt: string; email: string | null };

// Lista de espera de un evento propio, en orden de llegada (la base solo la deja ver al organizador del evento y a un admin). El correo solo llega si es organizador activo.
export async function listEventWaitlist(eventUuid: string): Promise<EventWaitlistEntry[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("event_waitlist")
    .select("id, roper_id, role, packages, package_halves, created_at, event_categories(name), ropers(full_name)")
    .eq("event_id", eventUuid).order("created_at", { ascending: true }).order("id", { ascending: true });
  if (error) throw new Error(`No se pudo leer la lista de espera: ${error.message}`);
  type Row = { id: string; roper_id: string; role: string | null; packages: number; package_halves: number | null; created_at: string; event_categories: { name: string } | null; ropers: { full_name: string } | null };
  const rows = data as unknown as Row[];
  const ids = [...new Set(rows.map((r) => r.roper_id))];
  const { data: contacts } = ids.length ? await supabase.from("roper_contacts").select("roper_id, email").in("roper_id", ids) : { data: [] };
  const emails = new Map((contacts ?? []).map((c) => [c.roper_id, c.email]));
  return rows.map((r, i) => ({
    id: r.id, roperId: r.roper_id, place: i + 1, name: r.ropers?.full_name ?? "—", category: r.event_categories?.name ?? "", role: r.role, packages: (r.package_halves ?? r.packages * 2) / 2,
    joinedAt: r.created_at, email: emails.get(r.roper_id) ?? null,
  }));
}

// Instrucciones de pago de un evento propio (para editarlas).
export async function getPaymentInstructions(eventUuid: string): Promise<string> {
  const { data } = await (await createServerSupabase()).from("event_payment_info").select("instructions").eq("event_id", eventUuid).maybeSingle();
  return data?.instructions ?? "";
}

// ---- Inscritos sacados del evento (KIN-621) ----

export type Removal = {
  id: string; roperId: string; name: string; category: string; reason: string; removedAt: string; paymentStatus: string; paymentMethod: string | null;
  amountCents: number; refundPending: boolean; refundDoneAt: string | null; canReenroll: boolean;
};

// Sacados de un evento propio, del más reciente al más antiguo (la base solo deja verlos al organizador del evento y a un admin).
export async function listEventRemovals(eventUuid: string): Promise<Removal[]> {
  const { data, error } = await (await createServerSupabase()).from("registration_removals")
    .select("id, roper_id, category_name, reason, removed_at, payment_status, payment_method, amount_cents, refund_pending, refund_done_at, can_reenroll, ropers(full_name)")
    .eq("event_id", eventUuid).order("removed_at", { ascending: false });
  if (error) throw new Error(`No se pudieron leer los sacados del evento: ${error.message}`);
  type Row = { id: string; roper_id: string; category_name: string; reason: string; removed_at: string; payment_status: string; payment_method: string | null; amount_cents: number; refund_pending: boolean; refund_done_at: string | null; can_reenroll: boolean; ropers: { full_name: string } | null };
  return (data as unknown as Row[]).map((r) => ({
    id: r.id, roperId: r.roper_id, name: r.ropers?.full_name ?? "—", category: r.category_name, reason: r.reason, removedAt: r.removed_at, paymentStatus: r.payment_status,
    paymentMethod: r.payment_method, amountCents: r.amount_cents, refundPending: r.refund_pending, refundDoneAt: r.refund_done_at, canReenroll: r.can_reenroll,
  }));
}

export type MyRemoval = { id: string; event: { slug: string | null; name: string; event_date: string | null } | null; category: string; reason: string; removedAt: string; refundPending: boolean; canReenroll: boolean };

// Eventos de los que me sacaron, con el motivo (filtrado por mi perfil: un organizador también puede leer las bajas de sus eventos). El evento
// puede no verse si volvió a borrador.
export async function listMyRemovals(roperId: string): Promise<MyRemoval[]> {
  const { data, error } = await ownRows(await createServerSupabase(), "registration_removals",
    "id, category_name, reason, removed_at, refund_pending, can_reenroll, events(slug, name, event_date)", roperId, "removed_at");
  if (error) throw new Error(`No se pudieron leer tus bajas: ${error.message}`);
  type Row = { id: string; category_name: string; reason: string; removed_at: string; refund_pending: boolean; can_reenroll: boolean; events: { slug: string | null; name: string; event_date: string | null } | null };
  return (data as unknown as Row[]).map((r) => ({ id: r.id, event: r.events, category: r.category_name, reason: r.reason, removedAt: r.removed_at, refundPending: r.refund_pending, canReenroll: r.can_reenroll }));
}
