import test from "node:test";
import assert from "node:assert/strict";
import { enrollPackages, packagesPattern, packagesTypeable } from "../src/lib/enroll-packages.ts";

const f = (single, header, heeler) => ({ single, header, heeler });

test("KIN-793: con un solo rol se pide un número de paquetes de 1 a 99 y va a ese lado", () => {
  assert.deepEqual(enrollPackages("header", f("2", "9", "9")), { header: 2, heeler: 0, total: 2, valid: true });
  assert.deepEqual(enrollPackages("heeler", f("3", "9", "9")), { header: 0, heeler: 3, total: 3, valid: true });
  assert.equal(enrollPackages("header", f("0", "1", "1")).valid, false);
  assert.equal(enrollPackages("heeler", f("100", "1", "1")).valid, false);
  assert.equal(enrollPackages("header", f("", "1", "1")).valid, false);
  assert.equal(enrollPackages("header", f("1.5", "1", "1")).valid, false);
});

test("KIN-793: con 'los dos' cada lado lleva SU número (0 a 99) y el total debe ser al menos 1", () => {
  assert.deepEqual(enrollPackages("both", f("9", "1", "1")), { header: 1, heeler: 1, total: 2, valid: true });
  assert.deepEqual(enrollPackages("both", f("9", "2", "0")), { header: 2, heeler: 0, total: 2, valid: true });
  assert.deepEqual(enrollPackages("both", f("9", "0", "3")), { header: 0, heeler: 3, total: 3, valid: true });
  assert.deepEqual(enrollPackages("both", f("9", "2", "3")), { header: 2, heeler: 3, total: 5, valid: true });
  assert.equal(enrollPackages("both", f("9", "0", "0")).valid, false, "0 y 0 no alcanza");
  assert.equal(enrollPackages("both", f("9", "-1", "2")).valid, false);
  assert.equal(enrollPackages("both", f("9", "100", "0")).valid, false);
  assert.equal(enrollPackages("both", f("9", "", "2")).valid, false, "un lado vacío no vale");
});

test("KIN-793: el campo de un rol no afecta al de 'los dos' ni al revés", () => {
  assert.equal(enrollPackages("both", f("", "1", "1")).valid, true);
  assert.equal(enrollPackages("header", f("2", "", "")).valid, true);
});

test("con medios paquetes (KIN-932) el número admite múltiplos de 0.5; sin ellos, solo enteros", () => {
  const f = (single, header, heeler) => ({ single, header, heeler });
  assert.equal(enrollPackages("header", f("1.5", "1", "1"), true).valid, true);
  assert.equal(enrollPackages("header", f("1.5", "1", "1"), true).total, 1.5);
  assert.equal(enrollPackages("header", f("0.5", "1", "1"), true).valid, true);
  assert.equal(enrollPackages("header", f("0", "1", "1"), true).valid, false);
  assert.equal(enrollPackages("header", f("1.3", "1", "1"), true).valid, false);
  assert.equal(enrollPackages("header", f("1.5", "1", "1")).valid, false, "apagado: 1.5 no vale");
  assert.deepEqual(enrollPackages("both", f("9", "0.5", "0"), true), { header: 0.5, heeler: 0, total: 0.5, valid: true });
  assert.equal(enrollPackages("both", f("9", "0", "0"), true).valid, false);
});

test("en el campo de paquetes solo se puede teclear lo que vale (KIN-932)", () => {
  for (const ok of ["", "1", "12", "99", "0"]) assert.equal(packagesTypeable(ok, false), true, `entero: ${ok}`);
  for (const bad of ["1.", "1.5", "1a", "-1", "1e2", "123", " 1", "1,5"]) assert.equal(packagesTypeable(bad, false), false, `sin medios no entra: ${bad}`);
  for (const ok of ["1", "1.", "1.5", ".5", "0.5", "99", "12.5"]) assert.equal(packagesTypeable(ok, true), true, `con medios: ${ok}`);
  for (const bad of ["1.3", "1.55", "1.25", "99.5", "100", "1a", "-1", "1e2", "..", "1.5."]) assert.equal(packagesTypeable(bad, true), false, `con medios no entra: ${bad}`);
});

test("el formato que exige el navegador al enviar: sin «1.» a medias, sin ceros a la izquierda, mínimo 1 (½ con medios)", () => {
  const ok = (min, half, text) => new RegExp(`^(?:${packagesPattern(min, half)})$`).test(text);
  for (const [min, half, text, expected] of [
    [1, false, "1", true], [1, false, "12", true], [1, false, "0", false], [1, false, "01", false], [1, false, "1.", false], [1, false, "", false],
    [0, false, "0", true], [0, false, "3", true], [0, false, "00", false],
    [1, true, "1", true], [1, true, "1.5", true], [1, true, "0.5", true], [1, true, ".5", true], [1, true, "0", false], [1, true, "1.", false], [1, true, "1.3", false], [1, true, "0.0", false],
    [0, true, "0", true], [0, true, "0.5", true], [0, true, "2.5", true], [0, true, "00.5", false],
  ]) assert.equal(ok(min, half, text), expected, `min ${min}, medios ${half}: «${text}»`);
});
