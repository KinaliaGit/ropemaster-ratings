"use server";
import { after } from "next/server";
import { headers } from "next/headers";
import { updateTag } from "next/cache";
import { getSession } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { emailParticipant } from "@/lib/notify";
import { buildInvitationEmail } from "@/lib/invitation-emails";
import { invitationErrorCode, parseInviteEmails, SUGGEST_MIN_CHARS, type Suggestion } from "@/lib/invitations";
import type { Lang2 } from "@/lib/notify-emails";

// Invitaciones a un evento privado desde el panel del organizador (KIN-753). La base decide TODO lo que importa (que el evento sea suyo, que sea privado, los topes y el
// reenvío cada 24 h); aquí se valida lo que viene del formulario, se manda el correo y se anota si salió. Un correo que falla NUNCA deshace la invitación.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lang2 = (v: string): Lang2 => (v === "en" ? "en" : "es");

async function organizerClient() {
  const s = await getSession();
  if ((s?.role !== "organizador" || !s.verified) && !s?.isAdmin) return null;
  return createServerSupabase();
}
type Client = NonNullable<Awaited<ReturnType<typeof organizerClient>>>;

type EventInfo = { name: string; slug: string | null; event_date: string | null; city: string | null; venue: string | null; organizer_name: string | null };

// Los datos del evento para el correo, leídos con la sesión del organizador (RLS: solo si el evento es suyo).
async function eventInfo(supabase: Client, eventId: string): Promise<EventInfo | null> {
  const { data } = await supabase.from("events").select("name, slug, event_date, city, venue, organizer_name").eq("id", eventId).maybeSingle<EventInfo>();
  return data ?? null;
}

// Enlace sin idioma: cada persona que lo abra llega a su idioma (el proxy elige es/en por su navegador). Es la dirección normal del evento: no lleva ningún secreto.
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// Manda la invitación y anota el resultado. Devuelve si el correo salió.
async function deliver(supabase: Client, eventId: string, info: EventInfo, email: string, lang: Lang2, base: string): Promise<boolean> {
  const mail = buildInvitationEmail({
    lang, email, eventName: info.name, eventDate: info.event_date, place: [info.venue, info.city].filter(Boolean).join(", "), organizer: info.organizer_name ?? "",
    url: `${base}/eventos/${info.slug ?? eventId}`,
  });
  const sent = await sendEmail({ to: email, ...mail }).catch(() => false);
  await supabase.rpc("set_event_invitation_mail_status", { p_event: eventId, p_email: email, p_sent: sent });
  return sent;
}

export type InviteResult =
  | { ok: true; created: number; already: number; invalid: string[]; overLimit: number; mailFailed: number }
  | { ok: false; error: "unauthorized" | "nothing" | "too_many" | "not_found" | "not_private" | "invalid_input" | "failed"; invalid?: string[] };

// Invita uno o varios correos (los que el organizador pegó en el cuadro).
export async function inviteToEventAction(eventId: string, langRaw: string, raw: string): Promise<InviteResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(eventId)) return { ok: false, error: "not_found" };
  const parsed = parseInviteEmails(raw);
  if (parsed.valid.length === 0) return { ok: false, error: "nothing", invalid: parsed.invalid };
  if (parsed.tooMany) return { ok: false, error: "too_many" };
  const { data, error } = await supabase.rpc("invite_to_event", { p_event: eventId, p_emails: parsed.valid });
  if (error) {
    const code = invitationErrorCode(error.message);
    return { ok: false, error: code === "not_found" || code === "not_private" || code === "invalid_input" ? code : "failed" };
  }
  const outcomes = (data ?? []) as { invited_email: string; outcome: string }[];
  const created = outcomes.filter((o) => o.outcome === "creada").map((o) => o.invited_email);
  let mailFailed = 0;
  if (created.length > 0) {
    const info = await eventInfo(supabase, eventId);
    const base = await origin();
    const lang = lang2(langRaw);
    const results = info ? await Promise.all(created.map((email) => deliver(supabase, eventId, info, email, lang, base))) : created.map(() => false);
    mailFailed = results.filter((ok) => !ok).length;
  }
  return {
    ok: true, created: created.length, already: outcomes.filter((o) => o.outcome === "ya_invitada").length,
    invalid: [...parsed.invalid, ...outcomes.filter((o) => o.outcome === "invalida").map((o) => o.invited_email)],
    overLimit: outcomes.filter((o) => o.outcome === "limite").length, mailFailed,
  };
}

