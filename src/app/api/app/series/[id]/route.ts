import { organizerFromRequest } from "@/lib/app-auth";
import { checkActiveOrganizer } from "@/lib/app-organizer";
import { MAX_BYTES } from "@/lib/app-event-upload";
import { buildUpdateSeriesResponse, parseUpdateSeriesBody, seriesDbFailure, type UpdateSeriesRow } from "@/lib/app-series-upload";
import { isUuid } from "@/lib/app-results";
import { adminClient } from "@/lib/supabase/admin";

// La app actualiza nombre y fechas de una serie ya vinculada (KIN-924, parte C de KIN-912). Contrato en docs/SYNC_API.md.
//   PATCH /api/app/series/<series_id>  { contract_version, force?, changes: { name|start_date|end_date: { from, to } } }
//   -> 200 { contract_version, updated, fields } | 409 changed_on_web | 422 events_outside_range | 404 series_not_found
// Mismo manejo de conflictos que los eventos (KIN-923): sin `force`, un campo que alguien cambió en la web no se pisa.
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const unavailable = () => json({ code: "service_unavailable", error: "Servicio no disponible" }, 503);

export async function PATCH(request: Request, ctx: RouteContext<"/api/app/series/[id]">) {
  const auth = await organizerFromRequest(request);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ code: "invalid_field", error: "El id de la serie no es válido." }, 400);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ code: "payload_too_large", error: "El cuerpo es demasiado grande." }, 413);
  const parsed = parseUpdateSeriesBody(await request.text());
  if (!parsed.ok) return json({ code: parsed.code, error: parsed.error }, parsed.status);

  const db = adminClient();
  if (!db) return unavailable();
  try {
    const organizer = await checkActiveOrganizer(db, auth.organizer);
    if (!organizer.ok) return json({ code: organizer.status === 403 ? "organizer_not_active" : "service_unavailable", error: organizer.error }, organizer.status);
    const { data, error } = await db.rpc("app_update_series", { p_organizer: auth.organizer, p_series: id.toLowerCase(), p_changes: parsed.changes, p_force: parsed.force });
    if (error) {
      const known = seriesDbFailure(error.message ?? "");
      return known ? json({ code: known.code, error: known.error }, known.status) : unavailable();
    }
    const row = data as UpdateSeriesRow | null;
    if (!row?.outcome) return unavailable();
    const result = buildUpdateSeriesResponse(row);
    return json(result.body, result.status);
  } catch {
    return unavailable();
  }
}
