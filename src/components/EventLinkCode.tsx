"use client";
import { useState } from "react";
import { regenerateEventLinkAction, type CreateLinkResult } from "@/lib/event-link-actions";

export type EventLinkCodeLabels = {
  code: string; copy: string; copied: string; codeHint: string;
  regenerate: string; regenerating: string; regenerateCode: string; regenerateNote: string;
  errors: Record<Extract<CreateLinkResult, { ok: false }>["error"], string>;
};

// El código de conexión de un enlace recién generado (KIN-843): se muestra una sola vez, con «Copiar» chico dentro del cuadro y «Regenerar» siempre a la vista. Regenerar pide confirmar
// y deja claro que el código que se ve dejará de funcionar al instante; el nuevo reemplaza al anterior en este mismo lugar.
export function EventLinkCode({ initial, l, onRegenerated, testId }: { initial: { invite: string; id: string }; l: EventLinkCodeLabels; onRegenerated?: () => void; testId?: string }) {
  const [current, setCurrent] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try { await navigator.clipboard.writeText(current.invite); } catch {
      const el = document.createElement("textarea"); el.value = current.invite; document.body.appendChild(el); el.select(); document.execCommand("copy"); el.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  async function regenerate() {
    if (!confirm(l.regenerateCode)) return;
    setBusy(true); setError(null);
    const res = await regenerateEventLinkAction(current.id).catch((): CreateLinkResult => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (!res.ok) { setError(l.errors[res.error] ?? l.errors.failed); return; }
    setCurrent({ invite: res.invite, id: res.id }); setCopied(false);
    onRegenerated?.();
  }

  return (
    <div className="basis-full" role="status" data-testid={testId ?? "event-link-created"}>
      <div className="relative">
        <input readOnly value={current.invite} aria-label={l.code} onFocus={(e) => e.currentTarget.select()} data-testid="event-link-code"
          className="w-full rounded-full border border-line bg-white py-2.5 pl-4 pr-24 font-mono text-sm outline-none focus:border-ink" />
        <button type="button" onClick={copy} data-testid="event-link-copy"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-brand-hot">{copied ? `${l.copied} ✓` : l.copy}</button>
      </div>
      <p className="mt-2 text-sm text-muted">{l.codeHint}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" onClick={regenerate} disabled={busy} data-testid="event-link-regenerate"
          className="rounded-full border border-line px-4 py-2 text-sm font-medium transition hover:border-ink disabled:opacity-60">{busy ? l.regenerating : l.regenerate}</button>
        <p className="min-w-0 flex-1 text-xs text-muted" data-testid="event-link-regenerate-note">{l.regenerateNote}</p>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
