import test from "node:test";
import assert from "node:assert/strict";
import { CONTRACT_VERSION, MAX_BYTES, buildUpdateEventResponse, buildUploadEventResponse, dbFailure, parseUpdateEventBody, parseUploadEventBody, slugFrom } from "../src/lib/app-event-upload.ts";

const EVENT = "a9000000-0000-0000-0000-0000000000a1";
const SERIES = "a9000000-0000-0000-0000-0000000000b1";
const suffix = () => "abcd";
const base = () => ({
  contract_version: 1,
  event: { app_id: EVENT, name: "Lazada de Año Nuevo", date: "2026-12-31", venue: "Lienzo Charro", disciplines: ["lazo"], draw_type: "lazada_sorteada", lazada_shots_per_package: 4, rounds: 4, max_roper_rating: 6.5, max_team_rating: 12, entry_fee_cents: 50000 },
  series: { app_id: SERIES, name: "Temporada 2026", start_date: "2026-01-01", end_date: "2026-12-31" },
});
const parse = (body) => parseUploadEventBody(JSON.stringify(body), suffix);
const fails = (body, status, code) => { const r = parse(body); assert.equal(r.ok, false); assert.equal(r.status, status); assert.equal(r.code, code); };
const withEvent = (patch) => { const b = base(); Object.assign(b.event, patch); return b; };

test("un cuerpo completo se lee y arma los enlaces con el sufijo", () => {
  const r = parse(base());
  assert.equal(r.ok, true);
  assert.equal(r.event.slug, "lazada-de-ano-nuevo-abcd");
  assert.equal(r.series.slug, "temporada-2026-abcd");
  assert.equal(r.event.shots, 4);
  assert.deepEqual(r.event.disciplines, ["lazo"]);
});

test("el evento individual (series null o ausente) se acepta y no inventa una serie (KIN-922)", () => {
  const a = base(); a.series = null;
  const ra = parse(a); assert.equal(ra.ok, true); assert.equal(ra.series, null); assert.equal(ra.event.slug, "lazada-de-ano-nuevo-abcd");
  const b = base(); delete b.series;
  const rb = parse(b); assert.equal(rb.ok, true); assert.equal(rb.series, null);
});

test("con series, un valor que no es objeto o con datos malos sigue rechazándose", () => {
  const a = base(); a.series = "x"; fails(a, 400, "invalid_body");
  const b = base(); b.series = []; fails(b, 400, "invalid_body");
});

test("round_robin sin topes ni cuota ni tiros", () => {
  const r = parse(withEvent({ draw_type: "round_robin", lazada_shots_per_package: null, max_roper_rating: null, max_team_rating: null, entry_fee_cents: undefined }));
  assert.equal(r.ok, true);
  assert.equal(r.event.shots, null);
  assert.equal(r.event.entry_fee_cents, 0);
});

test("rondas: opcionales, entero de 1 a 10", () => {
  assert.equal(parse(base()).event.rounds, 4);
  assert.equal(parse(withEvent({ rounds: undefined })).event.rounds, null);
  assert.equal(parse(withEvent({ rounds: null })).event.rounds, null);
  for (const bad of [0, 11, 2.5, "3", -1]) fails(withEvent({ rounds: bad }), 400, "invalid_field");
});

test("los tiros por paquete solo existen en lazada_sorteada", () => {
  fails(withEvent({ draw_type: "round_robin", lazada_shots_per_package: 3 }), 400, "invalid_field");
  fails(withEvent({ lazada_shots_per_package: 0 }), 400, "invalid_field");
  fails(withEvent({ lazada_shots_per_package: 1000 }), 400, "invalid_field");
  fails(withEvent({ lazada_shots_per_package: 2.5 }), 400, "invalid_field");
});

test("tipo de sorteo, modalidad, fecha, nombre y uuid inválidos", () => {
  fails(withEvent({ draw_type: "cyclic" }), 400, "invalid_field");
  fails(withEvent({ disciplines: ["barriles"] }), 400, "invalid_field");
  fails(withEvent({ disciplines: [] }), 400, "invalid_field");
  fails(withEvent({ date: "2026-02-30" }), 400, "invalid_field");
  fails(withEvent({ date: "31/12/2026" }), 400, "invalid_field");
  fails(withEvent({ name: "   " }), 400, "invalid_field");
  fails(withEvent({ app_id: "no-es-uuid" }), 400, "invalid_field");
});