export type SuggestResult =
  | { ok: true; items: Suggestion[] }
  | { ok: false; error: "unauthorized" | "rate_limited" | "failed" };

// Sugerencias de correo al escribir (KIN-845). La base responde solo con personas que ya tienen relación con ESTE organizador (inscritas o en espera en sus eventos, o ya invitadas antes),
// con mínimo de caracteres, tope de resultados y límite de frecuencia. Aquí solo se pasa la pregunta; con menos de 3 letras ni siquiera se llama.
export async function suggestInviteEmailsAction(eventId: string, query: string): Promise<SuggestResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  const q = String(query ?? "").trim().slice(0, 100);
  if (!UUID.test(eventId) || q.length < SUGGEST_MIN_CHARS) return { ok: true, items: [] };
  const { data, error } = await supabase.rpc("suggest_invitee_emails", { p_event: eventId, p_query: q });
  if (error) return { ok: false, error: invitationErrorCode(error.message) === "rate_limited" ? "rate_limited" : "failed" };
  const items = ((data ?? []) as { email: string; full_name: string | null; source: string }[]).map((r): Suggestion => ({ email: r.email, name: r.full_name, source: r.source === "inscrito" ? "inscrito" : "invitado" }));
  return { ok: true, items };
}

export type ResendResult = { ok: true; mailSent: boolean } | { ok: false; error: "unauthorized" | "not_found" | "too_soon" | "already_enrolled" | "failed" };

// Reenviar: la persona vuelve a «sin responder» (si había rechazado recupera el acceso) y recibe otro correo. La base limita a uno cada 24 h (sin límite si el correo falló).
export async function resendInvitationAction(eventId: string, langRaw: string, email: string): Promise<ResendResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(eventId)) return { ok: false, error: "not_found" };
  const { error } = await supabase.rpc("resend_event_invitation", { p_event: eventId, p_email: email });
  if (error) {
    const code = invitationErrorCode(error.message);
    return { ok: false, error: code === "not_found" || code === "too_soon" || code === "already_enrolled" ? code : "failed" };
  }
  const info = await eventInfo(supabase, eventId);
  const mailSent = info ? await deliver(supabase, eventId, info, email.trim().toLowerCase(), lang2(langRaw), await origin()) : false;
  return { ok: true, mailSent };
}

export type RemoveInvitationResult =
  | { ok: true; withdrew: number }
  | { ok: false; error: "unauthorized" | "not_found" | "enrolled" | "has_results" | "closed" | "failed" };

const REASON = { es: "Quitado de la lista de invitados del evento privado.", en: "Removed from the private event's guest list." } as const;

// Quitar a alguien de los invitados: pierde el acceso al evento. Si ya estaba inscrito o en espera, primero se retira esa inscripción (con el mismo flujo de «sacar del evento»,
// que le avisa) y solo si salió bien se borra la invitación: nunca queda alguien inscrito y sin acceso. Sin `withdraw` y con inscripción, no hace nada (`enrolled`).
export async function removeInvitationAction(eventId: string, langRaw: string, email: string, withdraw: boolean): Promise<RemoveInvitationResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(eventId)) return { ok: false, error: "not_found" };
  const { data: enrolled, error: listError } = await supabase.rpc("invitation_enrollments", { p_event: eventId, p_email: email });
  if (listError) return { ok: false, error: invitationErrorCode(listError.message) === "not_found" ? "not_found" : "failed" };
  const items = (enrolled ?? []) as { kind: "registration" | "waitlist"; id: string }[];
  if (items.length > 0 && !withdraw) return { ok: false, error: "enrolled" };
  const lang = lang2(langRaw);
  let withdrew = 0;
  for (const item of items) {
    if (item.kind === "waitlist") {
      const { error } = await supabase.rpc("remove_waitlist_entry", { p_entry: item.id });
      if (error) return { ok: false, error: "failed" };
    } else {
      const { data: removalId, error } = await supabase.rpc("remove_registration", { p_registration: item.id, p_reason: REASON[lang] });
      if (error) {
        const code = invitationErrorCode(error.message);
        return { ok: false, error: code === "has_results" || code === "closed" ? code : "failed" };
      }
      await notifyRemoval(supabase, removalId as string);
    }
    withdrew += 1;
  }
  const { error } = await supabase.rpc("remove_event_invitation", { p_event: eventId, p_email: email });
  if (error) return { ok: false, error: "failed" };
  if (withdrew > 0) updateTag("registrations");
  return { ok: true, withdrew };
}

