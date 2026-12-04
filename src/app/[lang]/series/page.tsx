import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { listPublicSeries } from "@/lib/data/series";
import { filterSeries, parseSeriesState, summarizeSeries, SERIES_STATES, type SeriesFilter } from "@/lib/series-list";
import { matchesName, parseSearch } from "@/lib/search";
import { SearchInput } from "@/components/SearchInput";
import { eventPhase, statusByDate } from "@/lib/event-time";
import { paginate, parsePage } from "@/lib/pagination";
import { fmtDate, type Lang } from "@/lib/format";
import { Pager } from "@/components/Pager";
import { PageSkeleton } from "@/components/PageSkeleton";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Dict } from "@/dictionaries/es";

const seriesHref = (lang: Lang, f: SeriesFilter, page = 1) => {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.state) params.set("estado", f.state);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/${lang}/series${qs ? `?${qs}` : ""}`;
};

// Buscador (formulario GET: sin JavaScript también funciona) y chips de estado que conservan la búsqueda.
function Controls({ lang, t, f }: { lang: Lang; t: Dict; f: SeriesFilter }) {
  const l = t.series.list;
    return (
    <div className="mt-4 space-y-3">
      <form method="get" action={`/${lang}/series`} role="search" aria-label={l.searchLabel} className="relative flex items-center gap-1 rounded-full border border-line bg-white p-1 focus-within:border-ink sm:max-w-lg">
        {f.state && <input type="hidden" name="estado" value={f.state} />}
        <button aria-label={l.searchLabel} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-sand hover:text-ink">
          <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m13.5 13.5 4 4M8.5 15a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z" /></svg>
        </button>
        <SearchInput applied={f.q} maxLength={80} placeholder={l.searchPlaceholder} aria-label={l.searchLabel} autoComplete="off" enterKeyHint="search" className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </form>
      <nav aria-label={l.filterLabel} className="flex rounded-full bg-sand p-1 sm:max-w-md">
        {(["", ...SERIES_STATES] as const).map((s) => (
          <Link key={s || "all"} href={seriesHref(lang, { q: f.q, state: s })} scroll={false} aria-current={f.state === s ? "page" : undefined}
            className={`flex flex-1 items-center justify-center whitespace-nowrap rounded-full px-1 py-2.5 text-[13px] transition sm:text-sm ${f.state === s ? "bg-white font-medium shadow-[0_1px_3px_rgba(20,19,17,0.12)]" : "text-muted hover:text-ink"}`}>{s ? l.state[s] : l.all}</Link>
        ))}
      </nav>
    </div>
  );
}

const STATE_STYLE = { ongoing: "bg-ink text-white", upcoming: "bg-sand text-ink", finished: "bg-sand text-muted" } as const;

// KIN-867: el listado público de series. Solo lo que ve cualquier visitante: una serie sin eventos públicos no aparece.
async function List({ lang, t, page, f }: { lang: Lang; t: Dict; page: number; f: SeriesFilter }) {
  // Los datos públicos se leen al atender la visita, no al compilar (así el build no necesita conectarse a la base).
  await connection();
  const today = new Date().toISOString().slice(0, 10);
  const all = summarizeSeries(await listPublicSeries(), today, (e) =>
    eventPhase({ status: statusByDate(e), enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed }) === "open");
  const l = t.series.list;
  if (all.length === 0) return <p className="mt-6 text-muted">{l.empty}</p>;
  const cards = filterSeries(all, f, matchesName);
  if (cards.length === 0) return (
    <p className="mt-6 rounded-2xl bg-sand p-6 text-center text-muted">{l.noResults} <Link href={`/${lang}/series`} className="font-medium underline">{l.clear}</Link></p>
  );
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
      <Pager at={at} l={{ nav: t.common.pager.nav, prev: t.common.pager.prev, next: t.common.pager.next, range: t.common.pager.range }} href={(p) => seriesHref(lang, f, p)} />
    </>
  );
}

async function Inner({ props }: { props: PageProps<"/[lang]/series"> }) {
  const lang = await resolveLang(props.params);
  const sp = await props.searchParams;
  const t = getDictionary(lang);
  const f: SeriesFilter = { q: parseSearch(sp.q), state: parseSeriesState(sp.estado) };
  return (
    <div className="page">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.series.list.title}</h1>
      <p className="mt-2 text-muted">{t.series.list.subtitle}</p>
      <Controls lang={lang} t={t} f={f} />
      <List lang={lang} t={t} page={parsePage(sp.page)} f={f} />
    </div>
  );
}

export default function Series(props: PageProps<"/[lang]/series">) {
  return <Suspense fallback={<PageSkeleton />}><Inner props={props} /></Suspense>;
}