test("topes de rating y cuota", () => {
  fails(withEvent({ max_roper_rating: 10.5 }), 400, "invalid_field");
  fails(withEvent({ max_team_rating: 21 }), 400, "invalid_field");
  fails(withEvent({ max_team_rating: -1 }), 400, "invalid_field");
  fails(withEvent({ entry_fee_cents: -5 }), 400, "invalid_field");
  fails(withEvent({ entry_fee_cents: 10.5 }), 400, "invalid_field");
  assert.equal(parse(withEvent({ max_team_rating: 12.34 })).event.max_team_rating, 12.3);
});

test("serie inválida: id, nombre y fechas", () => {
  const bad = (patch) => { const b = base(); Object.assign(b.series, patch); fails(b, 400, "invalid_field"); };
  bad({ app_id: "x" }); bad({ name: "A" }); bad({ start_date: "2026-12-31", end_date: "2026-01-01" }); bad({ end_date: "mañana" });
});

test("series.id (id de la web) es opcional y debe ser UUID", () => {
  assert.equal(parse(base()).series.id, null);
  const ok = base(); ok.series.id = "5e000000-0000-0000-0000-0000000000F1"; assert.equal(parse(ok).series.id, "5e000000-0000-0000-0000-0000000000f1");
  const bad = base(); bad.series.id = "x"; fails(bad, 400, "invalid_field");
  assert.equal(dbFailure("series_not_found").code, "series_not_found");
});

test("versión del contrato y forma del cuerpo", () => {
  fails({ ...base(), contract_version: 2 }, 426, "version_unsupported");
  const noVersion = base(); delete noVersion.contract_version; fails(noVersion, 400, "invalid_body");
  const noEvent = base(); delete noEvent.event; fails(noEvent, 400, "invalid_body");
  assert.equal(parseUploadEventBody("{", suffix).code, "invalid_json");
  assert.equal(parseUploadEventBody("[]", suffix).code, "invalid_body");
  const huge = parseUploadEventBody(JSON.stringify({ ...base(), pad: "x".repeat(MAX_BYTES) }), suffix);
  assert.equal(huge.status, 413);
});

test("el enlace no lleva acentos ni símbolos y siempre tiene forma válida para la base", () => {
  assert.equal(slugFrom("¡Año Nuevo, Ñandú!", "q1w2", "evento"), "ano-nuevo-nandu-q1w2");
  assert.match(slugFrom("???", "q1w2", "evento"), /^evento-q1w2$/);
  assert.match(slugFrom("a".repeat(200), "q1w2", "evento"), /^[a-z0-9-]{3,60}$/);
});

test("la respuesta sale con el contrato y el evento siempre como borrador", () => {
  const created = buildUploadEventResponse({ r_event_id: "e1", r_event_slug: "s", r_event_created: true, r_series_id: "s1", r_series_slug: "ss", r_series_created: false });
  assert.deepEqual(created, { contract_version: CONTRACT_VERSION, created: true, full_event: true, event: { id: "e1", slug: "s", status: "borrador" }, series: { id: "s1", slug: "ss", created: false } });
  assert.equal(buildUploadEventResponse({ r_event_id: "e1", r_event_slug: "s", r_event_created: false, r_series_id: null, r_series_slug: null, r_series_created: false }).series, null);
});

test("errores de la base que son de datos y no del servidor", () => {
  assert.equal(dbFailure("outside_series").code, "outside_series");
  assert.equal(dbFailure("series_full").status, 422);
  assert.equal(dbFailure("duplicate key value violates unique constraint \"events_slug_key\"").code, "slug_taken");
  assert.equal(dbFailure("connection refused"), null);
});

