import test from "node:test";
import assert from "node:assert/strict";
import { INVITE_MAX_BATCH, invitationErrorCode, inviteSubtitle, nextPopup, parseInviteEmails, parseInviteState, parseMailStatus } from "../src/lib/invitations.ts";
import { buildInvitationEmail } from "../src/lib/invitation-emails.ts";

test("parseInviteEmails: separa por coma, punto y coma, espacio y salto de línea", () => {
  const r = parseInviteEmails("ana@correo.com, luis@correo.com;maria@correo.com\npedro@correo.com  juan@correo.com");
  assert.deepEqual(r.valid, ["ana@correo.com", "luis@correo.com", "maria@correo.com", "pedro@correo.com", "juan@correo.com"]);
  assert.deepEqual(r.invalid, []);
  assert.equal(r.tooMany, false);
});

test("parseInviteEmails: minúsculas, sin repetidos y sin espacios", () => {
  assert.deepEqual(parseInviteEmails("  ANA@Correo.com , ana@correo.com ").valid, ["ana@correo.com"]);
});

test("parseInviteEmails: acepta «Nombre <correo>» y lo que no parece correo se avisa aparte", () => {
  const r = parseInviteEmails("Ana <ana@correo.com>, sin-arroba, otro@sin-punto");
  assert.deepEqual(r.valid, ["ana@correo.com"]);
  assert.deepEqual(r.invalid, ["Ana", "sin-arroba", "otro@sin-punto"]);
});

test("parseInviteEmails: vacío, nulo y solo separadores dan lista vacía", () => {
  for (const raw of ["", "   ", ",;\n", null, undefined]) assert.deepEqual(parseInviteEmails(raw), { valid: [], invalid: [], tooMany: false });
});

test("parseInviteEmails: más de 50 correos válidos marca tooMany (la base lo vuelve a comprobar)", () => {
  const many = Array.from({ length: INVITE_MAX_BATCH + 1 }, (_, i) => `p${i}@correo.com`).join(",");
  assert.equal(parseInviteEmails(many).tooMany, true);
  assert.equal(parseInviteEmails(many.split(",").slice(0, INVITE_MAX_BATCH).join(",")).tooMany, false);
});

test("parseInviteEmails: un correo de más de 254 caracteres no es válido", () => {
  const long = `${"a".repeat(250)}@x.com`;
  assert.deepEqual(parseInviteEmails(long), { valid: [], invalid: [long], tooMany: false });
});

test("parseInviteState y parseMailStatus: lo desconocido cae al valor seguro", () => {
  assert.equal(parseInviteState("inscrita"), "inscrita");
  assert.equal(parseInviteState("loquesea"), "sin_responder");
  assert.equal(parseMailStatus("fallido"), "fallido");
  assert.equal(parseMailStatus(null), "pendiente");
});

test("invitationErrorCode: traduce el texto de la base y lo raro es 'failed'", () => {
  assert.equal(invitationErrorCode("not_found"), "not_found");
  assert.equal(invitationErrorCode("error: too_soon"), "too_soon");
  assert.equal(invitationErrorCode("already_enrolled"), "already_enrolled");
  assert.equal(invitationErrorCode("boom"), "failed");
  assert.equal(invitationErrorCode(undefined), "failed");
});

const base = { email: "ana@correo.com", eventName: "Lazada de Primavera", eventDate: "2099-12-14", place: "Arena Los Pinos, Monterrey", organizer: "Arena Los Pinos", url: "https://ropemaster.test/eventos/lazada" };

test("buildInvitationEmail (es): asunto, enlace, correo invitado y datos del evento", () => {
  const m = buildInvitationEmail({ ...base, lang: "es" });
  assert.equal(m.subject, "Te invitaron a Lazada de Primavera");
  assert.match(m.text, /Arena Los Pinos te invitó al evento privado «Lazada de Primavera»/);
  assert.match(m.text, /Ver el evento: https:\/\/ropemaster\.test\/eventos\/lazada/);
  assert.match(m.text, /con este correo: ana@correo\.com/);
  assert.match(m.text, /Fecha: 14 de diciembre de 2099/);
  assert.match(m.html, /href="https:\/\/ropemaster\.test\/eventos\/lazada"/);
});

test("buildInvitationEmail (en): mismo contenido en inglés", () => {
  const m = buildInvitationEmail({ ...base, lang: "en" });
  assert.equal(m.subject, "You were invited to Lazada de Primavera");
  assert.match(m.text, /invited you to the private event/);
  assert.match(m.text, /View the event: https:\/\/ropemaster\.test\/eventos\/lazada/);
  assert.match(m.text, /Date: December 14, 2099/);
});

test("buildInvitationEmail: lo que escribió el organizador va escapado en el HTML y sin fecha ni organizador no se rompe", () => {
  const m = buildInvitationEmail({ ...base, lang: "es", eventName: "<img src=x onerror=alert(1)>", organizer: "A & B", place: "", eventDate: null });
  assert.ok(!m.html.includes("<img"), "el nombre del evento no se mete como HTML");
  assert.ok(m.html.includes("&lt;img"));
  assert.ok(m.html.includes("A &amp; B"));
  assert.ok(!m.text.includes("Fecha:") && !m.text.includes("Lugar:"));
  const anon = buildInvitationEmail({ ...base, lang: "es", organizer: "" });
  assert.match(anon.text, /^Te invitaron al evento privado «Lazada de Primavera»\./);
});

test("buildInvitationEmail: una dirección con comillas no rompe el atributo href", () => {
  const m = buildInvitationEmail({ ...base, lang: "es", url: 'https://ropemaster.test/eventos/x"onmouseover="alert(1)' });
  assert.ok(!m.html.includes('x"onmouseover'), "la comilla queda escapada");
});

const notice = (id, seen = false) => ({ eventId: id, slug: `ev-${id}`, name: `Evento ${id}`, subtitle: "", seen });

test("inviteSubtitle: junta lo que haya con · y sin huecos ni separadores sueltos", () => {
  assert.equal(inviteSubtitle(["Arena Los Pinos", "14 de diciembre de 2099", "Monterrey"]), "Arena Los Pinos · 14 de diciembre de 2099 · Monterrey");
  assert.equal(inviteSubtitle([null, "14 de diciembre", undefined, "  "]), "14 de diciembre");
  assert.equal(inviteSubtitle([null, undefined, ""]), "");
});

test("nextPopup: sale la primera invitación que todavía no se mostró", () => {
  assert.equal(nextPopup([notice("a", true), notice("b"), notice("c")], new Set())?.eventId, "b");
});

test("nextPopup: lo que se cerró en esta visita no vuelve a salir, y pasa a la siguiente", () => {
  assert.equal(nextPopup([notice("b"), notice("c")], new Set(["b"]))?.eventId, "c");
});

test("nextPopup: sin pendientes sin mostrar (todas vistas o cerradas, o ninguna) no sale nada", () => {
  assert.equal(nextPopup([notice("a", true), notice("b", true)], new Set()), null);
  assert.equal(nextPopup([notice("b")], new Set(["b"])), null);
  assert.equal(nextPopup([], new Set()), null);
});
