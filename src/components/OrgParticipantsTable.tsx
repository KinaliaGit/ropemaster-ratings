"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { PARTICIPANTS_MAX, PARTICIPANTS_PAGE, type ParticipantsQuery } from "@/lib/participants-query";

export type OrgRow = { id: string; href: string; name: string; email: string; ratings: string[]; events: number; wins: number; profile: string };
type Labels = { search: string; noResults: string; name: string; email: string; ratingHeads: string[]; events: string; wins: string; profile: string; all: string; verified: string; unclaimed: string; loadMore: string; refine: string };

// Directorio para organizadores. La búsqueda, el filtro y «Ver más» viajan en la URL y los resuelve el servidor (miles de lazadores).
export function OrgParticipantsTable({ rows, total, query, l }: { rows: OrgRow[]; total: number; query: ParticipantsQuery; l: Labels }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(query.q);
  const go = (next: { q?: string; perfil?: string; n?: number }) => {
    const params = new URLSearchParams();
    const text = (next.q ?? q).trim();
    const perfil = next.perfil ?? query.perfil;
    if (text) params.set("q", text);
    if (perfil) params.set("perfil", perfil);
    if (next.n) params.set("n", String(next.n));
    start(() => router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false }));
  };

  useEffect(() => { // espera a que dejes de escribir
    if (q.trim() === query.q) return;
    const id = setTimeout(() => go({ q }), 300);
    return () => clearTimeout(id);
  });

  const chips = [["", l.all], ["verificados", l.verified], ["pendientes", l.unclaimed]] as const;
  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2" role="search">
        <div className="relative w-full sm:w-auto sm:flex-1">
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" d="m13.5 13.5 4 4M8.5 15a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={l.search} aria-label={l.search} autoComplete="off" maxLength={80}
            className="min-h-11 w-full rounded-full border border-line bg-white pl-10 pr-5 text-sm outline-none focus:border-ink" />
        </div>
        <div className="inline-flex max-w-full overflow-x-auto rounded-full bg-sand p-1">
          {chips.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={query.perfil === value} onClick={() => go({ perfil: value })}
              className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-medium ${query.perfil === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{label}</button>
          ))}
        </div>
      </div>
      <p role="status" className="mt-3 text-sm tabular-nums text-muted" data-testid="participants-count">{rows.length} / {total}</p>
      {/* Celular: tarjetas con lo esencial (nombre, correo, ratings, estado del perfil). */}
      <div className="mt-4 space-y-3 sm:hidden" aria-live="polite">
        {rows.map((r) => (
          <div key={r.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <Link href={r.href} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{r.name}</Link>
              <span className="shrink-0 rounded-full bg-sand px-2.5 py-0.5 text-xs font-medium text-muted">{r.profile}</span>
            </div>
            <p className="mt-0.5 break-all text-sm text-muted">{r.email}</p>
            <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {r.ratings.map((v, i) => <div key={i}><dt className="label inline">{l.ratingHeads[i]} </dt><dd className="inline font-medium tabular-nums">{v}</dd></div>)}
              <div><dt className="label inline">{l.events} </dt><dd className="inline font-medium tabular-nums">{r.events}</dd></div>
              <div><dt className="label inline">{l.wins} </dt><dd className="inline font-medium tabular-nums">{r.wins}</dd></div>
            </dl>
          </div>
        ))}
        {rows.length === 0 && <p className="rounded-2xl bg-sand p-4 text-muted">{l.noResults}{query.q ? ` “${query.q}”.` : "."}</p>}
      </div>
      <div className="card mt-4 hidden overflow-x-auto sm:block" aria-live="polite">
        <table className="w-full text-left text-sm [&_td]:px-2 [&_th]:px-2">
          <thead className="bg-sand label"><tr><th className="p-3">{l.name}</th><th>{l.email}</th>{l.ratingHeads.map((h) => <th key={h}>{h}</th>)}<th>{l.events}</th><th>{l.wins}</th><th>{l.profile}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="h-12 border-t border-line">
                <td className="p-3 font-medium"><Link href={r.href} className="-my-1.5 inline-block py-1.5 hover:text-brand-hot">{r.name}</Link></td>
                <td className="break-all">{r.email}</td>
                {r.ratings.map((v, i) => <td key={i} className="tabular-nums">{v}</td>)}
                <td className="tabular-nums">{r.events}</td><td className="tabular-nums">{r.wins}</td><td>{r.profile}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5 + l.ratingHeads.length} className="p-4 text-muted">{l.noResults}{query.q ? ` “${query.q}”.` : "."}</td></tr>}
          </tbody>
        </table>
      </div>
      {total > rows.length && (query.shown < PARTICIPANTS_MAX
        ? <div className="mt-4 text-center"><button type="button" disabled={pending} onClick={() => go({ n: query.shown + PARTICIPANTS_PAGE })} className="min-h-11 rounded-full border border-line bg-white px-6 text-sm font-medium hover:border-ink disabled:opacity-60">{l.loadMore}</button></div>
        : <p className="mt-4 text-center text-sm text-muted">{l.refine}</p>)}
    </>
  );
}
