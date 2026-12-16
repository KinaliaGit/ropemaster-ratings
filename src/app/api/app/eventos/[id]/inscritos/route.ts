import { organizerFromRequest } from "@/lib/app-auth";
import { adminClient } from "@/lib/supabase/admin";
import { checkActiveOrganizer } from "@/lib/app-organizer";
import { isUuid } from "@/lib/app-results";
import { MAX_BYTES, buildRosterResponse, parseRosterBody, type RosterRow } from "@/lib/app-roster-upload";

// La app sube el roster que capturó en un evento (KIN-944). Contrato en docs/SYNC_API.md.
//   POST /api/app/eventos/<event_id>/inscritos  { contract_version, ropers: [...] }
//   -> 200 { contract_version, event_id, results: [{ app_id, status: "registered" | "already" | "rejected", global_id?, code?, web_name? }] }
// Solo con la cuenta del organizador (como la subida del evento), solo en SU evento. No modifica ni borra inscripciones: reenviar no duplica. No manda correos.
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const unavailable = () => json({ code: "service_unavailable", error: "Servicio no disponible" }, 503);

export async function POST(request: Request, ctx: RouteContext<"/api/app/eventos/[id]/inscritos">) {
  const auth = await organizerFromRequest(request);
  if (auth instanceof Response) return auth;

  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ code: "invalid_field", error: "El id del evento no es válido." }, 400);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ code: "payload_too_large", error: "El cuerpo es demasiado grande." }, 413);
  const parsed = parseRosterBody(await request.text());
  if (!parsed.ok) return json({ code: parsed.code, error: parsed.error }, parsed.status);

  const db = adminClient();
  if (!db) return unavailable();

  try {
    const organizer = await checkActiveOrganizer(db, auth.organizer);
    if (!organizer.ok) {
      return json({ code: organizer.status === 403 ? "organizer_not_active" : "service_unavailable", error: organizer.error }, organizer.status);
    }
    const eventId = id.toLowerCase();
    const { data, error } = await db.rpc("app_register_roster", { p_organizer: auth.organizer, p_event: eventId, p_ropers: parsed.ropers });
    if (error || !data) return unavailable();
    const result = buildRosterResponse(data as RosterRow, eventId);
    return json(result.body, result.status);
  } catch {
    return unavailable();
  }
}
