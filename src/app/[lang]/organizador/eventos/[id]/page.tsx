import { BackLink } from "@/components/BackLink";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { CopyLink } from "@/components/CopyLink";
import { EventLinkCreate } from "@/components/EventLinkCreate";
import { EventLinkRevoke } from "@/components/EventLinkRevoke";
import { listEventConnections } from "@/lib/event-connections";
import { EventInvitations } from "@/components/EventInvitations";
import { EventVisibilityControl } from "@/components/EventVisibilityControl";
import { getEventVisibility, listEventInvitations } from "@/lib/data/invitations";
import { EventPoster } from "@/components/EventPoster";
import { MoreMenu } from "@/components/MoreMenu";
import { RegistrationFilter } from "@/components/RegistrationFilter";
import { ButtonDialog } from "@/components/ButtonDialog";
import { MENU_ITEM } from "@/components/menu-styles";
import { Select } from "@/components/Select";
import { PaidStatus } from "@/components/PaidStatus";
import { parseMissing, type MissingField } from "@/lib/event-publish";
import { deleteEvent, setEventStatus, setRegistrationOpen } from "@/lib/event-actions";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { enrollByOrganizer, promoteWaitlistEntry, removeRegistration, removeWaitlistEntry, setRemovalReenroll, setRemovalRefunded } from "@/lib/registration-actions";
import { RemoveRegistrationDialog } from "@/components/RemoveRegistrationDialog";
import { fmtDeadline, isNotOpenYet, isRegistrationOpen } from "@/lib/event-time";
import { Gate } from "@/components/Gate";
import { listEventRegistrations, listEventRemovals, listEventWaitlist } from "@/lib/data/registrations";
import { setRegistrationPayment } from "@/lib/payment-actions";
import { EventPhotos } from "@/components/EventPhotos";
import { getOrganizerEvent } from "@/lib/data/events";
import { getResultsSyncInfo } from "@/lib/data/event-results";
import { EventResultsSection } from "@/components/EventResultsSection";
import { EnrolledSkeleton } from "@/components/EventSkeleton";
import { ACTIVE_DISCIPLINES, DEFAULT_DISCIPLINE, type DisciplineId } from "@/lib/disciplines";
import type { Session } from "@/lib/session";
import type { Dict } from "@/dictionaries/es";
import type { Lang } from "@/lib/format";
import { fmtDate, mxn } from "@/lib/format";
import { formatRounds } from "@/lib/event-rounds";
import { fmtEnrolled } from "@/lib/event-capacity";
import { getDictionary, resolveLang } from "@/lib/i18n";

type ManageProps = { s: Session; id: string; lang: Lang; t: Dict; justCreated: "publicado" | "borrador" | null; justCreatedPrivate: boolean; justEdited: boolean; pagoError: boolean; manual: string | null; sacado: string | null; espera: string | null; missing: MissingField[]; borrarError: string | null; shareUrl: string; stateLabel: Record<string, string>; tab: "inscritos" | "ajustes" | "resultados" };

type Reg = Awaited<ReturnType<typeof listEventRegistrations>>[number];

