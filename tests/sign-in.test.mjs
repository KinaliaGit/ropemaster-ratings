import test from "node:test";
import assert from "node:assert/strict";
import { signedInDestination } from "../src/lib/sign-in.ts";

test("KIN-877: con sesión abierta se va a su espacio", () => {
  assert.equal(signedInDestination("es", "participante", undefined, undefined), "/es/mi-cuenta");
  assert.equal(signedInDestination("es", "participante", "organizador", ""), "/es/mi-cuenta");
  assert.equal(signedInDestination("en", "organizador", "organizador", ""), "/en/organizador");
  assert.equal(signedInDestination("es", "organizador", "participante", ""), "/es/mi-cuenta");
});

test("KIN-877: respeta `next` solo si es interno y no regresa a «Entrar»", () => {
  assert.equal(signedInDestination("es", "participante", "participante", "/es/eventos/rodeo"), "/es/eventos/rodeo");
  for (const bad of ["//otro.com", "https://otro.com", "/\\otro.com", "/es/entrar", "/en/entrar?role=participante", ["/es"]])
    assert.equal(signedInDestination("es", "participante", undefined, bad), "/es/mi-cuenta", String(bad));
});
