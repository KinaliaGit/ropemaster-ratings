"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { replaceEventLinkAction, revokeEventLinkAction, type CreateLinkResult } from "@/lib/event-link-actions";

export type EventLinkCardLabels = {
  defaultLabel: string; empty: string; generate: string; newCode: string; reconnect: string; working: string;
  code: string; copy: string; copied: string; codeHint: string; revoke: string;
  confirmReconnect: string; confirmRevoke: string; confirmYes: string; confirmNo: string; revokeError: string;
  errors: Record<Extract<CreateLinkResult, { ok: false }>["error"], string>;
};

/** El enlace activo del evento, ya con su texto de estado listo (las fechas se dan formato en el servidor). */
export type EventLinkCardLink = { id: string; state: "invited" | "connected"; summary: string };

// UN solo control para conectar la app a este evento (KIN-866). Tres estados: sin enlace («Generar código»), código sin usar («Código nuevo») y app conectada («Desconectar y generar código nuevo»,
// con aviso en pantalla porque la app pierde el acceso). Generar siempre reemplaza al enlace anterior en una sola operación del servidor, así que nunca queda un «ya hay otro enlace» sin salida.
// El código se ve una sola vez, con «Copiar» dentro del cuadro; si se pierde, «Código nuevo» entrega otro y el anterior deja de servir.
export function EventLinkCard({ eventId, link, l }: { eventId: string; link: EventLinkCardLink | null; l: EventLinkCardLabels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<"replace" | "revoke" | null>(null);

  async function replace() {
    setConfirming(null); setBusy(true); setError(null);
    const res = await replaceEventLinkAction(eventId, l.defaultLabel).catch((): CreateLinkResult => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (!res.ok) { setError(l.errors[res.error] ?? l.errors.failed); return; }
    setCode(res.invite); setCopied(false);
    router.refresh();
  }

  async function revoke() {
    if (!link) return;
    setConfirming(null); setBusy(true); setError(null);
    const res = await revokeEventLinkAction(link.id).catch(() => ({ error: "failed" }) as { ok?: true; error?: string });
    setBusy(false);
    if (!res.ok) { setError(l.revokeError); return; }
    setCode(null);
    router.refresh();
  }

  async function copy() {
    if (!code) return;
    try { await navigator.clipboard.writeText(code); } catch {
      const el = document.createElement("textarea"); el.value = code; document.body.appendChild(el); el.select(); document.execCommand("copy"); el.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  const connected = link?.state === "connected";
  const primary = !link ? l.generate : connected ? l.reconnect : l.newCode;
  // El código solo se muestra mientras el enlace sigue sin canjear: al conectarse la app, o al revocarlo, deja de tener sentido.
  const shownCode = code && link?.state === "invited" ? code : null;

  return (
    <div className="basis-full" data-testid="event-link-card">
      <p className="text-sm text-muted" data-testid="event-link-status" data-state={link?.state ?? "none"}>{link ? link.summary : l.empty}</p>

      {shownCode && (
        <div className="mt-3" role="status" data-testid="event-link-created">
          <div className="relative">
            <input readOnly value={shownCode} aria-label={l.code} onFocus={(e) => e.currentTarget.select()} data-testid="event-link-code"
              className="w-full rounded-full border border-line bg-white py-2.5 pl-4 pr-24 font-mono text-sm outline-none focus:border-ink" />
            <button type="button" onClick={copy} data-testid="event-link-copy"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-brand-hot">{copied ? `${l.copied} ✓` : l.copy}</button>
          </div>
          <p className="mt-2 text-sm text-muted">{l.codeHint}</p>
        </div>
      )}

      {confirming ? (
        <div className="mt-3 rounded-2xl bg-sand p-4" role="alertdialog" aria-label={confirming === "replace" ? l.reconnect : l.revoke} data-testid="event-link-confirm-box">
          <p className="text-sm">{confirming === "replace" ? l.confirmReconnect : l.confirmRevoke}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={confirming === "replace" ? replace : revoke} data-testid="event-link-confirm"
              className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-hot">{l.confirmYes}</button>
            <button type="button" onClick={() => setConfirming(null)} data-testid="event-link-cancel"
              className="rounded-full border border-line px-4 py-2 text-sm font-medium transition hover:border-ink">{l.confirmNo}</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} data-testid="event-link-generate" onClick={() => (connected ? setConfirming("replace") : replace())}
            className={`min-h-11 rounded-full px-6 text-sm font-medium transition disabled:opacity-60 ${link ? "border border-line hover:border-ink" : "bg-ink text-white hover:bg-brand-hot"}`}>{busy ? l.working : primary}</button>
          {link && (
            <button type="button" disabled={busy} data-testid="event-link-revoke" onClick={() => setConfirming("revoke")}
              className="rounded-full px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60">{l.revoke}</button>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700" data-testid="event-link-error">{error}</p>}
    </div>
  );
}
