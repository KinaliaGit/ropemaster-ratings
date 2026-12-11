"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { DIALOG_BOX, DIALOG_TITLE, DIALOG_BODY, DIALOG_ACTIONS, DIALOG_CANCEL, DIALOG_DANGER } from "./dialog-styles";

export type CancelBothLabels = { button: string; title: string; body: string; confirm: string; cancel: string };

function Confirm({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} data-testid="cancel-both-confirm" className={DIALOG_DANGER}>{label}</button>;
}

// KIN-931: «Cancelar ambos roles». Quien se inscribió como «Ambos» tiene dos inscripciones; este botón abre una ventana que avisa que se cancelan las dos y,
// solo al confirmar, manda la acción (la base las borra juntas o no borra ninguna). Con un solo rol se sigue usando el «Cancelar inscripción» de siempre.
export function CancelBothDialog({ action, lang, id, l, className }: {
  action: (formData: FormData) => void | Promise<void>; lang: string; id: string; l: CancelBothLabels; className: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = `cancel-both-title-${id}`;
  return (
    <>
      <button type="button" data-testid="cancel-both-open" className={className} onClick={() => dialog.current?.showModal()}>{l.button}</button>
      <dialog ref={dialog} aria-labelledby={titleId} data-testid="cancel-both-dialog"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className={DIALOG_BOX}>
        <form action={action}>
          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="id" value={id} />
          <h2 id={titleId} className={DIALOG_TITLE}>{l.title}</h2>
          <p className={DIALOG_BODY}>{l.body}</p>
          <div className={DIALOG_ACTIONS}>
            <button type="button" onClick={() => dialog.current?.close()} className={DIALOG_CANCEL}>{l.cancel}</button>
            <Confirm label={l.confirm} />
          </div>
        </form>
      </dialog>
    </>
  );
}
