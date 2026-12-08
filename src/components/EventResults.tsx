"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { RoundsDetail, type RoundsState } from "@/components/RoundsDetail";
import type { ResultItem, ResultRound } from "@/lib/event-results-view";
import type { RoundItem } from "@/lib/results-view";

export type ResultSet = { id: string; label: string; rows: ResultItem[]; next: number | null; total: number };
// Al terminar se ven primero los diez mejores.
const TOP = 10;
type Labels = { topOnly: string; loadError: string; retry: string; viewRounds: string; hideRounds: string; noRounds: string; results: string; findRoper: string; showAll: string; noRoper: string; average: string; round: string; finalAverage: string; totalTime: string; roundLeaders: string };
type Entry = { rows: ResultItem[]; next: number | null; total: number };

// Resultados de un evento: la página trae la primera tanda de cada modalidad; "Ver más" pide las siguientes (por lugar) y las rondas de
// cada resultado se piden solo al abrirlo. Las pestañas por modalidad solo aparecen si el evento tiene más de una.
export function EventResults({ slug, lang, sets, labels }: { slug: string; lang: string; sets: ResultSet[]; labels: Labels }) {
  const [current, setCurrent] = useState(sets[0]?.id ?? "");
  const [data, setData] = useState<Record<string, Entry>>(() => entries(sets));
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState(false); // además de las rondas, todos los tiros (extras, ayudas, desempates)
  const [rounds, setRounds] = useState<Record<string, RoundsState>>({});

  const entry = data[current];
  const [tab, setTab] = useState<"average" | "round">("average");
  const [pickedRound, setPickedRound] = useState<string | null>(null);
  const [all, setAll] = useState(false); // se abre con el top 10; el resto, a un toque

  // KIN-768: buscar un lazador dentro del evento. `query` es lo ya «asentado»; la respuesta se guarda por modalidad y texto.
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Record<string, ResultItem[]>>({});
  const [searchFailed, setSearchFailed] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const key = `${current}\n${query}`;
  const pending = query !== "" && found[key] === undefined && searchFailed !== key;
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    fetch(`/api/eventos/${encodeURIComponent(slug)}/resultados?${new URLSearchParams({ discipline: current, lang, q: query })}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("falló"))))
      .then((json: Entry) => setFound((f) => ({ ...f, [key]: json.rows })))
      .catch((e: unknown) => { if (!(e instanceof DOMException && e.name === "AbortError")) setSearchFailed(key); });
    return () => controller.abort();
  }, [pending, key, slug, current, lang, query]);
  // KIN-889: cuando el servidor trae resultados nuevos (otro tiempo, una corrección) se muestran sin recargar; se conserva la pestaña y la búsqueda.
  const stamp = JSON.stringify(sets);
  const [seenStamp, setSeenStamp] = useState(stamp);
  if (stamp !== seenStamp) {
    setSeenStamp(stamp);
    setData(entries(sets));
    setFound({});
    setSearchFailed(null);
    setRounds({});
    setFull(false);
  }
  const searching = q.trim() !== "";
  // Mientras llega la respuesta se queda a la vista lo anterior (la búsqueda de antes o la lista completa): vaciarla hacía parpadear la pantalla.
  const [previous, setPrevious] = useState<{ set: string; rows: ResultItem[] } | null>(null);
  const answer = searching ? found[key] : undefined;
  if (answer && answer !== previous?.rows) setPrevious({ set: current, rows: answer });
  if (!searching && previous) setPrevious(null);
  const matches = searching ? answer ?? (previous?.set === current ? previous.rows : undefined) : undefined;
  const filtering = matches !== undefined;
  const shown = matches ?? entry?.rows ?? [];
  const showAll = () => { setQ(""); setQuery(""); setOpen(null); };

  // Para ver todos los resultados, o decir quién fue mejor en una ronda, hacen falta todos: se piden las páginas que falten.
  async function loadAll() {
    const start = data[current];
    if (!start || start.next === null || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      let { rows, total } = start;
      let next: number | null = start.next;
      while (next !== null) {
        const res = await fetch(`/api/eventos/${encodeURIComponent(slug)}/resultados?${new URLSearchParams({ discipline: current, lang, after: String(next) })}`);
        if (!res.ok) throw new Error("falló");
        const json = (await res.json()) as Entry;
        const seen = new Set(rows.map((r) => r.id));
        rows = [...rows, ...json.rows.filter((r) => !seen.has(r.id))];
        next = json.next;
        total = json.total;
      }
      setData((d) => ({ ...d, [current]: { rows, next: null, total } }));
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  const incomplete = (all || tab === "round") && entry?.next != null && !moreFailed;
  useEffect(() => {
    if (!incomplete) return;
    const timer = setTimeout(() => void loadAll(), 0);
    return () => clearTimeout(timer);
  }, [incomplete, stamp]); // eslint-disable-line react-hooks/exhaustive-deps -- `loadAll` lee el estado del momento

  async function loadRounds(id: string) {
    setRounds((r) => ({ ...r, [id]: { status: "loading" } }));
    try {
      const res = await fetch(`/api/eventos/${encodeURIComponent(slug)}/resultados/${id}/rondas?${new URLSearchParams({ lang })}`);
      if (!res.ok) throw new Error("falló");
      const json = (await res.json()) as { rounds: RoundItem[] };
      setRounds((r) => ({ ...r, [id]: { status: "ok", items: json.rounds } }));
    } catch {
      setRounds((r) => ({ ...r, [id]: { status: "error" } }));
    }
  }

  function toggle(id: string) {
    setFull(false);
    setOpen(open === id ? null : id);
  }

  function showShots(id: string) {
    setFull(!full);
    if (!full && rounds[id]?.status !== "ok") void loadRounds(id);
  }

  // Podio: los tres primeros de la modalidad (no al buscar a alguien).
  const podium = !filtering && shown.length > 1 ? shown.slice(0, 3) : [];
  const listed = shown.slice(podium.length, filtering || all ? undefined : TOP);
  const roundList = [...new Map((entry?.rows ?? []).flatMap((r) => r.rounds).map((x) => [x.key, x.label])).entries()].sort(([a], [b]) => Number(a[0] === "f") - Number(b[0] === "f") || Number(a.slice(1)) - Number(b.slice(1)));
  const roundKey = pickedRound && roundList.some(([k]) => k === pickedRound) ? pickedRound : roundList.at(-1)?.[0];
  const inRound = (entry?.rows ?? []).flatMap((r) => { const x = r.rounds.find((y) => y.key === roundKey); return x ? [{ r, x }] : []; })
    .sort((a, b) => timeOf(a.x) - timeOf(b.x));
  const showRound = tab === "round" && !searching;

  return (
    <>
      {sets.length > 1 && (
        <div className="mt-4 flex gap-2">
          {sets.map((s) => (
            <button key={s.id} onClick={() => { setCurrent(s.id); setOpen(null); setTab("average"); setAll(false); }} className={`rounded-full px-4 py-1.5 text-sm font-medium ${s.id === current ? "bg-ink text-white" : "bg-sand text-muted hover:text-ink"}`}>{s.label}</button>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2" role="search">
        <input type="search" value={q} maxLength={80} onChange={(e) => { setQ(e.target.value); setOpen(null); setSearchFailed(null); }} placeholder={labels.findRoper} aria-label={labels.findRoper} autoComplete="off"
          className="min-h-11 w-full min-w-0 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-ink sm:max-w-sm" />
        {searching && <button type="button" onClick={showAll} className="min-h-11 rounded-full border border-line bg-white px-4 text-sm font-medium hover:border-ink">{labels.showAll}</button>}
      </div>
      {roundList.length > 0 && !searching && (
        <div className="mt-3 flex gap-2">
          <Pill on={tab === "average"} onClick={() => setTab("average")} grow>{labels.average}</Pill>
          <Pill on={tab === "round"} onClick={() => { setTab("round"); setOpen(null); void loadAll(); }} grow>{labels.round}</Pill>
        </div>
      )}
      {showRound && (
        <section className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">{labels.roundLeaders}</h3>
            <div className="flex flex-wrap gap-2">{roundList.map(([k, label]) => <Pill key={k} on={k === roundKey} onClick={() => setPickedRound(k)}>{label}</Pill>)}</div>
          </div>
          {entry && entry.next !== null ? (
            moreFailed ? <p className="mt-3 text-muted">{labels.loadError}{" "}<button type="button" onClick={() => void loadAll()} className="underline">{labels.retry}</button></p>
              : <div className="mt-3 h-24 animate-pulse rounded-2xl bg-sand" aria-hidden />
          ) : (
            <ol className="card mt-3 overflow-hidden">
              {inRound.slice(0, all ? undefined : TOP).map(({ r, x }, i) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-sm first:border-0">
                  <span className="w-5 shrink-0 font-semibold tabular-nums text-brand-hot">{x.timed ? i + 1 : "–"}</span>
                  <Avatar name={r.name} initials={r.initials} url={r.photo} />
                  <span className="min-w-0 flex-1 break-words">{r.href ? <Link href={r.href} className="hover:text-brand-hot">{r.name}</Link> : r.name}</span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-semibold tabular-nums ${x.timed ? "" : "text-muted"}`}>{x.value}{x.penalty && <span className="ml-1 text-xs font-normal text-muted">{x.penalty}</span>}</span>
                    {x.sum && <span className="block text-xs text-muted">{x.sum}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <div className={showRound ? "hidden" : "mt-4"} aria-live="polite" aria-busy={searching && (pending || q.trim() !== query)}>
        {!filtering && (
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-lg font-semibold">{labels.finalAverage}</h3>
            <span className="text-xs text-muted">{labels.totalTime}</span>
          </div>
        )}
        {podium.length > 0 && (
          <ol className="mt-3 grid grid-cols-[1fr_1.15fr_1fr] items-end gap-2">
            {[1, 0, 2].map((i) => podium[i]
              ? <Step key={podium[i].id} r={podium[i]} first={i === 0} open={open === podium[i].id} onToggle={() => toggle(podium[i].id)} />
              : <li key={`empty-${i}`} aria-hidden />)}
          </ol>
        )}
        {podium.filter((r) => r.id === open).map((r) => (
          <div key={r.id} id={`result-${r.id}`} className="card mt-2 overflow-hidden">
            <p className="px-4 pt-3 font-semibold"><Name r={r} /></p>
            <Detail r={r} full={full} state={rounds[r.id]} labels={labels} onShots={() => showShots(r.id)} onRetry={() => void loadRounds(r.id)} />
          </div>
        ))}
        {searching && searchFailed === key && <p className="mt-4 text-muted">{labels.loadError}{" "}<button type="button" onClick={() => setSearchFailed(null)} className="underline">{labels.retry}</button></p>}
        {searching && q.trim() === query && found[key]?.length === 0 && <p className="mt-4 rounded-2xl bg-sand p-4 text-muted">{labels.noRoper}</p>}
        {listed.length > 0 && (
          <ol className="card mt-3 overflow-hidden">
            {listed.map((r) => {
              const opens = r.rounds.length > 0 || r.hasRounds;
              const body = (
                <>
                  <span className="w-5 shrink-0 font-semibold tabular-nums text-brand-hot">{r.place}</span>
                  <Avatar name={r.name} initials={r.initials} url={r.photo} />
                  <span className="min-w-0 flex-1 break-words text-sm font-medium">{r.name}{r.sub && <span className="block text-xs font-normal text-muted">{r.sub}</span>}</span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-semibold tabular-nums ${r.dq ? "text-sm text-muted" : "text-lg"}`}>{r.result}</span>
                    {r.penalty && <span className="block text-xs tabular-nums text-muted">{r.penalty}</span>}
                  </span>
                  {opens && <svg aria-hidden viewBox="0 0 24 24" className={`size-4 shrink-0 text-muted transition motion-reduce:transition-none ${open === r.id ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 9 7 7 7-7" /></svg>}
                </>
              );
              return (
                <li key={r.id} className="border-t border-line first:border-0">
                  {opens
                    ? <button type="button" onClick={() => toggle(r.id)} aria-expanded={open === r.id} aria-controls={`result-${r.id}`} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sand/40">{body}</button>
                    : <div className="flex items-center gap-3 px-4 py-3">{body}</div>}
                  {open === r.id && (
                    <div id={`result-${r.id}`} className="border-t border-line bg-sand/40">
                      {r.href && <p className="px-4 pt-3 text-sm font-semibold"><Name r={r} /></p>}
                      <Detail r={r} full={full} state={rounds[r.id]} labels={labels} onShots={() => showShots(r.id)} onRetry={() => void loadRounds(r.id)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {!searching && entry && (showRound ? inRound.length > TOP : entry.total > TOP) && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => { setAll((v) => !v); setOpen(null); if (!all) void loadAll(); }} disabled={loadingMore} aria-expanded={all} className="min-h-11 rounded-full border border-line bg-white px-6 text-sm font-medium transition hover:border-ink disabled:opacity-60">{all ? labels.topOnly : labels.showAll}</button>
          {moreFailed && !showRound && <p className="mt-3 text-sm text-muted">{labels.loadError}{" "}<button type="button" onClick={() => void loadAll()} className="underline">{labels.retry}</button></p>}
        </div>
      )}
    </>
  );
}

const entries = (sets: ResultSet[]): Record<string, Entry> => Object.fromEntries(sets.map((s) => [s.id, { rows: s.rows, next: s.next, total: s.total }]));

// Para ordenar una ronda: el tiempo con su castigo; sin tiempo, al final.
const timeOf = (x: ResultRound) => (x.timed ? Number(x.value) + (x.penalty ? Number(x.penalty) : 0) : Number.POSITIVE_INFINITY);

function Pill({ on, onClick, grow, children }: { on: boolean; onClick: () => void; grow?: boolean; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`min-h-10 whitespace-nowrap rounded-full text-sm font-medium ${grow ? "flex-1 px-2" : "px-4"} ${on ? "bg-ink text-white" : "bg-sand text-muted hover:text-ink"}`}>{children}</button>;
}

const Name = ({ r }: { r: ResultItem }) => (r.href ? <Link href={r.href} className="inline-block py-1 hover:text-brand-hot">{r.name} →</Link> : <>{r.name}</>);

// Un escalón del podio: solo lugar, nombre y total. Al tocarlo salen sus rondas debajo.
function Step({ r, first, open, onToggle }: { r: ResultItem; first: boolean; open: boolean; onToggle: () => void }) {
  return (
    <li className="min-w-0 list-none">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`result-${r.id}`} className={`flex w-full min-w-0 flex-col items-center rounded-2xl border px-1.5 text-center hover:border-ink ${first ? "bg-brand-soft py-5" : "bg-white py-3"} ${open ? "border-ink" : first ? "border-brand/30" : "border-line"}`}>
        <span className="text-sm font-semibold text-brand-hot">{r.place}</span>
        <span className="mt-1 line-clamp-2 w-full break-words text-xs leading-snug">{r.name}</span>
        <span className={`mt-1.5 font-semibold tabular-nums ${r.dq ? "text-sm text-muted" : "text-lg sm:text-xl"}`}>{r.result}</span>
        <span className="min-h-4 text-xs tabular-nums text-muted">{r.penalty}</span>
      </button>
    </li>
  );
}

// Las rondas de un resultado, una por renglón: tiempo y, desde la segunda, lo acumulado.
function Detail({ r, full, state, labels, onShots, onRetry }: { r: ResultItem; full: boolean; state: RoundsState | undefined; labels: Labels; onShots: () => void; onRetry: () => void }) {
  return (
    <div className="px-4 pb-1 pt-1 text-sm">
      {r.rounds.length > 0 && (
        <ul>
          {r.rounds.map((x) => (
            <li key={x.key} className="flex items-baseline gap-3 border-t border-line py-2 first:border-0">
              <span className="w-14 shrink-0 text-muted">{x.label}</span>
              <span className={`tabular-nums ${x.timed ? "font-semibold" : "text-muted"}`}>{x.value}{x.penalty && <span className="ml-1 font-normal text-muted">{x.penalty}</span>}</span>
              {x.sum && <span className="ml-auto text-right text-xs tabular-nums text-muted">{x.sum}</span>}
            </li>
          ))}
        </ul>
      )}
      {r.hasRounds && <button type="button" onClick={onShots} aria-expanded={full} className="min-h-11 text-xs font-medium text-muted underline underline-offset-2 hover:text-ink">{full ? labels.hideRounds : labels.viewRounds}</button>}
      {full && <div className="border-t border-line py-3"><RoundsDetail state={state} labels={labels} onRetry={onRetry} /></div>}
    </div>
  );
}
