"use client";
import { MENU_SURFACE } from "@/components/menu-styles";
import { useEffect, useId, useRef, useState } from "react";

// Menú «⋯». Usa `popover` nativo (se cierra al tocar fuera o con Escape, y solo hay uno abierto) y se coloca junto al botón, así no lo
// recorta una tabla con scroll. KIN-850: si abajo no cabe se abre hacia arriba, el botón queda resaltado y se recorre con las flechas.
export function MoreMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Al desplazar la página el menú quedaría suelto: se cierra (salvo con una ventana abierta desde él).
    const close = () => { const p = panel.current; if (p?.matches(":popover-open") && !p.querySelector("dialog[open]")) p.hidePopover(); };
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, []);

  const items = () => [...panel.current!.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")].filter((el) => !el.closest("dialog"));

  function place() {
    const r = button.current!.getBoundingClientRect();
    const height = panel.current!.offsetHeight; // 0 hasta que se muestra
    const below = r.bottom + 6;
    panel.current!.style.top = `${height && below + height > window.innerHeight - 8 ? Math.max(8, r.top - 6 - height) : below}px`;
    panel.current!.style.right = `${document.documentElement.clientWidth - r.right}px`;
  }

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} onClick={place} aria-label={label} title={label}
        className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full text-lg leading-none hover:bg-line ${open ? "bg-line ring-2 ring-ink/20" : "bg-sand"}`}>⋯</button>
      <div ref={panel} id={id} popover="auto" className={`fixed inset-auto m-0 w-56 space-y-1 p-1.5 text-ink ${MENU_SURFACE}`}
        onToggle={(e) => {
          if (e.target !== panel.current) return;
          const now = e.newState === "open";
          setOpen(now);
          if (!now) return;
          place();
          items()[0]?.focus({ preventScroll: true });
        }}
        onKeyDown={(e) => {
          const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
          if (!step || (e.target as HTMLElement).closest("dialog")) return;
          e.preventDefault();
          const list = items();
          list[(list.indexOf(document.activeElement as HTMLElement) + step + list.length) % list.length]?.focus({ preventScroll: true });
        }}>{children}</div>
    </>
  );
}
