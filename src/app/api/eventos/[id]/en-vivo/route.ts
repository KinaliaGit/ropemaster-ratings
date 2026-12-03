import { isUuid } from "@/lib/app-results";
import { etagMatches, liveEtag, toLiveSnapshot } from "@/lib/app-live";
import { readLiveRow } from "@/lib/data/live";

// Lectura de la foto en vivo de un evento (KIN-787, H13.6). La página la sondea cada 5 s.
//   GET /api/eventos/<event_id>/en-vivo  ->  200 LiveSnapshot + ETag  |  304 (sin cambios)  |  404 (sin foto, borrador, sin permiso o inexistente)
// KIN-859: un evento PÚBLICO publicado o finalizado lo lee cualquiera y la CDN puede servir la misma respuesta unos segundos a todos. Un evento PRIVADO
// solo lo lee quien puede verlo (organizador, inscritos, en espera, invitados), con SU sesión (cookie), y esa respuesta es `private, no-store`:
// nunca se comparte ni se guarda. Un 404 tampoco se cachea, para que quien sí tiene permiso no se quede sin ver la foto que acaba de empezar.
// Nunca trae correos, celulares ni pagos.
const PUBLIC_CACHE = "public, s-maxage=5, stale-while-revalidate=10";
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(request: Request, ctx: RouteContext<"/api/eventos/[id]/en-vivo">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ error: "Evento no encontrado" }, { status: 404, headers: { "Cache-Control": "no-store" } });

  // Solo se prueba con la sesión de quien visita si trae cookies (sin ellas no hay nadie que pudiera ver un privado).
  const hasSession = (request.headers.get("cookie") ?? "").includes("sb-");
  let read;
  try {
    read = await readLiveRow(id.toLowerCase(), { tryViewer: hasSession });
  } catch {
    return Response.json({ error: "Servicio no disponible" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!read.row) return Response.json({ error: "Evento no encontrado" }, { status: 404, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });

  const etag = liveEtag(read.row.revision);
  const headers = read.scope === "public" ? { ETag: etag, "Cache-Control": PUBLIC_CACHE } : { ETag: etag, ...PRIVATE_HEADERS };
  if (etagMatches(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return Response.json(toLiveSnapshot(read.row), { headers });
}
