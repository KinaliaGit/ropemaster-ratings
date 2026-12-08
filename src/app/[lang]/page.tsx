import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { listPrivateEventsForViewer, listPublicEvents } from "@/lib/data/events";
import { getSession } from "@/lib/session";
import { EventCard } from "@/components/EventCard";
import { EventsSkeleton } from "@/components/ListSkeletons";
import { EventSearch } from "@/components/EventSearch";
import { matchesEvent, parseSearch } from "@/lib/search";
import { arenaKey, collectArenas, parseArenaParam } from "@/lib/arena";
import { RopeMasterPromo } from "@/components/RopeMasterPromo";
import { isLiveNow, statusByDate, isEventDay } from "@/lib/event-time";
import { eventTab } from "@/lib/event-tabs";
import { listLiveEventIds } from "@/lib/data/live";
import type { Lang } from "@/lib/format";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Dict } from "@/dictionaries/es";

// Cifras y carteles: lo único que depende de la base. Va aparte para que el título salga al instante (KIN-611).
async function Events({ lang, t, searchParams }: { lang: Lang; t: Dict; searchParams: PageProps<"/[lang]">["searchParams"] }) {
  // Los datos públicos se leen al atender la visita, no al compilar (así el build no necesita conectarse a la base).
  await connection();
  // KIN-846: a lo público se suman los privados que ESTA persona puede ver (su base lo decide con `can_view_event`); sin sesión no hay ninguno.
  const [publicEvents, session, liveIds] = await Promise.all([listPublicEvents(), getSession(), listLiveEventIds().catch(() => new Set<string>())]);
  const privateEvents = session ? await listPrivateEventsForViewer() : [];
  const seen = new Set(publicEvents.map((e) => e.id));
  const everything = [...publicEvents, ...privateEvents.filter((e) => !seen.has(e.id))];
  // KIN-751: filtro por arena (?arena=<llave>); las opciones salen de TODOS los eventos para poder cambiar de arena sin perderlas.
  // KIN-768: además, búsqueda por texto (?q=): nombre, arena, ciudad o fecha. Solo sobre eventos públicos.
  const params = await searchParams;
  const arena = parseArenaParam(params.arena);
  const query = parseSearch(params.q);
  const arenaOptions = collectArenas(everything.map((e) => e.venue));
  const all = everything.filter((e) => (!arena || arenaKey(e.venue) === arena) && matchesEvent(e, query));
  // KIN-656: "Próximos" solo con fecha de hoy o futura y el más cercano primero; los que ya pasaron se van solos a "Finalizados" (los más recientes primero).
  const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);
  const isOpen = (e: (typeof all)[number]) => statusByDate(e) === "publicado";
  // «En vivo» solo si la app está mandando resultados ahora (hay foto en vivo); el resto, aunque sea de hoy, sigue en «Próximos».
  const isLive = (e: (typeof all)[number]) => isLiveNow(e, liveIds);
  const live = all.filter(isLive).sort(byDate);
  const open = all.filter((e) => isOpen(e) && !isLive(e)).sort(byDate);
  const past = all.filter((e) => !isOpen(e)).sort((a, b) => byDate(b, a));
  // Pestañas (?ver=vivo|proximos|finalizados). «En vivo» solo existe si la app está publicando algún evento. «Todos» solo existe al buscar (KIN-876):
  // es lo que se ve si no se ha elegido pestaña, en orden en vivo, próximos y finalizados.
  const asked = params.ver === "vivo" || params.ver === "finalizados" || params.ver === "proximos" ? params.ver : "";
  const view = eventTab(asked, query, { live: live.length, open: open.length, past: past.length });
  const shown = view === "todos" ? [...live, ...open, ...past] : view === "vivo" ? live : view === "finalizados" ? past : open;
  const eventToday = live.length > 0 || all.some((e) => isEventDay(e));
  const tabHref = (ver: string) => `/${lang}?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(arena ? { arena } : {}), ...(ver === "todos" ? {} : { ver }) })}`;
  const tabs = [...(query ? [["todos", t.home.all, all.length] as const] : []), ...(live.length > 0 ? [["vivo", t.home.live, live.length] as const] : []), ["proximos", t.home.upcoming, open.length] as const, ["finalizados", t.home.finished, past.length] as const];
  return (
    <>
      <EventSearch action={`/${lang}`} query={query} arena={arena} view={asked} arenas={arenaOptions} labels={{ label: t.home.searchLabel, placeholder: t.home.searchPlaceholder, arena: t.org.arenas.filter.label, allArenas: t.org.arenas.filter.all, apply: t.home.searchBtn }} />
      {(query || arena) && (
        <p className="mt-2 text-sm text-muted">
          {[query ? `«${query}»` : "", arena ? arenaOptions.find((o) => o.key === arena)?.name ?? "" : ""].filter(Boolean).join(" · ")}{" "}
          <Link href={`/${lang}`} className="inline-block py-1.5 font-medium text-brand-hot hover:underline">{t.org.arenas.filter.clear}</Link>
        </p>
      )}
      <nav aria-label={t.home.title} data-event-today={eventToday || undefined} className="mt-3 flex rounded-full bg-sand p-1 sm:max-w-sm">
        {tabs.map(([id, label, n]) => (
          <Link key={id} href={tabHref(id)} scroll={false} aria-current={view === id ? "page" : undefined}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-1 py-2.5 text-[13px] transition sm:text-sm ${view === id ? "bg-white font-medium shadow-[0_1px_3px_rgba(20,19,17,0.12)]" : "text-muted hover:text-ink"}`}>{id === "vivo" && <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-red-600 motion-reduce:animate-none" />}{label} <span className="tabular-nums">{n}</span></Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-sand p-6 text-center text-muted">{query && all.length === 0 ? t.home.searchEmpty(query) : arena && all.length === 0 ? t.org.arenas.filter.empty : everything.length === 0 ? t.home.empty : t.home.tabEmpty}</p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">{shown.map((e, i) => <EventCard key={e.id} e={e} live={isLive(e)} lang={lang} t={t} eager={i < 4} />)}</div>
      )}
      <RopeMasterPromo lang={lang} t={t} />
    </>
  );
}

export default async function Home({ params, searchParams }: PageProps<"/[lang]">) {
  const lang = await resolveLang(params);
  const t = getDictionary(lang);
  return (
    <div className="page">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.home.title}</h1>
      <Suspense fallback={<EventsSkeleton />}>
        <Events lang={lang} t={t} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
