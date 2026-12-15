import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePromoteBody, promoteResponse } from "../src/lib/app-results.ts";

const example = (name) => readFileSync(new URL(`../docs/sync-examples/${name}`, import.meta.url), "utf8");
const EVENT = "e7d1b9a0-1111-4222-8333-444455556666";
const ENTRY = "3b1f6c52-7a0e-4f0a-9d53-0c2f6e8a1b44";

test("promover: el ejemplo del contrato es un cuerpo válido (solo lleva la versión)", () => {
  assert.deepEqual(parsePromoteBody(example("promover-espera.request.json")), { ok: true });
});

test("promover: sin versión, con otra versión o con un cuerpo que no es JSON se rechaza", () => {
  assert.deepEqual({ ...parsePromoteBody("{}") }, { ok: false, status: 400, code: "invalid_body", error: "Falta contract_version." });
  const old = parsePromoteBody(JSON.stringify({ contract_version: 2 }));
  assert.ok(!old.ok && old.status === 426 && old.code === "version_unsupported");
  const bad = parsePromoteBody("no es json");
  assert.ok(!bad.ok && bad.status === 400 && bad.code === "invalid_json");
  assert.ok(!parsePromoteBody("[]").ok);
});

test("promover: la respuesta del ejemplo es la que arma promoteResponse", () => {
  const sample = JSON.parse(example("promover-espera.response.json"));
  const res = promoteResponse("promoted", sample.event_id, sample.entry_id, sample.registration_id);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, sample);
});

test("promover: cada resultado de la base tiene un código estable y no se disfraza de éxito", () => {
  const code = (outcome) => { const r = promoteResponse(outcome, EVENT, ENTRY, null); return [r.status, r.body.code]; };
  assert.deepEqual(code("not_found"), [404, "waitlist_entry_not_found"]);
  assert.deepEqual(code("full"), [409, "capacity_full"]);
  assert.deepEqual(code("already"), [409, "already_registered"]);
  assert.deepEqual(code("closed"), [409, "event_closed"]);
  assert.deepEqual(code("invalid_category"), [409, "invalid_category"]);
  // Un resultado que no conocemos, o «promoted» sin inscripción, es un fallo del servicio: la app no debe creer que se inscribió.
  assert.equal(promoteResponse("algo_nuevo", EVENT, ENTRY, null).status, 503);
  assert.equal(promoteResponse("promoted", EVENT, ENTRY, null).status, 503);
});

test("promover: los errores nunca traen datos de nadie", () => {
  for (const outcome of ["not_found", "full", "already", "closed", "invalid_category"]) {
    const body = promoteResponse(outcome, EVENT, ENTRY, null).body;
    assert.deepEqual(Object.keys(body).sort(), ["code", "error"]);
  }
});
