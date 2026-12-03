"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { InvitationActions, type InviteLabels } from "@/components/InvitationActions";
import { markInvitationSeenAction } from "@/lib/invitation-actions";
import { isChoosingPassword } from "@/lib/password-reset";
import { nextPopup, type InviteNotice } from "@/lib/invitations";

// Aviso emergente al entrar con sesión (KIN-753): «Te invitaron a un evento privado» con Inscribirme, Ver evento y Rechazar. Sale una invitación a la vez y solo las que todavía no se
// le mostraron. Cerrarlo (con la X, Escape o tocando afuera) la marca como vista: ya no vuelve a salir emergente, pero sigue en la campana hasta que responda.
export function InvitationPopup({ lang, items, l }: { lang: string; items: InviteNotice[]; l: InviteLabels }) {
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const waiting = isChoosingPassword(usePathname()); // KIN-838: sale después de guardar la contraseña
  const current = waiting ? null : nextPopup(items, dismissed);
  return current ? <Popup key={current.eventId} lang={lang} item={current} l={l} onClose={(id) => setDismissed((d) => new Set(d).add(id))} /> : null;
}

function Popup({ lang, item, l, onClose }: { lang: string; item: InviteNotice; l: InviteLabels; onClose: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = dialog.current; if (el && !el.open) el.showModal(); }, []);

  const dismiss = useCallback(() => {
    void markInvitationSeenAction(item.eventId);
    dialog.current?.close();
    onClose(item.eventId);
  }, [item.eventId, onClose]);

  return (
    <dialog ref={dialog} aria-labelledby="invite-popup-title" data-testid="invite-popup"
      onCancel={(e) => { e.preventDefault(); dismiss(); }}
      onClick={(e) => { if (e.target === dialog.current) dismiss(); }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-6 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)] backdrop:bg-black/40">
      <button type="button" onClick={dismiss} aria-label={l.close} data-testid="invite-popup-close" className="absolute right-3 top-3 grid size-9 place-items-center rounded-full text-muted hover:bg-sand hover:text-ink">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <p className="label">{l.popupTitle}</p>
      <h2 id="invite-popup-title" className="mt-2 break-words text-xl font-semibold" data-testid="invite-popup-name">{item.name}</h2>
      {item.subtitle && <p className="mt-1 text-sm text-muted">{item.subtitle}</p>}
      <div className="mt-5"><InvitationActions lang={lang} item={item} l={l} onDone={dismiss} /></div>
      <p className="mt-4 text-xs text-muted">{l.popupHint}</p>
    </dialog>
  );
}
