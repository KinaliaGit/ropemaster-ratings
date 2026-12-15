import { after } from "next/server";
import { organizerFromRequest } from "@/lib/app-auth";
import { guardEvent, guardScope } from "@/lib/app-connection";
import { adminClient } from "@/lib/supabase/admin";
import { checkActiveOrganizer } from "@/lib/app-organizer";
import { isUuid, parsePromoteBody, promoteResponse } from "@/lib/app-results";
import { emailParticipant } from "@/lib/notify";

// La app pasa a alguien de la lista de espera de la web a inscrito (KIN-920). Es lo mismo que el botón «Pasar a inscrito» de la pantalla del organizador:
//   POST /api/app/eventos/<event_id>/espera/<entry_id>/promover  { contract_version }
//   -> 200 { contract_version, event_id, entry_id, registration_id, status: "promoted" }
//   -> 404 waitlist_entry_not_found (también lo que ve un reintento: al inscribirse, la fila de espera se borra)
//   -> 409 capacity_full | already_registered | event_closed | invalid_category
// `<entry_id>` es el `id` de cada entrada de `waitlist[]` de `GET /api/app/eventos`. Necesita `results:write` y que `<event_id>` sea su evento. La persona queda
// inscrita y pendiente de pago, con el monto que calcula la base; recibe el mismo aviso dentro de la web y el mismo correo que si se hiciera desde la web.
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

export async function POST(request: Request, ctx: RouteContext<"/api/app/eventos/[id]/espera/[entry]/promover">) {
  const auth = await organizerFromRequest(request, { eventToken: true });
  if (auth instanceof Response) return auth;
  const noScope = guardScope(auth.grant, "results:write");
  if (noScope) return noScope;

  const { id, entry } = await ctx.params;
  if (!isUuid(id)) return json({ error: "El id del evento no es válido." }, 400);
  if (!isUuid(entry)) return json({ error: "El id de la entrada de espera no es válido." }, 400);
  const otherEvent = guardEvent(auth.grant, id);
  if (otherEvent) return otherEvent;
  const parsed = parsePromoteBody(await request.text());
  if (!parsed.ok) return json({ code: parsed.code, error: parsed.error }, parsed.status);

  const db = adminClient();
  if (!db) return json({ error: "Servicio no disponible" }, 503);

  try {
    const organizer = await checkActiveOrganizer(db, auth.organizer);
    if (!organizer.ok) return json({ error: organizer.error }, organizer.status);

    const eventId = id.toLowerCase();
    const entryId = entry.toLowerCase();
    const { data, error } = await db.rpc("app_promote_waitlist_entry", { p_organizer: auth.organizer, p_event: eventId, p_entry: entryId });
    const row = (data as { outcome: string; registration_id: string | null; roper_id: string | null }[] | null)?.[0];
    if (error || !row) return json({ error: "Servicio no disponible" }, 503);
    const result = promoteResponse(row.outcome, eventId, entryId, row.registration_id);

    // El correo sale aparte y, si falla, no deshace nada (igual que en la web). Solo si de verdad se inscribió.
    if (result.status === 200 && row.roper_id) {
      const { data: ev } = await db.from("events").select("name, event_date, city, venue, organizer_name, organizer_id").eq("id", eventId).maybeSingle();
      if (ev) {
        after(() => emailParticipant({
          kind: "promoted", roperId: row.roper_id as string, eventName: ev.name, eventDate: ev.event_date, place: [ev.venue, ev.city].filter(Boolean).join(", "),
          organizerId: ev.organizer_id, organizerName: ev.organizer_name ?? "", reason: "", paid: false,
        }));
      }
    }
    return json(result.body, result.status);
  } catch {
    return json({ error: "Servicio no disponible" }, 503);
  }
}
