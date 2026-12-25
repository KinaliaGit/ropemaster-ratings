import { BackLink } from "@/components/BackLink";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { notFound, unstable_rethrow } from "next/navigation";
import { headers } from "next/headers";
import { CopyLink } from "@/components/CopyLink";
import { EventLinkCard, type EventLinkCardLink } from "@/components/EventLinkCard";
import { listEventConnections } from "@/lib/event-connections";
import { EventInvitations } from "@/components/EventInvitations";
import { EventVisibilityControl } from "@/components/EventVisibilityControl";
import { getEventVisibility, listEventInvitations } from "@/lib/data/invitations";
import { EventPoster } from "@/components/EventPoster";
import { MoreMenu } from "@/components/MoreMenu";
import { RegistrationFilter } from "@/components/RegistrationFilter";
import { ButtonDialog } from "@/components/ButtonDialog";
import { MENU_ITEM } from "@/components/menu-styles";
import { PaidStatus } from "@/components/PaidStatus";
import { missingForPublish, parseMissing, type MissingField } from "@/lib/event-publish";
import { deleteEvent, setEventStatus, setRegistrationOpen } from "@/lib/event-actions";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { promoteWaitlistEntry, removeRegistration, removeWaitlistEntry, setRemovalReenroll, setRemovalRefunded } from "@/lib/registration-actions";
import { RemoveRegistrationDialog } from "@/components/RemoveRegistrationDialog";
import { fmtDeadline, isNotOpenYet, isRegistrationOpen } from "@/lib/event-time";
import { Gate } from "@/components/Gate";
import { TABLE_PAGE_SIZE } from "@/lib/pagination";
import { listEventRegistrations, listEventRemovals, listEventWaitlist } from "@/lib/data/registrations";
import { depositCents, groupRegistrations, paidCentsOf, paymentParts, type RegistrationGroup } from "@/lib/registration-group";
import { setPersonPayment, setRegistrationPayment } from "@/lib/payment-actions";
import { getOrganizerEvent } from "@/lib/data/events";
import { getResultsSyncInfo } from "@/lib/data/event-results";
import { EventResultsSection } from "@/components/EventResultsSection";
import { LiveBoard } from "@/components/LiveBoard";
import { finalBoardOf, showsLiveTab } from "@/lib/live-board";
import { LiveView } from "@/components/LiveView";
import { statusByDate } from "@/lib/event-time";
import { toLiveSnapshot, type LiveRow } from "@/lib/app-live";
import { readLiveRow } from "@/lib/data/live";
import { EnrolledSkeleton } from "@/components/EventSkeleton";
import { ACTIVE_DISCIPLINES, DEFAULT_DISCIPLINE, type DisciplineId } from "@/lib/disciplines";
import type { Session } from "@/lib/session";
import type { Dict } from "@/dictionaries/es";
import type { Lang } from "@/lib/format";
import { fmtDate, mxn } from "@/lib/format";
import { formatRounds } from "@/lib/event-rounds";
import { fmtEnrolled, hasCapacityLimit, roomBlock } from "@/lib/event-capacity";
import { getDictionary, resolveLang } from "@/lib/i18n";
import { halvesLabel } from "@/lib/package-choices";

type ManageProps = { s: Session; id: string; lang: Lang; t: Dict; justCreated: "publicado" | "borrador" | null; justCreatedPrivate: boolean; justEdited: boolean; pagoError: boolean; sacado: string | null; espera: string | null; missing: MissingField[]; borrarError: string | null; shareUrl: string; stateLabel: Record<string, string>; tab: "inscritos" | "en-vivo" | "resultados"; vista: "equipos" | "individual" };

type Reg = Awaited<ReturnType<typeof listEventRegistrations>>[number];

