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

test("KIN-881: la lista de espera filtra además por categoría, combinada con rol y búsqueda", () => {
  const waiting = { ...row, category: "#10" };
  assert.equal(matchesRegistration(waiting, { ...all, categoria: "#10" }), true);
  assert.equal(matchesRegistration(waiting, { ...all, categoria: "#12" }), false);
  assert.equal(matchesRegistration(waiting, { ...all, categoria: "#10", rol: "header" }), false);
  assert.equal(matchesRegistration(waiting, { q: "maria", pago: "", rol: "heeler", categoria: "#10" }), true);
});
