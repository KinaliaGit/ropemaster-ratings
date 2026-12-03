// Instrucciones de pago del organizador (KIN-833).

/** Lo mínimo del cliente de Supabase que usa el guardado (así se prueba sin base). */
type Result = { data?: { event_id: string }[] | null; error: { message: string; code?: string } | null };
export type PaymentInfoClient = {
  from(table: "event_payment_info"): {
    delete(): { eq(column: string, value: string): PromiseLike<Result> };
    update(values: { instructions: string; updated_at: string }): { eq(column: string, value: string): { select(columns: string): PromiseLike<Result> } };
    insert(values: { event_id: string; instructions: string; updated_at: string }): PromiseLike<Result>;
  };
};

/**
 * Guarda las instrucciones de pago de un evento. Vacío = se borran.
 *
 * No usa `upsert`: PostgREST lo traduce a `ON CONFLICT DO UPDATE SET` de TODAS las columnas (también `event_id`) y la base solo deja actualizar
 * `instructions` y `updated_at` (0018). Con una fila ya existente, el upsert se rechazaba y, como nadie leía el error, el organizador creía
 * haber editado las instrucciones mientras el lazador seguía viendo las viejas. Aquí se actualiza y, si no había fila, se inserta.
 * Devuelve el error de la base (o `null`) para que quien llama lo avise.
 */
export async function savePaymentInstructions(supabase: PaymentInfoClient, eventId: string, instructions: string, now = new Date()): Promise<{ message: string; code?: string } | null> {
  const table = supabase.from("event_payment_info");
  if (!instructions) return (await table.delete().eq("event_id", eventId)).error;
  const updated_at = now.toISOString();
  const update = await supabase.from("event_payment_info").update({ instructions, updated_at }).eq("event_id", eventId).select("event_id");
  if (update.error) return update.error;
  if (update.data && update.data.length > 0) return null;
  return (await supabase.from("event_payment_info").insert({ event_id: eventId, instructions, updated_at })).error;
}

/**
 * ¿Se muestra «Cómo pagar» (pago en línea e instrucciones del organizador) en una inscripción? Solo con pago pendiente y algo que pagar:
 * un evento gratuito (cuota 0) no tiene a dónde transferir.
 */
export function showPaymentHelp(paymentStatus: string, amountCents: number): boolean {
  return paymentStatus === "pendiente" && amountCents > 0;
}
