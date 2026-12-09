import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPublicSeries, getSeriesRowForViewer } from "@/lib/data/series";
import { listPrivateEventsForViewer } from "@/lib/data/events";
import { getSession } from "@/lib/session";
import { groupSeriesEvents } from "@/lib/series-groups";
import type { EventItem } from "@/lib/types";
import { eventPhase, statusByDate, fmtDeadline } from "@/lib/event-time";
import { fmtDate, type Lang } from "@/lib/format";
import { dateBlock } from "@/lib/upcoming";
import { BackLink } from "@/components/BackLink";
import { PhaseBadge } from "@/components/PhaseBadge";
import { PageSkeleton } from "@/components/PageSkeleton";
import { fmtEnrolled } from "@/lib/event-capacity";
import { getDictionary, resolveLang } from "@/lib/i18n";

async function SerieInner({ params }: { params: PageProps<"/[lang]/series/[id]">["params"] }) {
  // Los datos públicos se leen al atender la visita, no al compilar (así el build no necesita conectarse a la base).
  await connection();
  const lang: Lang = await resolveLang(params);
  const { id } = await params;
  const t = getDictionary(lang);
  // KIN-891: lo público (en caché) más los eventos privados que ESTA persona puede ver (con su sesión, sin caché; sin sesión no hay ninguno).
  const [found, session] = await Promise.all([getPublicSeries(id), getSession()]);
  const privateEvents = session ? (await listPrivateEventsForViewer()).filter((e) => e.series?.slug === id) : [];
  const x = found?.series ?? (privateEvents.length > 0 ? await getSeriesRowForViewer(id) : null);
  if (!x) notFound();
  const { main: events, privates, total } = groupSeriesEvents(found?.events ?? [], privateEvents, (e) => statusByDate(e) === "finalizado");
  if (total === 0) notFound(); // nada visible para quien visita: la serie no existe para esa persona
  const phaseOf = (e: EventItem) => eventPhase({ status: statusByDate(e), enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed });
  const all = [...events, ...privates];
  const finished = all.filter((e) => statusByDate(e) === "finalizado").length;
  const open = all.filter((e) => phaseOf(e) === "open").length;
  const stat = (n: number, label: string) => <div><dd className="text-2xl font-semibold tabular-nums">{n}</dd><dt className="text-xs text-white/70">{label}</dt></div>;
  const renderEvents = (list: EventItem[]) => (
    <ul className="stagger card mt-4 divide-y divide-line overflow-hidden">
      {list.map((e) => {
        const phase = phaseOf(e);
        const d = dateBlock(e.date, lang);
        return (
          <li key={e.uuid}>
            <Link href={`/${lang}/eventos/${e.id}`} className="flex items-start gap-3 px-4 py-3 transition hover:bg-sand sm:gap-4">
              <div className="w-12 shrink-0 rounded-xl bg-sand py-1.5 text-center leading-tight" aria-hidden={!d}>
                <span className="block text-lg font-semibold tabular-nums">{d?.day ?? "–"}</span>
                <span className="block text-xs text-muted">{d?.month}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium leading-snug">{e.name}</p>
                <p className="break-words text-sm text-muted">{[e.venue, e.city].filter(Boolean).join(", ")}</p>
                <p className="mt-0.5 text-sm text-muted">
                  <span className="tabular-nums">{fmtEnrolled(e.enrolled, e.capacity)}</span> {t.series.enrolled}
                  {phase === "upcoming" && e.registrationOpensAt && <>{" · "}{t.series.opensOn} {fmtDeadline(e.registrationOpensAt, e.timezone, lang)}</>}
                  {phase === "open" && e.registrationClosesAt && <>{" · "}{t.series.closesOn} {fmtDeadline(e.registrationClosesAt, e.timezone, lang)}</>}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <PhaseBadge phase={phase} label={t.series.phase[phase]} />
                {e.visibility === "privado" && <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-muted">{t.series.privateBadge}</span>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="page">
      <BackLink href={`/${lang}/series`}>{t.series.list.back}</BackLink>
      <header className="mt-3 rounded-3xl bg-ink p-6 text-white sm:p-8">
        <p className="text-xs text-white/70">{t.series.label} · <span className="tabular-nums">{total}</span> {total === 1 ? t.series.list.eventsOne : t.series.eventsCount}</p>
        <h1 className="mt-1 text-3xl font-semibold leading-tight sm:text-4xl">{x.name}</h1>
        <p className="mt-2 text-sm text-white/80">{t.series.dates} {fmtDate(x.startDate, lang)} {t.series.to} {fmtDate(x.endDate, lang)}{x.organizer && <> · {t.series.organizedBy} {x.organizer}</>}</p>
        <dl className="mt-6 flex gap-8 border-t border-white/15 pt-4">
          {stat(finished, t.series.list.done)}
          {stat(total - finished, t.series.list.toCome)}
          {open > 0 && stat(open, t.series.list.openNow)}
        </dl>
      </header>
      {x.description && <p className="mt-6 max-w-2xl whitespace-pre-line text-lg">{x.description}</p>}

      <h2 className="mt-8 text-xl font-semibold">{t.series.eventsTitle}</h2>
      {renderEvents(events)}
      {privates.length > 0 && (
        <section data-testid="series-private-events">
          <h2 className="mt-10 text-xl font-semibold">{t.series.privateEventsTitle}</h2>
          <p className="mt-1 text-sm text-muted">{t.series.privateEventsHint}</p>
          {renderEvents(privates)}
        </section>
      )}
    </div>
  );
}

export default function Serie(props: PageProps<"/[lang]/series/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><SerieInner params={props.params} /></Suspense>;
}
