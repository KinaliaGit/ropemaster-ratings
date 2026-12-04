import test from "node:test";
import assert from "node:assert/strict";
import { parseTemplateExtras as parse } from "../src/lib/series-template.ts";
import { parseRounds } from "../src/lib/event-rounds.ts";

const parseTemplateExtras = (get) => parse(get, parseRounds);

const f = (o) => (n) => o[n];
test("sin nada: sin rondas, con short-go, público y round robin", () => {
  assert.deepEqual(parseTemplateExtras(f({})), { ok: true, value: { rounds: null, short_go: true, visibility: "publico", draw_type: "round_robin", lazada_shots_per_package: null, max_team_rating: null } });
});
test("rondas normales suman el short-go", () => {
  const r = parseTemplateExtras(f({ rounds: "4", shortGo: "true" }));
  assert.equal(r.ok && r.value.rounds, 5);
  assert.equal(parseTemplateExtras(f({ rounds: "4", shortGo: "false" })).value.rounds, 4);
  assert.equal(parseTemplateExtras(f({ rounds: "10", shortGo: "true" })).ok, false);
});
test("privada por defecto", () => assert.equal(parseTemplateExtras(f({ defaultVisibility: "privado" })).value.visibility, "privado"));
test("lazada pide tiros y acepta rating por equipo; en round robin se ignoran", () => {
  assert.equal(parseTemplateExtras(f({ drawType: "lazada_sorteada" })).error, "invalidShots");
  const ok = parseTemplateExtras(f({ drawType: "lazada_sorteada", shotsPerPackage: "8", maxTeamRating: "7,5" }));
  assert.deepEqual([ok.value.lazada_shots_per_package, ok.value.max_team_rating], [8, 7.5]);
  assert.equal(parseTemplateExtras(f({ drawType: "lazada_sorteada", shotsPerPackage: "8", maxTeamRating: "30" })).error, "invalidTeamLimit");
  const rr = parseTemplateExtras(f({ drawType: "round_robin", shotsPerPackage: "8", maxTeamRating: "5" }));
  assert.deepEqual([rr.value.lazada_shots_per_package, rr.value.max_team_rating], [null, null]);
  assert.equal(parseTemplateExtras(f({ drawType: "otro" })).error, "drawType");
});