// El aviso dentro de la web ya lo guardó la base; el correo de «te sacaron» sale aparte y, si falla, no deshace nada (igual que al sacar a alguien a mano).
async function notifyRemoval(supabase: Client, removalId: string) {
  type Row = { roper_id: string; reason: string; payment_status: string; events: { name: string; event_date: string | null; city: string | null; venue: string | null; organizer_name: string | null; organizer_id: string | null } | null };
  const { data: row } = await supabase.from("registration_removals").select("roper_id, reason, payment_status, events(name, event_date, city, venue, organizer_name, organizer_id)").eq("id", removalId).maybeSingle<Row>();
  const ev = row?.events;
  if (!row || !ev) return;
  after(() => emailParticipant({
    kind: "removed", roperId: row.roper_id, eventName: ev.name, eventDate: ev.event_date, place: [ev.venue, ev.city].filter(Boolean).join(", "),
    organizerId: ev.organizer_id, organizerName: ev.organizer_name ?? "", reason: row.reason, paid: row.payment_status === "pagado",
  }));
}

export type VisibilityResult = { ok: true; invited: number } | { ok: false; error: "unauthorized" | "not_found" | "finalized" | "invalid_input" | "failed" };

// Cambiar la visibilidad de un evento ya creado. Al pasarlo a privado se puede invitar a quienes ya están inscritos o en espera (sin correo: ya están dentro).
export async function setEventVisibilityAction(eventId: string, visibility: string, inviteEnrolled: boolean): Promise<VisibilityResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(eventId)) return { ok: false, error: "not_found" };
  const { data, error } = await supabase.rpc("set_event_visibility", { p_event: eventId, p_visibility: visibility, p_invite_enrolled: inviteEnrolled });
  if (error) {
    const code = invitationErrorCode(error.message);
    return { ok: false, error: code === "not_found" || code === "finalized" || code === "invalid_input" ? code : "failed" };
  }
  updateTag("events");
  updateTag("registrations");
  return { ok: true, invited: typeof data === "number" ? data : 0 };
}

// ---- Lo que hace la persona invitada (cualquier cuenta con sesión; la base comprueba que la invitación sea de SU correo confirmado) ----
async function memberClient() {
  const s = await getSession();
  return s ? createServerSupabase() : null;
}

export type DeclineResult = { ok: true } | { ok: false; error: "unauthorized" | "not_found" | "already_enrolled" | "failed" };

// Rechazar: la invitación pasa a «rechazada» y la persona pierde el acceso al evento. El organizador puede reenviar.
export async function declineInvitationAction(eventId: string): Promise<DeclineResult> {
  const supabase = await memberClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(eventId)) return { ok: false, error: "not_found" };
  const { error } = await supabase.rpc("decline_event_invitation", { p_event: eventId });
  if (!error) { updateTag("registrations"); return { ok: true }; }
  const code = invitationErrorCode(error.message);
  return { ok: false, error: code === "not_found" || code === "already_enrolled" ? code : "failed" };
}

// Al cerrar el aviso emergente (o abrir el evento) la invitación se marca como vista: deja de salir emergente y sigue en la campana hasta que responda.
export async function markInvitationSeenAction(eventId: string): Promise<{ ok: boolean }> {
  const supabase = await memberClient();
  if (!supabase || !UUID.test(eventId)) return { ok: false };
  const { error } = await supabase.rpc("mark_event_invitation_seen", { p_event: eventId });
  return { ok: !error };
}