test("el ejemplo versionado del contrato (cuerpo y respuesta) cumple el contrato", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const read = (name) => readFileSync(fileURLToPath(new URL(`../docs/sync-examples/${name}`, import.meta.url)), "utf8");
  const parsed = parseUploadEventBody(read("evento-subida.request.json"), suffix);
  assert.equal(parsed.ok, true, parsed.error);
  const response = JSON.parse(read("evento-subida.response.json"));
  assert.deepEqual(Object.keys(buildUploadEventResponse({ r_event_id: response.event.id, r_event_slug: response.event.slug, r_event_created: true, r_series_id: response.series.id, r_series_slug: response.series.slug, r_series_created: true })), Object.keys(response));
  assert.equal(response.event.status, "borrador");
});

test("el ejemplo versionado del evento individual (sin series) cumple el contrato (KIN-922)", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const text = readFileSync(fileURLToPath(new URL("../docs/sync-examples/evento-subida-individual.request.json", import.meta.url)), "utf8");
  assert.equal(JSON.parse(text).series, undefined);
  const parsed = parseUploadEventBody(text, suffix);
  assert.equal(parsed.ok, true, parsed.error);
  assert.equal(parsed.series, null);
});

// ---- Actualizar un evento ya subido (KIN-923)
const upd = (patch = {}) => ({ contract_version: 1, changes: { name: { from: "A", to: "B" } }, ...patch });
const parseUpd = (body) => parseUpdateEventBody(typeof body === "string" ? body : JSON.stringify(body));
const failsUpd = (body, status, code) => { const r = parseUpd(body); assert.equal(r.ok, false, JSON.stringify(r)); assert.equal(r.status, status); assert.equal(r.code, code); };

