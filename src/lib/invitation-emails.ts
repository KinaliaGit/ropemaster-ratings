// Texto del correo de invitación a un evento privado (KIN-753). Puro: sin red ni base, para poder probarlo.
// El correo va al correo que escribió el organizador (la persona puede no tener cuenta todavía), así que habla en el idioma del organizador.
import type { Lang2 } from "@/lib/notify-emails";

export type InvitationMailData = { lang: Lang2; email: string; eventName: string; eventDate: string | null; place: string; organizer: string; url: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (d: string, lang: Lang2) => new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-MX", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

const T = {
  es: {
    subject: (e: string) => `Te invitaron a ${e}`,
    lead: (o: string, e: string) => (o ? `${o} te invitó al evento privado «${e}».` : `Te invitaron al evento privado «${e}».`),
    event: "Evento", date: "Fecha", place: "Lugar", by: "Organiza", button: "Ver el evento",
    how: (m: string) => `Para verlo, inicia sesión (o crea tu cuenta) con este correo: ${m}. Desde ahí puedes inscribirte o rechazar la invitación.`,
    ignore: "Si no esperabas esta invitación, ignora este correo.",
  },
  en: {
    subject: (e: string) => `You were invited to ${e}`,
    lead: (o: string, e: string) => (o ? `${o} invited you to the private event “${e}”.` : `You were invited to the private event “${e}”.`),
    event: "Event", date: "Date", place: "Place", by: "Organizer", button: "View the event",
    how: (m: string) => `To see it, sign in (or create your account) with this email: ${m}. From there you can register or decline the invitation.`,
    ignore: "If you were not expecting this invitation, ignore this email.",
  },
} as const;

/** Asunto, texto y HTML de la invitación. Todo lo que escribió el organizador (nombre del evento, lugar, su nombre) va escapado en el HTML. */
export function buildInvitationEmail(d: InvitationMailData): { subject: string; text: string; html: string } {
  const t = T[d.lang];
  const rows: [string, string][] = [[t.event, d.eventName]];
  if (d.eventDate) rows.push([t.date, fmt(d.eventDate, d.lang)]);
  if (d.place) rows.push([t.place, d.place]);
  if (d.organizer) rows.push([t.by, d.organizer]);
  const text = [t.lead(d.organizer, d.eventName), "", ...rows.map(([a, b]) => `${a}: ${b}`), "", `${t.button}: ${d.url}`, "", t.how(d.email), t.ignore].join("\n");
  const html = `<p>${esc(t.lead(d.organizer, d.eventName))}</p><ul>${rows.map(([a, b]) => `<li><strong>${esc(a)}:</strong> ${esc(b)}</li>`).join("")}</ul>`
    + `<p><a href="${esc(d.url)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#141311;color:#ffffff;text-decoration:none">${esc(t.button)}</a></p>`
    + `<p>${esc(t.how(d.email))}</p><p style="color:#6b6b66">${esc(t.ignore)}</p>`;
  return { subject: t.subject(d.eventName), text, html };
}

// KIN-886: invitación a una SERIE privada. Un solo correo por serie (no uno por evento): da acceso a todos sus eventos privados.
export type SeriesInvitationMailData = { lang: Lang2; email: string; seriesName: string; startDate: string; endDate: string; organizer: string; url: string };

const S = {
  es: {
    subject: (s: string) => `Te invitaron a la serie ${s}`,
    lead: (o: string, s: string) => (o ? `${o} te invitó a la serie «${s}».` : `Te invitaron a la serie «${s}».`),
    series: "Serie", dates: "Fechas", by: "Organiza", button: "Ver la serie",
    how: (m: string) => `Con esta invitación verás todos los eventos privados de la serie. Inicia sesión (o crea tu cuenta) con este correo: ${m}. Desde ahí puedes inscribirte o rechazar cada evento.`,
  },
  en: {
    subject: (s: string) => `You were invited to the ${s} series`,
    lead: (o: string, s: string) => (o ? `${o} invited you to the series “${s}”.` : `You were invited to the series “${s}”.`),
    series: "Series", dates: "Dates", by: "Organizer", button: "View the series",
    how: (m: string) => `This invitation lets you see every private event in the series. Sign in (or create your account) with this email: ${m}. From there you can register for or decline each event.`,
  },
} as const;

export function buildSeriesInvitationEmail(d: SeriesInvitationMailData): { subject: string; text: string; html: string } {
  const t = S[d.lang];
  const rows: [string, string][] = [[t.series, d.seriesName], [t.dates, `${fmt(d.startDate, d.lang)} - ${fmt(d.endDate, d.lang)}`]];
  if (d.organizer) rows.push([t.by, d.organizer]);
  const ignore = T[d.lang].ignore;
  const text = [t.lead(d.organizer, d.seriesName), "", ...rows.map(([a, b]) => `${a}: ${b}`), "", `${t.button}: ${d.url}`, "", t.how(d.email), ignore].join("\n");
  const html = `<p>${esc(t.lead(d.organizer, d.seriesName))}</p><ul>${rows.map(([a, b]) => `<li><strong>${esc(a)}:</strong> ${esc(b)}</li>`).join("")}</ul>`
    + `<p><a href="${esc(d.url)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#141311;color:#ffffff;text-decoration:none">${esc(t.button)}</a></p>`
    + `<p>${esc(t.how(d.email))}</p><p style="color:#6b6b66">${esc(ignore)}</p>`;
  return { subject: t.subject(d.seriesName), text, html };
}
