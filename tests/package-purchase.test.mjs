import test from "node:test";
import assert from "node:assert/strict";
import { amountCents, shotsFor } from "../src/lib/package-purchase.ts";

test("el monto repite la fórmula de la base: costo * medios / 2, hacia arriba (KIN-936)", () => {
  assert.equal(amountCents(30000, 2), 30000, "un paquete");
  assert.equal(amountCents(30000, 3), 45000, "1½ paquetes");
  assert.equal(amountCents(30000, 1), 15000, "medio paquete");
  assert.equal(amountCents(30000, 0), 0);
  assert.equal(amountCents(30100, 1), 15050, "medio paquete de $301: $150.50");
  assert.equal(amountCents(10001, 1), 5001, "con un centavo impar redondea hacia arriba, como la base");
  assert.equal(amountCents(10000, 198), 990000);
});

test("los tiros de una cantidad: la mitad de los tiros por medio paquete", () => {
  assert.equal(shotsFor(3, 4), 6);
  assert.equal(shotsFor(1, 4), 2);
  assert.equal(shotsFor(2, 3), 3);
  assert.equal(shotsFor(2, null), null);
});
