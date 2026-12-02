"use client";
import { useEffect, useId, useRef } from "react";

export type RatingInfoLabels = { button: string; title: string; text: string };

// KIN-748: «ⓘ» que explica qué es el rating en un globo junto al botón. Usa `popover` nativo (se cierra al tocar fuera o con Escape).
// El mismo texto debe usarse en la app.
export function RatingInfo({ l }: { l: RatingInfoLabels }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);

  useEffect(() => { // al desplazar la página el globo quedaría suelto
    const close = () => { if (panel.current?.matches(":popover-open")) panel.current.hidePopover(); };
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, []);

  // A la derecha del botón; si no cabe (celular), debajo. Nunca se sale de la pantalla.
  function place() {
    const r = button.current!.getBoundingClientRect();
    const screen = document.documentElement.clientWidth;
    const width = Math.min(272, screen - 24);
    const beside = r.right + 6 + width <= screen - 12;
    panel.current!.style.width = `${width}px`;
    panel.current!.style.left = `${beside ? r.right + 6 : Math.max(12, Math.min(r.left + r.width / 2 - width / 2, screen - width - 12))}px`;
    panel.current!.style.top = `${beside ? Math.max(12, r.top - 8) : r.bottom + 4}px`;
  }

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} onClick={place} aria-label={l.button} title={l.button} className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sand hover:text-ink">ⓘ</button>
      <span ref={panel} id={id} popover="auto" role="note" className="fixed inset-auto m-0 rounded-2xl border border-line bg-white p-3.5 text-left text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.3)]">
        <span className="block text-sm font-semibold">{l.title}</span>
        <span className="mt-1 block text-[13px] font-normal leading-snug text-muted">{l.text}</span>
      </span>
    </>
  );
}

// «Rating de Lazo 4.5 · inicial ⓘ», para el encabezado de un perfil.
export function RatingChip({ label, value, initial, l }: { label: string; value: string; initial: string | null; l: RatingInfoLabels }) {
  return (
    <span className="inline-flex min-h-8 items-center gap-0.5 rounded-full bg-sand pl-3 text-[13px] sm:text-sm" data-testid="rating-chip">
      <span>{label} <span className="font-semibold tabular-nums">{value}</span>{initial && <span className="text-muted"> · {initial}</span>}</span>
      <RatingInfo l={l} />
    </span>
  );
}
