"use client";
import { useState } from "react";
import Link from "next/link";
import { dateBlock } from "@/lib/upcoming";
import { RoundsDetail, type RoundsState } from "@/components/RoundsDetail";
import type { HistoryItem, RoundItem } from "@/lib/results-view";

type Labels = {
  event: string; date: string; discipline: string; time: string; place: string; verifiedEvent: string;
  loadMore: string; loadError: string; retry: string; viewRounds: string; hideRounds: string; noRounds: string; moreOptions: string;
};

// Historial del lazador: la página trae la primera tanda; "Ver más" pide las siguientes (de lo más reciente a lo más antiguo) y las
// rondas de cada resultado se piden solo al abrirlo. Nada de esto se descarga completo de entrada.
// `notes`: aviso corto por evento (por su enlace), p. ej. «Pago pendiente» en Mi cuenta.
export function ProfileHistory({ roperId, lang, initial, next: initialNext, labels, notes = {} }: { roperId: string; lang: "es" | "en"; initial: HistoryItem[]; next: string | null; labels: Labels; notes?: Record<string, string> }) {
  const [rows, setRows] = useState(initial);
  const [next, setNext] = useState(initialNext);
  // KIN-889: cuando el servidor trae datos nuevos, la lista los muestra (vuelve a la primera tanda).
  const stamp = JSON.stringify([initial, initialNext]);
  const [seenStamp, setSeenStamp] = useState(stamp);
  if (stamp !== seenStamp) {
    setSeenStamp(stamp);
    setRows(initial);
    setNext(initialNext);
  }
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [rounds, setRounds] = useState<Record<string, RoundsState>>({});

  async function loadMore() {
    if (next === null || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const params = new URLSearchParams({ lang, cursor: next });
      const res = await fetch(`/api/participantes/${roperId}/resultados?${params}`);
      if (!res.ok) throw new Error("falló");
      const json = (await res.json()) as { rows: HistoryItem[]; next: string | null };
      setRows((old) => {
        const seen = new Set(old.map((r) => r.id));
        return [...old, ...json.rows.filter((r) => !seen.has(r.id))];
      });
      setNext(json.next);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  async function loadRounds(id: string) {
    setRounds((r) => ({ ...r, [id]: { status: "loading" } }));
    try {
      const res = await fetch(`/api/participantes/${roperId}/resultados/${id}/rondas?${new URLSearchParams({ lang })}`);
      if (!res.ok) throw new Error("falló");
      const json = (await res.json()) as { rounds: RoundItem[] };
      setRounds((r) => ({ ...r, [id]: { status: "ok", items: json.rounds } }));
    } catch {
      setRounds((r) => ({ ...r, [id]: { status: "error" } }));
    }
  }

  function toggle(id: string) {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (rounds[id]?.status !== "ok") void loadRounds(id);
  }

  return (
    <>
      {/* Una sola tarjeta con una fila por evento: se lee como un historial, no como una pila de tarjetas. */}
      <ul className="stagger card mt-3 divide-y divide-line overflow-hidden">
        {rows.map((x) => {
          const state = rounds[x.id];
          const isOpen = open === x.id;
          const note = x.href ? notes[x.href] : undefined;
          const d = dateBlock(x.day, lang);
          return (
            <li key={x.id} className="px-4 py-3">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="w-12 shrink-0 rounded-xl bg-sand py-1.5 text-center leading-tight" aria-hidden={!d}>
                  <span className="block text-lg font-semibold tabular-nums">{d?.day ?? "–"}</span>
                  <span className="block text-xs text-muted">{d?.month}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium leading-tight">{x.href ? <Link href={x.href} className="-my-1.5 inline-block py-1.5 hover:text-brand-hot">{x.event}</Link> : x.event}</p>
                  <p className="break-words text-sm text-muted">{x.discipline} · {x.date.slice(-4)}</p>
                  {note && <span className="mt-1 inline-block rounded-full bg-warn/10 px-2.5 py-1 text-xs font-medium text-warn">{note}</span>}
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-base tabular-nums ${x.dq ? "text-muted" : "font-semibold"}`}><span className="sr-only">{labels.time}: </span>{x.result}</p>
                  {x.penalty && <p className="text-xs tabular-nums text-muted">({x.penalty})</p>}
                  {x.place !== "–" && <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${x.place === "#1" ? "bg-brand text-white" : "bg-sand"}`} aria-label={`${labels.place} ${x.place}`}>{x.place}</span>}
                </div>
              </div>
              {x.hasRounds && (
                <button type="button" onClick={() => toggle(x.id)} aria-expanded={isOpen} className="ml-15 mt-1 py-1.5 text-sm font-medium text-muted hover:text-ink sm:ml-16">
                  {isOpen ? labels.hideRounds : labels.viewRounds}
                </button>
              )}
              {isOpen && <div className="mt-2 rounded-xl bg-sand/50 p-3 text-sm"><RoundsDetail state={state} labels={labels} onRetry={() => void loadRounds(x.id)} /></div>}
            </li>
          );
        })}
      </ul>
      {next !== null && (
        <div className="mt-6 text-center">
          <button onClick={loadMore} disabled={loadingMore} className="btn btn-outline">{labels.loadMore}</button>
          {moreFailed && <p className="mt-3 text-sm text-muted">{labels.loadError}</p>}
        </div>
      )}
    </>
  );
}
