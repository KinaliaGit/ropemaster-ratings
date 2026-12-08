import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getEventForViewer, getPublicEvent } from "@/lib/data/events";
import { getEventRegistrants, getEventRegistrantsForViewer, getEventsRoleRoom, getEventWaitlistCount, getEventWaitlistCountForViewer, listMyRegistrations, listMyWaitlist } from "@/lib/data/registrations";
import { getSession } from "@/lib/session";
import { roleSwitchTarget } from "@/lib/registration-role";
import { changeRegistrationRole } from "@/lib/registration-actions";
import { ChangeRoleDialog } from "@/components/ChangeRoleDialog";
import { RegActions } from "@/components/RegActions";
import { PayInstructions } from "@/components/PayInstructions";
import { showPaymentHelp } from "@/lib/payment-info";
import { STRIPE_ENABLED } from "@/lib/flags";
import { ACTIVE_DISCIPLINES, DEFAULT_DISCIPLINE, type DisciplineId } from "@/lib/disciplines";
import { toEnrolledItem } from "@/lib/enrolled-view";
import { fmtDate, mxn, type Lang } from "@/lib/format";
import { formatRounds } from "@/lib/event-rounds";
import { fmtEnrolled, isFull } from "@/lib/event-capacity";
import { fmtDeadline, isNotOpenYet, isRegistrationOpen, statusByDate, isEventDay } from "@/lib/event-time";
import { isPublishingLive, toLiveSnapshot } from "@/lib/app-live";
import { readLiveRow } from "@/lib/data/live";
import Image from "next/image";
import { EnrolledList } from "@/components/EnrolledList";
import { RatingInfo } from "@/components/RatingInfo";
import { EventResultsSection } from "@/components/EventResultsSection";
import { LiveBoard } from "@/components/LiveBoard";
import { finalBoardOf } from "@/lib/live-board";
import { EnrolledSkeleton, EventSkeleton } from "@/components/EventSkeleton";
import { EventCover } from "@/components/EventCover";
import { getDictionary, hasLocale, resolveLang } from "@/lib/i18n";
import type { Dict } from "@/dictionaries/es";

// Lista de inscritos: va aparte para que el cartel, las categorías y el botón de inscribirse salgan sin esperarla (KIN-612 y KIN-611).
async function Enrolled({ slug, uuid, discipline, lang, t, viewer }: { slug: string; uuid: string; discipline: string; lang: Lang; t: Dict; viewer: boolean }) {
  const page = viewer ? await getEventRegistrantsForViewer(uuid, discipline) : await getEventRegistrants(uuid, discipline);
  if (page.rows.length === 0) return <p className="mt-3 text-muted">{t.event.noEnrolled}</p>;
  return (
    <>
    <div className="mt-1 flex items-center gap-1 text-sm text-muted">{t.ratingInfo.of(t.disc[discipline as keyof typeof t.disc].label)}<RatingInfo l={{ button: t.ratingInfo.button, title: t.ratingInfo.title, text: t.ratingInfo.text }} /></div>
    <EnrolledList
      slug={slug} lang={lang} initial={page.rows.map((r) => toEnrolledItem(r, lang, t))} next={page.next}
      labels={{ loadMore: t.people.loadMore, loadError: t.people.loadError }}
    />
    </>
  );
}

