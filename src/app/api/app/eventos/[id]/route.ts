import { organizerFromRequest } from "@/lib/app-auth";
import { checkActiveOrganizer } from "@/lib/app-organizer";
import { MAX_BYTES, buildUpdateEventResponse, dbFailure, parseUpdateEventBody, type UpdateRow } from "@/lib/app-event-upload";
import { isUuid } from "@/lib/app-results";
import { adminClient } from "@/lib/supabase/admin";

// La app actualiza un evento que ya subió (KIN-923, parte B de KIN-912). Contrato en docs/SYNC_API.md.
//   PATCH /api/app/eventos/<event_id>  { contract_version, force?, changes: { <campo>: { from, to } } }
//   -> 200 { contract_version, updated, fields } | 409 changed_on_web / event_finished | 422 fields_locked / outside_series | 404
// Solo cambia lo que viene en `changes` y solo si el valor actual de la web sigue siendo el `from` de la app (o viene `force`). Nunca cambia
// estado, visibilidad, inscripciones ni pagos. Sesión de la app (no enlace de evento): es una edición del organizador.
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const unavailable = () => json({ code: "service_unavailable", error: "Servicio no disponible" }, 503);

export async function PATCH(request: Request, ctx: RouteContext<"/api/app/eventos/[id]">) {
  const auth = await organizerFromRequest(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ code: "invalid_field", error: "El id del evento no es válido." }, 400);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ code: "payload_too_large", error: "El cuerpo es demasiado grande." }, 413);
  const parsed = parseUpdateEventBody(await request.text());
  if (!parsed.ok) return json({ code: parsed.code, error: parsed.error }, parsed.status);

  const db = adminClient();
  if (!db) return unavailable();
  try {
    const organizer = await checkActiveOrganizer(db, auth.organizer);
    if (!organizer.ok) return json({ code: organizer.status === 403 ? "organizer_not_active" : "service_unavailable", error: organizer.error }, organizer.status);
    const { data, error } = await db.rpc("app_update_event", { p_organizer: auth.organizer, p_event: id.toLowerCase(), p_changes: parsed.changes, p_force: parsed.force });
    if (error) {
      const known = dbFailure(error.message ?? "");
      return known ? json({ code: known.code, error: known.error }, known.status) : unavailable();
    }
    const row = data as UpdateRow | null;
    if (!row?.outcome) return unavailable();
    const result = buildUpdateEventResponse(row);
    return json(result.body, result.status);
  } catch {
    return unavailable();
  }
}
