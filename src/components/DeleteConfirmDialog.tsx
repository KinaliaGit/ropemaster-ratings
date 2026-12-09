"use client";
import { useRef, useState } from "react";
import { DIALOG_ACTIONS, DIALOG_BODY, DIALOG_BOX, DIALOG_CANCEL, DIALOG_DANGER, DIALOG_TITLE } from "./dialog-styles";

export type DeleteLabels = {
  button: string; title: string; reasonLabel: string; reasonPlaceholder: string; minChars: string; notify: string | null;
  cancel: string; confirm: string;
};

// KIN-660: confirmación de un borrado destructivo. Resume qué se va a eliminar, avisa a quién se le avisa y pide el MOTIVO cuando hay inscritos (mínimo
// 10 caracteres). El botón rojo dice qué elimina («Eliminar evento»), sin pedir escribir una palabra. La acción del servidor y la base lo vuelven a validar.
export function DeleteConfirmDialog({ action, lang, fields, id, summary, needReason, l, triggerClassName }: {
  action: (formData: FormData) => void | Promise<void>; lang: string; fields: Record<string, string>; id: string; summary: [string, string][]; needReason: boolean; l: DeleteLabels;
  // Estilo del botón que abre la confirmación; por omisión es el botón rojo. En un menú se pasa un renglón de solo texto.
  triggerClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const reasonOk = !needReason || reason.trim().length >= 10;
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={triggerClassName ?? "rounded-full bg-danger px-4 py-2 text-sm font-medium text-white hover:bg-danger/85"}>{l.button}</button>
      <dialog ref={ref} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-labelledby={`del-${id}`} className={DIALOG_BOX}>
        <form action={action}>
          <h3 id={`del-${id}`} className={DIALOG_TITLE}>{l.title}</h3>
          <input type="hidden" name="lang" value={lang} />
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <p className={`${DIALOG_BODY} break-words`}>{summary.slice(0, 2).map(([, v]) => v).join(" · ")}</p>
          {l.notify && <p className="mt-1 text-sm text-muted">{l.notify}</p>}
          {needReason && (
            <>
              <label className="mt-4 block text-sm font-medium" htmlFor={`dr-${id}`}>{l.reasonLabel}</label>
              <textarea id={`dr-${id}`} name="reason" required minLength={10} maxLength={500} rows={2} value={reason} placeholder={l.reasonPlaceholder} onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink" />
              {!reasonOk && reason.length > 0 && <p className="mt-1 text-xs text-muted">{l.minChars}</p>}
            </>
          )}
          <div className={DIALOG_ACTIONS}>
            <button type="button" onClick={() => ref.current?.close()} className={DIALOG_CANCEL}>{l.cancel}</button>
            <button disabled={!reasonOk} className={DIALOG_DANGER}>{l.confirm}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
