"use client";
import { useEffect, useRef } from "react";

// Botón que abre una ventana: «Compartir» (enlace público, póster y app) e «Inscribir» en el panel del evento.
export function ButtonDialog({ label, title = label, closeLabel, defaultOpen, testId, buttonClassName = "rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-brand-hot", children }: {
  label: string; title?: string; closeLabel: string; defaultOpen?: boolean; testId: string; buttonClassName?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (defaultOpen && !ref.current?.open) ref.current?.showModal(); }, [defaultOpen]);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} data-testid={`${testId}-open`} className={buttonClassName}>{label}</button>
      <dialog ref={ref} aria-label={title} data-testid={`${testId}-dialog`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)] backdrop:bg-black/40">
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="rounded-full px-3 py-1.5 text-sm font-medium text-muted hover:bg-sand hover:text-ink">{closeLabel}</button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
