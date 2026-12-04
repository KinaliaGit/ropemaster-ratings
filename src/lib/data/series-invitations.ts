import { createServerSupabase } from "@/lib/supabase/server";
import { parseSeriesInviteState, type SeriesInvitee } from "@/lib/series-invitations";

// KIN-886: invitados de una serie, del lado del organizador. Con SU sesión y sin caché: la base comprueba que la serie sea suya
// (una serie ajena contesta `not_found`, que aquí se vuelve una lista vacía).
type Raw = { email: string; state: string; mail_status: string; created_at: string; enrolled_events: number };

export async function listSeriesInvitees(seriesUuid: string): Promise<SeriesInvitee[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("list_series_invitations", { p_series: seriesUuid });
  if (error) return [];
  return ((data ?? []) as Raw[]).map((r) => ({ email: r.email, state: parseSeriesInviteState(r.state), mailFailed: r.mail_status === "fallido", enrolledEvents: Number(r.enrolled_events) || 0, createdAt: r.created_at }));
}
