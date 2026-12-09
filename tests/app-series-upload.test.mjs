import test from "node:test";
import assert from "node:assert/strict";
import { CONTRACT_VERSION, MAX_BYTES } from "../src/lib/app-event-upload.ts";
import { buildUpdateSeriesResponse, buildUploadSeriesResponse, parseUpdateSeriesBody, parseUploadSeriesBody, seriesDbFailure } from "../src/lib/app-series-upload.ts";

const APP = "a9000000-0000-0000-0000-0000000000b1";
const suffix = () => "abcd";
const upload = () => ({ contract_version: 1, series: { app_id: APP, name: "Temporada 2027", start_date: "2027-01-01", end_date: "2027-12-31" } });
const parse = (b) => parseUploadSeriesBody(typeof b === "string" ? b : JSON.stringify(b), suffix);

test("subir serie: acepta el cuerpo mínimo, arma el enlace y no deja pasar la plantilla", () => {
  const body = upload();
  body.series.template = { city: "Monterrey" };
  body.series.id = "a9000000-0000-0000-0000-0000000000c1";
  const r = parse(body);
  assert.equal(r.ok, true);
  assert.deepEqual(r.series, { app_id: APP, slug: "temporada-2027-abcd", name: "Temporada 2027", start_date: "2027-01-01", end_date: "2027-12-31" });
});

test("subir serie: rechaza lo inválido con su código", () => {
  const bad = (patch, status, code) => { const b = upload(); Object.assign(b.series, patch); const r = parse(b); assert.equal(r.ok, false); assert.equal(r.status, status); assert.equal(r.code, code); };
  bad({ app_id: "no-uuid" }, 400, "invalid_field");
  bad({ name: " a " }, 400, "invalid_field");
  bad({ start_date: "2027-02-30" }, 400, "invalid_field");
  bad({ end_date: "2026-12-31" }, 400, "invalid_field");
  assert.equal(parse("no es json").code, "invalid_json");
  assert.equal(parse({ ...upload(), contract_version: 2 }).status, 426);
  assert.equal(parse({ series: upload().series }).code, "invalid_body");
  assert.equal(parse({ contract_version: 1 }).code, "invalid_body");
  assert.equal(parse(" ".repeat(MAX_BYTES + 1)).status, 413);
});

test("subir serie: la respuesta distingue creada de ya existente", () => {
  assert.deepEqual(buildUploadSeriesResponse({ id: "s1", slug: "t-abcd", created: true }), { contract_version: CONTRACT_VERSION, created: true, series: { id: "s1", slug: "t-abcd" } });
  assert.equal(buildUploadSeriesResponse({ id: "s1", slug: "t-abcd", created: false }).created, false);
});

const upd = (changes, extra = {}) => parseUpdateSeriesBody(JSON.stringify({ contract_version: 1, changes, ...extra }));

test("actualizar serie: acepta nombre y fechas con from/to y recorta el nombre", () => {
  const r = upd({ name: { from: "A", to: "  Temporada Nueva " }, start_date: { from: "2027-01-01", to: "2027-02-01" }, end_date: { from: null, to: "2027-12-31" } }, { force: true });
  assert.equal(r.ok, true);
  assert.equal(r.force, true);
  assert.deepEqual(r.changes, { name: { from: "A", to: "Temporada Nueva" }, start_date: { from: "2027-01-01", to: "2027-02-01" }, end_date: { from: null, to: "2027-12-31" } });
});

test("actualizar serie: rechaza campos ajenos (plantilla, estado), formas rotas y valores inválidos", () => {
  const code = (r, c, s = 400) => { assert.equal(r.ok, false); assert.equal(r.code, c); assert.equal(r.status, s); };
  code(upd({ template: { from: null, to: "x" } }), "invalid_field");
  code(upd({ status: { from: "a", to: "b" } }), "invalid_field");
  code(upd({ name: "solo texto" }), "invalid_field");
  code(upd({ name: { to: "Algo" } }), "invalid_field");
  code(upd({ name: { from: 3, to: "Algo" } }), "invalid_field");
  code(upd({ name: { from: "A", to: "x" } }), "invalid_field");
  code(upd({ start_date: { from: null, to: "2027-13-01" } }), "invalid_field");
  code(upd({}), "invalid_body");
  code(parseUpdateSeriesBody(JSON.stringify({ contract_version: 1 })), "invalid_body");
  code(upd({ name: { from: "A", to: "Algo" } }, { force: "si" }), "invalid_field");
  code(parseUpdateSeriesBody(JSON.stringify({ contract_version: 9, changes: {} })), "version_unsupported", 426);
});

test("actualizar serie: cada resultado de la base tiene su respuesta", () => {
  assert.deepEqual(buildUpdateSeriesResponse({ outcome: "updated", fields: ["name"] }), { status: 200, body: { contract_version: 1, updated: true, fields: ["name"] } });
  assert.deepEqual(buildUpdateSeriesResponse({ outcome: "unchanged" }), { status: 200, body: { contract_version: 1, updated: false, fields: [] } });
  const conflict = buildUpdateSeriesResponse({ outcome: "changed_on_web", conflicts: [{ field: "name", current: "Web" }] });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, "changed_on_web");
  assert.deepEqual(conflict.body.conflicts, [{ field: "name", current: "Web" }]);
  const outside = buildUpdateSeriesResponse({ outcome: "events_outside_range", first_event: "2027-03-01", last_event: "2027-11-01" });
  assert.equal(outside.status, 422);
  assert.equal(outside.body.code, "events_outside_range");
  assert.equal(outside.body.first_event, "2027-03-01");
  assert.equal(buildUpdateSeriesResponse({ outcome: "not_found" }).status, 404);
  assert.equal(buildUpdateSeriesResponse({ outcome: "not_found" }).body.code, "series_not_found");
});

test("errores de la base conocidos de series", () => {
  assert.equal(seriesDbFailure("invalid_range").status, 400);
  assert.equal(seriesDbFailure('duplicate key value violates unique constraint "event_series_slug_key"').code, "slug_taken");
  assert.equal(seriesDbFailure("otra cosa"), null);
});
