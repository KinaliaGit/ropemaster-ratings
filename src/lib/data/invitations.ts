import { createServerSupabase } from "@/lib/supabase/server";
import { parseInviteState, parseMailStatus, type InviteState, type MailStatus } from "@/lib/invitations";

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
