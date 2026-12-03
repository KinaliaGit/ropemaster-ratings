// Invitaciones a eventos privados (KIN-753). Puro: sin red ni base, para poder probarlo.

/** Correos por envío (lo mismo que impone la base en `invite_to_event`). */
export const INVITE_MAX_BATCH = 50;
/** Invitados por evento (lo mismo que impone la base). */
export const INVITE_MAX_PER_EVENT = 200;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type ParsedEmails = { valid: string[]; invalid: string[]; tooMany: boolean };

/**
 * Lee lo que el organizador pegó: correos separados por coma, punto y coma, espacio o salto de línea. Acepta «Ana <ana@correo.com>» (se queda con lo de adentro de <>).
 * Devuelve los correos válidos (en minúsculas, sin repetidos) y lo que no parece correo, para avisarlo. `tooMany` si pasa del tope por envío.
 */
export function parseInviteEmails(raw: string): ParsedEmails {
  const tokens = String(raw ?? "").split(/[\s,;]+/).map((x) => x.replace(/^[<"'(]+|[>"')]+$/g, "").trim()).filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const token of tokens) {
    const email = token.toLowerCase();
    if (email.length <= 254 && EMAIL.test(email)) { if (!valid.includes(email)) valid.push(email); }
    else if (!invalid.includes(token)) invalid.push(token);
  }
  return { valid, invalid, tooMany: valid.length > INVITE_MAX_BATCH };
}

// ---- Sugerencias de correo al invitar (KIN-845) ----

/** Mínimo de caracteres para pedir sugerencias (lo mismo que impone la base en `suggest_invitee_emails`). */
export const SUGGEST_MIN_CHARS = 3;
/** Máximo de sugerencias que entrega la base. */
export const SUGGEST_MAX = 8;

const SEPARATOR = /[\s,;]/;

/** La palabra que se está escribiendo en el cuadro (entre separadores, alrededor del cursor), sin los adornos de «Ana <ana@…>». */
export function activeToken(text: string, caret: number): { start: number; end: number; token: string } {
  const at = Math.max(0, Math.min(caret, text.length));
  let start = at;
  while (start > 0 && !SEPARATOR.test(text[start - 1])) start--;
  let end = at;
  while (end < text.length && !SEPARATOR.test(text[end])) end++;
  return { start, end, token: text.slice(start, end).replace(/^[<"'(]+|[>"')]+$/g, "") };
}

/** Cambia la palabra [start, end) por el correo elegido, deja «, » para seguir escribiendo y devuelve dónde queda el cursor. */
export function applySuggestion(text: string, start: number, end: number, email: string): { text: string; caret: number } {
  const after = text.slice(end);
  const insert = /^[\s,;]/.test(after) ? email : `${email}, `;
  const next = text.slice(0, start) + insert + after;
  return { text: next, caret: start + insert.length };
}

export type Suggestion = { email: string; name: string | null; source: "inscrito" | "invitado" };

/** Quita de las sugerencias lo que ya está en la lista de invitados del evento o ya escrito en el cuadro. */
export function visibleSuggestions(items: Suggestion[], invited: readonly string[], typed: string): Suggestion[] {
  const skip = new Set([...invited.map((x) => x.toLowerCase()), ...parseInviteEmails(typed).valid]);
  return items.filter((x) => !skip.has(x.email.toLowerCase())).slice(0, SUGGEST_MAX);
}

/** Estado de una invitación para el organizador. Lo calcula la base (`list_event_invitations`). */
export type InviteState = "inscrita" | "en_espera" | "sin_responder" | "rechazo";
export type MailStatus = "pendiente" | "enviado" | "fallido" | "omitido";

const STATES: readonly InviteState[] = ["inscrita", "en_espera", "sin_responder", "rechazo"];
const MAILS: readonly MailStatus[] = ["pendiente", "enviado", "fallido", "omitido"];
export const parseInviteState = (v: unknown): InviteState => (STATES as readonly unknown[]).includes(v) ? (v as InviteState) : "sin_responder";
export const parseMailStatus = (v: unknown): MailStatus => (MAILS as readonly unknown[]).includes(v) ? (v as MailStatus) : "pendiente";

/** Traduce el error de la base (el texto del `raise exception`) a un código que la interfaz sabe mostrar. */
export function invitationErrorCode(message: string | undefined | null): string {
  const codes = ["not_found", "not_private", "rate_limited", "invalid_input", "too_soon", "already_enrolled", "finalized", "has_results", "closed", "invalid_reason", "no_payment"];
  return codes.find((c) => (message ?? "").includes(c)) ?? "failed";
}

/** Una invitación pendiente tal como la ven la persona invitada en el aviso emergente y en la campana. `subtitle` ya viene armado (organizador, fecha y ciudad). */
export type InviteNotice = { eventId: string; slug: string; name: string; subtitle: string; seen: boolean };

/** «Arena Los Pinos · 14 de diciembre de 2099 · Monterrey»: lo que haya, sin huecos ni separadores sueltos. */
export const inviteSubtitle = (parts: (string | null | undefined)[]): string => parts.map((p) => (p ?? "").trim()).filter(Boolean).join(" · ");

/** Qué invitación sale en el aviso emergente: la primera que todavía no se le mostró y que no cerró en esta visita. Las que ya cerró siguen en la campana. */
export function nextPopup(items: InviteNotice[], dismissed: ReadonlySet<string>): InviteNotice | null {
  return items.find((i) => !i.seen && !dismissed.has(i.eventId)) ?? null;
}

/** «Entrar» como participante; si la dirección era la de un evento, con `next` para volver a él en el mismo idioma elegido. */
export function signInHref(lang: "es" | "en", pathname: string | null): string {
  const slug = /^\/(?:es|en)\/eventos\/([A-Za-z0-9-]+)\/?$/.exec(pathname ?? "")?.[1];
  return `/${lang}/entrar?role=participante${slug ? `&next=${encodeURIComponent(`/${lang}/eventos/${slug}`)}` : ""}`;
}
