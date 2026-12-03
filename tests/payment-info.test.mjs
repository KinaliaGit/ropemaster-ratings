import test from "node:test";
import assert from "node:assert/strict";
import { savePaymentInstructions, showPaymentHelp } from "../src/lib/payment-info.ts";

// Cliente de Supabase de mentira: guarda las llamadas y responde lo que se le pida por tabla de una sola fila.
function fakeClient({ existing, updateError = null, insertError = null, deleteError = null } = {}) {
  const calls = [];
  const client = {
    from(table) {
      assert.equal(table, "event_payment_info");
      return {
        delete: () => ({ eq: async (column, value) => { calls.push(["delete", column, value]); return { error: deleteError }; } }),
        update: (values) => ({ eq: (column, value) => ({ select: async () => { calls.push(["update", column, value, values.instructions]); return { data: existing ? [{ event_id: value }] : [], error: updateError }; } }) }),
        insert: async (values) => { calls.push(["insert", values.event_id, values.instructions]); return { error: insertError }; },
      };
    },
  };
  return { client, calls };
}

test("con instrucciones ya guardadas se actualizan (el lazador ve la versión vigente) y no se inserta otra fila", async () => {
  const { client, calls } = fakeClient({ existing: true });
  assert.equal(await savePaymentInstructions(client, "ev-1", "CLABE nueva"), null);
  assert.deepEqual(calls, [["update", "event_id", "ev-1", "CLABE nueva"]]);
});

test("sin instrucciones previas se insertan", async () => {
  const { client, calls } = fakeClient({ existing: false });
  assert.equal(await savePaymentInstructions(client, "ev-1", "Efectivo en la arena"), null);
  assert.deepEqual(calls, [["update", "event_id", "ev-1", "Efectivo en la arena"], ["insert", "ev-1", "Efectivo en la arena"]]);
});

test("vacío las borra", async () => {
  const { client, calls } = fakeClient({ existing: true });
  assert.equal(await savePaymentInstructions(client, "ev-1", ""), null);
  assert.deepEqual(calls, [["delete", "event_id", "ev-1"]]);
});

test("un error de la base se devuelve para avisar al organizador, no se traga", async () => {
  const denied = { message: "permission denied for table event_payment_info", code: "42501" };
  assert.deepEqual(await savePaymentInstructions(fakeClient({ existing: true, updateError: denied }).client, "ev-1", "x"), denied);
  const insertFailed = { message: "boom" };
  const { client, calls } = fakeClient({ existing: false, insertError: insertFailed });
  assert.deepEqual(await savePaymentInstructions(client, "ev-1", "x"), insertFailed);
  assert.equal(calls.length, 2);
  assert.deepEqual(await savePaymentInstructions(fakeClient({ deleteError: denied }).client, "ev-1", ""), denied);
});

test("«Cómo pagar» solo con pago pendiente y algo que pagar: un evento gratuito no muestra instrucciones", () => {
  assert.equal(showPaymentHelp("pendiente", 80000), true);
  assert.equal(showPaymentHelp("pendiente", 0), false, "cuota 0");
  assert.equal(showPaymentHelp("pagado", 80000), false);
  assert.equal(showPaymentHelp("reembolsado", 80000), false);
});
