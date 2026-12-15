import test from "node:test";
import assert from "node:assert/strict";
import { defaultHalves, halfPackagesAllowed, halvesEnabledOf, halvesLabel, offeredHalves, resolveHalves, sellsHalvesByNumber } from "../src/lib/package-choices.ts";

test("las cantidades se muestran con ½", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(halvesLabel), ["½", "1", "1½", "2", "2½", "4"]);
});

test("con tiros impares no hay medios paquetes", () => {
  assert.equal(halfPackagesAllowed(4), true);
  assert.equal(halfPackagesAllowed(3), false);
  assert.equal(halfPackagesAllowed(null), true);
});

test("el interruptor de medios paquetes: encendido, o una lista de antes que ya traía medios (KIN-932)", () => {
  assert.equal(halvesEnabledOf(null, false), false, "un evento nuevo nace apagado");
  assert.equal(halvesEnabledOf(null, true), true);
  assert.equal(halvesEnabledOf([2, 4], false), false, "una lista de enteros no es medios paquetes");
  assert.equal(halvesEnabledOf([2, 3, 4], false), true, "una lista con 1½ ya vendía medios: aparece encendido");
  assert.equal(halvesEnabledOf(undefined, undefined), false);
});

test("la inscripción acepta medios en el campo numérico solo con interruptor encendido, sin lista y tiros pares", () => {
  assert.equal(sellsHalvesByNumber(null, true, 4), true);
  assert.equal(sellsHalvesByNumber(null, true, null), true);
  assert.equal(sellsHalvesByNumber(null, false, 4), false, "apagado: solo enteros");
  assert.equal(sellsHalvesByNumber(null, true, 3), false, "tiros impares: nunca medios");
  assert.equal(sellsHalvesByNumber([2, 3, 4], true, 4), false, "con lista mandan los botones de la lista");
});

test("al guardar: crear apagado, encender, apagar y no tocar lo que no cambió (KIN-932)", () => {
  const input = (o) => ({ wantOn: false, wasOn: null, shotsPerPackage: 4, current: null, ...o });
  assert.deepEqual(resolveHalves(input({})), { enabled: false, allowed: null }, "un evento nuevo nace sin medios");
  assert.deepEqual(resolveHalves(input({ wantOn: true })), { enabled: true, allowed: null });
  assert.equal(resolveHalves(input({ wasOn: false, wantOn: false, current: [2, 4] })), "keep", "editar otra cosa no reescribe la lista de enteros");
  assert.equal(resolveHalves(input({ wasOn: true, wantOn: true, current: [2, 3, 4] })), "keep", "ni una lista con medios");
  assert.deepEqual(resolveHalves(input({ wasOn: false, wantOn: true, current: [2, 4] })), { enabled: true, allowed: null });
  assert.deepEqual(resolveHalves(input({ wasOn: true, wantOn: false, current: [2, 3, 4] })), { enabled: false, allowed: [2, 4] }, "al apagar quedan los enteros de la lista");
  assert.deepEqual(resolveHalves(input({ wasOn: true, wantOn: false, current: [1, 3] })), { enabled: false, allowed: null });
  assert.deepEqual(resolveHalves(input({ wasOn: true, wantOn: false, current: null })), { enabled: false, allowed: null });
});

test("con tiros por paquete impares no se puede encender; apagado sí se guarda", () => {
  assert.equal(resolveHalves({ wantOn: true, wasOn: null, shotsPerPackage: 3, current: null }), "invalid");
  assert.equal(resolveHalves({ wantOn: true, wasOn: false, shotsPerPackage: 5, current: null }), "invalid");
  assert.deepEqual(resolveHalves({ wantOn: false, wasOn: null, shotsPerPackage: 3, current: null }), { enabled: false, allowed: null });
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
