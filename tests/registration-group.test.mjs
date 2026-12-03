import test from "node:test";
import assert from "node:assert/strict";
import { groupRegistrations } from "../src/lib/registration-group.ts";
import { matchesRegistration } from "../src/lib/registration-filter.ts";

const reg = (id, roperId, role, over = {}) => ({ id, roperId, role, amountCents: 40000, paymentStatus: "pendiente", packages: 1, ...over });

test("KIN-842: quien tiene cabecero y pialador sale una sola vez como «both», con sus dos inscripciones intactas", () => {
  const rows = [reg("a", "ana", "heeler"), reg("b", "beto", "header"), reg("c", "ana", "header")];
  const groups = groupRegistrations(rows);
  assert.deepEqual(groups.map((g) => [g.roperId, g.role, g.regs.map((r) => r.id)]), [["ana", "both", ["c", "a"]], ["beto", "header", ["b"]]], "cabecero primero; el orden de personas es el de su primera inscripción");
  assert.equal(groups[0].key, "a", "la fila se identifica con su primera inscripción llegada");
  assert.equal(groups.flatMap((g) => g.regs).length, rows.length, "no se pierde ni se funde ninguna inscripción");
});

test("el pago se consolida (total, pagado, saldo) sin perder el detalle por inscripción", () => {
  const [g] = groupRegistrations([reg("a", "ana", "header", { amountCents: 50000, paymentStatus: "pagado", packages: 2 }), reg("b", "ana", "heeler", { amountCents: 30000, packages: 1 })]);
  assert.deepEqual([g.totalCents, g.paidCents, g.balanceCents, g.paid, g.packages], [80000, 50000, 30000, false, 3]);
  assert.deepEqual(g.regs.map((r) => [r.id, r.amountCents, r.paymentStatus]), [["a", 50000, "pagado"], ["b", 30000, "pendiente"]]);
  const [done] = groupRegistrations([reg("a", "ana", "header", { paymentStatus: "pagado" }), reg("b", "ana", "heeler", { paymentStatus: "pagado" })]);
  assert.equal(done.paid, true);
  assert.equal(done.balanceCents, 0);
});

test("un solo rol, sin rol o el mismo rol en dos categorías no se vuelve «Ambos»", () => {
  assert.equal(groupRegistrations([reg("a", "ana", "heeler")])[0].role, "heeler");
  assert.equal(groupRegistrations([reg("a", "ana", null)])[0].role, null);
  const [twice] = groupRegistrations([reg("a", "ana", "header"), reg("b", "ana", "header")]);
  assert.equal(twice.role, "header");
  assert.equal(twice.regs.length, 2);
});

test("el filtro por rol deja pasar a quien es «Ambos» en cualquiera de los dos lados", () => {
  const both = { search: "ana", paid: false, role: "both" };
  assert.equal(matchesRegistration(both, { q: "", pago: "", rol: "header" }), true);
  assert.equal(matchesRegistration(both, { q: "", pago: "", rol: "heeler" }), true);
  assert.equal(matchesRegistration({ ...both, role: "header" }, { q: "", pago: "", rol: "heeler" }), false);
});

test("la tabla del organizador agrupa por persona y cada acción sigue siendo de una inscripción", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/app/[lang]/organizador/eventos/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(src, /groupRegistrations\(rows\)/);
  assert.match(src, /groups\.map\(\(g\)/, "la tabla y las tarjetas recorren personas, no inscripciones");
  assert.match(src, /removeButton\(r, g\.regs\.length > 1\)/, "al sacar, cada botón dice de cuál rol es");
  assert.match(src, /room = hasCapacityLimit\(e\.capacity\) \? Math\.max\(0, e\.capacity - rows\.length\)/, "el cupo sigue contando inscripciones: un «Ambos» ocupa un lugar por rol");
});
