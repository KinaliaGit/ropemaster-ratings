import { dateBlock } from "@/lib/upcoming";
import { BackLink } from "@/components/BackLink";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { PageSkeleton } from "@/components/PageSkeleton";
import { fmtEnrolled } from "@/lib/event-capacity";
import { Gate } from "@/components/Gate";
import { CopyLink } from "@/components/CopyLink";
import { PhaseBadge } from "@/components/PhaseBadge";
import { SeriesEventsForm } from "@/components/SeriesEventsForm";
import { getOrganizerSeries } from "@/lib/data/series";
import { bulkSeriesEvents, deleteSeries } from "@/lib/series-actions";
import { SeriesInviteBox } from "@/components/SeriesInviteBox";
import { listSeriesInvitees } from "@/lib/data/series-invitations";
import { countInvitees } from "@/lib/series-invitations";
import { SeriesBulkBar } from "@/components/SeriesBulkBar";
import { SearchInput } from "@/components/SearchInput";
import { Pager } from "@/components/Pager";
import { matchesEvent, parseSearch } from "@/lib/search";
import { paginate, parsePage } from "@/lib/pagination";
import { countSeriesEvents, filterSeriesEvents, SERIES_EVENTS_PAGE_SIZE, SERIES_EVENT_FILTERS, type SeriesEventFilter } from "@/lib/series-events-list";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { eventPhase, fmtDeadline, hasEventPassed, statusByDate } from "@/lib/event-time";
import { sortSeriesEvents } from "@/lib/series-groups";
import { fmtDate } from "@/lib/format";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Session } from "@/lib/session";
import type { Dict } from "@/dictionaries/es";
import type { Lang } from "@/lib/format";

type ListState = { q: string; state: SeriesEventFilter; page: number };

