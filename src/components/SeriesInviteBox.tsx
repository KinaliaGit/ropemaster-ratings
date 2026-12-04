"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { inviteToSeriesAction, type SeriesInviteResult } from "@/lib/series-invitation-actions";
import type { Dict } from "@/dictionaries/es";

export type SeriesInviteLabels = Dict["org"]["series"]["inv"];
type Message = { tone: "ok" | "error"; text: string };

// KIN-886: caja para invitar a la serie. `many` = cuadro grande para pegar varios correos (pantalla de invitados); sin `many`, una línea para invitar rápido desde la
// página de la serie. La base valida todo (que la serie sea suya, los topes, el reparto a los eventos privados); aquí solo se muestra lo que contesta.
export function SeriesInviteBox({ seriesId, lang, l, many = false }: { seriesId: string; lang: string; l: SeriesInviteLabels; many?: boolean }) {
  const router = useRouter();
  const [raw, setRaw] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, start] = useTransition();
  const fill = (text: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);

  const submit = () => {
    if (pending) return;
    start(async () => {
      const res = await inviteToSeriesAction(seriesId, lang, raw).catch((): SeriesInviteResult => ({ ok: false, error: "failed" }));
      if (!res.ok) {
        const out: Message[] = [{ tone: "error", text: l.errors[res.error] ?? l.errors.failed }];
        if (res.invalid?.length) out.push({ tone: "error", text: fill(l.msg.invalid, { list: res.invalid.slice(0, 5).join(", ") }) });
        setMessages(out);
        return;
      }
      const out: Message[] = [];
      if (res.created) out.push({ tone: "ok", text: fill(l.msg.created, { n: res.created }) });
      if (res.already) out.push({ tone: "ok", text: fill(l.msg.already, { n: res.already }) });
      if (res.invalid.length) out.push({ tone: "error", text: fill(l.msg.invalid, { list: res.invalid.slice(0, 5).join(", ") }) });
      if (res.overLimit) out.push({ tone: "error", text: fill(l.msg.overLimit, { n: res.overLimit }) });
      if (res.mailFailed) out.push({ tone: "error", text: fill(l.msg.mailFailed, { n: res.mailFailed }) });
      setMessages(out);
      if (res.created || res.already) { setRaw(""); router.refresh(); }
    });
  };
  const field = "w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink";
  return (
    <div>
      <div className={many ? "space-y-2" : "flex flex-col gap-2 sm:flex-row"}>
        {many
          ? <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={3} maxLength={6000} placeholder={l.placeholderMany} aria-label={l.title} className={field} />
          : <input type="text" inputMode="email" autoComplete="off" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={l.placeholder} aria-label={l.title} className={`${field} min-h-11 flex-1`}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />}
        <button type="button" onClick={submit} disabled={pending} className={`min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brand-hot disabled:opacity-60 ${many ? "w-full sm:w-auto" : ""}`}>{pending ? l.inviting : l.invite}</button>
      </div>
      {many && <p className="mt-1 text-xs text-muted">{l.maxHint}</p>}
      {messages.length > 0 && (
        <ul role="status" className="mt-2 space-y-1 text-sm">
          {messages.map((m, i) => <li key={i} className={m.tone === "error" ? "text-red-800" : "text-muted"}>{m.text}</li>)}
        </ul>
      )}
    </div>
  );
}
