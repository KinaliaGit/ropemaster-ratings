"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { getSession } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { buildSeriesInvitationEmail } from "@/lib/invitation-emails";
import { invitationErrorCode, parseInviteEmails } from "@/lib/invitations";
import type { Lang2 } from "@/lib/notify-emails";

// Invitaciones a una serie (KIN-886). La base decide TODO lo que importa (que la serie sea suya, los topes y el reparto a cada evento privado); aquí se valida lo que
// viene del formulario, se manda UN correo por serie y se anota si salió. Un correo que falla NUNCA deshace la invitación.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lang2 = (v: string): Lang2 => (v === "en" ? "en" : "es");

async function organizerClient() {
  const s = await getSession();
  if ((s?.role !== "organizador" || !s.verified) && !s?.isAdmin) return null;
  return createServerSupabase();
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export type SeriesInviteResult =
  | { ok: true; created: number; already: number; invalid: string[]; overLimit: number; mailFailed: number }
  | { ok: false; error: "unauthorized" | "nothing" | "too_many" | "not_found" | "invalid_input" | "failed"; invalid?: string[] };

// Invita uno o varios correos a la serie (los que el organizador escribió o pegó).
export async function inviteToSeriesAction(seriesId: string, langRaw: string, raw: string): Promise<SeriesInviteResult> {
  const supabase = await organizerClient();
  if (!supabase) return { ok: false, error: "unauthorized" };
  if (!UUID.test(seriesId)) return { ok: false, error: "not_found" };
  const parsed = parseInviteEmails(raw);
  if (parsed.valid.length === 0) return { ok: false, error: "nothing", invalid: parsed.invalid };
  if (parsed.tooMany) return { ok: false, error: "too_many" };
  const { data, error } = await supabase.rpc("invite_to_series", { p_series: seriesId, p_emails: parsed.valid });
  if (error) {
    const code = invitationErrorCode(error.message);
    return { ok: false, error: code === "not_found" || code === "invalid_input" ? code : "failed" };
  }
  const outcomes = (data ?? []) as { invited_email: string; outcome: string }[];
  const created = outcomes.filter((o) => o.outcome === "creada").map((o) => o.invited_email);
  let mailFailed = 0;
  if (created.length > 0) {
    // Los datos de la serie para el correo, con la sesión del organizador (RLS: solo si la serie es suya).
    const { data: s } = await supabase.from("event_series").select("slug, name, start_date, end_date, organizer_name").eq("id", seriesId).maybeSingle<{ slug: string; name: string; start_date: string; end_date: string; organizer_name: string | null }>();
    const base = await origin();
    const lang = lang2(langRaw);
    const results = s ? await Promise.all(created.map(async (email) => {
      const mail = buildSeriesInvitationEmail({ lang, email, seriesName: s.name, startDate: s.start_date, endDate: s.end_date, organizer: s.organizer_name ?? "", url: `${base}/series/${s.slug}` });
      const sent = await sendEmail({ to: email, ...mail }).catch(() => false);
      await supabase.rpc("set_series_invitation_mail_status", { p_series: seriesId, p_email: email, p_sent: sent });
      return sent;
    })) : created.map(() => false);
    mailFailed = results.filter((ok) => !ok).length;
  }
  updateTag("registrations");
  updateTag("events");
  return {
    ok: true, created: created.length, already: outcomes.filter((o) => o.outcome === "ya_invitada").length,
    invalid: [...parsed.invalid, ...outcomes.filter((o) => o.outcome === "invalida").map((o) => o.invited_email)],
    overLimit: outcomes.filter((o) => o.outcome === "limite").length, mailFailed,
  };
}

// Quita de la serie a los invitados marcados (formulario de la pantalla de invitados). Borra solo lo que repartió la serie; quien ya está inscrito conserva ese evento.
export async function removeSeriesInviteesAction(formData: FormData) {
  const l = formData.get("lang") === "en" ? "en" : "es";
  const slug = String(formData.get("slug") ?? "").slice(0, 80);
  const seriesId = String(formData.get("seriesId") ?? "");
  const emails = [...new Set(formData.getAll("emails").map((v) => String(v).trim().toLowerCase()).filter(Boolean))].slice(0, 200);
  const back = (query: string) => redirect(`/${l}/organizador/series/${slug}/invitados?${query}`);
  const supabase = await organizerClient();
  if (!supabase || !UUID.test(seriesId)) return back("quitados=0");
  if (emails.length === 0) return back("quitados=ninguno");
  let removed = 0;
  for (const email of emails) {
    const { error } = await supabase.rpc("remove_series_invitation", { p_series: seriesId, p_email: email });
    if (!error) removed++;
  }
  updateTag("registrations");
  updateTag("events");
  back(`quitados=${removed}`);
}
