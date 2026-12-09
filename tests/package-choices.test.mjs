import test from "node:test";
import assert from "node:assert/strict";
import { defaultHalves, halfPackagesAllowed, halvesLabel, offeredHalves, parseAllowedHalves } from "../src/lib/package-choices.ts";

test("las cantidades se muestran con ½", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(halvesLabel), ["½", "1", "1½", "2", "2½", "4"]);
});

test("con tiros impares no hay medios paquetes", () => {
  assert.equal(halfPackagesAllowed(4), true);
  assert.equal(halfPackagesAllowed(3), false);
  assert.equal(halfPackagesAllowed(null), true);
});

test("la lista del formulario sale ordenada y sin repetir; vacía es cualquier cantidad", () => {
  assert.deepEqual(parseAllowedHalves(["4", "2", "3", "2"], 4), [2, 3, 4]);
  assert.equal(parseAllowedHalves([], 4), null);
});

test("el formulario rechaza basura, 0, más de 99 paquetes y medios con tiros impares", () => {
  assert.equal(parseAllowedHalves(["0"], 4), "invalid");
  assert.equal(parseAllowedHalves(["199"], 4), "invalid");
  assert.equal(parseAllowedHalves(["1.5"], 4), "invalid");
  assert.equal(parseAllowedHalves(["x"], 4), "invalid");
  assert.equal(parseAllowedHalves(["3"], 3), "invalid");
  assert.deepEqual(parseAllowedHalves(["2", "4"], 3), [2, 4]);
});

test("la inscripción ofrece solo la lista (sin medios si los tiros son impares); sin lista no hay botones", () => {
  assert.deepEqual(offeredHalves([2, 3, 4], 4), [2, 3, 4]);
  assert.deepEqual(offeredHalves([2, 3, 4], 3), [2, 4]);
  assert.equal(offeredHalves(null, 4), null);
  assert.equal(offeredHalves([], 4), null);
});

test("de entrada viene marcado un paquete si se vende; si no, la cantidad más chica", () => {
  assert.equal(defaultHalves([2, 3, 4]), 2);
  assert.equal(defaultHalves([3, 4]), 3);
});
