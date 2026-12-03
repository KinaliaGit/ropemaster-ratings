// KIN-841: la inscripción era lenta por viajes a la base en cadena. Estas pruebas cuidan que no vuelvan: leen el código como texto
// (los módulos usan el alias «@/», que Node no resuelve). El comportamiento (sin duplicados, cupo exacto, espera, privados, «Ambos», paquetes)
// se comprobó contra el Supabase de pruebas; aquí solo se fija la forma de las lecturas.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("la sesión lee perfil, admins y my_roper_id juntos, no en cadena", () => {
  const s = src("lib/session.ts");
  const all = s.match(/Promise\.all\(\[([\s\S]*?)\]\);/)?.[1] ?? "";
  assert.match(all, /from\("profiles"\)/);
  assert.match(all, /from\("admins"\)/);
  assert.match(all, /rpc\("my_roper_id"\)/);
  assert.equal((s.match(/rpc\("my_roper_id"\)/g) ?? []).length, 1, "my_roper_id se pide una sola vez");
});

test("la página de inscribirse lee el evento y la sesión a la vez y no trae todas mis inscripciones", () => {
  const p = src("app/[lang]/eventos/[id]/inscribirse/page.tsx");
  assert.match(p, /Promise\.all\(\[getEventForEnrollment\(id\), getSession\(\)\]\)/);
  assert.match(p, /isEnrolledOrWaiting\(e\.uuid, s\.roperId\)/);
  assert.doesNotMatch(p, /listMyRegistrations|listMyWaitlist/);
});

test("«ya inscrito» es una consulta mínima, filtrada por mi perfil de lazador, a inscripciones y a espera", () => {
  const r = src("lib/data/registrations.ts");
  const fn = r.slice(r.indexOf("export async function isEnrolledOrWaiting"));
  const body = fn.slice(0, fn.indexOf("\n}\n"));
  assert.match(body, /from\("registrations"\)\.select\("id"\)\.eq\("event_id", eventUuid\)\.eq\("roper_id", roperId\)/);
  assert.match(body, /from\("event_waitlist"\)\.select\("id"\)\.eq\("event_id", eventUuid\)\.eq\("roper_id", roperId\)/);
  assert.match(body, /Promise\.all/);
});

test("la acción de inscribirse lee la sesión y el evento a la vez y conserva el orden de las comprobaciones", () => {
  const a = src("lib/registration-actions.ts");
  const i = a.indexOf("Promise.all([getSession(), getEventForEnrollment(slug)])");
  assert.ok(i > 0, "sesión y evento en paralelo");
  const after = a.slice(i, i + 900);
  assert.ok(after.indexOf("if (!s) redirect") < after.indexOf("if (!s.hasRoper)"), "sin sesión antes que sin perfil");
  assert.ok(after.indexOf("if (!s.hasRoper)") < after.indexOf("invalid_category"), "sin perfil antes que categoría inválida");
});

test("el botón de inscribirse se desactiva mientras se envía (doble clic) y tiene su texto en es y en", () => {
  const b = src("components/EnrollSubmit.tsx");
  assert.match(b, /useFormStatus/);
  assert.match(b, /disabled=\{busy\}/);
  for (const lang of ["es", "en"]) assert.match(src(`dictionaries/${lang}.ts`), /\bsubmit: "[^"]*", sending: "[^"]+"/, `${lang}: enroll.sending`);
  assert.match(src("app/[lang]/eventos/[id]/inscribirse/page.tsx"), /<EnrollSubmit label=\{full \? t\.enroll\.joinWaitlist : t\.enroll\.submit\} pending=\{t\.enroll\.sending\} \/>/);
});