// Dirección de la lista de eventos con su búsqueda, filtro y página (lo vacío no se escribe).
const listHref = (lang: Lang, id: string, f: { q: string; state: SeriesEventFilter }, page = 1) => {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.state) params.set("estado", f.state);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/${lang}/organizador/series/${id}${qs ? `?${qs}` : ""}`;
};

type Flags = { nueva: boolean; editada: boolean; evento: boolean; agregados: number; borrado: boolean; publicados: boolean; incompletos: number; error: string | null; borrarError: string | null; masivo: string | null; ok: number; omitidos: number };

async function Manage({ s, id, lang, t, flags, shareUrl, list }: { s: Session; id: string; lang: Lang; t: Dict; flags: Flags; shareUrl: string; list: ListState }) {
  // Un organizador solo gestiona sus propias series (la base además lo impone).
  const found = await getOrganizerSeries(s.id, id);
  if (!found) notFound();
  const { series: x, template } = found;
  // KIN-891: mismo orden que la página pública de la serie: primero lo que falta (el más cercano) y después lo que ya terminó (el más reciente).
  // Aquí también hay borradores: uno con la fecha ya pasada cuenta como terminado.
  const events = sortSeriesEvents(found.events, (e) => statusByDate(e) === "finalizado" || hasEventPassed(e));
  const m = t.org.series, ev = m.ev;
  const invitees = await listSeriesInvitees(x.uuid);
  const inviteeCounts = countInvitees(invitees);
  const inv = m.inv;
  const counts = countSeriesEvents(events);
  const headFinished = events.filter((e) => e.status === "finalizado").length;
  const headOpen = events.filter((e) => eventPhase({ status: e.status, enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed }) === "open").length;
  const shown = filterSeriesEvents(events, list, matchesEvent);
  const at = paginate(shown.length, list.page, SERIES_EVENTS_PAGE_SIZE);
  // La serie siempre es pública; invitar tiene sentido cuando tiene eventos privados (o van a nacer privados por la plantilla) o ya hay invitados.
  const hasPrivate = template.visibility === "privado" || events.some((e) => e.visibility === "privado") || invitees.length > 0;
  const anyPublic = events.some((e) => e.status !== "borrador");
  const errorMsg = flags.error ? (ev.errors as Record<string, string>)[flags.error] ?? ev.errors.failed : null;
  // Los errores de borrado (del_*) se muestran arriba, junto a la lista; los de agregar, dentro del formulario.
  const delError = flags.error?.startsWith("del_") ? errorMsg : null;
  const addError = flags.error && !flags.error.startsWith("del_") ? errorMsg : null;
  return (
    <>
      <div className="page">
       <div className="mx-auto max-w-3xl">
        <BackLink href={`/${lang}/organizador?ver=series`}>{m.back}</BackLink>
        <header className="mt-3 rounded-3xl bg-ink p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-xs text-white/70">{t.series.label} · <span className="tabular-nums">{events.length}</span> {events.length === 1 ? t.series.list.eventsOne : t.series.eventsCount}</p>
            <div className="flex flex-wrap gap-2">
              {anyPublic && <Link href={`/${lang}/series/${x.id}`} className="btn btn-sm bg-white/10 text-white hover:bg-white/20">{m.publicPage}</Link>}
              <Link href={`/${lang}/organizador/series/${x.id}/editar`} className="btn btn-sm bg-white text-ink hover:bg-white/90">{m.edit}</Link>
            </div>
          </div>
          <h1 className="mt-1 break-words text-3xl font-semibold leading-tight">{x.name}</h1>
          <p className="mt-2 text-sm text-white/80"><span className="tabular-nums">{fmtDate(x.startDate, lang)} – {fmtDate(x.endDate, lang)}</span></p>
          {x.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-sm text-white/90">{x.description}</p>}
          {events.length > 0 && (
            <dl className="mt-6 flex gap-8 border-t border-white/15 pt-4">
              {[[headFinished, t.series.list.done], [events.length - headFinished, t.series.list.toCome], ...(headOpen > 0 ? [[headOpen, t.series.list.openNow]] : [])].map(([n, label]) => <div key={label}><dd className="text-2xl font-semibold tabular-nums">{n}</dd><dt className="text-xs text-white/70">{label}</dt></div>)}
            </dl>
          )}
        </header>
        {flags.nueva && <p role="status" className="notice notice-ok mt-6 font-medium">{m.created}</p>}
        {flags.editada && <p role="status" className="notice notice-ok mt-6 font-medium">{m.saved}</p>}
        {flags.evento && <p role="status" className="notice notice-ok mt-6 font-medium">{ev.msg.eventoGuardado}</p>}
        {flags.agregados > 0 && <p role="status" className="notice notice-ok mt-6 font-medium">{ev.msg.agregados.replace("{n}", String(flags.agregados))}</p>}
        {flags.borrado && <p role="status" className="notice notice-ok mt-6 font-medium">{ev.msg.borrado}</p>}
        {flags.publicados && <p role="status" className="notice notice-ok mt-6 font-medium">{ev.msg.publicados}</p>}
        {flags.masivo === "ninguno" && <p role="status" className="notice notice-info mt-6">{ev.msg.bulk.ninguno}</p>}
        {flags.masivo && flags.masivo !== "ninguno" && (
          <p role="status" className="notice notice-ok mt-6 font-medium">
            {flags.ok} {(ev.msg.bulk as Record<string, string>)[flags.masivo] ?? ""}{flags.omitidos > 0 && <span className="font-normal">. {flags.omitidos} {ev.msg.bulk.skipped}</span>}
          </p>
        )}
        {flags.incompletos > 0 && <p role="alert" className="notice notice-error mt-6">{ev.msg.incompletos.replace("{n}", String(flags.incompletos))}</p>}
        {!template.city.trim() && <p role="status" data-testid="empty-template" className="notice notice-info mt-6">{m.emptyTemplate} <Link href={`/${lang}/organizador/series/${x.id}/editar`} className="font-medium text-brand-hot hover:text-ink">{m.edit}</Link></p>}
        {delError && <p role="alert" className="notice notice-error mt-6">{delError}</p>}

        <section id="eventos" aria-label={ev.title} className="mt-8 scroll-mt-24">
          <SeriesEventsForm
            lang={lang} slug={x.id} seriesName={x.name} startDate={x.startDate} endDate={x.endDate} existing={events.length} error={addError ?? undefined}
            labels={{ title: ev.title, createOne: ev.createOne, addMany: ev.addMany, addTitle: ev.addTitle, addHint: ev.addHint, name: ev.name, date: ev.date, addRow: ev.addRow, removeRow: ev.removeRow, createDraft: ev.createDraft, createPublish: ev.createPublish, range: ev.range, defaultName: ev.defaultName }}
          />

        {events.length === 0 ? <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{ev.none}</p> : (
          <>
            <form method="get" action={`/${lang}/organizador/series/${x.id}`} role="search" aria-label={ev.searchLabel} className="mt-3 flex items-center gap-1 rounded-full border border-line bg-white p-1 focus-within:border-ink">
              {list.state && <input type="hidden" name="estado" value={list.state} />}
              <button aria-label={ev.searchLabel} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-sand hover:text-ink">
                <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m13.5 13.5 4 4M8.5 15a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z" /></svg>
              </button>
              <SearchInput applied={list.q} maxLength={80} placeholder={ev.searchPlaceholder} aria-label={ev.searchLabel} autoComplete="off" enterKeyHint="search" className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </form>
            <nav aria-label={ev.filter.label} className="mt-3 flex overflow-x-auto rounded-full bg-sand p-1 sm:max-w-xl">
              {SERIES_EVENT_FILTERS.map((f) => (
                <Link key={f || "all"} href={`${listHref(lang, x.id, { q: list.q, state: f })}#eventos`} scroll={false} aria-current={list.state === f ? "page" : undefined}
                  className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2.5 text-[13px] transition sm:text-sm ${list.state === f ? "bg-white font-medium shadow-[0_1px_3px_rgba(20,19,17,0.12)]" : "text-muted hover:text-ink"}`}>
                  {ev.filter[f || "all"]} <span className="tabular-nums">{counts[f]}</span>
                </Link>
              ))}
            </nav>
            <form action={bulkSeriesEvents}>
              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={x.id} />
              <SeriesBulkBar l={{ ...ev.bulk, cancel: t.org.del.cancel }} />
              {shown.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{ev.noResults} <Link href={`/${lang}/organizador/series/${x.id}#eventos`} className="font-medium text-brand-hot hover:text-ink">{ev.clear}</Link></p>
              ) : (
                <ul className="stagger card mt-4 divide-y divide-line overflow-hidden">
                  {shown.slice(at.start, at.end).map((e) => {
                    const phase = eventPhase({ status: e.status, enrolled: e.enrolled, capacity: e.capacity, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed });
                    const d = dateBlock(e.date, lang);
                    return (
                      <li key={e.uuid} className="px-4 py-3">
                        <div className="flex items-start gap-3 sm:gap-4">
                          <input type="checkbox" name="ids" value={e.uuid} disabled={e.status === "finalizado"} aria-label={e.name} className="mt-3.5 size-4 shrink-0 accent-ink" />
                          <div className="w-12 shrink-0 rounded-xl bg-sand py-1.5 text-center leading-tight" aria-hidden={!d}>
                            <span className="block text-lg font-semibold tabular-nums">{d?.day ?? "–"}</span>
                            <span className="block text-xs text-muted">{d?.month}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-medium leading-snug">{e.name}</p>
                            <p className="mt-0.5 text-sm text-muted">
                              {ev.enrolled} <span className="tabular-nums">{fmtEnrolled(e.enrolled, e.capacity)}</span>
                              {" · "}{e.registrationOpensAt ? `${ev.opensOn} ${fmtDeadline(e.registrationOpensAt, e.timezone, lang)}` : ev.opensNow}
                              {e.registrationClosesAt && <>{" · "}{ev.closesOn} {fmtDeadline(e.registrationClosesAt, e.timezone, lang)}</>}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <Link href={`/${lang}/organizador/eventos/${e.id}`} className="btn btn-primary btn-sm">{ev.manage}</Link>
                              {e.status !== "finalizado" && <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="btn btn-secondary btn-sm">{ev.edit}</Link>}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <PhaseBadge phase={phase} label={t.series.phase[phase]} />
                            {e.visibility === "privado" && <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-medium">{ev.private}</span>}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </form>
            <Pager at={at} l={{ nav: t.common.pager.nav, prev: t.common.pager.prev, next: t.common.pager.next, range: t.common.pager.range }} href={(p) => `${listHref(lang, x.id, { q: list.q, state: list.state }, p)}#eventos`} />
          </>
        )}

        </section>

        <section aria-labelledby="share" className="card mt-10 p-5">
          <h2 id="share" className="text-base font-semibold">{t.org.share.title}</h2>
          <p className="mt-0.5 text-sm text-muted">{anyPublic ? m.shareHint : m.noPublic}</p>
          <CopyLink url={shareUrl} copy={t.org.share.copy} copied={t.org.share.copied} whatsappLabel={t.org.share.whatsapp} whatsappText={t.org.share.whatsappText} />

        {hasPrivate && <section aria-labelledby="invitados" className="mt-5 border-t border-line pt-5" data-testid="series-invitees">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="invitados" className="text-base font-semibold">{inv.title} <span className="font-normal tabular-nums text-muted">({invitees.length})</span></h2>
              <p className="mt-0.5 text-sm text-muted">{inv.hint}</p>
            </div>
            <Link href={`/${lang}/organizador/series/${x.id}/invitados`} className="btn btn-secondary">{inv.manage}</Link>
          </div>
          <div className="mt-3"><SeriesInviteBox seriesId={x.uuid} lang={lang} l={inv} /></div>
          {invitees.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
              <span><span className="tabular-nums font-medium text-ink">{inviteeCounts.sin_responder}</span> {inv.counts.invited}</span>
              <span><span className="tabular-nums font-medium text-ink">{inviteeCounts.inscrita}</span> {inv.counts.enrolled}</span>
              <span><span className="tabular-nums font-medium text-ink">{inviteeCounts.rechazo}</span> {inv.counts.declined}</span>
            </p>
          )}
        </section>}
        </section>

        <section aria-labelledby="danger" className="mt-14 border-t border-line pt-6">
          <h2 id="danger" className="text-sm font-semibold text-danger">{t.org.del.zone}</h2>
          <p className="mt-1 text-sm text-muted">{t.org.del.seriesText}</p>
          {flags.borrarError && <p role="alert" className="notice notice-error mt-3">{(t.org.del.errors as Record<string, string>)[flags.borrarError] ?? t.org.del.errors.failed}</p>}
          <div className="mt-4">
            {events.length > 0 ? (
              <p className="text-sm">{t.org.del.seriesHasEvents} <a href="#eventos" className="font-medium text-brand-hot hover:text-ink">{t.org.del.goToEvents}</a></p>
            ) : (
              <DeleteConfirmDialog
                action={deleteSeries} lang={lang} id={x.id} fields={{ slug: x.id }} needReason={false}
                summary={[[t.org.del.name, x.name], [t.org.del.date, `${fmtDate(x.startDate, lang)} – ${fmtDate(x.endDate, lang)}`]]}
                l={{ button: t.org.del.seriesButton, title: t.org.del.seriesTitle, reasonLabel: "", reasonPlaceholder: "", minChars: "", notify: null, cancel: t.org.del.cancel, confirm: t.org.del.seriesButton }}
              />
            )}
          </div>
        </section>
       </div>
      </div>
    </>
  );
}

async function Resolver({ props }: { props: PageProps<"/[lang]/organizador/series/[id]"> }) {
  const lang = await resolveLang(props.params);
  const { id } = await props.params;
  const sp = await props.searchParams;
  const flags: Flags = {
    nueva: sp.nueva === "1", editada: sp.editada === "1", evento: sp.evento === "1", agregados: Math.max(0, Math.floor(Number(sp.agregados)) || 0),
    borrado: sp.borrado === "1", publicados: sp.publicados === "1", incompletos: Math.max(0, Math.floor(Number(sp.incompletos)) || 0), error: typeof sp.error === "string" ? sp.error : null, borrarError: typeof sp.borrarError === "string" ? sp.borrarError : null,
    masivo: typeof sp.masivo === "string" ? sp.masivo : null, ok: Math.max(0, Math.floor(Number(sp.ok)) || 0), omitidos: Math.max(0, Math.floor(Number(sp.omitidos)) || 0),
  };
  // Enlace sin idioma: cada persona que lo abra llega a su idioma (el proxy elige es/en por su navegador).
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const shareUrl = `${proto}://${host}/series/${id}`;
  const t = getDictionary(lang);
  const list: ListState = { q: parseSearch(sp.q), state: SERIES_EVENT_FILTERS.find((f) => f !== "" && f === sp.estado) ?? "", page: parsePage(sp.page) };
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/series/${id}`}>
      {(s) => <Manage s={s} id={id} lang={lang} t={t} flags={flags} shareUrl={shareUrl} list={list} />}
    </Gate>
  );
}

export default function GestionarSerie(props: PageProps<"/[lang]/organizador/series/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Resolver props={props} /></Suspense>;
}
