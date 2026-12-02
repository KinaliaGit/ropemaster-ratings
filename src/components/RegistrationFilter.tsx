"use client";
import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/Select";
import { matchesRegistration, type RegistrationQuery, type RegistrationRow } from "@/lib/registration-filter";

export type RegistrationFilterLabels = { search: string; all: string; pending: string; paid: string; role: string; allRoles: string; header: string; heeler: string; none: string; clear: string };

const EMPTY: RegistrationQuery = { q: "", pago: "", rol: "" };

// Búsqueda y filtros sobre la lista ya dibujada por el servidor: oculta los `[data-row]` que no coinciden. Filtra en el navegador para que
// la búsqueda no se pierda al marcar un pago (la página se vuelve a pedir, pero este estado se conserva).
export function RegistrationFilter({ rows, l, children }: { rows: (RegistrationRow & { id: string })[]; l: RegistrationFilterLabels; children: React.ReactNode }) {
  const [query, setQuery] = useState(EMPTY);
  const list = useRef<HTMLDivElement>(null);
  const shown = new Set(rows.filter((r) => matchesRegistration(r, query)).map((r) => r.id));

  useEffect(() => { // en cada dibujo: las filas pueden haber cambiado
    list.current?.querySelectorAll<HTMLElement>("[data-row]").forEach((el) => { el.hidden = !shown.has(el.dataset.row!); });
  });

  const paid = rows.filter((r) => r.paid).length;
  const chips = [["", l.all, rows.length], ["pendiente", l.pending, rows.length - paid], ["pagado", l.paid, paid]] as const;

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="search">
        <input type="search" value={query.q} onChange={(e) => setQuery({ ...query, q: e.target.value })} aria-label={l.search} placeholder={l.search}
          className="min-h-11 w-full min-w-0 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-ink sm:w-auto sm:flex-1" />
        <div className="inline-flex rounded-full bg-sand p-1">
          {chips.map(([value, label, count]) => (
            <button key={value} type="button" aria-pressed={query.pago === value} onClick={() => setQuery({ ...query, pago: value })}
              className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-medium tabular-nums ${query.pago === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{label} {count}</button>
          ))}
        </div>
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
    </>
  );
}