async function EventoInner({ params, searchParams }: { params: PageProps<"/[lang]/eventos/[id]">["params"]; searchParams: PageProps<"/[lang]/eventos/[id]">["searchParams"] }) {
  // Los datos públicos se leen al atender la visita, no al compilar (así el build no necesita conectarse a la base).
  await connection();
  const lang = await resolveLang(params);
  const { id } = await params;
  const t = getDictionary(lang);
  // Un evento privado no sale en la lectura pública: se prueba con la sesión de quien visita (su organizador, o quien está inscrito o en espera, sí lo ve; KIN-769).
  let found = await getPublicEvent(id);
  let viewer = false;
  if (!found) { found = await getEventForViewer(id); viewer = found !== null; }
  if (!found) notFound();
  const e = { ...found, status: statusByDate(found) }; // KIN-656: con la fecha pasada se muestra como finalizado y sin inscripción
  const regOpen = isRegistrationOpen({ opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, closed: e.registrationClosed });
  const notYet = e.status === "publicado" && !e.registrationClosed && isNotOpenYet({ opensAt: e.registrationOpensAt }); // apertura programada: aún no abre
  // Lo que esta persona ya tiene en ESTE evento: inscripciones y, si no, su lugar en la lista de espera. Con eso no se ofrece inscribirse otra vez: se le dice dónde está.
  const session = await getSession();
  const [myRegs, myWait] = session?.roperId && found.uuid ? await Promise.all([listMyRegistrations(session.roperId), listMyWaitlist()]) : [[], []];
  const here = myRegs.filter((r) => r.event?.uuid === found.uuid);
  const waitHere = myWait.filter((w) => w.event?.slug === e.id);
  const mineHere = here.length > 0 || waitHere.length > 0;
  const roleRoom = here.length > 0 && found.uuid ? await getEventsRoleRoom([found.uuid]) : {};
  const stripeOn = STRIPE_ENABLED && !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_TEST_CONNECTED_ACCOUNT; // el pago en línea solo se ofrece si Stripe está configurado
  const sp = await searchParams;
  const notice = sp.rolInscripcion === "ok" ? t.account.roleChanged : typeof sp.error === "string" ? (t.enroll.errors as Record<string, string>)[sp.error] ?? t.enroll.errors.failed : null;
  const open = e.status === "publicado" && !isFull(e.enrolled, e.capacity) && regOpen && !mineHere;
  // KIN-726: con el cupo lleno y las inscripciones abiertas, el botón pasa a "Entrar a lista de espera" (la base decide si de verdad está lleno).
  const canWait = e.status === "publicado" && isFull(e.enrolled, e.capacity) && regOpen && !mineHere;
  const waiting = canWait && e.uuid ? await (viewer ? getEventWaitlistCountForViewer(e.uuid) : getEventWaitlistCount(e.uuid)) : 0;
  const closesLine = e.status === "publicado" && regOpen && e.registrationClosesAt ? `${t.event.closesOn} ${fmtDeadline(e.registrationClosesAt, e.timezone, lang)}` : null;
  // KIN-787: el botón de «ver resultados en vivo» sale cuando la app del organizador ya publica la ronda (hay foto en vivo del evento).
  // KIN-859: en un evento privado (viewer) la foto se lee con la sesión de quien visita: solo la ve quien puede ver el evento.
  const liveRow = e.uuid ? (await readLiveRow(e.uuid, { tryViewer: viewer })).row : null;
  const publishingLive = isPublishingLive(liveRow ? [liveRow] : null);
  // Terminado y con la foto final publicada: se ve por equipos (la lista por lazador no sabe quién fue la pareja).
  const finalBoard = finalBoardOf(e.status, liveRow ? toLiveSnapshot(liveRow) : null);
  const resultDisciplines: DisciplineId[] = ACTIVE_DISCIPLINES.filter((d) => e.disciplines.includes(d.id)).map((d) => d.id);
  if (resultDisciplines.length === 0) resultDisciplines.push(DEFAULT_DISCIPLINE);
  const gallery = e.photos.filter((p) => p.url !== e.cover); // el flyer de portada ya se ve arriba
  const fromFee = e.categories.length ? Math.min(...e.categories.map((c) => c.fee)) : 0;
  const meta = [e.date ? [fmtDate(e.date, lang), e.time].filter(Boolean).join(" · ") : "", [e.venue, e.city].filter(Boolean).join(", ")].filter(Boolean);
  return (
    <div className="page" data-event-today={isEventDay(found) || (publishingLive && e.status === "publicado") || undefined}>
      {/* Celular: barra fija abajo con el botón de inscripción siempre a la mano (a todo el ancho; el selector de idioma en celular va en el pie). */}
      {open && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/90 p-3 backdrop-blur-xl lg:hidden">
          <Link href={`/${lang}/eventos/${e.id}/inscribirse`} className="block whitespace-nowrap rounded-full bg-ink px-5 py-3 text-center text-sm font-medium text-white transition hover:bg-brand-hot">
            {t.event.enroll} · <span className="tabular-nums text-white/80">{t.event.from} {mxn(fromFee, lang).replace(" MXN", "")}</span>
          </Link>
        </div>
      )}
      {canWait && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/90 p-3 backdrop-blur-xl lg:hidden">
          <Link href={`/${lang}/eventos/${e.id}/inscribirse`} className="block whitespace-nowrap rounded-full bg-ink px-5 py-3 text-center text-sm font-medium text-white transition hover:bg-brand-hot">{t.event.joinWaitlist}</Link>
        </div>
      )}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,360px)_1fr] lg:gap-10">
        {/* Cartel: el flyer vertical completo (2:3), sin recortes ni texto encima. */}
        <div className="mx-auto w-full max-w-sm lg:max-w-none">
          <div className="relative aspect-[2/3] overflow-hidden rounded-[28px] bg-sand shadow-[0_18px_48px_-24px_rgba(20,19,17,0.55)] lg:sticky lg:top-24">
            <EventCover e={e} sizes="(min-width: 1024px) 360px, (min-width: 384px) 384px, 100vw" eager />
            {!e.cover && <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6 pt-24"><h2 className="text-3xl font-semibold text-white">{e.name}</h2></div>}
          </div>
        </div>

        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{e.name}</h1>
          {/* El mismo botón sirve durante y después: en vivo lleva a la ronda; terminado, a los resultados. */}
          {(publishingLive || e.status === "finalizado") && (
            <Link href={`/${lang}/eventos/${e.id}/en-vivo`} data-testid="live-results-link" className={`mt-3 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-white ${e.status === "finalizado" ? "bg-ink hover:bg-brand-hot" : "bg-red-600 hover:bg-red-700"}`}>
              {e.status !== "finalizado" && <span aria-hidden className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />}{e.status === "finalizado" ? t.live.watchFinal : t.live.watch}
            </Link>
          )}
          <p className="mt-2 text-muted">{meta.join(" · ")}</p>
          <p className="mt-1 text-sm font-medium" data-testid="draw-type">
            {t.event.drawType}: {e.drawType === "lazada_sorteada" ? t.event.lazadaSorteada : t.event.roundRobin}
            {e.rounds !== null && <span className="font-normal text-muted"> · {formatRounds(e.rounds, e.shortGo, t.event.roundsWord, t.org.form.shortGoWord)}</span>}
            {e.drawType === "lazada_sorteada" && e.lazadaShotsPerPackage !== null && <span className="font-normal text-muted"> · {e.lazadaShotsPerPackage} {t.event.shotsPerPackage.toLowerCase()}</span>}
          </p>
          <p className="mt-1 text-sm text-muted">{t.event.organizedBy} {e.organizer}</p>
          {e.series && <p className="mt-1 text-sm"><Link href={`/${lang}/series/${e.series.slug}`} className="font-medium text-brand-hot hover:underline">{t.series.partOf}: {e.series.name} →</Link></p>}

          {/* Terminado el evento, la inscripción ya no aplica. Solo se queda si quien visita aún debe su pago, para que vea cómo hacerlo. */}
          {(e.status !== "finalizado" || here.some((r) => r.paymentStatus === "pendiente")) && (
            <aside className="card mt-6 p-6">
              <h2 className="text-lg font-semibold">{t.event.enrollment}</h2>
              <ul className="mt-3">
                {e.categories.map((c) => <li key={c.id} className="flex justify-between border-b border-line py-3 text-sm last:border-0"><span>{c.name}</span><span className="tabular-nums">{mxn(c.fee, lang)}</span></li>)}
              </ul>
              {e.maxRoperRating !== null && <p className="mt-3 text-xs text-muted">{t.event.maxRating}: <span className="tabular-nums">{e.maxRoperRating.toFixed(1)}</span></p>}
              {e.drawType === "lazada_sorteada" && e.maxTeamRating !== null && <p className="mt-1 text-xs text-muted">{t.event.maxTeamRating}: <span className="tabular-nums">{e.maxTeamRating.toFixed(1)}</span></p>}
              {e.drawType === "lazada_sorteada" && <p className="mt-1 text-xs text-muted">{t.event.packageFee}</p>}
              {notice && <p role="status" data-testid="enrollment-notice" className="mt-4 rounded-xl bg-sand p-3 text-sm font-medium">{notice}</p>}
              {here.length > 0
                ? (
                  <div className="mt-4 rounded-2xl bg-brand-soft p-4" data-testid="my-enrollment">
                    <p className="font-semibold">✓ {t.event.youAreEnrolled}</p>
                    <ul className="mt-3 space-y-4">
                      {here.map((r) => {
                        const paid = r.paymentStatus === "pagado";
                        const pending = r.paymentStatus === "pendiente";
                        const help = showPaymentHelp(r.paymentStatus, r.amountCents); // sin cuota (evento gratuito) no hay a dónde pagar
                        const to = roleSwitchTarget(r, here, found.uuid ? roleRoom[found.uuid] : undefined, e.status === "publicado" && regOpen);
                        const roleName = r.role === "header" || r.role === "heeler" ? t.roles[r.role] : t.account.noRole;
                        return (
                          <li key={r.id} data-testid="my-enrollment-row">
                            <p className="text-sm font-medium">{roleName} · {r.category}</p>
                            <p className={`mt-0.5 text-xs ${paid ? "text-emerald-800" : pending ? "text-amber-900" : "text-muted"}`}>{paid ? `✓ ${t.account.paid}` : pending ? `${t.account.pending} · ${mxn(r.amountCents / 100, lang)}` : t.account.refunded}</p>
                            <RegActions payLabel={help ? t.pay.howTitle : null}
                              panel={help ? <PayInstructions registrationId={r.id} amountCents={r.amountCents} paymentInfo={r.event?.paymentInfo ?? null} stripeOn={stripeOn} lang={lang} t={t} /> : null}
                              roleSlot={to && (r.role === "header" || r.role === "heeler") ? (
                                <ChangeRoleDialog action={changeRegistrationRole} lang={lang} id={r.id} to={to} back={e.id}
                                  className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-4 text-sm font-medium hover:border-ink"
                                  l={{ button: t.account.changeRoleTo(t.roles[to]), title: t.account.changeRoleTitle, body: t.account.changeRoleBody(e.name, t.roles[r.role], t.roles[to]), confirm: t.account.changeRoleConfirm, cancel: t.account.changeRoleCancel }} />
                              ) : null} />
                          </li>
                        );
                      })}
                    </ul>
                    <Link href={`/${lang}/mi-cuenta`} className="mt-3 inline-block text-sm font-medium text-brand-hot hover:underline">{t.event.seeMyAccount} →</Link>
                  </div>
                )
                : waitHere.length > 0
                ? (
                  <div className="mt-4 rounded-2xl bg-sand p-4" data-testid="my-waitlist-state">
                    <p className="font-semibold">{t.event.youAreWaiting} · {t.account.waitlistPlace(waitHere[0].place)}</p>
                    <Link href={`/${lang}/mi-cuenta`} className="mt-2 inline-block text-sm font-medium text-brand-hot hover:underline">{t.event.seeMyAccount} →</Link>
                  </div>
                )
                : open
                ? <Link href={`/${lang}/eventos/${e.id}/inscribirse`} className="mt-4 block rounded-full bg-ink py-3 text-center text-sm font-medium text-white transition hover:bg-brand-hot">{t.event.enroll}</Link>
                : canWait
                ? <>
                    <p className="mt-4 rounded-full bg-sand py-3 text-center text-sm text-muted">{t.event.full}</p>
                    <Link href={`/${lang}/eventos/${e.id}/inscribirse`} className="mt-2 block rounded-full bg-ink py-3 text-center text-sm font-medium text-white transition hover:bg-brand-hot">{t.event.joinWaitlist}</Link>
                    {waiting > 0 && <p className="mt-2 text-center text-xs font-medium text-muted" data-testid="waitlist-count">{t.event.waitlistCount(waiting)}</p>}
                  </>
                : <p className="mt-4 rounded-full bg-sand py-3 text-center text-sm text-muted">{e.status === "finalizado" ? t.event.eventFinished : notYet ? t.event.notYetOpen : !regOpen ? t.event.registrationClosed : t.event.full}</p>}
              {notYet && e.registrationOpensAt && <p className="mt-2 text-center text-xs font-medium text-muted">{t.event.opensOn} {fmtDeadline(e.registrationOpensAt, e.timezone, lang)}</p>}
              {closesLine && <p className="mt-2 text-center text-xs font-medium text-muted">{closesLine}</p>}
              {!mineHere && <p className="mt-3 text-center text-xs text-muted">{t.event.needAccount}</p>}
            </aside>
          )}

          {e.description && <p className="mt-8 max-w-2xl whitespace-pre-line text-lg">{e.description}</p>}

          {e.status === "finalizado" && e.uuid && (
            <>
              <div className="mt-12 flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-semibold">{t.event.results}</h2>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${e.resultsClosed ? "bg-ink text-white" : "bg-brand-soft text-brand-hot"}`}>{e.resultsClosed ? t.event.resultsClosed : t.event.resultsInReview}</span>
              </div>
              <div className="mt-2">
                {finalBoard ? <LiveBoard data={finalBoard} labels={t.live} embedded /> : (
                  <Suspense fallback={<EnrolledSkeleton />}>
                    <EventResultsSection slug={e.id} uuid={e.uuid} disciplines={resultDisciplines} lang={lang} t={t} viewer={viewer} />
                  </Suspense>
                )}
              </div>
            </>
          )}

          <h2 className="mt-12 text-xl font-semibold">{t.event.enrolled} <span className="font-normal text-muted">{fmtEnrolled(e.enrolled, e.capacity)}</span></h2>
          <div className="mt-2">
            {e.uuid
              ? <Suspense fallback={<EnrolledSkeleton />}><Enrolled slug={e.id} uuid={e.uuid} discipline={e.disciplines[0] ?? DEFAULT_DISCIPLINE} lang={lang} t={t} viewer={viewer} /></Suspense>
              : <p className="mt-3 text-muted">{t.event.noEnrolled}</p>}
          </div>

          {gallery.length > 0 && (
            <>
              <h2 className="mt-12 text-xl font-semibold">{t.event.photos}</h2>
              {/* Fotos con su proporción real (sin recortar): columnas tipo galería. */}
              <div className="mt-4 columns-2 gap-3 sm:columns-3">
                {gallery.map(({ id: photoId, url: src }) => (
                  // Se desconoce la proporción real de cada foto: se reserva 4:3 y se ajusta al cargar. Llegan reducidas (1600 px), así que se piden al tamaño que se ven.
                  <Image key={photoId} src={src} alt="" width={800} height={600} sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw" className="mb-3 h-auto w-full break-inside-avoid rounded-2xl" />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Vista previa del enlace (WhatsApp, redes): nombre, fecha y lugar del evento, y como imagen su portada, que es el póster generado o el flyer propio del organizador.
// Solo con eventos públicos: uno privado o borrador no se lee aquí y su enlace queda con la vista previa general del sitio.
export async function generateMetadata({ params }: PageProps<"/[lang]/eventos/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!hasLocale(lang)) return {};
  const e = await getPublicEvent(id);
  if (!e) return {};
  const description = [fmtDate(e.date, lang), [e.venue, e.city].filter(Boolean).join(", "), e.organizer].filter(Boolean).join(" · ");
  const images = e.cover ? [{ url: e.cover, alt: e.name }] : undefined;
  return {
    title: e.name, description,
    openGraph: { title: e.name, description, type: "website", siteName: "Rope Master", images },
    twitter: { card: images ? "summary_large_image" : "summary", title: e.name, description, images: e.cover ? [e.cover] : undefined },
  };
}

export default function Evento(props: PageProps<"/[lang]/eventos/[id]">) {
  return (
    <Suspense fallback={<EventSkeleton />}>
      <EventoInner params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
