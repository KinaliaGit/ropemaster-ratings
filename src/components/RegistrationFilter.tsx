"use client";
import { useEffect, useRef, useState } from "react";
import { Pager, type PagerLabels } from "@/components/Pager";
import { Select } from "@/components/Select";
import { paginate } from "@/lib/pagination";
import { matchesRegistration, type RegistrationQuery, type RegistrationRow } from "@/lib/registration-filter";

export type RegistrationFilterLabels = { search: string; all: string; pending: string; paid: string; role: string; allRoles: string; header: string; heeler: string; none: string; clear: string; pager: PagerLabels; category?: string; allCategories?: string };

const EMPTY: RegistrationQuery = { q: "", pago: "", rol: "" };
// KIN-837: una acción que regresa con un aviso en la dirección vuelve a montar la página; aquí viaja el filtro de una a otra.
const carry: Record<string, { path: string; query: RegistrationQuery; page: number; at: number }> = {};

// Búsqueda y filtros sobre la lista ya dibujada por el servidor: oculta los `[data-row]` que no coinciden. Filtra en el navegador para que
// la búsqueda no se pierda al marcar un pago ni al hacer otra acción de la página.
// KIN-881: la lista de espera lo usa sin los botones de pago (`payments={false}`) y con filtro de categoría; `name` separa lo que recuerda cada lista.
export function RegistrationFilter({ rows, l, children, name = "inscritos", payments = true }: { rows: (RegistrationRow & { id: string })[]; l: RegistrationFilterLabels; children: React.ReactNode; name?: string; payments?: boolean }) {
  const carried = () => { const c = carry[name]; return c && c.path === window.location.pathname && Date.now() - c.at < 20_000 ? c : null; };
  const [query, setFilter] = useState(() => carried()?.query ?? EMPTY);
  const [page, setPage] = useState(() => carried()?.page ?? 1);
  const setQuery = (next: RegistrationQuery) => { setFilter(next); setPage(1); }; // KIN-847: otro filtro, otra vez la primera página
  const list = useRef<HTMLDivElement>(null);
  const matching = rows.filter((r) => matchesRegistration(r, query));
  const at = paginate(matching.length, page);
  const shown = new Set(matching.slice(at.start, at.end).map((r) => r.id));

  useEffect(() => { // en cada dibujo: las filas pueden haber cambiado
    list.current?.querySelectorAll<HTMLElement>("[data-row]").forEach((el) => { el.hidden = !shown.has(el.dataset.row!); });
  });

  useEffect(() => {
    const remember = () => { carry[name] = { path: window.location.pathname, query, page, at: Date.now() }; };
    document.addEventListener("submit", remember, true);
    return () => document.removeEventListener("submit", remember, true);
  }, [name, query, page]);

  const paid = rows.filter((r) => r.paid).length;
  const categories = l.category ? [...new Set(rows.map((r) => r.category).filter((c): c is string => !!c))] : [];
  const chips = [["", l.all, rows.length], ["pendiente", l.pending, rows.length - paid], ["pagado", l.paid, paid]] as const;

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="search">
        <input type="search" value={query.q} onChange={(e) => setQuery({ ...query, q: e.target.value })} aria-label={l.search} placeholder={l.search}
          className="min-h-11 w-full min-w-0 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-ink sm:w-auto sm:flex-1" />
        {payments && <div className="inline-flex rounded-full bg-sand p-1">
          {chips.map(([value, label, count]) => (
            <button key={value} type="button" aria-pressed={query.pago === value} onClick={() => setQuery({ ...query, pago: value })}
              className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-medium tabular-nums ${query.pago === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{label} {count}</button>
          ))}
        </div>}
        {categories.length > 1 && (
          <Select aria-label={l.category} size="compact" wrapperClassName="min-w-0" value={query.categoria ?? ""} onChange={(e) => setQuery({ ...query, categoria: e.target.value })}>
            <option value="">{l.allCategories}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        )}
        {rows.some((r) => r.role) && (
          <Select aria-label={l.role} size="compact" wrapperClassName="min-w-0" value={query.rol} onChange={(e) => setQuery({ ...query, rol: e.target.value as RegistrationQuery["rol"] })}>
            <option value="">{l.allRoles}</option><option value="header">{l.header}</option><option value="heeler">{l.heeler}</option>
          </Select>
        )}
      </div>
      {shown.size === 0 && (
        <p role="status" className="mt-3 rounded-2xl bg-sand p-4 text-sm text-muted">{l.none} <button type="button" onClick={() => setQuery(EMPTY)} className="font-medium text-ink underline">{l.clear}</button></p>
      )}
      <div ref={list} hidden={shown.size === 0}>{children}</div>
      <Pager at={at} l={l.pager} onPage={setPage} />
    </>
  );
}
