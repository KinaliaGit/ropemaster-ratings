import test from "node:test";
import assert from "node:assert/strict";
import { PARTICIPANTS_MAX, PARTICIPANTS_PAGE, likePattern, parseParticipantsQuery } from "../src/lib/participants-query.ts";

const parse = (o) => parseParticipantsQuery((k) => o[k]);

test("valores inválidos caen en la lista completa", () => {
  assert.deepEqual(parse({}), { q: "", perfil: "", shown: PARTICIPANTS_PAGE });
  assert.deepEqual(parse({ q: ["a"], perfil: "otro", n: "-5" }), { q: "", perfil: "", shown: PARTICIPANTS_PAGE });
});

test("recorta la búsqueda y limita cuántos se muestran", () => {
  assert.equal(parse({ q: "  ana  " }).q, "ana");
  assert.equal(parse({ q: "a".repeat(200) }).q.length, 80);
  assert.equal(parse({ n: "100", perfil: "verificados" }).shown, 100);
  assert.equal(parse({ n: "999999" }).shown, PARTICIPANTS_MAX);
});

test("los comodines del texto no actúan como comodines", () => {
  assert.equal(likePattern("a_b%c"), "%a\\_b\\%c%");
});
