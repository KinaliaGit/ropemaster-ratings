"use client";
import { useId, useState } from "react";

// «Pagado» a secas en la tabla de inscritos (KIN-806): al tocarlo salen al lado el monto, la forma de pago y «Deshacer» (`children`).
export function PaidStatus({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
        {label}
        <svg aria-hidden viewBox="0 0 20 20" className={`size-3.5 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
      </button>
      <div id={id} hidden={!open}><div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">{children}</div></div>
    </div>
  );
}
