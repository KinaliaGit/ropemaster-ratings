import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { BackLink } from "@/components/BackLink";
import { Gate } from "@/components/Gate";
import { EventForm } from "@/components/EventForm";
import { ACTIVE_DISCIPLINES } from "@/lib/disciplines";
import { listArenas } from "@/lib/data/arenas";
import { getOrganizerSeries } from "@/lib/data/series";
import { splitRounds } from "@/lib/event-rounds";
import { getDictionary, resolveLang } from "@/lib/i18n";

// KIN-869: crear UN evento dentro de una serie con el formulario normal de evento, ya lleno con la configuración de la serie y sin apertura de inscripciones: solo la fecha.
async function Page({ props }: { props: PageProps<"/[lang]/organizador/series/[id]/eventos/nuevo"> }) {
  const lang = await resolveLang(props.params);
  const { id } = await props.params;
  const t = getDictionary(lang);
  const f = t.org.form;
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/series/${id}/eventos/nuevo`}>
      {async (s) => {
        if (!s.verified) redirect(`/${lang}/organizador`);
        const found = await getOrganizerSeries(s.id, id);
        if (!found) notFound();
        const { series: x, template: tpl, events } = found;
        if (!tpl.city.trim()) redirect(`/${lang}/organizador/series/${x.id}/editar`);
        if (events.length >= 30) redirect(`/${lang}/organizador/series/${x.id}#eventos`);
        const arenas = await listArenas();
        const rounds = splitRounds(tpl.rounds, tpl.shortGo);
        const name = `${x.name} · ${t.org.series.ev.defaultName} ${events.length + 1}`.slice(0, 120);
        return (
          <div className="page">
            <BackLink href={`/${lang}/organizador/series/${x.id}#eventos`}>{x.name}</BackLink>
            <h1 className="mt-2 text-3xl font-semibold">{f.title}</h1>
            <p className="mt-1 text-sm text-muted">{t.org.series.ev.singleBlurb}</p>
            <EventForm
              lang={lang} labels={f} arenas={arenas} arenaLabels={t.org.arenas.picker}
              disciplines={ACTIVE_DISCIPLINES.map((d) => ({ id: d.id, label: t.disc[d.id].label }))}
              series={{ id: x.uuid, startDate: x.startDate, endDate: x.endDate }}
              initial={{
                arenaId: tpl.arenaId, slug: "", name, date: x.startDate, capacity: tpl.capacity ?? 0, capacityHeaders: tpl.capacityHeaders, capacityHeelers: tpl.capacityHeelers, venue: tpl.venue, city: tpl.city,
                description: "", paymentInfo: tpl.paymentInfo, eventTime: "", opensMode: "publish", opensOn: "", closeMode: "none", closesOn: "", disciplines: tpl.disciplines, maxRoperRating: null,
                drawType: tpl.drawType, shotsPerPackage: tpl.shotsPerPackage, maxTeamRating: tpl.maxTeamRating, rounds: rounds?.regular ?? null, shortGo: rounds?.shortGo ?? tpl.shortGo, drawLocked: false,
                cats: tpl.categories.map((c) => ({ id: "", name: c.name, fee: c.fee })),
              }}
            />
          </div>
        );
      }}
    </Gate>
  );
}

export default function NuevoEventoDeSerie(props: PageProps<"/[lang]/organizador/series/[id]/eventos/nuevo">) {
  return <Suspense fallback={<PageSkeleton />}><Page props={props} /></Suspense>;
}
