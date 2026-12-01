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
import { toLiveSnapshot, type LiveRow } from "@/lib/app-live";
import { getPublicEvent } from "@/lib/data/events";
import { LIVE_DEMO } from "@/lib/flags";
import { getDictionary, resolveLang } from "@/lib/i18n";
import { adminClient } from "@/lib/supabase/admin";

// Vista pública de un evento en vivo (KIN-558 diseño de Anita; KIN-787 datos reales). La primera foto sale del servidor y después la página la sondea sola.
// Sin foto real el evento todavía no empieza: se dice así. La demostración de Anita (datos inventados) solo se ve en desarrollo y a propósito, con `?demo=1`.
// Solo existe para eventos que se pueden ver en público (`getPublicEvent`); `get_live_snapshot` además exige que sean públicos.
async function Page({ params, searchParams }: { params: PageProps<"/[lang]/eventos/[id]/en-vivo">["params"]; searchParams: PageProps<"/[lang]/eventos/[id]/en-vivo">["searchParams"] }) {
  await connection();
  const lang = await resolveLang(params);
  const { id } = await params;
  const { demo } = await searchParams;
  const e = await getPublicEvent(id);
  if (!e?.uuid) notFound();
  const t = getDictionary(lang);
  const { data } = (await adminClient()?.rpc("get_live_snapshot", { p_event: e.uuid })) ?? { data: null };
  const row = (data as LiveRow[] | null)?.[0];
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
            <EventResultsSection slug={e.id} uuid={e.uuid} disciplines={disciplines} lang={lang} t={t} />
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
