"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setEventVisibilityAction } from "@/lib/invitation-actions";
import type { Dict } from "@/dictionaries/es";

export type VisibilityControlLabels = Dict["org"]["invites"]["visibility"];

// Quién puede ver el evento (KIN-753): muestra si es público o privado y deja cambiarlo con una confirmación. Al pasarlo a privado ofrece invitar a quienes ya están
// inscritos o en espera, para que no pierdan el acceso (a ellos no se les manda correo). El cambio lo hace la base (`set_event_visibility`).
export function EventVisibilityControl({ eventId, visibility, enrolled, canChange, l }: { eventId: string; visibility: "publico" | "privado"; enrolled: number; canChange: boolean; l: VisibilityControlLabels }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteEnrolled, setInviteEnrolled] = useState(true);
  const isPrivate = visibility === "privado";
  const next = isPrivate ? "publico" : "privado";

  async function confirm() {
    setBusy(true); setError(null);
    const res = await setEventVisibilityAction(eventId, next, next === "privado" && enrolled > 0 && inviteEnrolled).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (res.ok) { dialog.current?.close(); router.refresh(); } else setError(l.errors[res.error] ?? l.errors.failed);
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-3" data-testid="visibility-control">
      <div>
        <h2 id="visibility" className="text-lg font-semibold">
          {l.title} <span data-testid="visibility-badge" className={`ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${isPrivate ? "bg-ink text-white" : "bg-brand-soft text-brand-hot"}`}>{isPrivate ? l.private : l.public}</span>
        </h2>
        <p className="mt-1 text-sm text-muted">{isPrivate ? l.privateHint : l.publicHint}</p>
      </div>
      {canChange && (
        <button type="button" data-testid="visibility-change" onClick={() => { setError(null); dialog.current?.showModal(); }}
          className="rounded-full bg-sand px-4 py-2 text-sm font-medium transition hover:bg-line">{isPrivate ? l.makePublic : l.makePrivate}</button>
      )}
      <dialog ref={dialog} aria-labelledby="visibility-dialog-title" data-testid="visibility-dialog"
        onClick={(e) => { if (e.target === dialog.current && !busy) dialog.current?.close(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-6 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)] backdrop:bg-black/40">
        <h3 id="visibility-dialog-title" className="text-lg font-semibold">{isPrivate ? l.publicTitle : l.privateTitle}</h3>
        <p className="mt-2 text-sm text-muted">{isPrivate ? l.publicBody : l.privateBody}</p>
        {!isPrivate && enrolled > 0 && (
          <label className="mt-4 flex cursor-pointer gap-3 rounded-xl border border-line p-3">
            <input type="checkbox" checked={inviteEnrolled} onChange={(e) => setInviteEnrolled(e.target.checked)} data-testid="visibility-invite-enrolled" className="mt-1 accent-brand" />
            <span><span className="block text-sm font-medium">{l.inviteEnrolled.replace("{n}", String(enrolled))}</span><span className="block text-xs text-muted">{l.inviteEnrolledHint}</span></span>
          </label>
        )}
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="flex-1 rounded-full bg-sand py-3 text-sm font-medium transition hover:bg-line disabled:opacity-60">{l.cancel}</button>
          <button type="button" disabled={busy} onClick={confirm} data-testid="visibility-confirm" className="flex-1 rounded-full bg-brand py-3 text-sm font-medium text-white hover:bg-brand-hot disabled:opacity-60">{busy ? l.saving : l.confirm}</button>
        </div>
      </dialog>
    </div>
  );
}
