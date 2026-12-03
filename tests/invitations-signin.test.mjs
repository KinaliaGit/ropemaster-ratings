import test from "node:test";
import assert from "node:assert/strict";
import { signInHref } from "../src/lib/invitations.ts";

test("desde un evento no encontrado, entrar regresa a ese evento; desde otra dirección no", () => {
  assert.equal(signInHref("es", "/es/eventos/rodeo-1"), "/es/entrar?role=participante&next=%2Fes%2Feventos%2Frodeo-1");
  assert.equal(signInHref("en", "/es/eventos/rodeo-1"), "/en/entrar?role=participante&next=%2Fen%2Feventos%2Frodeo-1");
  for (const p of ["/es/participantes/x", "/es", null, "/es/eventos/a/../b"]) assert.equal(signInHref("es", p), "/es/entrar?role=participante");
});
