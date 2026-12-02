import test from "node:test";
import assert from "node:assert/strict";
import { matchesRegistration } from "../src/lib/registration-filter.ts";

const row = { search: "María Villaseñor maria@ejemplo.test", paid: false, role: "heeler" };
const all = { q: "", pago: "", rol: "" };

test("busca sin acentos, por correo y con las palabras en cualquier orden", () => {
  for (const q of ["", "maria", "VILLASENOR mar", "maria@ejemplo", "  maría  "]) assert.equal(matchesRegistration(row, { ...all, q }), true, q);
  assert.equal(matchesRegistration(row, { ...all, q: "diego" }), false);
});

test("filtra por pago y por rol, y se combinan con la búsqueda", () => {
  assert.equal(matchesRegistration(row, { ...all, pago: "pendiente" }), true);
  assert.equal(matchesRegistration(row, { ...all, pago: "pagado" }), false);
  assert.equal(matchesRegistration(row, { ...all, rol: "header" }), false);
  assert.equal(matchesRegistration(row, { q: "maria", pago: "pendiente", rol: "heeler" }), true);
});
