"use client";
import { useEffect, useRef } from "react";
import { DIALOG_SURFACE } from "@/components/dialog-styles";

// Botón que abre una ventana: «Compartir» (enlace público, póster y app) e «Inscribir» en el panel del evento.
export function ButtonDialog({ label, title = label, closeLabel, defaultOpen, testId, buttonClassName = "btn btn-primary", children }: {
  label: string; title?: string; closeLabel: string; defaultOpen?: boolean; testId: string; buttonClassName?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (defaultOpen && !ref.current?.open) ref.current?.showModal(); }, [defaultOpen]);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} data-testid={`${testId}-open`} className={buttonClassName}>{label}</button>
      <dialog ref={ref} aria-label={title} data-testid={`${testId}-dialog`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className={`${DIALOG_SURFACE} w-[min(34rem,calc(100vw-2rem))] p-0`}>
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="btn btn-secondary btn-sm">{closeLabel}</button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
