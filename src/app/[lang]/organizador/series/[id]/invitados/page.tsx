import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Gate } from "@/components/Gate";
import { InviteesBulkBar } from "@/components/InviteesBulkBar";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Pager } from "@/components/Pager";
import { SearchInput } from "@/components/SearchInput";
import { SeriesInviteBox } from "@/components/SeriesInviteBox";
import { getOrganizerSeries } from "@/lib/data/series";
import { listSeriesInvitees } from "@/lib/data/series-invitations";
import { removeSeriesInviteesAction } from "@/lib/series-invitation-actions";
import { countInvitees, filterInvitees, parseSeriesInviteFilter, SERIES_INVITE_FILTERS, SERIES_INVITES_PAGE_SIZE, type SeriesInviteFilter } from "@/lib/series-invitations";
import { paginate, parsePage } from "@/lib/pagination";
import { parseSearch } from "@/lib/search";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Lang } from "@/lib/format";

// KIN-886: administrar los invitados de una serie. La lista no vive en la página de la serie para que 50 invitados no la alarguen.
const href = (lang: Lang, id: string, f: { q: string; state: SeriesInviteFilter }, page = 1) => {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.state) params.set("estado", f.state);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/${lang}/organizador/series/${id}/invitados${qs ? `?${qs}` : ""}`;
};

async function Page({ props }: { props: PageProps<"/[lang]/organizador/series/[id]/invitados"> }) {
  const lang = await resolveLang(props.params);
  const { id } = await props.params;
  const sp = await props.searchParams;
  const t = getDictionary(lang);
  const inv = t.org.series.inv;
  const f = { q: parseSearch(sp.q), state: parseSeriesInviteFilter(sp.estado) };
  const page = parsePage(sp.page);
  const removed = typeof sp.quitados === "string" ? sp.quitados : null;
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/series/${id}/invitados`}>
      {async (s) => {
        if (!s.verified) redirect(`/${lang}/organizador`);
        const found = await getOrganizerSeries(s.id, id);
        if (!found) notFound();
        const { series: x } = found;
        const rows = await listSeriesInvitees(x.uuid);
        const counts = countInvitees(rows);
        const shown = filterInvitees(rows, f);
        const at = paginate(shown.length, page, SERIES_INVITES_PAGE_SIZE);
        const stateLabel = (r: (typeof rows)[number]) =>
          r.state === "inscrita" ? (r.enrolledEvents === 1 ? inv.enrolledOne : inv.enrolledMany.replace("{n}", String(r.enrolledEvents))) : r.state === "rechazo" ? inv.declined : inv.pending;
        const badge = { inscrita: "bg-emerald-50 text-emerald-800", rechazo: "bg-sand text-muted", sin_responder: "bg-brand-soft text-brand-hot" } as const;
        return (
          <div className="page">
            <BackLink href={`/${lang}/organizador/series/${x.id}`}>{inv.back}</BackLink>
            <h1 className="mt-2 text-3xl font-semibold">{inv.title} <span className="text-xl font-normal tabular-nums text-muted">({rows.length})</span></h1>
            <p className="mt-1 text-sm text-muted">{x.name} · {inv.hint}</p>
            {removed === "ninguno" && <p role="status" className="mt-6 rounded-2xl bg-sand p-4 text-sm">{inv.msg.removedNone}</p>}
            {removed && removed !== "ninguno" && <p role="status" className="mt-6 rounded-2xl bg-brand-soft p-4 text-sm font-medium">{inv.msg.removed.replace("{n}", String(Number(removed) || 0))}</p>}

            <section className="card mt-6 p-5"><SeriesInviteBox seriesId={x.uuid} lang={lang} l={inv} many /></section>

            {rows.length === 0 ? <p className="mt-6 rounded-2xl bg-sand p-6 text-center text-muted">{inv.none}</p> : (
              <>
                <form method="get" action={`/${lang}/organizador/series/${x.id}/invitados`} role="search" aria-label={inv.searchLabel} className="mt-6 flex items-center gap-1 rounded-full border border-line bg-white p-1 focus-within:border-ink sm:max-w-lg">
                  {f.state && <input type="hidden" name="estado" value={f.state} />}
                  <button aria-label={inv.searchLabel} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-sand hover:text-ink">
                    <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m13.5 13.5 4 4M8.5 15a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z" /></svg>
                  </button>
                  <SearchInput applied={f.q} maxLength={80} placeholder={inv.searchPlaceholder} aria-label={inv.searchLabel} autoComplete="off" enterKeyHint="search" className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
                </form>
                <nav aria-label={inv.filterLabel} className="mt-3 flex overflow-x-auto rounded-full bg-sand p-1 sm:max-w-xl">
                  {SERIES_INVITE_FILTERS.map((state) => (
                    <Link key={state || "all"} href={href(lang, x.id, { q: f.q, state })} scroll={false} aria-current={f.state === state ? "page" : undefined}
                      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2.5 text-[13px] transition sm:text-sm ${f.state === state ? "bg-white font-medium shadow-[0_1px_3px_rgba(20,19,17,0.12)]" : "text-muted hover:text-ink"}`}>
                      {inv.states[state || "all"]} <span className="tabular-nums">{counts[state]}</span>
                    </Link>
                  ))}
                </nav>
                <form action={removeSeriesInviteesAction}>
                  <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={x.id} /><input type="hidden" name="seriesId" value={x.uuid} />
                  <InviteesBulkBar l={inv.bulk} />
                  {shown.length === 0 ? (
                    <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{inv.noResults} <Link href={href(lang, x.id, { q: "", state: "" })} className="font-medium underline">{inv.clear}</Link></p>
                  ) : (
                    <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                      {shown.slice(at.start, at.end).map((r) => (
                        <li key={r.email} className="flex items-center gap-3 px-4 py-3">
                          <input type="checkbox" name="emails" value={r.email} aria-label={r.email} className="size-4 shrink-0 accent-ink" />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.email}</span>
                          {r.mailFailed && <span className="hidden text-xs text-red-800 sm:inline">{inv.mailFailed}</span>}
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${badge[r.state]}`}>{stateLabel(r)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </form>
                <Pager at={at} l={{ nav: t.common.pager.nav, prev: t.common.pager.prev, next: t.common.pager.next, range: t.common.pager.range }} href={(p) => href(lang, x.id, f, p)} />
              </>
            )}
          </div>
        );
      }}
    </Gate>
  );
}

export default function Invitados(props: PageProps<"/[lang]/organizador/series/[id]/invitados">) {
  return <Suspense fallback={<PageSkeleton />}><Page props={props} /></Suspense>;
}
