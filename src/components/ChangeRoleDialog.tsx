"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { DIALOG_BOX, DIALOG_TITLE, DIALOG_BODY, DIALOG_ACTIONS, DIALOG_CANCEL, DIALOG_OK } from "./dialog-styles";

export type ChangeRoleLabels = { button: string; title: string; body: string; confirm: string; cancel: string };

function Confirm({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} data-testid="change-role-confirm" className={DIALOG_OK}>{label}</button>;
}

// «Cambiar a Pialador» (o a Cabecero) de una inscripción: el botón abre una ventana que pide confirmar antes de mandar el cambio. La ventana lleva el formulario, así que solo
// al confirmar se llama a la acción. `back` es el slug del evento si el cambio se pide desde su página (la acción vuelve ahí); sin él vuelve a Mi cuenta.
export function ChangeRoleDialog({ action, lang, id, to, back, l, className }: {
  action: (formData: FormData) => void | Promise<void>; lang: string; id: string; to: "header" | "heeler"; back?: string; l: ChangeRoleLabels; className: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = `change-role-title-${id}`;
  return (
    <>
      <button type="button" data-testid="change-role-open" className={className} onClick={() => dialog.current?.showModal()}>{l.button}</button>
      <dialog ref={dialog} aria-labelledby={titleId} data-testid="change-role-dialog"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className={DIALOG_BOX}>
        <form action={action}>
          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="id" value={id} /><input type="hidden" name="role" value={to} />
          {back && <input type="hidden" name="back" value={back} />}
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
