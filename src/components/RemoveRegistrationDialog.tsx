"use client";
import { useRef, useState } from "react";
import { Select } from "@/components/Select";
import { DIALOG_BOX, DIALOG_TITLE, DIALOG_ACTIONS, DIALOG_CANCEL, DIALOG_DANGER } from "./dialog-styles";

export type RemoveLabels = {
  button: string; title: string; person: string; payment: string; reasonLabel: string; reasonPlaceholder: string; presets: string; other: string;
  presetList: string[]; refundWarning: string; cancel: string; confirm: string; minChars: string;
};

// "Sacar del evento": diálogo de confirmación con el nombre, la categoría, el estado de pago y el motivo (obligatorio).
// La página ya sabe quién puede verlo; la base vuelve a validar todo al enviar.
export function RemoveRegistrationDialog({ action, lang, slug, id, name, category, paid, l, buttonLabel }: {
  action: (formData: FormData) => void | Promise<void>; lang: string; slug: string; id: string; name: string; category: string; paymentLabel: string; paid: boolean; l: RemoveLabels;
  /** KIN-842: con quien tiene dos inscripciones (Ambos) cada botón dice de cuál rol saca («Sacar como cabecero»). */
  buttonLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [preset, setPreset] = useState("");
  const ok = reason.trim().length >= 3;
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-label={`${buttonLabel ?? l.button}: ${name}`} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium text-danger hover:bg-danger/10">
        <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 11h5" /></svg>
        {buttonLabel ?? l.button}
      </button>
      <dialog ref={ref} onClose={() => ref.current?.closest<HTMLElement>("[popover]")?.hidePopover()} aria-labelledby={`rm-${id}`} className={DIALOG_BOX}>
        <form action={action}>
          <h3 id={`rm-${id}`} className={DIALOG_TITLE}>{l.title}</h3>
          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={id} />
          <p className="mt-2 break-words text-sm text-muted">{name}{category ? ` · ${category}` : ""}</p>
          {paid && <p role="note" className="mt-2 text-sm text-warn">{l.refundWarning}</p>}
          <label className="mt-4 block text-sm font-medium" htmlFor={`rs-${id}`}>{l.presets}</label>
          <Select id={`rs-${id}`} value={preset} onChange={(e) => { setPreset(e.target.value); if (e.target.value) setReason(e.target.value); }} size="compact" wrapperClassName="mt-1">
            <option value="">{l.other}</option>
            {l.presetList.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <label className="mt-3 block text-sm font-medium" htmlFor={`rt-${id}`}>{l.reasonLabel}</label>
          <textarea id={`rt-${id}`} name="reason" required minLength={3} maxLength={500} rows={3} value={reason} placeholder={l.reasonPlaceholder}
            onChange={(e) => { setReason(e.target.value); if (preset && e.target.value !== preset) setPreset(""); }} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink" />
          {!ok && <p className="mt-1 text-xs text-muted">{l.minChars}</p>}
          <div className={DIALOG_ACTIONS}>
            <button type="button" onClick={() => ref.current?.close()} className={DIALOG_CANCEL}>{l.cancel}</button>
            <button disabled={!ok} className={DIALOG_DANGER}>{l.confirm}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
