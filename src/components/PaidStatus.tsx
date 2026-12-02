"use client";
import { useEffect, useId, useRef, useState } from "react";

// «Pagado» a secas en la tabla de inscritos (KIN-806): al tocarlo flota DEBAJO el monto, la forma de pago y «Deshacer» (`children`), sin mover la tabla.
// Es un `popover` del navegador: va por encima de todo (la tabla no lo recorta) y se cierra al tocar fuera o con Escape. Al desplazar la página también se cierra.
const WIDTH = 224;

export function PaidStatus({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  function place(e: React.ToggleEvent<HTMLDivElement>) {
    if (e.newState !== "open" || !button.current) return;
    const r = button.current.getBoundingClientRect();
    e.currentTarget.style.top = `${r.bottom + 6}px`;
    e.currentTarget.style.left = `${Math.max(8, Math.min(r.left, document.documentElement.clientWidth - WIDTH - 8))}px`;
  }

  useEffect(() => {
    if (!open) return;
    const close = () => panel.current?.hidePopover();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-expanded={open} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
        {label}
        <svg aria-hidden viewBox="0 0 20 20" className={`size-3.5 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
      </button>
      <div ref={panel} id={id} popover="auto" onBeforeToggle={place} onToggle={(e) => setOpen(e.newState === "open")} style={{ width: WIDTH }}
        className="fixed inset-auto m-0 rounded-2xl border border-line bg-white p-3 text-sm shadow-[0_12px_32px_-12px_rgba(20,19,17,0.25)]">
        {children}
      </div>
    </>
  );
}
