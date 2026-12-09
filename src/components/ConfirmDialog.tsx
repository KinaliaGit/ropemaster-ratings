"use client";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { DIALOG_ACTIONS, DIALOG_BOX, DIALOG_CANCEL, DIALOG_DANGER } from "@/components/dialog-styles";

// Reemplaza el `confirm()` del navegador por la misma ventana que usan los demás avisos. Uso:
//   const [ask, dialog] = useConfirm(cancelLabel);  …  if (await ask("¿Quitar 3?", "Quitar")) {…}  …  y pon {dialog} en el JSX.
export function useConfirm(cancel: string): [(message: string, confirm: string) => Promise<boolean>, ReactNode] {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const id = useId();
  const [state, setState] = useState<{ message: string; confirm: string } | null>(null);
  const finish = useCallback((ok: boolean) => { const r = resolver.current; resolver.current = null; r?.(ok); setState(null); }, []);
  const ask = useCallback((message: string, confirm: string) => new Promise<boolean>((resolve) => { resolver.current = resolve; setState({ message, confirm }); }), []);
  useEffect(() => { if (state && ref.current && !ref.current.open) ref.current.showModal(); }, [state]);
  const dialog = state && (
    <dialog ref={ref} aria-labelledby={id} onClose={() => finish(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} className={DIALOG_BOX}>
      <p id={id} className="text-lg font-semibold">{state.message}</p>
      <div className={DIALOG_ACTIONS}>
        <button type="button" onClick={() => ref.current?.close()} className={DIALOG_CANCEL}>{cancel}</button>
        <button type="button" onClick={() => finish(true)} className={DIALOG_DANGER}>{state.confirm}</button>
      </div>
    </dialog>
  );
  return [ask, dialog];
}
