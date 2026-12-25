// KIN-943: la app sube un abono parcial (status «pendiente» con `amount_paid_cents` > 0). El panel del organizador debe mostrar lo pagado y el saldo.
import test from "node:test";
import assert from "node:assert/strict";
import { addToTotals, depositCents, groupRegistrations, paidCentsOf } from "../src/lib/registration-group.ts";

const reg = (id, over = {}) => ({ id, roperId: "ana", role: null, amountCents: 60000, amountPaidCents: null, paymentStatus: "pendiente", packages: 1, ...over });

test("KIN-943: un abono de 500 sobre 600 se ve como pagado 500 y saldo 100", () => {
  const [g] = groupRegistrations([reg("a", { amountPaidCents: 50000 })]);
  assert.deepEqual([g.totalCents, g.paidCents, g.balanceCents, g.paid], [60000, 50000, 10000, false]);
});

test("KIN-943: lo pagado completo cuenta su costo una sola vez y el pago en línea no se duplica", () => {
  const [g] = groupRegistrations([
    reg("a", { role: "header", paymentStatus: "pagado", amountPaidCents: 60000 }),
    reg("b", { role: "heeler", paymentStatus: "pagado", amountPaidCents: null }), // en línea o marcada en la web
  ]);
  assert.deepEqual([g.totalCents, g.paidCents, g.balanceCents, g.paid], [120000, 120000, 0, true]);
});

test("KIN-943: abono repartido entre dos inscripciones suma lo que la app dijo", () => {
  const [g] = groupRegistrations([reg("a", { role: "header", amountPaidCents: 60000 }), reg("b", { role: "heeler", amountPaidCents: 10000 })]);
  assert.deepEqual([g.paidCents, g.balanceCents, g.paid], [70000, 50000, false]);
});

test("KIN-943: los totales de Pagos cuentan el abono como cobrado y la persona sigue pendiente", () => {
  const totals = { expectedCents: 0, paidCents: 0, pendingCents: 0, paidCount: 0, pendingCount: 0 };
  for (const r of [reg("a", { amountPaidCents: 50000 }), reg("b", { paymentStatus: "pagado", amountPaidCents: 60000 }), reg("c")]) addToTotals(totals, r);
  assert.deepEqual(totals, { expectedCents: 180000, paidCents: 110000, pendingCents: 70000, paidCount: 1, pendingCount: 2 });
});

test("KIN-943: un abono mayor que el costo se muestra tal cual, pero no infla las sumas", () => {
  const over = reg("a", { amountPaidCents: 70000 });
  assert.deepEqual([depositCents(over), paidCentsOf(over)], [70000, 60000]);
  assert.equal(depositCents(reg("b", { paymentStatus: "reembolsado", amountPaidCents: 100 })), 0);
});

test("KIN-943: las tres lecturas del organizador piden amount_paid_cents", async () => {
  const { readFileSync } = await import("node:fs");
  for (const [file, times] of [["registrations", 1], ["payments", 2]]) {
    const src = readFileSync(new URL(`../src/lib/data/${file}.ts`, import.meta.url), "utf8");
    assert.equal(src.match(/\.select\("[^"]*amount_paid_cents/g)?.length, times, file);
  }
});
