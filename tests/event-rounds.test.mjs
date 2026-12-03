import test from "node:test";
import assert from "node:assert/strict";
import { formatRounds, maxRegularRounds, parseRounds, parseShortGo, splitRounds, totalRoundsFor } from "../src/lib/event-rounds.ts";

test("el short-go viaja como true o false; ausente es activo", () => {
  assert.equal(parseShortGo("true"), true);
  assert.equal(parseShortGo("false"), false);
  assert.equal(parseShortGo(undefined), true);
  assert.equal(parseShortGo(null), true);
});

test("KIN-844: el short-go se SUMA a «Rondas»: 4 rondas + short-go se guarda como total 5", () => {
  assert.deepEqual(parseRounds("4", "true"), { ok: true, rounds: 5, shortGo: true });
  assert.deepEqual(splitRounds(5, true), { regular: 4, shortGo: true });
  assert.equal(formatRounds(5, true, "rondas", "short-go"), "4 rondas + short-go");
  assert.equal(totalRoundsFor(4, true), 5);
  // Sin short-go el total son las mismas rondas.
  assert.deepEqual(parseRounds("4", "false"), { ok: true, rounds: 4, shortGo: false });
  assert.equal(formatRounds(4, false, "rondas", "short-go"), "4 rondas");
});

test("un evento existente (total con short-go incluido) se muestra como normales + short-go y guardar sin tocar no lo cambia", () => {
  // KIN-777: 3 en total con short-go = 2 normales + 1 short-go. El formulario de edición muestra 2; al guardar con short-go vuelve a ser 3.
  const shown = splitRounds(3, true);
  assert.deepEqual(shown, { regular: 2, shortGo: true });
  assert.deepEqual(parseRounds(String(shown.regular), String(shown.shortGo)), { ok: true, rounds: 3, shortGo: true });
  // Un evento sin short-go guardado (web vieja) se entiende con short-go: mismo total de ida y vuelta.
  const old = splitRounds(4, undefined);
  assert.deepEqual(parseRounds(String(old.regular), String(old.shortGo)), { ok: true, rounds: 4, shortGo: true });
  // Un evento de una sola ronda no tiene short-go aparte: el formulario lo muestra sin short-go y sigue siendo 1.
  const single = splitRounds(1, true);
  assert.deepEqual(parseRounds(String(single.regular), String(single.shortGo)), { ok: true, rounds: 1, shortGo: false });
  // Y sin short-go todo igual.
  const plain = splitRounds(6, false);
  assert.deepEqual(parseRounds(String(plain.regular), String(plain.shortGo)), { ok: true, rounds: 6, shortGo: false });
});

test("rondas vacías son sin definir y conservan el short-go elegido", () => {
  assert.deepEqual(parseRounds("", "true"), { ok: true, rounds: null, shortGo: true });
  assert.deepEqual(parseRounds("  ", "false"), { ok: true, rounds: null, shortGo: false });
  assert.deepEqual(parseRounds(undefined, undefined), { ok: true, rounds: null, shortGo: true });
  assert.equal(splitRounds(null, true), null);
  assert.equal(formatRounds(null, true, "rondas", "short-go"), "");
});

test("el límite de 10 es sobre el TOTAL: con short-go se pueden escribir hasta 9 rondas normales", () => {
  assert.equal(maxRegularRounds(true), 9);
  assert.equal(maxRegularRounds(false), 10);
  assert.deepEqual(parseRounds("9", "true"), { ok: true, rounds: 10, shortGo: true });
  assert.deepEqual(parseRounds("10", "true"), { ok: false, error: "invalidRounds" });
  assert.deepEqual(parseRounds("10", "false"), { ok: true, rounds: 10, shortGo: false });
  // Con short-go basta una ronda normal (total 2); ya no hace falta «al menos 2».
  assert.deepEqual(parseRounds("1", "true"), { ok: true, rounds: 2, shortGo: true });
  assert.deepEqual(parseRounds("1", "false"), { ok: true, rounds: 1, shortGo: false });
});

test("fuera de 1 a 10, decimales y texto son inválidos", () => {
  for (const bad of ["0", "11", "-1", "2.5", "abc", "3x"]) assert.deepEqual(parseRounds(bad, "false"), { ok: false, error: "invalidRounds" }, bad);
});

test("un evento de una sola ronda no tiene short-go aparte, y un evento viejo sin short_go guardado se entiende con short-go", () => {
  assert.deepEqual(splitRounds(1, true), { regular: 1, shortGo: false });
  assert.deepEqual(splitRounds(4, undefined), { regular: 3, shortGo: true });
  assert.deepEqual(splitRounds(4, null), { regular: 3, shortGo: true });
});
