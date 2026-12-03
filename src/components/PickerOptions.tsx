"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { norm } from "@/lib/search";

type Option = { key: string; name: string; href: string };

// KIN-835: las opciones de un PickerMenu con una caja para filtrarlas por nombre. Flechas para recorrerlas, Enter para elegir, Esc para cerrar.
export function PickerOptions({ options, current, search: l }: { options: Option[]; current: string; search: { placeholder: string; none: string } }) {
  const [q, setQ] = useState("");
  const box = useRef<HTMLInputElement>(null);
  // Al abrir el menú se puede escribir de una vez.
  useEffect(() => {
    const details = box.current?.closest("details");
    const focus = () => { if (details?.open) box.current?.focus(); };
    details?.addEventListener("toggle", focus);
    return () => details?.removeEventListener("toggle", focus);
  }, []);
  const shown = options.filter((o) => norm(o.name).includes(norm(q)));
  return (
    <div onKeyDown={(e) => {
      const details = e.currentTarget.closest("details");
      const input = e.currentTarget.querySelector("input");
      const links = [...e.currentTarget.querySelectorAll("a")];
      const at = links.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === "ArrowDown") { e.preventDefault(); links[Math.min(at + 1, links.length - 1)]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (at <= 0) input?.focus(); else links[at - 1].focus(); }
      else if (e.key === "Enter" && at < 0) { e.preventDefault(); links[0]?.click(); }
      else if (e.key === "Escape" && details) { details.open = false; details.querySelector("summary")?.focus(); }
    }}>
      <input ref={box} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={l.placeholder} aria-label={l.placeholder} autoComplete="off"
        className="mb-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-ink sm:text-sm" />
      {shown.length === 0 && <p role="status" className="px-3 py-2 text-sm text-muted">{l.none}</p>}
      <div className="max-h-60 overflow-y-auto">
        {shown.map((o) => (
          <Link key={o.key} href={o.href} scroll={false} aria-current={current === o.key ? "page" : undefined}
            className={`block break-words rounded-xl px-3 py-2.5 text-sm hover:bg-sand ${current === o.key ? "bg-sand font-medium" : ""}`}>{o.name}</Link>
        ))}
      </div>
    </div>
  );
}
