import { getDictionary, hasLocale } from "@/lib/i18n";
import { getEventForViewer, getPublicEvent } from "@/lib/data/events";
import { getEventResultRounds, getEventResultRoundsForViewer } from "@/lib/data/event-results";
import { isUuid } from "@/lib/event-results";
import { toRoundItems } from "@/lib/results-view";

// Rondas de UN resultado de un evento (KIN-608), solo cuando se abre en la página del evento: la lista no las trae.
//   GET /api/eventos/<slug>/resultados/<resultado>/rondas?lang=es  ->  { rounds: [...] }
// Un resultado que no existe, es de otro evento o es de un evento que no puedes ver responde 404.
// KIN-859: un evento PRIVADO responde solo a quien puede verlo (su sesión), con `private, no-store`.
export async function GET(request: Request, ctx: RouteContext<"/api/eventos/[id]/resultados/[result]/rondas">) {
  const { id, result } = await ctx.params;
  if (!isUuid(result)) return Response.json({ error: "El id no es válido." }, { status: 400 });
  const lang = new URL(request.url).searchParams.get("lang") ?? "es";
  if (!hasLocale(lang)) return Response.json({ error: "Idioma no válido" }, { status: 400 });

  try {
    let event = await getPublicEvent(id);
    let viewer = false;
    if (!event) { event = await getEventForViewer(id); viewer = event !== null; }
    if (!event?.uuid) return Response.json({ error: "Evento no encontrado" }, { status: 404, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
    const rounds = viewer ? await getEventResultRoundsForViewer(event.uuid, result.toLowerCase()) : await getEventResultRounds(event.uuid, result.toLowerCase());
    if (!rounds) return Response.json({ error: "Resultado no encontrado" }, { status: 404 });
    const t = getDictionary(lang);
    return Response.json({ rounds: toRoundItems(rounds, t) }, { headers: viewer ? { "Cache-Control": "private, no-store", Vary: "Cookie" } : { "Cache-Control": "public, max-age=60" } });
  } catch {
    return Response.json({ error: "No se pudieron leer las rondas" }, { status: 503 });
  }
}
