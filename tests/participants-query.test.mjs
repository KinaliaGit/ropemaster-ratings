import test from "node:test";
import assert from "node:assert/strict";
import { likePattern, parseParticipantsQuery } from "../src/lib/participants-query.ts";

const parse = (o) => parseParticipantsQuery((k) => o[k]);

test("valores inválidos caen en la lista completa", () => {
  assert.deepEqual(parse({}), { q: "", perfil: "", page: 1 });
  assert.deepEqual(parse({ q: ["a"], perfil: "otro", p: "-5" }), { q: "", perfil: "", page: 1 });
});

test("recorta la búsqueda y lee la página", () => {
  assert.equal(parse({ q: "  ana  " }).q, "ana");
  assert.equal(parse({ q: "a".repeat(200) }).q.length, 80);
  assert.equal(parse({ p: "3", perfil: "verificados" }).page, 3);
});

test("los comodines del texto no actúan como comodines", () => {
  assert.equal(likePattern("a_b%c"), "%a\\_b\\%c%");
});
