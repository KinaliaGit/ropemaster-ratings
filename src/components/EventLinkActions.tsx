"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { regenerateEventLinkAction, type CreateLinkResult } from "@/lib/event-link-actions";
import { EventLinkCode, type EventLinkCodeLabels } from "@/components/EventLinkCode";
import { EventLinkRevoke } from "@/components/EventLinkRevoke";

export type EventLinkActionLabels = EventLinkCodeLabels & {
  revoke: string; revokeConfirm: string; revokeError: string;
  regenerateInvited: string; regenerateConnected: string; // «{device}» en regenerateConnected
  newCodeHint: string; done: string;
};

// Acciones de un enlace activo (KIN-843): Regenerar y Revocar. Regenerar revoca ESTE enlace y entrega otro código en un solo paso; si falla, el anterior sigue activo. La confirmación dice
// con claridad qué pasa: una invitación sin usar deja de servir; una App ya conectada pierde el acceso y hay que conectarla de nuevo con el código nuevo.
export function EventLinkActions({ id, connected, device, l }: { id: string; connected: boolean; device: string; l: EventLinkActionLabels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ invite: string; id: string } | null>(null);

  async function regenerate() {
    if (!confirm(connected ? l.regenerateConnected.replace("{device}", device) : l.regenerateInvited)) return;
    setBusy(true); setError(null);
    const res = await regenerateEventLinkAction(id).catch((): CreateLinkResult => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (res.ok) setCreated({ invite: res.invite, id: res.id }); else setError(l.errors[res.error] ?? l.errors.failed);
  }

  // El enlace anterior ya se revocó: la lista se actualiza hasta que se cierra este aviso, para que el código nuevo no desaparezca de la pantalla antes de copiarlo.
  if (created) {
    return (
      <div className="basis-full" data-testid="event-link-regenerated">
        <EventLinkCode initial={created} l={{ ...l, codeHint: l.newCodeHint }} testId="event-link-regenerated-code" />
        <button type="button" onClick={() => router.refresh()} data-testid="event-link-regenerated-done"
          className="mt-3 rounded-full bg-sand px-4 py-2 text-sm font-medium transition hover:bg-line">{l.done}</button>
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
