import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTRACT_VERSION, MAX_ROPERS, buildRosterResponse, parseRosterBody } from "../src/lib/app-roster-upload.ts";

const A = "a9000000-0000-0000-0000-0000000000c1";
const roper = (patch = {}) => ({ app_id: A, name: "Juan Pérez", email: " Juan@Example.com ", role: "both", ...patch });
const parse = (ropers, extra = {}) => parseRosterBody(JSON.stringify({ contract_version: 1, ropers, ...extra }));

test("un roster se lee: correo en minúsculas, sin paquetes = 0", () => {
  const r = parse([roper()]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.ropers[0], { app_id: A, name: "Juan Pérez", email: "juan@example.com", global_id: null, role: "both", header_halves: 0, heeler_halves: 0 });
});

test("sin correo también se acepta el cuerpo: la base contesta email_required para esa persona", () => {
  assert.equal(parse([roper({ email: null })]).ok, true);
});

test("cuerpos malos se rechazan completos", () => {
  for (const ropers of [[], [roper(), roper()], [roper({ role: "x" })], [roper({ name: " " })], [roper({ header_halves: 1.5 })], [roper({ global_id: "no" })], Array.from({ length: MAX_ROPERS + 1 }, () => roper())]) {
    assert.equal(parse(ropers).ok, false);
  }
  assert.equal(parse([roper()], { contract_version: 2 }).status, 426);
});

test("la respuesta sigue el resultado de la base", () => {
  assert.equal(buildRosterResponse({ outcome: "ok", results: [] }, A).body.contract_version, CONTRACT_VERSION);
  assert.equal(buildRosterResponse({ outcome: "not_found" }, A).status, 404);
  assert.equal(buildRosterResponse({ outcome: "event_finished" }, A).status, 409);
  assert.equal(buildRosterResponse({ outcome: "several_categories" }, A).status, 422);
});

test("el ejemplo del contrato se lee tal cual", () => {
  const r = parseRosterBody(readFileSync(new URL("../docs/sync-examples/evento-roster.request.json", import.meta.url), "utf8"));
  assert.equal(r.ok, true);
  assert.deepEqual(r.ropers.map((x) => [x.role, x.header_halves, x.heeler_halves]), [["both", 4, 3], ["heeler", 0, 2]]);
});
