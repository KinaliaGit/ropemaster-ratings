"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { declineInvitationAction, markInvitationSeenAction } from "@/lib/invitation-actions";
import type { InviteNotice } from "@/lib/invitations";
import type { Dict } from "@/dictionaries/es";

export type InviteLabels = Dict["notifications"]["invites"];

// Las tres acciones de una invitación (KIN-753): inscribirse (lleva directo al formulario de inscripción), ver el evento o rechazar. Las comparten el aviso emergente y la campana.
// Abrir el evento la marca como vista (deja de salir emergente); rechazar quita el acceso al evento y la invitación desaparece.
export function InvitationActions({ lang, item, l, compact = false, onDone }: { lang: string; item: InviteNotice; l: InviteLabels; compact?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const href = `/${lang}/eventos/${item.slug}`;
  const size = compact ? "min-h-9 px-3 text-xs" : "min-h-11 px-5 text-sm";

  async function decline() {
    setBusy(true); setError(null);
    const res = await declineInvitationAction(item.eventId).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (!res.ok) { setError(l.errors[res.error] ?? l.errors.failed); return; }
    onDone?.();
    router.refresh();
  }

  const seen = () => { void markInvitationSeenAction(item.eventId); onDone?.(); };

  return (
    <div data-testid={`invite-actions-${item.slug}`}>
      <div className="flex flex-wrap gap-2">
        <Link href={`${href}/inscribirse`} onClick={seen} data-testid={`invite-enroll-${item.slug}`}
          className={`inline-flex items-center justify-center rounded-full bg-ink font-medium text-white transition hover:bg-brand-hot ${size}`}>{l.enroll}</Link>
        <Link href={href} onClick={seen} data-testid={`invite-view-${item.slug}`}
          className={`inline-flex items-center justify-center rounded-full border border-line font-medium transition hover:border-ink ${size}`}>{l.view}</Link>
        <button type="button" onClick={decline} disabled={busy} data-testid={`invite-decline-${item.slug}`}
          className={`inline-flex items-center justify-center rounded-full font-medium text-muted transition hover:text-ink disabled:opacity-60 ${size}`}>{busy ? l.declining : l.decline}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