test("actualizar: un cuerpo válido trae solo los campos cambiados con from y to, y force es falso por omisión", () => {
  const r = parseUpd(upd({ changes: { name: { from: "A", to: "  B  " }, date: { from: "2026-01-01", to: "2026-02-02" }, rounds: { from: 3, to: 4 }, max_roper_rating: { from: null, to: 6.54 }, venue: { from: "X", to: null }, entry_fee_cents: { from: 100, to: 200 } } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.changes, { name: { from: "A", to: "B" }, date: { from: "2026-01-01", to: "2026-02-02" }, rounds: { from: 3, to: 4 }, max_roper_rating: { from: null, to: 6.5 }, venue: { from: "X", to: "" }, entry_fee_cents: { from: 100, to: 200 } });
  assert.equal(r.force, false);
  assert.equal(parseUpd(upd({ force: true })).force, true);
});

test("actualizar: cuerpo, versión y campos malos se rechazan", () => {
  assert.equal(parseUpdateEventBody("no es json").code, "invalid_json");
  failsUpd([], 400, "invalid_body");
  failsUpd({ changes: {} }, 400, "invalid_body");
  failsUpd(upd({ contract_version: 2 }), 426, "version_unsupported");
  failsUpd(upd({ changes: {} }), 400, "invalid_body");
  failsUpd(upd({ changes: [] }), 400, "invalid_body");
  failsUpd(upd({ force: "si" }), 400, "invalid_field");
  failsUpd(upd({ changes: { status: { from: "borrador", to: "publicado" } } }), 400, "invalid_field"); // la app nunca cambia estado
  failsUpd(upd({ changes: { visibility: { from: "publico", to: "privado" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { name: { to: "B" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { name: { from: {}, to: "B" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { name: { from: "A", to: "" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { date: { from: null, to: "2026-02-30" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { rounds: { from: 3, to: 11 } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { max_team_rating: { from: 1, to: 21 } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { draw_type: { from: "round_robin", to: "sequential" } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { shots: { from: 3, to: 1000 } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { entry_fee_cents: { from: 1, to: -1 } } }), 400, "invalid_field");
  failsUpd(upd({ changes: { draw_type: { from: "lazada_sorteada", to: "round_robin" }, shots: { from: 3, to: 4 } } }), 400, "invalid_field");
  assert.equal(parseUpdateEventBody("x".repeat(MAX_BYTES + 1)).code, "payload_too_large");
});

test("actualizar: cada resultado de la base tiene su respuesta y su código HTTP", () => {
  assert.deepEqual(buildUpdateEventResponse({ outcome: "updated", fields: ["name"] }), { status: 200, body: { contract_version: 1, updated: true, fields: ["name"] } });
  assert.deepEqual(buildUpdateEventResponse({ outcome: "unchanged" }), { status: 200, body: { contract_version: 1, updated: false, fields: [] } });
  const conflict = buildUpdateEventResponse({ outcome: "changed_on_web", conflicts: [{ field: "name", current: "Web" }] });
  assert.equal(conflict.status, 409); assert.equal(conflict.body.code, "changed_on_web"); assert.deepEqual(conflict.body.conflicts, [{ field: "name", current: "Web" }]);
  assert.equal(buildUpdateEventResponse({ outcome: "event_finished" }).status, 409);
  const locked = buildUpdateEventResponse({ outcome: "fields_locked", fields: [{ field: "shots", reason: "has_registrations" }] });
  assert.equal(locked.status, 422); assert.equal(locked.body.code, "fields_locked");
  assert.equal(buildUpdateEventResponse({ outcome: "not_found" }).status, 404);
  const sides = buildUpdateEventResponse({ outcome: "capacity_sides" });
  assert.equal(sides.status, 422); assert.equal(sides.body.code, "capacity_sides");
  assert.equal(dbFailure("rounds_locked").code, "fields_locked");
});

test("el ejemplo versionado de actualizar cumple el contrato (KIN-923)", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const read = (name) => readFileSync(fileURLToPath(new URL(`../docs/sync-examples/${name}`, import.meta.url)), "utf8");
  const parsed = parseUpdateEventBody(read("evento-actualizar.request.json"));
  assert.equal(parsed.ok, true, parsed.error);
  assert.deepEqual(Object.keys(parsed.changes), ["name", "date", "rounds"]);
  const conflict = JSON.parse(read("evento-actualizar-conflicto.response.json"));
  assert.deepEqual(buildUpdateEventResponse({ outcome: "changed_on_web", conflicts: conflict.conflicts }).body, { code: conflict.code, error: conflict.error, conflicts: conflict.conflicts });
});

// KIN-944: lo demás que la app sabe del evento.
test("ciudad, cupos, Short Go y paquetes permitidos se leen; sin ellos el evento nace como antes", () => {
  const plain = parse(base()).event;
  assert.deepEqual([plain.city, plain.capacity, plain.capacity_headers, plain.capacity_heelers, plain.short_go, plain.lazada_allowed_halves, plain.lazada_halves_enabled], ["", null, null, null, true, null, false]);
  const full = parse(withEvent({ city: " Saltillo ", capacity: 40, capacity_headers: 20, capacity_heelers: 0, short_go: false, lazada_allowed_halves: [3, 2, 2], lazada_halves_enabled: true })).event;
  assert.deepEqual([full.city, full.capacity, full.capacity_headers, full.capacity_heelers, full.short_go, full.lazada_allowed_halves, full.lazada_halves_enabled], ["Saltillo", 40, 20, 0, false, [2, 3], true]);
});

test("cupos y paquetes que no cuadran se rechazan", () => {
  fails(withEvent({ capacity: 0 }), 400, "invalid_field");
  fails(withEvent({ capacity: 10, capacity_headers: 11 }), 400, "invalid_field");
  fails(withEvent({ short_go: "no" }), 400, "invalid_field");
  fails(withEvent({ lazada_allowed_halves: [0] }), 400, "invalid_field");
  fails(withEvent({ draw_type: "round_robin", lazada_shots_per_package: null, lazada_allowed_halves: [2] }), 400, "invalid_field");
});

test("los campos nuevos se pueden actualizar con from y to", () => {
  const changes = { city: { from: "", to: "Saltillo" }, capacity: { from: null, to: 40 }, short_go: { from: true, to: false }, allowed_halves: { from: null, to: [4, 2] } };
  const r = parseUpdateEventBody(JSON.stringify({ contract_version: 1, changes }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.changes.allowed_halves.to, [2, 4]);
  assert.equal(r.changes.short_go.to, false);
  assert.equal(parseUpdateEventBody(JSON.stringify({ contract_version: 1, changes: { short_go: { from: true, to: null } } })).ok, false);
});
