import { BackLink } from "@/components/BackLink";
import { closeModeOf, zonedDateOf } from "@/lib/event-time";
import { splitRounds } from "@/lib/event-rounds"; // KIN-844: el campo «Rondas» son las normales; el total guardado incluye el short-go
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Gate } from "@/components/Gate";
import { EventForm } from "@/components/EventForm";
import { EventPhotos } from "@/components/EventPhotos";
import { ACTIVE_DISCIPLINES } from "@/lib/disciplines";
import { getOrganizerEvent } from "@/lib/data/events";
import { getResultsSyncInfo } from "@/lib/data/event-results";
import { listArenas } from "@/lib/data/arenas";
import { getPaymentInstructions } from "@/lib/data/registrations";
import { getDictionary, resolveLang } from "@/lib/i18n";
import { halvesEnabledOf } from "@/lib/package-choices";

async function Page({ props }: { props: PageProps<"/[lang]/organizador/eventos/[id]/editar"> }) {
  const lang = await resolveLang(props.params);
  const { id } = await props.params;
  const t = getDictionary(lang);
  const f = t.org.form;
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/eventos/${id}/editar`}>
      {async (s) => {
        if (!s.verified) redirect(`/${lang}/organizador`);
        const e = await getOrganizerEvent(s.id, id);
        if (!e) notFound();
        if (e.status === "finalizado") redirect(`/${lang}/organizador/eventos/${id}`);
        const [paymentInfo, arenas, sync] = await Promise.all([getPaymentInstructions(e.uuid!), listArenas(), getResultsSyncInfo(e.uuid!)]);
        return (
          <>
            <div className="page">
              {e.series ? <BackLink href={`/${lang}/organizador/series/${e.series.slug}`}>{e.series.name}</BackLink> : <BackLink href={`/${lang}/organizador/eventos/${id}`}>{e.name}</BackLink>}
              <h1 className="mt-2 text-3xl font-semibold">{f.editTitle}</h1>
              <p className="mt-1 text-sm text-muted">{f.editBlurb}</p>
              {e.series && <p role="note" data-testid="event-series-notice" className="mt-3 rounded-2xl bg-sand p-4 text-sm">{t.org.seriesNotice(e.series.name)}</p>}
              <EventForm
                lang={lang} labels={f} arenas={arenas} arenaLabels={t.org.arenas.picker}
                disciplines={ACTIVE_DISCIPLINES.map((d) => ({ id: d.id, label: t.disc[d.id].label }))}
                initial={{ roundsOptional: e.rounds == null && sync.count > 0, arenaId: e.arenaId, slug: e.id, name: e.name, date: e.date, capacity: e.capacity, capacityHeaders: e.capacityHeaders, capacityHeelers: e.capacityHeelers, venue: e.venue, city: e.city, description: e.description, paymentInfo, eventTime: e.time ?? "", opensMode: e.registrationOpensAt ? "day" : "publish", opensOn: e.registrationOpensAt ? zonedDateOf(e.registrationOpensAt, e.timezone) : "", closeMode: closeModeOf(e.registrationClosesAt, e.date, e.timezone), closesOn: e.registrationClosesAt ? zonedDateOf(e.registrationClosesAt, e.timezone) : "", maxRoperRating: e.maxRoperRating, drawType: e.drawType, shotsPerPackage: e.lazadaShotsPerPackage, halvesOn: halvesEnabledOf(e.lazadaAllowedHalves, e.lazadaHalvesEnabled), maxTeamRating: e.maxTeamRating, rounds: splitRounds(e.rounds, e.shortGo)?.regular ?? null, shortGo: splitRounds(e.rounds, e.shortGo)?.shortGo ?? e.shortGo, drawLocked: e.enrolled > 0, disciplines: e.disciplines, cats: e.categories.map((c) => ({ id: c.id, name: c.name, fee: c.fee })) }}
              />
              <div className="card mt-6 p-6" data-testid="edit-photos">
                <EventPhotos eventSlug={e.id} photos={e.photos} coverUrl={e.cover ?? null}
                    l={{ title: t.uploader.eventPhotos, add: t.uploader.add, hint: t.uploader.hint, cover: t.uploader.cover, makeCover: t.uploader.makeCover, remove: t.uploader.remove, confirmRemove: t.uploader.confirmRemove, cancel: t.org.del.cancel, uploading: t.uploader.uploading, empty: t.uploader.empty, tooBig: t.uploader.tooBig, invalid: t.uploader.invalid, limit: t.uploader.limit, failed: t.uploader.failed }} />
              </div>
            </div>
          </>
        );
      }}
    </Gate>
  );
}

export default function EditarEvento(props: PageProps<"/[lang]/organizador/eventos/[id]/editar">) {
  return <Suspense fallback={<PageSkeleton />}><Page props={props} /></Suspense>;
}
