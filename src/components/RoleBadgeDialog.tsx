"use client";
import { useRef } from "react";
import { RoleFields, type RoleFieldLabels } from "@/components/RoleFields";
import type { RoleChoice } from "@/lib/roles";
import { DIALOG_BOX, DIALOG_TITLE, DIALOG_ACTIONS, DIALOG_CANCEL, DIALOG_OK } from "./dialog-styles";

export type RoleBadgeLabels = { fields: RoleFieldLabels; title: string; save: string; cancel: string; choose: string; edit: string };

// KIN-654: el rol guardado se ve como badge junto al nombre y es el punto de edición: al pulsarlo abre el diálogo con las
// preguntas de siempre. Sin rol, el badge invita a elegirlo. Guardar usa la misma acción de siempre (setMyRole).
export function RoleBadgeDialog({ action, lang, initial, text, l }: {
  action: (formData: FormData) => void | Promise<void>; lang: string; initial: RoleChoice | null; text: string; l: RoleBadgeLabels;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-haspopup="dialog" aria-label={`${text}. ${l.edit}`} title={l.edit}
        className={`inline-flex min-h-8 max-w-full items-center rounded-full px-2.5 py-1 text-[13px] sm:px-3 sm:text-sm font-medium ${initial ? "bg-sand text-ink hover:bg-line" : "bg-brand-soft text-brand-hot hover:bg-line"}`}>
        <span className="break-words text-left">{initial ? text : l.choose}</span>
        <svg aria-hidden viewBox="0 0 24 24" className="ml-1.5 size-3.5 shrink-0 opacity-60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /></svg>
      </button>
      <dialog ref={ref} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-labelledby="rol-dialogo" className={DIALOG_BOX}>
        <form action={action} onSubmit={() => ref.current?.close()}>
          <h3 id="rol-dialogo" className={DIALOG_TITLE}>{l.title}</h3>
          <input type="hidden" name="lang" value={lang} />
          <div className="mt-4 space-y-4"><RoleFields labels={l.fields} initial={initial} /></div>
          <div className={DIALOG_ACTIONS}>
            <button type="button" onClick={() => ref.current?.close()} className={DIALOG_CANCEL}>{l.cancel}</button>
            <button className={DIALOG_OK}>{l.save}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
