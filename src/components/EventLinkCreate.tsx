"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createEventLinkAction, type CreateLinkResult } from "@/lib/event-link-actions";
import { EventLinkCode, type EventLinkCodeLabels } from "@/components/EventLinkCode";

export type EventLinkLabels = EventLinkCodeLabels & { defaultLabel: string; create: string; creating: string };

// Genera el enlace de la app local de UN evento (siempre con los tres permisos, sin preguntar nada). El código se muestra una sola vez, con «Copiar» dentro del cuadro y «Regenerar» a la vista.
export function EventLinkCreate({ eventId, l }: { eventId: string; l: EventLinkLabels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ invite: string; id: string } | null>(null);

  async function generate() {
    setBusy(true); setError(null);
    const res = await createEventLinkAction(eventId, l.defaultLabel).catch((): CreateLinkResult => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (res.ok) { setCreated({ invite: res.invite, id: res.id }); router.refresh(); } else setError(l.errors[res.error] ?? l.errors.failed);
  }

  if (created) return <EventLinkCode initial={created} l={l} onRegenerated={() => router.refresh()} />;

  return (
    <div>
      {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
      <button type="button" onClick={generate} disabled={busy} data-testid="event-link-generate"
        className="min-h-11 rounded-full bg-ink px-6 text-sm font-medium text-white transition hover:bg-brand-hot disabled:opacity-60">{busy ? l.creating : l.create}</button>
    </div>
  );
}
