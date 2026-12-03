import { ACTIVE_DISCIPLINES } from "@/lib/disciplines";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getEventForViewer, getPublicEvent } from "@/lib/data/events";
import {
  getEventResults, getEventResultsForViewer, getRoundsOfResults, getRoundsOfResultsForViewer, searchEventResults, searchEventResultsForViewer,
} from "@/lib/data/event-results";
import { parseEventResultsQuery } from "@/lib/event-results";
import { toResultItem } from "@/lib/event-results-view";

// Siguiente página de los resultados de un evento publicado o finalizado (KIN-608). Información pública, sin cuenta ni código.
// KIN-859: un evento PRIVADO también responde, pero solo a quien puede verlo (su sesión) y la respuesta es `private, no-store`: nunca se comparte ni se cachea.
//   GET /api/eventos/<slug>/resultados?discipline=lazo&lang=es&after=30
//   Con `&q=ana` (KIN-768) devuelve de una vez solo a quienes coinciden por nombre, con su lugar real.
//   -> { rows: [...], next: número | null, total: número }   (`next` es el `after` de la página siguiente; null si ya no hay más)
export async function GET(request: Request, ctx: RouteContext<"/api/eventos/[id]/resultados">) {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") ?? "es";
  if (!hasLocale(lang)) return Response.json({ error: "Idioma no válido" }, { status: 400 });
  const parsed = parseEventResultsQuery(url, ACTIVE_DISCIPLINES.map((d) => d.id));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    let event = await getPublicEvent(id);
    let viewer = false;
    if (!event) { event = await getEventForViewer(id); viewer = event !== null; }
    if (!event?.uuid) return Response.json({ error: "Evento no encontrado" }, { status: 404, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
    const { discipline, after, q } = parsed.value;
    const page = viewer
      ? (q ? await searchEventResultsForViewer(event.uuid, discipline, q) : await getEventResultsForViewer(event.uuid, discipline, after))
      : (q ? await searchEventResults(event.uuid, discipline, q) : await getEventResults(event.uuid, discipline, after));
    const t = getDictionary(lang);
    const ids = page.rows.map((r) => r.id);
    const rounds = viewer ? await getRoundsOfResultsForViewer(event.uuid, ids) : await getRoundsOfResults(event.uuid, ids);
    return Response.json(
      { rows: page.rows.map((r) => toResultItem(r, lang, t, rounds[r.id])), next: page.next, total: page.total },
      { headers: viewer ? { "Cache-Control": "private, no-store", Vary: "Cookie" } : { "Cache-Control": "public, max-age=30" } },
    );
  } catch {
    return Response.json({ error: "No se pudieron leer los resultados" }, { status: 503 });
  }
}
