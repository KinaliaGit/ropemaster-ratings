import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink";
import { LiveView } from "@/components/LiveView";
import { EventResultsSection } from "@/components/EventResultsSection";
import { ACTIVE_DISCIPLINES, DEFAULT_DISCIPLINE, type DisciplineId } from "@/lib/disciplines";
import { statusByDate } from "@/lib/event-time";
import { PageSkeleton } from "@/components/PageSkeleton";
import { toLiveSnapshot } from "@/lib/app-live";
import { getEventForViewer, getPublicEvent } from "@/lib/data/events";
import { readLiveRow } from "@/lib/data/live";
import { LIVE_DEMO } from "@/lib/flags";
import { getDictionary, resolveLang } from "@/lib/i18n";

// Vista pública de un evento en vivo (KIN-558 diseño de Anita; KIN-787 datos reales). La primera foto sale del servidor y después la página la sondea sola.
// Sin foto real el evento todavía no empieza: se dice así. La demostración de Anita (datos inventados) solo se ve en desarrollo y a propósito, con `?demo=1`.
// KIN-859: un evento PRIVADO también tiene vista en vivo, pero solo para quien puede verlo (organizador, inscritos, en espera, invitados): se lee con su sesión
// (`getEventForViewer` y `get_live_snapshot` con `can_view_event`). Para cualquier otra persona la página no existe (404).
async function Page({ params, searchParams }: { params: PageProps<"/[lang]/eventos/[id]/en-vivo">["params"]; searchParams: PageProps<"/[lang]/eventos/[id]/en-vivo">["searchParams"] }) {
  await connection();
  const lang = await resolveLang(params);
  const { id } = await params;
  const { demo } = await searchParams;
  let e = await getPublicEvent(id);
  let viewer = false;
  if (!e) { e = await getEventForViewer(id); viewer = e !== null; }
  if (!e?.uuid) notFound();
  const t = getDictionary(lang);
  const { row } = await readLiveRow(e.uuid, { tryViewer: viewer });
  // Un evento terminado del que no se publicó la foto en vivo: se ven sus resultados finales, no «aún no empieza».
  const finished = statusByDate(e) === "finalizado" && !row;
  const disciplines: DisciplineId[] = ACTIVE_DISCIPLINES.filter((d) => e.disciplines.includes(d.id)).map((d) => d.id);
  if (disciplines.length === 0) disciplines.push(DEFAULT_DISCIPLINE);
  return (
    <div className="page">
     <div className="mx-auto max-w-2xl">
      <BackLink href={`/${lang}`}>{t.nav.events}</BackLink>
      <div className="mt-4">
        {finished ? (
          <>
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-medium text-white">{t.live.final}</span>
            <h1 className="mt-1.5 break-words text-xl font-semibold sm:text-3xl">{e.name}</h1>
            <EventResultsSection slug={e.id} uuid={e.uuid} disciplines={disciplines} lang={lang} t={t} viewer={viewer} />
          </>
        ) : <LiveView
          eventId={e.uuid}
          initial={row ? toLiveSnapshot(row) : null}
          demo={LIVE_DEMO && demo === "1" ? { name: e.name, venue: [e.venue, e.city].filter(Boolean).join(", ") } : null}
          labels={t.live}
        />}
      </div>
      <div className="mt-6 text-center">
        <Link href={`/${lang}/eventos/${e.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-6 text-sm font-medium hover:border-ink">{t.live.details}</Link>
      </div>
     </div>
    </div>
  );
}

export default function EventoEnVivo(props: PageProps<"/[lang]/eventos/[id]/en-vivo">) {
  return <Suspense fallback={<PageSkeleton />}><Page params={props.params} searchParams={props.searchParams} /></Suspense>;
}
