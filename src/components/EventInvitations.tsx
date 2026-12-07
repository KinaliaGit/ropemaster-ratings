"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pager, type PagerLabels } from "@/components/Pager";
import { Select } from "@/components/Select";
import { normalize } from "@/lib/registration-filter";
import { TABLE_PAGE_SIZE, paginate } from "@/lib/pagination";
import { inviteToEventAction, removeInvitationAction, resendInvitationAction, suggestInviteEmailsAction } from "@/lib/invitation-actions";
import type { InvitationRow } from "@/lib/data/invitations";
import { activeToken, applySuggestion, SUGGEST_MIN_CHARS, visibleSuggestions, type InviteState, type Suggestion } from "@/lib/invitations";
import type { Dict } from "@/dictionaries/es";

export type InvitationsLabels = Dict["org"]["invites"];
export type InvitationItem = InvitationRow & { sentLabel: string };
type Message = { tone: "ok" | "error"; text: string };

const BADGE: Record<InviteState, string> = {
  inscrita: "bg-emerald-50 text-emerald-800",
  en_espera: "bg-sand text-ink",
  sin_responder: "bg-brand-soft text-brand-hot",
  rechazo: "bg-sand text-muted",
};

// Tarjeta de invitaciones del organizador (KIN-753): pega correos, mira el estado de cada invitación, reenvía o quita. Estar invitado ya da acceso, sin aceptar nada. La base valida
// todo (que el evento sea suyo y privado, los topes, el reenvío cada 24 h); aquí solo se muestra lo que contesta.
export function EventInvitations({ eventId, lang, rows, l, pager }: { eventId: string; lang: string; rows: InvitationItem[]; l: InvitationsLabels; pager: PagerLabels }) {
  const [page, setPage] = useState(1);
  // Búsqueda por correo y filtro por estado: un evento puede tener cientos de invitados.
  const [find, setFind] = useState("");
  const [state, setState] = useState<InviteState | "">("");
  const matching = rows.filter((r) => (!state || r.state === state) && normalize(r.email).includes(normalize(find.trim())));
  const at = paginate(matching.length, page);
  const router = useRouter();
  const removeDialog = useRef<HTMLDialogElement>(null);
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [target, setTarget] = useState<InvitationItem | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // Sugerencias de correo (KIN-845): al escribir 3 letras de un nombre o correo, la base ofrece personas de MIS eventos y mis invitaciones anteriores. Siempre se puede escribir otro correo.
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const ticket = useRef(0);
  const [options, setOptions] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  useEffect(() => () => { ticket.current++; }, []);

  const count = (s: InviteState) => rows.filter((r) => r.state === s).length;
  const err = (code: string) => l.errors[code as keyof typeof l.errors] ?? l.errors.failed;
  const isEnrolled = (r: InvitationItem) => r.state === "inscrita" || r.state === "en_espera";

  function closeSuggestions() { ticket.current++; setOptions([]); setActive(-1); }

  function onType(value: string, caret: number) {
    setRaw(value);
    const mine = ++ticket.current;
    setSuggestNote(null);
    const { token } = activeToken(value, caret);
    if (token.length < SUGGEST_MIN_CHARS) { setOptions([]); setActive(-1); return; }
    window.setTimeout(async () => {
      if (mine !== ticket.current) return;
      const res = await suggestInviteEmailsAction(eventId, token).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
      if (mine !== ticket.current) return;
      if (!res.ok) { setOptions([]); setActive(-1); setSuggestNote(res.error === "rate_limited" ? l.form.suggest.rateLimited : l.form.suggest.failed); return; }
      setOptions(visibleSuggestions(res.items, rows.map((r) => r.email), value));
      setActive(-1);
    }, 250);
  }

  function pick(s: Suggestion) {
    const t = activeToken(raw, areaRef.current?.selectionStart ?? raw.length);
    const next = applySuggestion(raw, t.start, t.end, s.email);
    setRaw(next.text);
    closeSuggestions();
    requestAnimationFrame(() => { areaRef.current?.focus(); areaRef.current?.setSelectionRange(next.caret, next.caret); });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (options.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % options.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? options.length - 1 : a - 1)); }
    else if ((e.key === "Enter" || e.key === "Tab") && active >= 0) { e.preventDefault(); pick(options[active]); }
    else if (e.key === "Escape") { e.preventDefault(); closeSuggestions(); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    closeSuggestions();
    setBusy(true); setMessages([]);
    const res = await inviteToEventAction(eventId, lang, raw).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
    setBusy(false);
    if (!res.ok) { setMessages([{ tone: "error", text: err(res.error) }]); return; }
    const out: Message[] = [];
    if (res.created > 0) out.push({ tone: "ok", text: l.results.created.replace("{n}", String(res.created)) });
    if (res.already > 0) out.push({ tone: "ok", text: l.results.already.replace("{n}", String(res.already)) });
    if (res.invalid.length > 0) out.push({ tone: "error", text: l.results.invalid.replace("{list}", res.invalid.join(", ")) });
    if (res.overLimit > 0) out.push({ tone: "error", text: l.results.overLimit.replace("{n}", String(res.overLimit)) });
    if (res.mailFailed > 0) out.push({ tone: "error", text: l.results.mailFailed.replace("{n}", String(res.mailFailed)) });
    setMessages(out);
    setRaw("");
    router.refresh();
  }

  async function resend(r: InvitationItem) {
    setRowBusy(r.email); setMessages([]);
    const res = await resendInvitationAction(eventId, lang, r.email).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
    setRowBusy(null);
    if (!res.ok) { setMessages([{ tone: "error", text: err(res.error) }]); return; }
    setMessages([{ tone: res.mailSent ? "ok" : "error", text: res.mailSent ? l.resent : l.resentNoMail }]);
    router.refresh();
  }

  function askRemove(r: InvitationItem) { setTarget(r); setRemoveError(null); removeDialog.current?.showModal(); }

  async function confirmRemove() {
    if (!target) return;
    setRowBusy(target.email); setRemoveError(null);
    const res = await removeInvitationAction(eventId, lang, target.email, isEnrolled(target)).catch((): { ok: false; error: "failed" } => ({ ok: false, error: "failed" }));
    setRowBusy(null);
    if (!res.ok) { setRemoveError(err(res.error)); return; }
    removeDialog.current?.close();
    setMessages([{ tone: "ok", text: res.withdrew > 0 ? l.removedWithdrew : l.removed }]);
    setTarget(null);
    router.refresh();
  }

  return (
    <div className="mt-6 border-t border-line pt-6" data-testid="invitations">
      <h3 className="text-base font-semibold">{l.title}</h3>
      <p className="mt-1 text-sm text-muted">{l.intro}</p>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="invitation-counters">
        <div className="rounded-xl bg-sand p-3"><p className="text-xl font-semibold tabular-nums">{rows.length}</p><p className="text-xs text-muted">{l.counters.invited}</p></div>
        <div className="rounded-xl bg-sand p-3"><p className="text-xl font-semibold tabular-nums">{count("inscrita")}</p><p className="text-xs text-muted">{l.counters.enrolled}</p></div>
        <div className="rounded-xl bg-sand p-3"><p className="text-xl font-semibold tabular-nums">{count("sin_responder")}</p><p className="text-xs text-muted">{l.counters.pending}</p></div>
        <div className="rounded-xl bg-sand p-3"><p className="text-xl font-semibold tabular-nums">{count("rechazo")}</p><p className="text-xs text-muted">{l.counters.declined}</p></div>
      </div>

      <form onSubmit={submit} className="mt-5" data-testid="invite-form">
        <label htmlFor="invite-emails" className="text-sm font-medium">{l.form.label}</label>
        <div className="relative">
          <textarea id="invite-emails" ref={areaRef} value={raw} onChange={(e) => onType(e.target.value, e.target.selectionStart)} onKeyDown={onKeyDown} onBlur={closeSuggestions} rows={2} placeholder={l.form.placeholder} maxLength={10000}
            role="combobox" aria-autocomplete="list" aria-expanded={options.length > 0} aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} autoComplete="off" spellCheck={false}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink" />
          {options.length > 0 && (
            <ul id={listId} role="listbox" aria-label={l.form.suggest.label} data-testid="invite-suggestions"
              className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-auto rounded-xl border border-line bg-white py-1 shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)]">
              {options.map((o, i) => (
                <li key={o.email} id={`${listId}-${i}`} role="option" aria-selected={i === active} data-testid={`invite-suggestion-${o.email}`}
                  onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setActive(i)}
                  className={`cursor-pointer px-3 py-2 ${i === active ? "bg-brand-soft" : ""}`}>
                  <span className="block break-all text-sm font-medium">{o.email}</span>
                  <span className="block text-xs text-muted">{[o.name, o.source === "inscrito" ? l.form.suggest.enrolled : l.form.suggest.invited].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {suggestNote && <p role="status" className="mt-1 text-xs text-muted" data-testid="invite-suggest-note">{suggestNote}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs text-muted">{l.form.hint} {l.form.suggest.hint}</p>
          <button disabled={busy || raw.trim() === ""} data-testid="invite-submit" className="min-h-10 rounded-full bg-ink px-5 text-sm font-medium text-white transition hover:bg-brand-hot disabled:opacity-60">{busy ? l.form.sending : l.form.submit}</button>
        </div>
      </form>

      {messages.length > 0 && (
        <ul role="status" className="mt-3 space-y-1" data-testid="invite-messages">
          {messages.map((m, i) => <li key={i} className={`rounded-xl p-3 text-sm ${m.tone === "ok" ? "bg-brand-soft font-medium" : "bg-red-50 text-red-800"}`}>{m.text}</li>)}
        </ul>
      )}

      {(rows.length > TABLE_PAGE_SIZE || find || state) && (
        <div className="mt-5 flex flex-wrap items-center gap-2" role="search">
          <input type="search" value={find} onChange={(e) => { setFind(e.target.value); setPage(1); }} aria-label={l.table.search} placeholder={l.table.search} autoComplete="off" maxLength={80}
            className="min-h-11 w-full min-w-0 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-ink sm:w-auto sm:flex-1" />
          <Select aria-label={l.table.state} size="compact" wrapperClassName="min-w-0" value={state} onChange={(e) => { setState(e.target.value as InviteState | ""); setPage(1); }}>
            <option value="">{l.table.allStates}</option>
            {(Object.keys(BADGE) as InviteState[]).map((s) => <option key={s} value={s}>{l.state[s]}</option>)}
          </Select>
        </div>
      )}
      {rows.length > 0 && matching.length === 0 && <p role="status" className="mt-3 rounded-2xl bg-sand p-4 text-sm text-muted">{l.table.noMatch}</p>}

      <div className="mt-5 overflow-x-auto" hidden={rows.length > 0 && matching.length === 0}>
        {rows.length === 0 ? <p className="rounded-2xl bg-sand p-4 text-sm text-muted" data-testid="invite-empty">{l.table.empty}</p> : (
          <table className="w-full text-left text-sm" data-testid="invite-table">
            <thead><tr className="text-xs uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">{l.table.email}</th><th className="py-2 pr-3 font-semibold">{l.table.state}</th><th className="py-2 pr-3 font-semibold">{l.table.sent}</th><th className="py-2 text-right font-semibold">{l.table.actions}</th></tr></thead>
            <tbody>
              {matching.slice(at.start, at.end).map((r) => (
                <tr key={r.email} data-testid={`invite-row-${r.email}`} className="border-t border-line">
                  <td className="py-3 pr-3 break-all font-medium">{r.email}</td>
                  <td className="py-3 pr-3">
                    <span data-testid={`invite-state-${r.email}`} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[r.state]}`}>{l.state[r.state]}</span>
                    {r.mailStatus === "fallido" && <span data-testid={`invite-mail-${r.email}`} className="ml-2 text-xs font-medium text-red-700">{l.mail.fallido}</span>}
                    {r.mailStatus === "pendiente" && <span data-testid={`invite-mail-${r.email}`} className="ml-2 text-xs text-muted">{l.mail.pendiente}</span>}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-muted">{r.sentLabel}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {(r.state === "sin_responder" || r.state === "rechazo") && (
                      <button type="button" onClick={() => resend(r)} disabled={!r.canResend || rowBusy === r.email} title={r.canResend ? undefined : l.table.resendWait} data-testid={`invite-resend-${r.email}`}
                        className="mr-2 min-h-9 rounded-full border border-line px-3 text-xs font-medium hover:border-ink disabled:cursor-not-allowed disabled:opacity-50">{l.table.resend}</button>
                    )}
                    <button type="button" onClick={() => askRemove(r)} disabled={rowBusy === r.email} data-testid={`invite-remove-${r.email}`}
                      className="min-h-9 rounded-full border border-line px-3 text-xs font-medium text-red-700 hover:border-red-700 disabled:opacity-50">{l.table.remove}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager at={at} l={pager} onPage={setPage} />

      <dialog ref={removeDialog} aria-labelledby="invite-remove-title" data-testid="invite-remove-dialog"
        onClick={(e) => { if (e.target === removeDialog.current && !rowBusy) removeDialog.current?.close(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-6 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)] backdrop:bg-black/40">
        <h3 id="invite-remove-title" className="text-lg font-semibold break-all">{l.removeDialog.title.replace("{email}", target?.email ?? "")}</h3>
        <p className="mt-2 text-sm text-muted">{target && isEnrolled(target) ? l.removeDialog.bodyEnrolled : l.removeDialog.body}</p>
        {removeError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{removeError}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" disabled={!!rowBusy} onClick={() => removeDialog.current?.close()} className="flex-1 rounded-full bg-sand py-3 text-sm font-medium transition hover:bg-line disabled:opacity-60">{l.removeDialog.cancel}</button>
          <button type="button" disabled={!!rowBusy} onClick={confirmRemove} data-testid="invite-remove-confirm" className="flex-1 rounded-full bg-red-700 py-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60">
            {rowBusy ? l.removeDialog.working : target && isEnrolled(target) ? l.removeDialog.confirmEnrolled : l.removeDialog.confirm}
          </button>
        </div>
      </dialog>
    </div>
  );
}
