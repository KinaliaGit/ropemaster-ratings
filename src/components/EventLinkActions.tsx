"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { regenerateEventLinkAction, type CreateLinkResult } from "@/lib/event-link-actions";
import { EventLinkRevoke } from "@/components/EventLinkRevoke";

export type EventLinkActionLabels = {
  revoke: string; revokeConfirm: string; revokeError: string;
  regenerate: string; regenerating: string; regenerateInvited: string; regenerateConnected: string; // «{device}» en regenerateConnected
  code: string; copy: string; copied: string; newCodeHint: string; done: string;
  errors: Record<Extract<CreateLinkResult, { ok: false }>["error"], string>;
};

// Acciones de un enlace activo (KIN-843): Regenerar y Revocar. Regenerar revoca ESTE enlace y entrega otro código en un solo paso; si falla, el anterior sigue activo. La confirmación dice
// con claridad qué pasa: una invitación sin usar deja de servir; una App ya conectada pierde el acceso y hay que conectarla de nuevo con el código nuevo.
export function EventLinkActions({ id, connected, device, l }: { id: string; connected: boolean; device: string; l: EventLinkActionLabels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function regenerate() {
    if (!confirm(connected ? l.regenerateConnected.replace("{device}", device) : l.regenerateInvited)) return;
    setBusy(true); setError(null);
    const res = await regenerateEventLinkAction(id).catch((): CreateLinkResult => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (res.ok) setInvite(res.invite); else setError(l.errors[res.error] ?? l.errors.failed);
  }

  async function copy() {
    if (!invite) return;
    try { await navigator.clipboard.writeText(invite); } catch {
      const el = document.createElement("textarea"); el.value = invite; document.body.appendChild(el); el.select(); document.execCommand("copy"); el.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  // El enlace anterior ya se revocó: la lista se actualiza hasta que se cierra este aviso, para que el código nuevo no desaparezca de la pantalla antes de copiarlo.
  if (invite) {
    return (
      <div className="basis-full" role="status" data-testid="event-link-regenerated">
        <div className="flex gap-2">
          <input readOnly value={invite} aria-label={l.code} onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-2.5 font-mono text-sm outline-none focus:border-ink" />
          <button type="button" onClick={copy} className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-hot">{copied ? `${l.copied} ✓` : l.copy}</button>
        </div>
        <p className="mt-2 text-sm text-muted">{l.newCodeHint}</p>
        <button type="button" onClick={() => router.refresh()} data-testid="event-link-regenerated-done"
          className="mt-2 rounded-full border border-line px-4 py-2 text-sm font-medium transition hover:border-ink">{l.done}</button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-wrap items-start justify-end gap-2">
      <div className="text-right">
        <button type="button" onClick={regenerate} disabled={busy} data-testid="event-link-regenerate"
          className="rounded-full border border-line px-4 py-2 text-sm font-medium transition hover:border-ink disabled:opacity-60">{busy ? l.regenerating : l.regenerate}</button>
        {error && <p role="alert" className="mt-1 max-w-56 text-xs text-red-700">{error}</p>}
      </div>
      <EventLinkRevoke id={id} l={{ revoke: l.revoke, revokeConfirm: l.revokeConfirm, revokeError: l.revokeError }} />
    </div>
  );
}
