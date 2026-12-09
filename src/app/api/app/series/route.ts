import { organizerFromRequest } from "@/lib/app-auth";
import { checkActiveOrganizer } from "@/lib/app-organizer";
import { MAX_BYTES } from "@/lib/app-event-upload";
import { buildUploadSeriesResponse, parseUploadSeriesBody, seriesDbFailure, type UploadSeriesRow } from "@/lib/app-series-upload";
import { adminClient } from "@/lib/supabase/admin";

// La app sube una serie sola (KIN-924, parte C de KIN-912). Contrato en docs/SYNC_API.md.
//   POST /api/app/series  { contract_version, series: { app_id, name, start_date, end_date } }
//   -> 201 (creada) o 200 (ya existía, no se modifica) { contract_version, created, series: { id, slug } }
// Plantilla vacía (se completa en la web) y sin tocar visibilidad. Reenviar el mismo `series.app_id` no duplica ni cambia nada.
// Sesión de la app (correo y contraseña), no enlace de evento.
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const unavailable = () => json({ code: "service_unavailable", error: "Servicio no disponible" }, 503);

export async function POST(request: Request) {
  const auth = await organizerFromRequest(request);
  if (auth instanceof Response) return auth;
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ code: "payload_too_large", error: "El cuerpo es demasiado grande." }, 413);
  const parsed = parseUploadSeriesBody(await request.text());
  if (!parsed.ok) return json({ code: parsed.code, error: parsed.error }, parsed.status);

  const db = adminClient();
  if (!db) return unavailable();
  try {
    const organizer = await checkActiveOrganizer(db, auth.organizer);
    if (!organizer.ok) return json({ code: organizer.status === 403 ? "organizer_not_active" : "service_unavailable", error: organizer.error }, organizer.status);
    const { data, error } = await db.rpc("app_upload_series", { p_organizer: auth.organizer, p_series: parsed.series });
    if (error) {
      const known = seriesDbFailure(error.message ?? "");
      return known ? json({ code: known.code, error: known.error }, known.status) : unavailable();
    }
    const row = data as UploadSeriesRow | null;
    if (!row?.id) return unavailable();
    return json(buildUploadSeriesResponse(row), row.created ? 201 : 200);
  } catch {
    return unavailable();
  }
}