// Estado del pago de una inscripción y, para el organizador, el control para marcarla pagada (un toque: efectivo o transferencia) o deshacerlo.
function PaymentCell({ r, lang, slug, t }: { r: Reg; lang: Lang; slug: string; t: Dict }) {
  if (r.paymentStatus === "pagado") {
    return (
      <PaidStatus label={t.org.ev.paidAmount}>
        <span className="text-muted">{mxn(r.amountCents / 100, lang)} · {t.pay.method[(r.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}</span>
        {r.paymentMethod !== "stripe" && (
          <PayForm lang={lang} slug={slug} ids={[r.id]} method="pendiente">
            <button className="min-h-9 text-xs font-medium text-muted hover:text-ink">{t.pay.undo}</button>
          </PayForm>
        )}
      </PaidStatus>
    );
  }
  const deposit = depositCents(r);
  const buttons = <PayButtons lang={lang} slug={slug} ids={[r.id]} t={t} />;
  if (deposit === 0) return buttons;
  return (
    <div>
      <p className="mb-1 text-xs font-medium tabular-nums" data-testid="row-deposit">{depositText(r, lang, t)}</p>
      {buttons}
    </div>
  );
}

// KIN-943: una inscripción pendiente con abono (lo sube la app) dice cuánto lleva y cuánto falta.
function depositText(r: Reg, lang: Lang, t: Dict) {
  return t.org.ev.deposit(mxn(depositCents(r) / 100, lang), mxn((r.amountCents - paidCentsOf(r)) / 100, lang));
}

// KIN-888: quien tiene dos inscripciones se cobra con UN solo par de botones (todo lo pendiente). Lo ya pagado se ve junto, con un «Deshacer» por cada cobro.
function PersonPaymentCell({ g, lang, slug, t, detail }: { g: RegistrationGroup<Reg>; lang: Lang; slug: string; t: Dict; detail: (r: Reg) => string }) {
  const { pending, parts } = paymentParts(g.regs);
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="person-pay">
      {parts.length > 0 && (
        <PaidStatus label={pending.length === 0 ? t.org.ev.paidAmount : t.org.ev.paidPart}>
          <ul className="space-y-2">
            {parts.map((part) => (
              <li key={part.regs[0].id}>
                <span className="text-muted">{[part.regs.map(detail).filter(Boolean).join(" + "), mxn(part.cents / 100, lang), t.pay.method[(part.method ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]].filter(Boolean).join(" · ")}</span>
                {part.method !== "stripe" && (
                  <PayForm lang={lang} slug={slug} ids={part.regs.map((r) => r.id)} method="pendiente" person>
                    <button className="min-h-9 text-xs font-medium text-muted hover:text-ink">{t.pay.undo}</button>
                  </PayForm>
                )}
              </li>
            ))}
          </ul>
        </PaidStatus>
      )}
      {pending.length > 0 && <PayButtons lang={lang} slug={slug} ids={pending.map((r) => r.id)} t={t} person />}
    </div>
  );
}

// Control dividido: cada mitad registra el pago; se anuncia como «Marcar pagado: Efectivo».
function PayButtons({ lang, slug, ids, t, person }: { lang: Lang; slug: string; ids: string[]; t: Dict; person?: boolean }) {
  return (
    <div className="flex items-center">
      <span className="sr-only">{t.org.ev.pending}</span>
      <div className="inline-flex divide-x divide-line overflow-hidden rounded-full border border-line bg-white">
        {(["efectivo", "transferencia"] as const).map((m) => (
          <PayForm key={m} lang={lang} slug={slug} ids={ids} method={m} person={person}>
            <button aria-label={`${t.pay.markPaid}: ${t.pay.method[m]}`} title={`${t.pay.markPaid}: ${t.pay.method[m]}`} className="min-h-9 whitespace-nowrap px-3 text-xs font-medium hover:bg-sand focus-visible:bg-sand">{t.pay.method[m]}</button>
          </PayForm>
        ))}
      </div>
    </div>
  );
}

// `person`: manda varias inscripciones de la misma persona en una sola operación.
function PayForm({ lang, slug, ids, method, person, children }: { lang: Lang; slug: string; ids: string[]; method: string; person?: boolean; children: React.ReactNode }) {
  return (
    <form action={person ? setPersonPayment : setRegistrationPayment}>
      <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={slug} />{ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}<input type="hidden" name="method" value={method} />
      {children}
    </form>
  );
}

// Con una sola inscripción no hay nada que buscar.
function RegistrationList({ show, children, ...props }: React.ComponentProps<typeof RegistrationFilter> & { show: boolean }) {
  return show ? <RegistrationFilter {...props}>{children}</RegistrationFilter> : <>{children}</>;
}

async function Manage({ s, id, lang, t, justCreated, justCreatedPrivate, justEdited, pagoError, sacado, espera, missing, borrarError, shareUrl, stateLabel, tab, vista }: ManageProps) {
  // Un organizador solo gestiona sus propios eventos (la base además lo impone).
  const e = await getOrganizerEvent(s.id, id);
  if (!e) notFound();
  const [rows, removals, waitlist, allLinks] = await Promise.all([listEventRegistrations(e.uuid!), listEventRemovals(e.uuid!), listEventWaitlist(e.uuid!), listEventConnections(s.id).catch(() => [])]);
  const links = allLinks.filter((l) => l.eventId === e.uuid);
  const ln = t.org.app.links;
  const linkDay = (iso: string) => fmtDate(iso.slice(0, 10), lang);
  // KIN-866: el panel maneja UN enlace por evento, el que escribe resultados (el más reciente); su estado ya viaja con el texto listo.
  const writer = links.find((l) => l.scopes.includes("results:write"));
  const writerLinkDevice = writer?.deviceName ?? ln.device;
  const writerLink: EventLinkCardLink | null = writer ? {
    id: writer.id, state: writer.state,
    summary: writer.state === "invited"
      ? `${ln.invited} ${linkDay(writer.inviteExpiresAt)}.`
      : `${ln.connected}: ${writerLinkDevice}. ${ln.lastUsed}: ${writer.lastUsedAt ? linkDay(writer.lastUsedAt) : ln.neverUsed}. ${ln.expires} ${linkDay(writer.expiresAt ?? writer.inviteExpiresAt)}.`,
  } : null;
  const rm = t.org.ev.remove;
  const wl = t.org.ev.waitlist;
  const espMsg = espera ? (wl.msg as Record<string, string>)[espera] ?? wl.msg.failed : null;
  const room = hasCapacityLimit(e.capacity) ? Math.max(0, e.capacity - rows.length) : null; // lugares libres hoy (null = sin límite): cuenta inscripciones, no a quienes esperan
  const enrolledRoles = rows.map((r) => r.role);
  // KIN-836: por qué esa persona no puede pasar todavía (según el cupo total y el de su lado).
  const blockedText = (role: string | null) => {
    const block = roomBlock(e, enrolledRoles, role);
    return block === "total" ? wl.full : block === "side" ? wl.sideFull[role as "header" | "heeler"] : null;
  };
  const sacadoMsg = sacado ? (rm.msg as Record<string, string>)[sacado] ?? rm.msg.failed : null;
  const payLabel = (r: Reg) => (r.paymentStatus === "pagado" ? `${t.org.ev.paidAmount} ${mxn(r.amountCents / 100, lang)} · ${t.pay.method[(r.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}` : depositCents(r) > 0 ? depositText(r, lang, t) : t.org.ev.pending);
  // KIN-749: en Lazada Sorteada cada inscripción es un rol con sus propios paquetes.
  const packagesText = (n: number) => {
    if (e.drawType !== "lazada_sorteada") return "";
    const shots = e.lazadaShotsPerPackage === null ? null : n * e.lazadaShotsPerPackage;
    return `${halvesLabel(Math.round(n * 2))} ${n === 1 ? t.people.packageOne : t.people.packageMany}${shots === null ? "" : ` (${shots} ${shots === 1 ? t.people.shotOne : t.people.shotMany})`}`;
  };
  // `scope` (KIN-842): con quien tiene dos inscripciones (Ambos) cada botón dice de cuál rol saca, para que quede claro que afecta solo a ese rol.
  const removeButton = (r: Reg, scope = false) => (e.status !== "finalizado" && (
    <RemoveRegistrationDialog action={removeRegistration} lang={lang} slug={e.id} id={r.id} name={r.name} category={scope ? [roleText(r), r.category].filter(Boolean).join(" · ") : r.category} paymentLabel={payLabel(r)} paid={r.paymentStatus === "pagado"}
      buttonLabel={scope && (r.role === "header" || r.role === "heeler") ? t.org.ev.removeAs[r.role] : undefined}
      l={{ button: rm.button, title: rm.title, person: rm.person, payment: rm.payment, reasonLabel: rm.reasonLabel, reasonPlaceholder: rm.reasonPlaceholder, presets: rm.presets, other: rm.other, presetList: rm.presetList, refundWarning: rm.refundWarning, cancel: rm.cancel, confirm: rm.confirm, minChars: rm.minChars }} />
  ));
  const manyCategories = e.categories.length > 1; // con una sola categoría repetirla en cada fila no dice nada
  const roleText = (r: Reg) => (r.role ? t.roles[r.role as "header" | "heeler"] : "");
  // KIN-842: una fila por persona. Con dos inscripciones (cabecero y pialador) se muestra «Ambos» con el detalle de cada rol y el pago consolidado;
  // sacar sigue siendo de UNA inscripción y dice de cuál rol es; el pago se hace por persona (KIN-888).
  const groups = groupRegistrations(rows);
  const groupMenu = (g: RegistrationGroup<Reg>) => (e.status !== "finalizado" && (
    <MoreMenu label={`${t.org.ev.more}: ${g.regs[0].name}`}>{g.regs.map((r) => <div key={r.id}>{removeButton(r, g.regs.length > 1)}</div>)}</MoreMenu>
  ));
  const groupRoleText = (g: RegistrationGroup<Reg>) => (g.role === "both" ? t.roles.both : g.role ? t.roles[g.role] : "");
  const groupPayText = (g: RegistrationGroup<Reg>) => (g.paidCents > 0 ? t.org.ev.groupPaid(mxn(g.paidCents / 100, lang), mxn(g.totalCents / 100, lang)) : t.org.ev.groupPending(mxn(g.totalCents / 100, lang)));
  const regDetail = (r: Reg) => [manyCategories ? r.category : "", roleText(r)].filter(Boolean).join(" · ");
  const regState = (r: Reg) => (r.paymentStatus === "pagado" ? t.org.ev.paidAmount : depositCents(r) > 0 ? t.org.ev.paidPart : t.org.ev.pending);
  const sync = e.uuid ? await getResultsSyncInfo(e.uuid) : { count: 0, lastSyncAt: null, closedAt: null };
  // KIN-878/KIN-889: lo mismo que ve el público. La foto se lee con la sesión del organizador (puede ser un evento privado) y, como en la ficha,
  // un evento con la fecha pasada cuenta como finalizado (KIN-656).
  // Si esa lectura falla, el resto del panel (inscritos, pagos, ajustes) se sigue usando.
  let liveRow: LiveRow | null = null;
  let liveFailed = false;
  if (e.uuid && e.status !== "borrador") {
    try {
      liveRow = (await readLiveRow(e.uuid, { tryViewer: true })).row;
    } catch (error) {
      unstable_rethrow(error);
      console.error(error);
      liveFailed = true;
    }
  }
  const snapshot = liveRow ? toLiveSnapshot(liveRow) : null;
  const viewStatus = statusByDate(e);
  const teamBoard = finalBoardOf(viewStatus, snapshot);
  const hasLiveTab = !!e.uuid && showsLiveTab(e.status, viewStatus, snapshot);
  const shownTab = tab === "en-vivo" && !hasLiveTab ? "resultados" : tab;
  const hasIndividual = sync.count > 0;
  const showTeams = teamBoard !== null && (vista === "equipos" || !hasIndividual);
  // KIN-834: a un evento que se creó sin algún dato hoy obligatorio se le avisa qué falta (con resultados ya no se pueden poner rondas: no se pide).
  const gaps = e.status === "finalizado" ? [] : missingForPublish({ city: e.city, venue: e.venue, categories: e.categories.length, rounds: e.rounds ?? (sync.count > 0 ? 0 : null) });
  // KIN-753: visibilidad e invitaciones. Un borrador siempre nace público y no se invita; solo un evento privado tiene lista de invitados.
  const visibility = e.uuid && e.status !== "borrador" ? await getEventVisibility(e.uuid) : "publico";
  const invitations = e.uuid && visibility === "privado" ? await listEventInvitations(e.uuid) : [];
  const enrolledPeople = new Set([...rows.map((r) => r.roperId), ...waitlist.map((w) => w.roperId)]).size;
  const resultDisciplines: DisciplineId[] = ACTIVE_DISCIPLINES.filter((d) => e.disciplines.includes(d.id)).map((d) => d.id);
  if (resultDisciplines.length === 0) resultDisciplines.push(DEFAULT_DISCIPLINE);
  const regOpen = isRegistrationOpen({ opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed });
  const notYet = !e.registrationClosed && isNotOpenYet({ opensAt: e.registrationOpensAt }); // apertura programada: se abre sola, no hay nada que cerrar ni reabrir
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
                  <div className="mt-2 space-y-0.5 text-sm text-muted" data-testid="org-event-details">
                    <p data-testid="org-draw-type">
                      {t.event.drawType}: {e.drawType === "lazada_sorteada" ? t.event.lazadaSorteada : t.event.roundRobin}
                      {e.rounds !== null && ` · ${formatRounds(e.rounds, e.shortGo, t.event.roundsWord, t.org.form.shortGoWord)}`}
                      {e.drawType === "lazada_sorteada" && e.lazadaShotsPerPackage !== null && ` · ${e.lazadaShotsPerPackage} ${t.event.shotsPerPackage.toLowerCase()}`}
                    </p>
                    {e.registrationOpensAt && <p>{t.org.ev.opensAt} {fmtDeadline(e.registrationOpensAt, e.timezone, lang)}</p>}
                    <p>{e.registrationClosesAt ? `${t.org.ev.closesAt} ${fmtDeadline(e.registrationClosesAt, e.timezone, lang)}` : t.org.ev.noDeadline}</p>
                    {!regOpen && e.status === "publicado" && e.registrationClosesAt && <p className="text-xs">{t.org.ev.reopenHint}</p>}
                  </div>
                  {e.series && <p className="mt-1 text-sm"><Link href={`/${lang}/organizador/series/${e.series.slug}`} className="font-medium text-brand-hot hover:text-ink">{t.org.ev.partOfSeries}: {e.series.name}</Link></p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {e.status === "borrador" && (
                    <form action={setEventStatus}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} />
                      <button className="btn btn-brand">{t.org.ev.publish}</button>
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
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-4" data-testid="event-local-link">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold">{ln.localTitle}</h4>
                          <p className="mt-0.5 text-sm text-muted">{e.status === "borrador" || !e.uuid ? ln.needsPublished : ln.localHint}</p>
                        </div>
                        {e.status !== "borrador" && e.uuid && (
                          <EventLinkCard eventId={e.uuid} link={writerLink} l={{ defaultLabel: ln.defaultLabel, empty: ln.empty, generate: ln.generate, newCode: ln.newCode, reconnect: ln.reconnect, working: ln.working, code: ln.code, copy: ln.copy, copied: ln.copied, codeHint: ln.codeHint, revoke: ln.revoke,
                            confirmReconnect: ln.confirmReconnect.replace("{device}", writerLinkDevice), confirmRevoke: ln.revokeConfirm, confirmYes: ln.confirmYes, confirmNo: ln.confirmNo, revokeError: ln.revokeError, errors: ln.errors }} />
                        )}
                      </div>
                    </div>
                  </ButtonDialog>
                  {/* KIN-807: el póster se arma desde aquí, a la vista (no dentro de «Compartir»). */}
                  {e.status === "publicado" && <EventPoster eventSlug={e.id} lang={lang} organizerId={s.id} l={posterLabels} buttonClassName="btn btn-secondary" />}
                  {e.status !== "finalizado" && <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="btn btn-secondary">{t.org.form.edit}</Link>}
                  <MoreMenu label={t.org.ev.more}>
                    {e.status !== "borrador" && <Link href={`/${lang}/eventos/${e.id}`} className={MENU_ITEM}>{t.org.ev.publicPage}</Link>}
                    {e.status === "publicado" && (
                      <form action={setEventStatus}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} />
                        <button className={`${MENU_ITEM} w-full text-left`}>{t.org.ev.toDraft}</button>
                      </form>
                    )}
                    {e.status === "finalizado" || !e.uuid ? <p className="px-3 py-2 text-xs text-muted">{t.org.del.finishedNote}</p> : (
                      <div className="border-t border-line pt-1.5">
                        <DeleteConfirmDialog
                          triggerClassName="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-danger transition-colors hover:bg-danger hover:text-white"
                          action={deleteEvent} lang={lang} id={e.uuid} fields={{ slug: e.id, id: e.uuid }} needReason={e.enrolled > 0}
                          summary={[[t.org.del.name, e.name], [t.org.del.date, e.date ? fmtDate(e.date, lang) : "–"], [t.org.del.enrolled, String(e.enrolled)]]}
                          l={{ button: t.org.del.eventButton, title: t.org.del.eventTitle, reasonLabel: t.org.del.reasonLabel, reasonPlaceholder: t.org.del.reasonPlaceholder, minChars: t.org.del.minChars, notify: e.enrolled > 0 ? t.org.del.notify(e.enrolled) : null, cancel: t.org.del.cancel, confirm: t.org.del.eventButton }}
                        />
                      </div>
                    )}
                  </MoreMenu>
                </div>
              </div>
              {missing.length > 0 && (
                <p role="alert" data-testid="publish-missing" className="mt-6 text-sm text-danger">
                  {t.org.ev.publishMissing} <span className="font-medium">{missing.map((m) => t.org.ev.missingField[m]).join(", ")}</span>{" "}
                  <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="btn btn-secondary btn-sm ml-1">{t.org.form.edit}</Link>
                </p>
              )}
              {missing.length === 0 && gaps.length > 0 && (
                <p data-testid="event-gaps" className="mt-6 text-sm text-muted">
                  {t.org.ev.incompleteEvent} <span className="font-medium text-ink">{gaps.map((m) => t.org.ev.missingField[m]).join(", ")}</span>{" "}
                  <Link href={`/${lang}/organizador/eventos/${e.id}/editar`} className="btn btn-secondary btn-sm ml-1">{t.org.form.edit}</Link>
                </p>
              )}
              {pagoError && <p role="alert" className="notice notice-error mt-6">{t.pay.error}</p>}
              {sacadoMsg && <p role="status" className={`mt-6 rounded-2xl p-4 text-sm ${["ok", "reenroll", "refund"].includes(sacado!) ? "bg-brand-soft font-medium" : "bg-danger/10 text-danger"}`}>{sacadoMsg}</p>}
              {justEdited && <p role="status" className="notice notice-ok mt-6 font-medium">{t.org.form.saved}</p>}
              {borrarError && <p role="alert" className="notice notice-error mt-6">{(t.org.del.errors as Record<string, string>)[borrarError] ?? t.org.del.errors.failed}</p>}
              <nav className="mt-6 flex gap-6 border-b border-line text-sm" data-testid="org-tabs">
                {([["inscritos", t.org.ev.enrolledTitle], ...(hasLiveTab ? [["en-vivo", t.org.res.liveTab] as const] : []), ["resultados", t.org.res.title]] as const).map(([key, label]) => (
                  <Link key={key} href={`/${lang}/organizador/eventos/${e.id}${key === "inscritos" ? "" : `?tab=${key}`}`} scroll={false} aria-current={shownTab === key ? "page" : undefined}
                    className={`-mb-px border-b-2 py-3 font-medium ${shownTab === key ? "border-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
                ))}
              </nav>
              {shownTab === "inscritos" && (
                <>
                  {e.status !== "borrador" && (
                    <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-x-3" data-testid="org-registration">
                      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${regOpen ? "bg-brand-soft text-brand-hot" : "bg-sand text-muted"}`}>{t.org.ev.registration}: {regOpen ? t.org.ev.regOpen : notYet ? t.org.ev.regNotYet : t.org.ev.regClosed}</span>
                      {e.status === "publicado" && !notYet && (
                        <form action={setRegistrationOpen}>
                          <input type="hidden" name="id" value={e.id} /><input type="hidden" name="lang" value={lang} /><input type="hidden" name="open" value={regOpen ? "false" : "true"} />
                          <button className="rounded-full px-2.5 py-1.5 text-sm font-medium text-muted max-sm:px-1 hover:text-ink">{regOpen ? t.org.ev.closeNow : t.org.ev.reopen}</button>
                        </form>
                      )}
                      </div>
                    </div>
                  )}
              {e.status !== "borrador" && e.uuid && (visibility === "privado" ? (
                <section aria-labelledby="visibility" className="card mt-4 p-6" data-testid="org-visibility">
                  <EventVisibilityControl eventId={e.uuid} visibility={visibility} enrolled={enrolledPeople} canChange={e.status !== "finalizado"} l={t.org.invites.visibility} />
                  <EventInvitations eventId={e.uuid} lang={lang} l={t.org.invites} pager={t.common.pager} rows={invitations.map((i) => ({ ...i, sentLabel: fmtDate(i.lastSentAt.slice(0, 10), lang) }))} />
                </section>
              ) : (
                <details className="card group mt-4" data-testid="org-visibility">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                    <span>{t.org.invites.visibility.title}: <span className="text-muted">{t.org.invites.visibility.public}</span></span>
                    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                  </summary>
                  <div className="border-t border-line p-5">
                    <EventVisibilityControl eventId={e.uuid} visibility={visibility} enrolled={enrolledPeople} canChange={e.status !== "finalizado"} l={t.org.invites.visibility} />
                  </div>
                </details>
              ))}
              <RegistrationList show={groups.length > 1} rows={groups.map((g) => ({ id: g.key, search: `${g.regs[0].name} ${g.regs[0].email ?? ""}`, paid: g.paid, role: g.role ?? "" }))}
                l={{ ...t.org.ev.filter, pager: t.common.pager, paid: t.org.ev.paid, role: t.org.ev.manualRole, header: t.roles.header, heeler: t.roles.heeler }}>
              <div className="mt-3 space-y-3 md:hidden">
                {rows.length === 0 && <p className="rounded-2xl bg-sand p-4 text-muted">{t.org.ev.noneEnrolled}</p>}
                {groups.map((g) => {
                  const r = g.regs[0];
                  if (g.regs.length === 1) return (
                    <div key={g.key} data-row={g.key} className="card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/${lang}/participantes/${r.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{r.name}</Link>
                        {groupMenu(g)}
                      </div>
                      <p className="mt-0.5 break-words text-sm text-muted">{[manyCategories ? r.category : "", roleText(r), packagesText(r.packages), r.email].filter(Boolean).join(" · ")}</p>
                      <div className="mt-3"><PaymentCell r={r} lang={lang} slug={e.id} t={t} /></div>
                    </div>
                  );
                  return (
                    <div key={g.key} data-row={g.key} data-both={g.role === "both" ? "" : undefined} className="card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/${lang}/participantes/${r.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{r.name}</Link>
                        {groupMenu(g)}
                      </div>
                      <p className="mt-0.5 break-words text-sm text-muted">{[groupRoleText(g), r.email].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1 text-sm font-medium tabular-nums" data-testid="row-group-pay">{groupPayText(g)}</p>
                      <ul className="mt-3 space-y-1 rounded-xl bg-sand p-3 text-xs">
                        {g.regs.map((x) => (
                          <li key={x.id} className="flex flex-wrap justify-between gap-x-3">
                            <span className="font-medium">{[regDetail(x), packagesText(x.packages)].filter(Boolean).join(" · ")}</span>
                            <span className="tabular-nums text-muted">{mxn(x.amountCents / 100, lang)} · {regState(x)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3"><PersonPaymentCell g={g} lang={lang} slug={e.id} t={t} detail={regDetail} /></div>
                    </div>
                  );
                })}
              </div>
              <div className="card mt-3 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sand label"><tr><th className="p-3">{t.org.ev.participant}</th><th className="pr-3">{manyCategories ? t.org.ev.category : t.org.ev.manualRole}</th>{e.drawType === "lazada_sorteada" && <th className="pr-3">{t.org.ev.manualPackages}</th>}<th className="pr-3">{t.org.ev.payment}</th><th><span className="sr-only">{rm.button}</span></th></tr></thead>
                  <tbody>
                    {groups.map((g) => {
                      const r = g.regs[0];
                      if (g.regs.length === 1) return (
                        <tr key={g.key} data-row={g.key} className="border-t border-line">
                          <td className="w-full max-w-0 p-3">
                            <Link href={`/${lang}/participantes/${r.roperId}`} title={r.name} className="-my-1.5 block truncate py-1.5 font-medium hover:text-brand-hot">{r.name}</Link>
                            {r.email && <p title={r.email} className="truncate text-xs text-muted">{r.email}</p>}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-4">{manyCategories ? <>{r.category}{r.role && <p className="text-xs text-muted">{roleText(r)}</p>}</> : roleText(r) || "–"}</td>
                          {e.drawType === "lazada_sorteada" && (
                            <td className="whitespace-nowrap py-2 pr-4 tabular-nums" data-testid="row-packages">
                              <span className="font-semibold">{halvesLabel(Math.round(r.packages * 2))}</span>
                              {e.lazadaShotsPerPackage !== null && <span className="text-xs text-muted"> · {r.packages * e.lazadaShotsPerPackage} {r.packages * e.lazadaShotsPerPackage === 1 ? t.people.shotOne : t.people.shotMany}</span>}
                            </td>
                          )}
                          <td className="whitespace-nowrap py-2 pr-3"><PaymentCell r={r} lang={lang} slug={e.id} t={t} /></td>
                          <td className="py-2 pr-3 text-right">{groupMenu(g)}</td>
                        </tr>
                      );
                      // Dos inscripciones de la misma persona: una fila, con una línea por inscripción en cada columna (alineadas entre sí).
                      const line = "flex min-h-10 flex-col justify-center";
                      return (
                        <tr key={g.key} data-row={g.key} data-both={g.role === "both" ? "" : undefined} className="border-t border-line align-top">
                          <td className="w-full max-w-0 p-3">
                            <Link href={`/${lang}/participantes/${r.roperId}`} title={r.name} className="-my-1.5 block truncate py-1.5 font-medium hover:text-brand-hot">{r.name}</Link>
                            {r.email && <p title={r.email} className="truncate text-xs text-muted">{r.email}</p>}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-4">
                            <p className="text-xs font-semibold uppercase tracking-wide">{groupRoleText(g)}</p>
                            {g.regs.map((x) => <div key={x.id} className={`${line} text-xs text-muted`}>{!g.paid && g.paidCents > 0 ? `${regDetail(x)} · ${regState(x)}` : regDetail(x)}</div>)}
                          </td>
                          {e.drawType === "lazada_sorteada" && (
                            <td className="whitespace-nowrap py-2 pr-4 tabular-nums" data-testid="row-packages">
                              <p className="font-semibold">{halvesLabel(Math.round(g.packages * 2))}</p>
                              {g.regs.map((x) => <div key={x.id} className={`${line} text-xs text-muted`}>{packagesText(x.packages)}</div>)}
                            </td>
                          )}
                          <td className="whitespace-nowrap py-2 pr-3">
                            <p className="text-xs font-medium tabular-nums" data-testid="row-group-pay">{groupPayText(g)}</p>
                            <div className="mt-1"><PersonPaymentCell g={g} lang={lang} slug={e.id} t={t} detail={regDetail} /></div>
                          </td>
                          <td className="py-2 pr-3 text-right">{groupMenu(g)}</td>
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
                  {waitlist.length > 0 && room !== null && <p className="mt-2 text-sm font-medium" data-testid="waitlist-room">{room > 0 ? wl.room(room) : wl.full}</p>}
                  {espMsg && <p role="status" className={`mt-3 rounded-xl p-3 text-sm ${["ok", "removed"].includes(espera!) ? "bg-brand-soft font-medium" : "bg-danger/10 text-danger"}`}>{espMsg}</p>}
                  <RegistrationList show={waitlist.length > 1} name="espera" payments={false} rows={waitlist.map((w) => ({ id: w.id, search: `${w.name} ${w.email ?? ""}`, paid: false, role: w.role ?? "", category: w.category }))}
                    l={{ ...t.org.ev.filter, pager: t.common.pager, paid: t.org.ev.paid, role: t.org.ev.manualRole, header: t.roles.header, heeler: t.roles.heeler, category: t.org.ev.category }}>
                  <div className="card mt-3 divide-y divide-line">
                    {waitlist.map((w) => {
                      const blocked = blockedText(w.role);
                      return (
                      <div key={w.id} data-row={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4 [&[hidden]]:hidden">
                        <div className="min-w-[14rem] flex-1">
                          <p><span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-xs font-medium tabular-nums" title={wl.place}>#{w.place}</span><Link href={`/${lang}/participantes/${w.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{w.name}</Link></p>
                          <p className="mt-0.5 text-sm text-muted">{w.category}{w.role ? ` · ${t.roles[w.role as "header" | "heeler"]}` : ""}{e.drawType === "lazada_sorteada" ? ` · ${halvesLabel(Math.round(w.packages * 2))} ${t.enroll.packages.toLowerCase()}` : ""}{w.email ? ` · ${w.email}` : ""} · {wl.joined} {fmtDate(w.joinedAt.slice(0, 10), lang)}</p>
                        </div>
                        {e.status === "publicado" && (
                          <div className="flex items-center gap-2">
                            <form action={promoteWaitlistEntry}>
                              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={w.id} />
                              <button disabled={blocked !== null} aria-describedby={blocked ? `wl-${w.id}` : undefined} className="btn btn-primary btn-sm">{wl.promote}</button>
                            </form>
                            <form action={removeWaitlistEntry}>
                              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={w.id} />
                              <button className="rounded-full border border-line px-3 py-2 text-xs font-medium hover:border-ink">{wl.remove}</button>
                            </form>
                          </div>
                        )}
                        {e.status === "publicado" && blocked && <p id={`wl-${w.id}`} className="w-full text-xs text-warn" data-testid="waitlist-blocked">{blocked}</p>}
                      </div>
                      );
                    })}
                    {waitlist.length === 0 && <p className="p-4 text-muted">{wl.empty}</p>}
                  </div>
                  </RegistrationList>
                </section>
              )}
              {removals.length > 0 && (
              <section aria-labelledby="removed" className="mt-10">
                <h2 id="removed" className="text-xl font-semibold">{rm.removedTitle}</h2>
                <RegistrationList show={removals.length > TABLE_PAGE_SIZE} name="sacados" payments={false} rows={removals.map((x) => ({ id: x.id, search: x.name, paid: false, role: "", category: x.category }))}
                  l={{ ...t.org.ev.filter, search: t.org.ev.filter.searchName, pager: t.common.pager, paid: t.org.ev.paid, role: t.org.ev.manualRole, header: t.roles.header, heeler: t.roles.heeler, category: t.org.ev.category }}>
                <div className="mt-3 space-y-3">
                  {removals.map((x) => (
                    <div key={x.id} data-row={x.id} className="card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <Link href={`/${lang}/participantes/${x.roperId}`} className="-my-1.5 inline-block py-1.5 font-semibold hover:text-brand-hot">{x.name}</Link>
                          <p className="text-sm text-muted">{x.category} · {rm.on} {fmtDate(x.removedAt.slice(0, 10), lang)}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${x.paymentStatus === "pagado" ? (x.refundPending ? "bg-warn/10 text-warn" : "bg-brand-soft text-brand-hot") : "bg-sand text-muted"}`}>
                          {x.paymentStatus === "pagado" ? (x.refundPending ? rm.refundPending : rm.refundDone) : rm.notPaid}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm">{x.reason}</p>
                      {x.paymentStatus === "pagado" && <p className="mt-1 text-xs text-muted">{rm.by} {mxn(x.amountCents / 100, lang)} · {t.pay.method[(x.paymentMethod ?? "efectivo") as "efectivo" | "transferencia" | "stripe"]}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {x.paymentStatus === "pagado" && (
                          <form action={setRemovalRefunded}>
                            <input type="hidden" name="lang" value={lang} /><input type="hidden" name="slug" value={e.id} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="done" value={x.refundPending ? "true" : "false"} />
                            <button className="btn btn-primary btn-sm">{x.refundPending ? rm.markRefunded : rm.undoRefund}</button>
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
                </RegistrationList>
              </section>
              )}
                </>
              )}
              {shownTab === "en-vivo" && e.uuid && (
              <section aria-label={t.org.res.liveTab} className="mx-auto mt-6 max-w-2xl" data-testid="org-live">
                <LiveView eventId={e.uuid} initial={snapshot} demo={null} labels={t.live} />
              </section>
              )}
              {shownTab === "resultados" && (
              <section aria-labelledby="results" className="mt-6">
                <h2 id="results" className="text-xl font-semibold">{t.org.res.title}</h2>
                <div className="card mt-3 p-4 text-sm">
                  <p className="text-muted">{t.org.res.fromApp}</p>
                  {/* KIN-878: la vista por equipos sale de la foto en vivo; sin resultados individuales no se dice que «no se ha recibido nada». */}
                  {teamBoard && !hasIndividual ? <p className="mt-2 font-medium">{t.org.res.onlyTeams}</p> : (
                    <p className="mt-2">{t.org.res.lastSync}: <span className="font-medium">{sync.lastSyncAt ? fmtDeadline(sync.lastSyncAt, e.timezone, lang) : t.org.res.never}</span>{sync.count > 0 && <span className="text-muted"> · {t.org.res.count(sync.count)}</span>}</p>
                  )}
                  {(sync.count > 0 || sync.closedAt) && <p className="mt-1">{sync.closedAt ? `${t.org.res.closed} ${fmtDeadline(sync.closedAt, e.timezone, lang)}` : t.org.res.open}</p>}
                </div>
                {liveFailed && <p role="alert" className="notice notice-warn mt-4">{t.org.res.liveError}</p>}
                {teamBoard && hasIndividual && (
                  <nav aria-label={t.org.res.viewLabel} className="mt-4 flex w-full rounded-full bg-sand p-1 sm:w-72" data-testid="org-results-view">
                    {([["equipos", t.org.res.byTeam], ["individual", t.org.res.byRoper]] as const).map(([key, label]) => (
                      <Link key={key} href={`/${lang}/organizador/eventos/${e.id}?tab=resultados${key === "individual" ? "&vista=individual" : ""}`} scroll={false} aria-current={vista === key ? "page" : undefined}
                        className={`flex min-h-10 flex-1 items-center justify-center rounded-full px-3 text-sm ${vista === key ? "bg-white font-medium shadow-[0_1px_3px_rgba(20,19,17,0.12)]" : "text-muted hover:text-ink"}`}>{label}</Link>
                    ))}
                  </nav>
                )}
                {showTeams ? <div className="mt-3" data-testid="org-team-results"><LiveBoard data={teamBoard} labels={t.live} embedded /></div> : e.uuid && e.status !== "borrador" && hasIndividual ? (
                  <Suspense fallback={<EnrolledSkeleton />}>
                    <EventResultsSection slug={e.id} uuid={e.uuid} disciplines={resultDisciplines} lang={lang} t={t} viewer />
                  </Suspense>
                ) : liveFailed ? null : <p className="mt-3 text-muted">{e.status === "borrador" ? t.org.res.notPublic : t.org.res.empty}</p>}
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
  const tab = sp.tab === "resultados" || sp.tab === "en-vivo" ? sp.tab : "inscritos";
  const vista = sp.vista === "individual" ? sp.vista : "equipos";
  const t = getDictionary(lang);
  const stateLabel: Record<string, string> = { publicado: t.status.published, borrador: t.status.draft, finalizado: t.status.finished };
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/eventos/${id}`}>
      {(s) => <Manage s={s} id={id} lang={lang} t={t} justCreated={justCreated} justCreatedPrivate={justCreatedPrivate} justEdited={justEdited} pagoError={pagoError} sacado={sacado} espera={espera} missing={missing} borrarError={borrarError} shareUrl={shareUrl} stateLabel={stateLabel} tab={tab} vista={vista} />}
    </Gate>
  );
}

export default function GestionarEvento(props: PageProps<"/[lang]/organizador/eventos/[id]">) {
  return <Suspense fallback={<PageSkeleton />}><Resolver props={props} /></Suspense>;
}
