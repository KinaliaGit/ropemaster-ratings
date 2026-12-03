"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MENU_SURFACE } from "@/components/menu-styles";
import { norm } from "@/lib/search";

type Choice = { id: string; name: string; city: string };
type Labels = { newArena: string; search: string; none: string };

// KIN-835: lista de arenas con búsqueda por nombre (sin acentos ni mayúsculas). La elegida viaja en el campo oculto `arenaId` ("" = arena nueva).
// Se maneja con mouse o teclado (flechas, Enter, Esc). `onPick` recibe lo buscado para que una arena nueva empiece con ese nombre.
export function ArenaPicker({ arenas, value, onPick, labels: l, labelledBy, invalid, describedBy }: {
  arenas: Choice[]; value: string; onPick: (id: string, typed: string) => void; labels: Labels; labelledBy: string; invalid?: boolean; describedBy?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const text = (a: Choice) => `${a.name}${a.city ? ` · ${a.city}` : ""}`;
  const chosen = arenas.find((a) => a.id === value);
  const matches = arenas.filter((a) => norm(a.name).includes(norm(q)));
  const options = [...matches.map((a) => ({ id: a.id, label: text(a) })), { id: "", label: l.newArena }];

  const show = () => { setQ(""); setActive(Math.max(0, arenas.findIndex((a) => a.id === value))); setOpen(true); };
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const pick = (picked: string) => { onPick(picked, picked ? "" : q.trim()); close(); };

  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  return (
    <div ref={root} className="relative mt-1 font-normal" onBlur={(e) => { if (!root.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={trigger} type="button" data-focus="arena" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${labelledBy} ${id}-value`}
        data-invalid={invalid || undefined} aria-describedby={describedBy} onClick={() => (open ? close() : show())}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); } }}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border bg-white py-2.5 pl-4 pr-3 text-left outline-none focus:border-ink ${invalid ? "border-red-600" : "border-line"}`}>
        <span id={`${id}-value`} className="min-w-0 truncate">{chosen ? text(chosen) : l.newArena}</span>
        <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
      </button>
      <input type="hidden" name="arenaId" value={value} />
      {open && (
        <div tabIndex={-1} className={`absolute inset-x-0 top-full z-30 mt-1.5 p-1.5 ${MENU_SURFACE}`}>
          <input autoFocus type="search" role="combobox" aria-expanded aria-controls={`${id}-list`} aria-activedescendant={`${id}-${active}`} aria-label={l.search} placeholder={l.search} autoComplete="off" value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (options[active]) pick(options[active].id); } // sin esto Enter enviaría el formulario
              else if (e.key === "Escape") { e.preventDefault(); close(); }
            }}
            className="min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-ink sm:text-sm" />
          {matches.length === 0 && <p role="status" className="px-3 pt-2.5 text-sm text-muted">{l.none}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={l.search} className="mt-1.5 max-h-60 overflow-y-auto">
            {options.map((o, i) => (
              <li key={o.id || "new"} id={`${id}-${i}`} role="option" aria-selected={o.id === value}
                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(o.id)}
                className={`flex min-h-10 cursor-pointer items-center break-words rounded-xl px-3 py-2 text-sm ${i === active ? "bg-sand" : ""} ${o.id === value ? "font-medium" : ""}`}>{o.label}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
