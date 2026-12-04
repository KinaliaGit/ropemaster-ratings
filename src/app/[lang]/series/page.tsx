import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { listPublicSeries } from "@/lib/data/series";
import { summarizeSeries } from "@/lib/series-list";
import { eventPhase, statusByDate } from "@/lib/event-time";
import { paginate, parsePage } from "@/lib/pagination";
import { fmtDate, type Lang } from "@/lib/format";
import { Pager } from "@/components/Pager";
import { PageSkeleton } from "@/components/PageSkeleton";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Dict } from "@/dictionaries/es";

const STATE_STYLE = { ongoing: "bg-ink text-white", upcoming: "bg-sand text-ink", finished: "bg-sand text-muted" } as const;

// KIN-867: el listado público de series. Solo lo que ve cualquier visitante: una serie sin eventos públicos no aparece.
async function List({ lang, t, page }: { lang: Lang; t: Dict; page: number }) {
  // Los datos públicos se leen al atender la visita, no al compilar (así el build no necesita conectarse a la base).
  await connection();
  const today = new Date().toISOString().slice(0, 10);
  const cards = summarizeSeries(await listPublicSeries(), today, (e) =>
    eventPhase({ status: statusByDate(e), enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed }) === "open");
  const l = t.series.list;
  if (cards.length === 0) return <p className="mt-6 text-muted">{l.empty}</p>;
  const at = paginate(cards.length, page);
  return (
    <>
      <ul className="mt-6 space-y-3">
        {cards.slice(at.start, at.end).map((c) => (
          <li key={c.slug}>
            <Link href={`/${lang}/series/${c.slug}`} className="card block p-4 transition hover:border-ink" aria-label={`${l.open}: ${c.name}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm tabular-nums text-muted">{fmtDate(c.startDate, lang)} {t.series.to} {fmtDate(c.endDate, lang)}</p>
                  <p className="font-semibold leading-snug">{c.name}</p>
                  {c.organizer && <p className="mt-0.5 text-sm text-muted">{t.series.organizedBy} {c.organizer}</p>}
                  <p className="mt-1 text-sm text-muted">
                    <span className="tabular-nums">{c.eventsCount}</span> {t.series.eventsCount}
                    {c.openCount > 0 && <>{" · "}<span className="tabular-nums">{c.openCount}</span> {l.openWord}</>}
                    {c.next && <>{" · "}{l.next}: {c.next.name}, {fmtDate(c.next.date, lang)}</>}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATE_STYLE[c.state]}`}>{l.state[c.state]}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pager at={at} l={{ nav: t.common.pager.nav, prev: t.common.pager.prev, next: t.common.pager.next, range: t.common.pager.range }} href={(p) => `/${lang}/series?page=${p}`} />
    </>
  );
}

async function Inner({ props }: { props: PageProps<"/[lang]/series"> }) {
  const lang = await resolveLang(props.params);
  const sp = await props.searchParams;
  const t = getDictionary(lang);
  return (
    <div className="page">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.series.list.title}</h1>
      <p className="mt-2 text-muted">{t.series.list.subtitle}</p>
      <List lang={lang} t={t} page={parsePage(sp.page)} />
    </div>
  );
}

export default function Series(props: PageProps<"/[lang]/series">) {
  return <Suspense fallback={<PageSkeleton />}><Inner props={props} /></Suspense>;
}