// Estado del pago de una inscripción y, para el organizador, el control para marcarla pagada (un toque: efectivo o transferencia) o deshacerlo.
function PaymentCell({ r, lang, slug, t }: { r: Reg; lang: Lang; slug: string; t: Dict }) {
  if (r.paymentStatus === "pagado") {
    return (
      <PaidStatus label={t.org.ev.paidAmount}>
        <span className="text-muted">{mxn(r.amountCents / 100, lang)} · {t.pay.method[(r.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}</span>
        {r.paymentMethod !== "stripe" && (
          <PayForm lang={lang} slug={slug} id={r.id} method="pendiente">
            <button className="min-h-9 text-xs font-medium text-muted underline underline-offset-2 hover:text-ink">{t.pay.undo}</button>
          </PayForm>
        )}
      </PaidStatus>
    );
  }
  return (
    <div className="flex items-center">
      <span className="sr-only">{t.org.ev.pending}</span>
      {/* Control dividido: cada mitad registra el pago; se anuncia como «Marcar pagado: Efectivo». */}
      <div className="inline-flex divide-x divide-line overflow-hidden rounded-full border border-line bg-white">
        {(["efectivo", "transferencia"] as const).map((m) => (
          <PayForm key={m} lang={lang} slug={slug} id={r.id} method={m}>
            <button aria-label={`${t.pay.markPaid}: ${t.pay.method[m]}`} title={`${t.pay.markPaid}: ${t.pay.method[m]}`} className="min-h-9 whitespace-nowrap px-3 text-xs font-medium hover:bg-sand focus-visible:bg-sand">{t.pay.method[m]}</button>
          </PayForm>
        ))}
      </div>
    </div>
  );
}

function PayForm({ lang, slug, id, method, children }: { lang: Lang; slug: string; id: string; method: string; children: React.ReactNode }) {
  return (
    <form action={setRegistrationPayment}>
      <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={id} /><input type="hidden" name="method" value={method} />
      {children}
    </form>
  );
}

// Con una sola inscripción no hay nada que buscar.
function RegistrationList({ show, children, ...props }: React.ComponentProps<typeof RegistrationFilter> & { show: boolean }) {
  return show ? <RegistrationFilter {...props}>{children}</RegistrationFilter> : <>{children}</>;
}

async function Manage({ s, id, lang, t, justCreated, justCreatedPrivate, justEdited, pagoError, manual, sacado, espera, missing, borrarError, shareUrl, stateLabel, tab }: ManageProps) {
  // Un organizador solo gestiona sus propios eventos (la base además lo impone).
  const e = await getOrganizerEvent(s.id, id);
  if (!e) notFound();
  const [rows, removals, waitlist, allLinks] = await Promise.all([listEventRegistrations(e.uuid!), listEventRemovals(e.uuid!), listEventWaitlist(e.uuid!), listEventConnections(s.id).catch(() => [])]);
  const links = allLinks.filter((l) => l.eventId === e.uuid);
  const ln = t.org.app.links;
  const linkDay = (iso: string) => fmtDate(iso.slice(0, 10), lang);
  const canText = (scopes: string[]) => [ln.canRead, ...(scopes.includes("results:write") ? [ln.canResults] : []), ...(scopes.includes("payments:write") ? [ln.canPayments] : [])].join(", ");
  const rm = t.org.ev.remove;
  const wl = t.org.ev.waitlist;
  const espMsg = espera ? (wl.msg as Record<string, string>)[espera] ?? wl.msg.failed : null;
  const room = e.capacity > 0 ? Math.max(0, e.capacity - rows.length) : 0; // lugares libres hoy: cuenta inscripciones, no a quienes esperan
  const sacadoMsg = sacado ? (rm.msg as Record<string, string>)[sacado] ?? rm.msg.failed : null;
  const payLabel = (r: Reg) => (r.paymentStatus === "pagado" ? `${t.org.ev.paidAmount} ${mxn(r.amountCents / 100, lang)} · ${t.pay.method[(r.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}` : t.org.ev.pending);
  // KIN-749: en Lazada Sorteada cada inscripción es un rol con sus propios paquetes.
  const packagesText = (n: number) => {
    if (e.drawType !== "lazada_sorteada") return "";
    const shots = e.lazadaShotsPerPackage === null ? null : n * e.lazadaShotsPerPackage;
    return `${n} ${n === 1 ? t.people.packageOne : t.people.packageMany}${shots === null ? "" : ` (${shots} ${shots === 1 ? t.people.shotOne : t.people.shotMany})`}`;
  };
  const removeButton = (r: Reg) => (e.status !== "finalizado" && (
    <RemoveRegistrationDialog action={removeRegistration} lang={lang} slug={e.id} id={r.id} name={r.name} category={r.category} paymentLabel={payLabel(r)} paid={r.paymentStatus === "pagado"}
      l={{ button: rm.button, buttonShort: rm.buttonShort, title: rm.title, person: rm.person, payment: rm.payment, reasonLabel: rm.reasonLabel, reasonPlaceholder: rm.reasonPlaceholder, presets: rm.presets, other: rm.other, presetList: rm.presetList, refundWarning: rm.refundWarning, cancel: rm.cancel, confirm: rm.confirm, minChars: rm.minChars }} />
  ));
  const manyCategories = e.categories.length > 1; // con una sola categoría repetirla en cada fila no dice nada
  const roleText = (r: Reg) => (r.role ? t.roles[r.role as "header" | "heeler"] : "");
  const rowMenu = (r: Reg) => (e.status !== "finalizado" && <MoreMenu label={`${t.org.ev.more}: ${r.name}`}><div className="px-1.5 py-1">{removeButton(r)}</div></MoreMenu>);
  const sync = e.uuid ? await getResultsSyncInfo(e.uuid) : { count: 0, lastSyncAt: null, closedAt: null };
  // KIN-753: visibilidad e invitaciones. Un borrador siempre nace público y no se invita; solo un evento privado tiene lista de invitados.
  const visibility = e.uuid && e.status !== "borrador" ? await getEventVisibility(e.uuid) : "publico";
  const invitations = e.uuid && visibility === "privado" ? await listEventInvitations(e.uuid) : [];
  const enrolledPeople = new Set([...rows.map((r) => r.roperId), ...waitlist.map((w) => w.roperId)]).size;
  const resultDisciplines: DisciplineId[] = ACTIVE_DISCIPLINES.filter((d) => e.disciplines.includes(d.id)).map((d) => d.id);
  if (resultDisciplines.length === 0) resultDisciplines.push(DEFAULT_DISCIPLINE);
  const regOpen = isRegistrationOpen({ opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed });
  const notYet = !e.registrationClosed && isNotOpenYet({ opensAt: e.registrationOpensAt }); // apertura programada: se abre sola, no hay nada que cerrar ni reabrir
  const manualMsg = manual ? (t.org.ev.manual as Record<string, string>)[manual] ?? t.org.ev.manual.failed : null;
  const field = "min-h-11 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink";
  // `image` (los textos que lleva el póster) tiene funciones y solo lo usa el servidor: al componente de cliente no se le puede pasar.
  const posterLabels = Object.fromEntries(Object.entries(t.org.poster).filter(([k]) => k !== "image")) as Omit<typeof t.org.poster, "image">;
  return (
          <>
            <div className="page">
              {e.series ? <BackLink href={`/${lang}/organizador/series/${e.series.slug}`}>{e.series.name}</BackLink> : <BackLink href={`/${lang}/organizador`}>{t.org.ev.back}</BackLink>}
              <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-3xl font-semibold">{e.name}</h1>
                  <p className="text-muted">{e.date ? [fmtDate(e.date, lang), e.time].filter(Boolean).join(" · ") : "–"} · {e.venue}, {e.city}</p>
                  <p className="mt-1 text-sm tabular-nums" data-testid="org-summary">
                    <span className="font-semibold">{fmtEnrolled(e.enrolled, e.capacity)}</span> {t.org.enrolled.toLowerCase()} · <span className="font-semibold">{rows.filter((x) => x.paymentStatus === "pagado").length}</span> {t.org.ev.paid.toLowerCase()} · {stateLabel[e.status]}
                  </p>
                  {e.series && <p className="mt-1 text-sm"><Link href={`/${lang}/organizador/series/${e.series.slug}`} className="font-medium text-brand-hot hover:underline">{t.org.ev.partOfSeries}: {e.series.name} →</Link></p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {e.status === "borrador" && (
                    <form action={setEventStatus}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} />
                      <button className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-hot">{t.org.ev.publish}</button>
                    </form>
                  )}
                  <ButtonDialog testId="share" label={t.org.ev.share} closeLabel={t.org.poster.close} defaultOpen={justCreated !== null}>
                    {justCreated === "publicado" && <div className="mb-4 rounded-xl bg-brand-soft p-4"><h3 className="font-semibold">{t.org.share.publishedTitle}</h3><p className="mt-1 text-sm" data-testid={justCreatedPrivate ? "published-private" : undefined}>{justCreatedPrivate ? t.org.share.publishedPrivateText : t.org.share.publishedText}</p></div>}
                    {justCreated === "borrador" && <div className="mb-4 rounded-xl bg-sand p-4"><h3 className="font-semibold">{t.org.share.draftTitle}</h3><p className="mt-1 text-sm">{t.org.share.draftText}</p></div>}
                    <div className={`divide-y divide-line ${justCreated ? "mt-4" : ""}`} data-testid="event-links">
                      <h3 id="share" className="sr-only">{ln.title}</h3>
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold">{ln.playersTitle}</h4>
                          <p className="mt-0.5 text-sm text-muted">{e.status === "borrador" ? t.org.share.draftLink : ln.playersHint}</p>
                        </div>
                        <CopyLink compact url={shareUrl} copy={t.org.share.copy} copied={t.org.share.copied} whatsappLabel={t.org.share.whatsapp} whatsappText={t.org.share.whatsappText} />
                      </div>
                      <div className="group flex flex-wrap items-center justify-between gap-3 pt-4" data-testid="event-local-link">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold">{ln.localTitle}</h4>
                          <p className="mt-0.5 text-sm text-muted group-has-[[data-testid=event-link-created]]:hidden">{e.status === "borrador" || !e.uuid ? ln.needsPublished : ln.localHint}</p>
                        </div>
                        {e.status !== "borrador" && e.uuid && (
                          <EventLinkCreate eventId={e.uuid} l={{ defaultLabel: ln.defaultLabel, create: ln.create, creating: ln.creating, code: ln.code, copy: ln.copy, copied: ln.copied, codeHint: ln.codeHint, errors: ln.errors }} />
                        )}
                        {links.length > 0 && (
                          <div className="basis-full">
                            <h5 className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted">{ln.active}</h5>
                          <ul className="mt-2 divide-y divide-line">
                            {links.map((link) => (
                              <li key={link.id} className="flex items-start justify-between gap-3 py-3">
                                <div className="min-w-0">
                                  <p className="truncate font-medium">{link.label}</p>
                                  <p className="mt-0.5 text-sm text-muted">
                                    {ln.can}: {canText(link.scopes)}.{" "}
                                    {link.state === "invited"
                                      ? `${ln.invited} ${linkDay(link.inviteExpiresAt)}.`
                                      : `${ln.connected}: ${link.deviceName ?? ln.device}. ${ln.lastUsed}: ${link.lastUsedAt ? linkDay(link.lastUsedAt) : ln.neverUsed}. ${ln.expires} ${linkDay(link.expiresAt ?? link.inviteExpiresAt)}.`}
                                  </p>
                                </div>
                                <EventLinkRevoke id={link.id} l={{ revoke: ln.revoke, revokeConfirm: ln.revokeConfirm, revokeError: ln.revokeError }} />
                              </li>
                            ))}
                          </ul>
                          </div>
                        )}
                      </div>
                    </div>
                    {e.status === "publicado" && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <h4 className="text-sm font-semibold">{t.org.poster.title}</h4>
                        <EventPoster eventSlug={e.id} lang={lang} organizerId={s.id} l={posterLabels} />
                      </div>
                    )}
                  </ButtonDialog>
                  {e.status !== "finalizado" && <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="rounded-full bg-sand px-4 py-2 text-sm font-medium hover:bg-line">{t.org.form.edit}</Link>}
                  <MoreMenu label={t.org.ev.more}>
                    {e.status !== "borrador" && <Link href={`/${lang}/eventos/${e.id}`} className={MENU_ITEM}>{t.org.ev.publicPage}</Link>}
                    {e.status === "publicado" && (
                      <form action={setEventStatus}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} />
                        <button className={`${MENU_ITEM} w-full text-left`}>{t.org.ev.toDraft}</button>
                      </form>
                    )}
                    {e.status === "finalizado" || !e.uuid ? <p className="px-3 py-2 text-xs text-muted">{t.org.del.finishedNote}</p> : (
                      <div className="border-t border-line px-1.5 pt-2">
                        <DeleteConfirmDialog
                          action={deleteEvent} lang={lang} id={e.uuid} fields={{ slug: e.id, id: e.uuid }} needReason={e.enrolled > 0}
                          summary={[[t.org.del.name, e.name], [t.org.del.date, e.date ? fmtDate(e.date, lang) : "–"], [t.org.del.enrolled, String(e.enrolled)]]}
                          l={{ button: t.org.del.eventButton, title: t.org.del.eventTitle, typePrompt: t.org.del.typePrompt(t.org.del.word), word: t.org.del.word, reasonLabel: t.org.del.reasonLabel, reasonPlaceholder: t.org.del.reasonPlaceholder, minChars: t.org.del.minChars, notify: e.enrolled > 0 ? t.org.del.notify(e.enrolled) : null, cancel: t.org.del.cancel, confirm: t.org.del.confirm }}
                        />
                      </div>
                    )}
                  </MoreMenu>
                </div>
              </div>
              {missing.length > 0 && (
                <div role="alert" data-testid="publish-missing" className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
                  <p className="font-medium">{t.org.ev.publishMissing}</p>
                  <ul className="mt-1 list-disc pl-5">{missing.map((m) => <li key={m}>{t.org.ev.missingField[m]}</li>)}</ul>
                  <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="mt-2 inline-block font-medium underline">{t.org.form.edit} →</Link>
                </div>
              )}
              {pagoError && <p role="alert" className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-800">{t.pay.error}</p>}
              {sacadoMsg && <p role="status" className={`mt-6 rounded-2xl p-4 text-sm ${["ok", "reenroll", "refund"].includes(sacado!) ? "bg-brand-soft font-medium" : "bg-red-50 text-red-800"}`}>{sacadoMsg}</p>}
              {justEdited && <p role="status" className="mt-6 rounded-2xl bg-brand-soft p-4 text-sm font-medium">{t.org.form.saved}</p>}
              {borrarError && <p role="alert" className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-800">{(t.org.del.errors as Record<string, string>)[borrarError] ?? t.org.del.errors.failed}</p>}
              <nav className="mt-6 flex gap-6 border-b border-line text-sm" data-testid="org-tabs">
                {([["inscritos", t.org.ev.enrolledTitle], ["ajustes", t.org.ev.settings], ["resultados", t.org.res.title]] as const).map(([key, label]) => (
                  <Link key={key} href={`/${lang}/organizador/eventos/${e.id}${key === "inscritos" ? "" : `?tab=${key}`}`} scroll={false} aria-current={tab === key ? "page" : undefined}
                    className={`-mb-px border-b-2 py-3 font-medium ${tab === key ? "border-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
                ))}
              </nav>
              {tab === "inscritos" && (
                <>
                  {manualMsg && <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${manual === "ok" ? "bg-brand-soft font-medium" : "bg-red-50 text-red-800"}`}>{manualMsg}</p>}
                  {e.status !== "borrador" && (
                    <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-x-3" data-testid="org-registration">
                      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${regOpen ? "bg-brand-soft text-brand-hot" : "bg-sand text-muted"}`}>{t.org.ev.registration}: {regOpen ? t.org.ev.regOpen : notYet ? t.org.ev.regNotYet : t.org.ev.regClosed}</span>
                      {e.status === "publicado" && !notYet && (
                        <form action={setRegistrationOpen}>
                          <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} /><input type="hidden" name="open" value={regOpen ? "false" : "true"} />
                          <button className="rounded-full px-2.5 py-1.5 text-sm font-medium text-muted max-sm:px-1 underline underline-offset-2 hover:text-ink">{regOpen ? t.org.ev.closeNow : t.org.ev.reopen}</button>
                        </form>
                      )}
                      </div>
                      {e.status === "publicado" && (
                        <ButtonDialog testId="enroll" label={`+ ${t.org.ev.manualSubmit}`} title={t.org.ev.manualTitle} closeLabel={t.org.poster.close} buttonClassName="whitespace-nowrap rounded-full bg-sand px-4 py-2 text-sm font-medium hover:bg-line">
                    <form action={enrollByOrganizer} >
                                            <p className="text-sm text-muted">{t.org.ev.manualHint}</p>
                      <input type="hidden" name="lang" value={lang} /><input type="hidden" name="event" value={e.id} />
                      <div className="mt-4 flex flex-col gap-2">
                        <input required type="email" name="email" maxLength={200} aria-label={t.org.ev.manualEmail} placeholder={t.org.ev.manualEmail} className={`${field} w-full`} />
                        <Select required name="category" aria-label={t.org.ev.manualCategory} size="compact">
                          {e.categories.map((c) => <option key={c.id} value={c.id}>{c.name} · {mxn(c.fee, lang)}</option>)}
                        </Select>
                        {e.drawType === "lazada_sorteada" && <label className="text-sm font-medium">{t.org.ev.manualPackages}<input type="number" name="packages" min={1} max={99} step={1} defaultValue={1} className={`${field} mt-1 w-full font-normal tabular-nums`} /></label>}
                        <Select name="role" aria-label={t.org.ev.manualRole} size="compact">
                          <option value="">{t.org.ev.manualRole}: {t.org.ev.manualRoleAuto}</option>
                          <option value="header">{t.roles.header}</option><option value="heeler">{t.roles.heeler}</option><option value="both">{t.org.ev.manualBoth}</option>
                        </Select>
                        <button className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-brand-hot">{t.org.ev.manualSubmit}</button>
                      </div>
                    </form>
                        </ButtonDialog>
                      )}
                    </div>
                  )}
              <RegistrationList show={rows.length > 1} rows={rows.map((r) => ({ id: r.id, search: `${r.name} ${r.email ?? ""}`, paid: r.paymentStatus === "pagado", role: r.role ?? "" }))}
                l={{ ...t.org.ev.filter, paid: t.org.ev.paid, role: t.org.ev.manualRole, header: t.roles.header, heeler: t.roles.heeler }}>
              <div className="mt-3 space-y-3 md:hidden">
                {rows.length === 0 && <p className="rounded-2xl bg-sand p-4 text-muted">{t.org.ev.noneEnrolled}</p>}
                {rows.map((r) => (
                  <div key={r.id} data-row={r.id} className="card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/${lang}/participantes/${r.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{r.name}</Link>
                      {rowMenu(r)}
                    </div>
                    <p className="mt-0.5 break-words text-sm text-muted">{[manyCategories ? r.category : "", roleText(r), packagesText(r.packages), r.email].filter(Boolean).join(" · ")}</p>
                    <div className="mt-3"><PaymentCell r={r} lang={lang} slug={e.id} t={t} /></div>
                  </div>
                ))}
              </div>
              <div className="card mt-3 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sand label"><tr><th className="p-3">{t.org.ev.participant}</th><th className="pr-3">{manyCategories ? t.org.ev.category : t.org.ev.manualRole}</th>{e.drawType === "lazada_sorteada" && <th className="pr-3">{t.org.ev.manualPackages}</th>}<th className="pr-3">{t.org.ev.payment}</th><th><span className="sr-only">{rm.button}</span></th></tr></thead>
                  <tbody>
                    {rows.map((r) => {
                      return (
                        <tr key={r.id} data-row={r.id} className="border-t border-line">
                          <td className="w-full max-w-0 p-3">
                            <Link href={`/${lang}/participantes/${r.roperId}`} title={r.name} className="-my-1.5 block truncate py-1.5 font-medium hover:text-brand-hot">{r.name}</Link>
                            {r.email && <p title={r.email} className="truncate text-xs text-muted">{r.email}</p>}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-4">{manyCategories ? <>{r.category}{r.role && <p className="text-xs text-muted">{roleText(r)}</p>}</> : roleText(r) || "–"}</td>
                          {e.drawType === "lazada_sorteada" && (
                            <td className="whitespace-nowrap py-2 pr-4 tabular-nums" data-testid="row-packages">
                              <span className="font-semibold">{r.packages}</span>
                              {e.lazadaShotsPerPackage !== null && <span className="text-xs text-muted"> · {r.packages * e.lazadaShotsPerPackage} {r.packages * e.lazadaShotsPerPackage === 1 ? t.people.shotOne : t.people.shotMany}</span>}
                            </td>
                          )}
                          <td className="whitespace-nowrap py-2 pr-3"><PaymentCell r={r} lang={lang} slug={e.id} t={t} /></td>
                          <td className="py-2 pr-3 text-right">{rowMenu(r)}</td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && <tr><td colSpan={e.drawType === "lazada_sorteada" ? 5 : 4} className="p-4 text-muted">{t.org.ev.noneEnrolled}</td></tr>}
                  </tbody>
                </table>
              </div>
              </RegistrationList>
              {(waitlist.length > 0 || espMsg) && (
                <section aria-labelledby="waitlist" className="mt-10" data-testid="org-waitlist">
                  <h2 id="waitlist" className="text-xl font-semibold">{wl.title} <span className="font-normal text-muted tabular-nums">({waitlist.length})</span></h2>
                  <p className="mt-1 text-sm text-muted">{wl.hint}</p>
                  {waitlist.length > 0 && <p className="mt-2 text-sm font-medium" data-testid="waitlist-room">{room > 0 ? wl.room(room) : wl.full}</p>}
                  {espMsg && <p role="status" className={`mt-3 rounded-xl p-3 text-sm ${["ok", "removed"].includes(espera!) ? "bg-brand-soft font-medium" : "bg-red-50 text-red-800"}`}>{espMsg}</p>}
                  <div className="card mt-3 divide-y divide-line">
                    {waitlist.map((w) => (
                      <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-[14rem] flex-1">
                          <p><span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-xs font-medium tabular-nums" title={wl.place}>#{w.place}</span><Link href={`/${lang}/participantes/${w.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{w.name}</Link></p>
                          <p className="mt-0.5 text-sm text-muted">{w.category}{w.role ? ` · ${t.roles[w.role as "header" | "heeler"]}` : ""}{e.drawType === "lazada_sorteada" ? ` · ${w.packages} ${t.enroll.packages.toLowerCase()}` : ""}{w.email ? ` · ${w.email}` : ""} · {wl.joined} {fmtDate(w.joinedAt.slice(0, 10), lang)}</p>
                        </div>
                        {e.status === "publicado" && (
                          <div className="flex items-center gap-2">
                            <form action={promoteWaitlistEntry}>
                              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={w.id} />
                              <button disabled={room === 0} title={room === 0 ? wl.full : undefined} className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-white hover:bg-brand-hot disabled:cursor-not-allowed disabled:opacity-40">{wl.promote}</button>
                            </form>
                            <form action={removeWaitlistEntry}>
                              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={w.id} />
                              <button className="rounded-full border border-line px-3 py-2 text-xs font-medium hover:border-ink">{wl.remove}</button>
                            </form>
                          </div>
                        )}
                      </div>
                    ))}
                    {waitlist.length === 0 && <p className="p-4 text-muted">{wl.empty}</p>}
                  </div>
                </section>
              )}
              {removals.length > 0 && (
              <section aria-labelledby="removed" className="mt-10">
                <h2 id="removed" className="text-xl font-semibold">{rm.removedTitle}</h2>
                <div className="mt-3 space-y-3">
                  {removals.map((x) => (
                    <div key={x.id} className="card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <Link href={`/${lang}/participantes/${x.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{x.name}</Link>
                          <p className="text-sm text-muted">{x.category} · {rm.on} {fmtDate(x.removedAt.slice(0, 10), lang)}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${x.paymentStatus === "pagado" ? (x.refundPending ? "bg-amber-100 text-amber-900" : "bg-brand-soft text-brand-hot") : "bg-sand text-muted"}`}>
                          {x.paymentStatus === "pagado" ? (x.refundPending ? rm.refundPending : rm.refundDone) : rm.notPaid}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm">{x.reason}</p>
                      {x.paymentStatus === "pagado" && <p className="mt-1 text-xs text-muted">{rm.by} {mxn(x.amountCents / 100, lang)} · {t.pay.method[(x.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {x.paymentStatus === "pagado" && (
                          <form action={setRemovalRefunded}>
                            <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="done" value={x.refundPending ? "true" : "false"} />
                            <button className="min-h-9 rounded-full bg-ink px-3 text-xs font-medium text-white hover:bg-brand-hot">{x.refundPending ? rm.markRefunded : rm.undoRefund}</button>
                          </form>
                        )}
                        <form action={setRemovalReenroll}>
                          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="allow" value={x.canReenroll ? "false" : "true"} />
                          <button className="min-h-9 rounded-full border border-line px-3 text-xs font-medium text-muted hover:border-ink hover:text-ink">{x.canReenroll ? rm.block : rm.allow}</button>
                        </form>
                        <span className="text-xs text-muted">{x.canReenroll ? rm.allowed : rm.blocked}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              )}
                </>
              )}
              {tab === "ajustes" && (
                <>
                  <div className="card mt-6 p-6 text-sm">
                    <p className="text-muted" data-testid="org-draw-type">
                      {t.event.drawType}: {e.drawType === "lazada_sorteada" ? t.event.lazadaSorteada : t.event.roundRobin}
                      {e.rounds !== null && ` · ${formatRounds(e.rounds, e.shortGo, t.event.roundsWord, t.org.form.shortGoWord)}`}
                      {e.drawType === "lazada_sorteada" && e.lazadaShotsPerPackage !== null && ` · ${e.lazadaShotsPerPackage} ${t.event.shotsPerPackage.toLowerCase()}`}
                    </p>
                    {e.registrationOpensAt && <p className="mt-1 text-muted">{t.org.ev.opensAt} {fmtDeadline(e.registrationOpensAt, e.timezone, lang)}</p>}
                    <p className="mt-1 text-muted">{e.registrationClosesAt ? `${t.org.ev.closesAt} ${fmtDeadline(e.registrationClosesAt, e.timezone, lang)}` : t.org.ev.noDeadline}</p>
                    {!regOpen && e.status === "publicado" && e.registrationClosesAt && <p className="mt-2 text-xs text-muted">{t.org.ev.reopenHint}</p>}
                  </div>
              {e.status !== "borrador" && e.uuid && (
                <section aria-labelledby="visibility" className="card mt-4 p-6" data-testid="org-visibility">
                  <EventVisibilityControl eventId={e.uuid} visibility={visibility} enrolled={enrolledPeople} canChange={e.status !== "finalizado"} l={t.org.invites.visibility} />
                  {visibility === "privado" && (
                    <EventInvitations eventId={e.uuid} lang={lang} l={t.org.invites} rows={invitations.map((i) => ({ ...i, sentLabel: fmtDate(i.lastSentAt.slice(0, 10), lang) }))} />
                  )}
                </section>
              )}
              <div className="card mt-4 p-6">
                <EventPhotos eventSlug={e.id} photos={e.photos} coverUrl={e.cover ?? null}
                  l={{ title: t.uploader.eventPhotos, add: t.uploader.add, hint: t.uploader.hint, cover: t.uploader.cover, makeCover: t.uploader.makeCover, remove: t.uploader.remove, confirmRemove: t.uploader.confirmRemove, uploading: t.uploader.uploading, empty: t.uploader.empty, tooBig: t.uploader.tooBig, invalid: t.uploader.invalid, limit: t.uploader.limit, failed: t.uploader.failed }} />
              </div>
                </>
              )}
              {tab === "resultados" && (
              <section aria-labelledby="results" className="mt-6">
                <h2 id="results" className="text-xl font-semibold">{t.org.res.title}</h2>
                <div className="card mt-3 p-4 text-sm">
                  <p className="text-muted">{t.org.res.fromApp}</p>
                  <p className="mt-2">{t.org.res.lastSync}: <span className="font-medium">{sync.lastSyncAt ? fmtDeadline(sync.lastSyncAt, e.timezone, lang) : t.org.res.never}</span>{sync.count > 0 && <span className="text-muted"> · {t.org.res.count(sync.count)}</span>}</p>
                  {sync.count > 0 && <p className="mt-1">{sync.closedAt ? `${t.org.res.closed} ${fmtDeadline(sync.closedAt, e.timezone, lang)}` : t.org.res.open}</p>}
                  <p className="mt-1 text-xs text-muted">{t.org.res.rating}</p>
                </div>
                {e.uuid && e.status !== "borrador" && sync.count > 0 ? (
                  <Suspense fallback={<EnrolledSkeleton />}>
                    <EventResultsSection slug={e.id} uuid={e.uuid} disciplines={resultDisciplines} lang={lang} t={t} />
                  </Suspense>
                ) : <p className="mt-3 text-muted">{e.status === "borrador" ? t.org.res.notPublic : t.org.res.empty}</p>}
              </section>
              )}
            </div>
          </>
  );
}

async function Resolver({ props }: { props: PageProps<"/[lang]/organizador/eventos/[id]"> }) {
  const lang = await resolveLang(props.params);
  const { id } = await props.params;
  const sp = await props.searchParams;
  const justEdited = sp.editado === "1";
  const pagoError = sp.pagoError === "1";
  const manual = typeof sp.manual === "string" ? sp.manual : null;
  const sacado = typeof sp.sacado === "string" ? sp.sacado : null;
  const espera = typeof sp.espera === "string" ? sp.espera : null;
  const missing = parseMissing(sp.faltan);
  const borrarError = typeof sp.borrarError === "string" ? sp.borrarError : null;
  const justCreated = sp.nuevo === "publicado" ? "publicado" : sp.nuevo === "borrador" ? "borrador" : null;
  const justCreatedPrivate = justCreated === "publicado" && sp.privado === "1"; // KIN-769: se acaba de publicar como privado
  // Enlace sin idioma: cada persona que lo abra llega a su idioma (el proxy elige es/en por su navegador).
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const shareUrl = `${proto}://${host}/eventos/${id}`;
  const tab = sp.tab === "ajustes" || sp.tab === "resultados" ? sp.tab : "inscritos";
  const t = getDictionary(lang);
  const stateLabel: Record<string, string> = { publicado: t.status.published, borrador: t.status.draft, finalizado: t.status.finished };
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/eventos/${id}`}>
      {(s) => <Manage s={s} id={id} lang={lang} t={t} justCreated={justCreated} justCreatedPrivate={justCreatedPrivate} justEdited={justEdited} pagoError={pagoError} manual={manual} sacado={sacado} espera={espera} missing={missing} borrarError={borrarError} shareUrl={shareUrl} stateLabel={stateLabel} tab={tab} />}
    </Gate>
  );
}

export default function GestionarEvento(props: PageProps<"/[lang]/organizador/eventos/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Resolver props={props} /></Suspense>;
}
