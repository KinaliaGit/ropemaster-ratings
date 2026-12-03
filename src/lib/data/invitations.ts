import { createServerSupabase } from "@/lib/supabase/server";
import { inviteSubtitle, parseInviteState, parseMailStatus, type InviteNotice, type InviteState, type MailStatus } from "@/lib/invitations";
import { fmtDate, type Lang } from "@/lib/format";

// Invitaciones de un evento privado, del lado del organizador (KIN-753). Con SU sesión y sin caché: la base comprueba que el evento sea suyo
// (un evento ajeno contesta `not_found`, que aquí se vuelve una lista vacía).
export type InvitationRow = { email: string; state: InviteState; mailStatus: MailStatus; createdAt: string; lastSentAt: string; canResend: boolean };

type Raw = { email: string; state: string; mail_status: string; created_at: string; last_sent_at: string; can_resend: boolean };

export async function listEventInvitations(eventId: string): Promise<InvitationRow[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("list_event_invitations", { p_event: eventId });
  if (error) return [];
  return ((data ?? []) as Raw[]).map((r) => ({
    email: r.email, state: parseInviteState(r.state), mailStatus: parseMailStatus(r.mail_status), createdAt: r.created_at, lastSentAt: r.last_sent_at, canResend: r.can_resend === true,
  }));
}

/** La visibilidad del evento. Lo desconocido es público (igual que `parseVisibility`). */
export async function getEventVisibility(eventId: string): Promise<"publico" | "privado"> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("events").select("visibility").eq("id", eventId).maybeSingle<{ visibility: string }>();
  return data?.visibility === "privado" ? "privado" : "publico";
}

// Mis invitaciones pendientes (KIN-753): las que alimentan el aviso emergente y la campana. Con SU sesión; la base entrega solo las de su correo confirmado, de eventos privados
// publicados donde todavía no está inscrito. Si la consulta falla, no hay avisos (nunca rompe el encabezado).
type MineRaw = { event_id: string; slug: string | null; name: string; event_date: string | null; city: string | null; venue: string | null; organizer_name: string | null; seen_at: string | null };

// KIN-846: los mismos eventos a los que me invitaron, para «Mis próximos eventos» de mi cuenta (con fecha cruda para ordenarlos). Si falla, la lista queda sin ellos.
export type InvitedEvent = { id: string; role: null; category: string; event: { slug: string | null; name: string; date: string | null; city: string | null; visibility: "privado" } };

export async function listMyInvitedEvents(): Promise<InvitedEvent[]> {
  const { data, error } = await (await createServerSupabase()).rpc("my_event_invitations");
  if (error) return [];
  return ((data ?? []) as MineRaw[]).filter((r) => !!r.slug).map((r) => ({
    id: r.event_id, role: null, category: "", event: { slug: r.slug, name: r.name, date: r.event_date, city: r.city, visibility: "privado" },
  }));
}

export async function getMyInvitations(lang: Lang): Promise<InviteNotice[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("my_event_invitations");
  if (error) return [];
  return ((data ?? []) as MineRaw[]).filter((r) => !!r.slug).map((r) => ({
    eventId: r.event_id, slug: r.slug as string, name: r.name, seen: r.seen_at !== null,
    subtitle: inviteSubtitle([r.organizer_name, r.event_date ? fmtDate(r.event_date, lang) : null, r.city]),
  }));
}
