"use client";
import { useEffect, useId, useRef } from "react";

// Menú «⋯». Usa `popover` nativo (se cierra al tocar fuera o con Escape) y se coloca bajo el botón, así no lo recorta una tabla con scroll.
export function MoreMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Al desplazar la página el menú quedaría suelto: se cierra (salvo con una ventana abierta desde él).
    const close = () => { const p = panel.current; if (p?.matches(":popover-open") && !p.querySelector("dialog[open]")) p.hidePopover(); };
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, []);

  function place() {
    const r = button.current!.getBoundingClientRect();
    panel.current!.style.top = `${r.bottom + 6}px`;
    panel.current!.style.right = `${document.documentElement.clientWidth - r.right}px`;
  }

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} onClick={place} aria-label={label} title={label} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sand text-lg leading-none hover:bg-line">⋯</button>
      <div ref={panel} id={id} popover="auto" className="fixed inset-auto m-0 w-56 space-y-1 rounded-2xl border border-line bg-white p-1.5 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.25)]">{children}</div>
    </>
  );
}
