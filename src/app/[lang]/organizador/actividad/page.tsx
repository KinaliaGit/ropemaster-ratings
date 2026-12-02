import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink";
import { Gate } from "@/components/Gate";
import { PageSkeleton } from "@/components/PageSkeleton";
import { PickerMenu } from "@/components/PickerMenu";
import { ACTIVITY_MAX, ACTIVITY_PAGE, ACTIVITY_TYPES, activityWhen, parseActivityShown, parseActivityType, type ActivityType } from "@/lib/activity";
import { listActivity } from "@/lib/data/activity";
import { listOrganizerEvents } from "@/lib/data/events";
import { mxn, type Lang } from "@/lib/format";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Session } from "@/lib/session";
import type { Dict } from "@/dictionaries/es";

const TONE: Record<ActivityType, string> = { inscripcion: "bg-brand-soft text-brand-hot", pago: "bg-emerald-50 text-emerald-800", rol: "bg-sand text-ink", baja: "bg-red-50 text-red-700" };

// KIN-747: «quién hizo qué» en todos los eventos del organizador, con filtros por evento y por tipo.
async function List({ s, lang, t, event, type, shown }: { s: Session; lang: Lang; t: Dict; event: string; type: ActivityType | ""; shown: number }) {
  const a = t.org.activity;
  const [events, page] = await Promise.all([listOrganizerEvents(s.id), listActivity(s.id, { type, event, shown }).catch(() => null)]);
  const base = `/${lang}/organizador/actividad`;
  const href = (next: { event?: string; type?: string; n?: number }) => {
    const q = new URLSearchParams();
    const e = next.event ?? event, ty = next.type ?? type;
    if (e) q.set("evento", e);
    if (ty) q.set("tipo", ty);
    if (next.n) q.set("n", String(next.n));
    return q.size ? `${base}?${q}` : base;
  };
  const current = events.find((e) => e.id === event);
  return (
    <div className="page">
      <BackLink href={`/${lang}/organizador`}>{t.nav.panel}</BackLink>
      <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">{a.title}</h1>
      <div className="relative mt-4 flex flex-wrap gap-2">
        <PickerMenu key={`e:${event}`} align="row" label={a.event} value={current?.name ?? a.allEvents} current={event}
          options={[{ key: "", name: a.allEvents, href: href({ event: "" }) }, ...events.map((e) => ({ key: e.id, name: e.name, href: href({ event: e.id }) }))]} />
        <PickerMenu key={`t:${type}`} align="row" label={a.type} value={type ? a.types[type] : a.allTypes} current={type}
          options={[{ key: "", name: a.allTypes, href: href({ type: "" }) }, ...ACTIVITY_TYPES.map((k) => ({ key: k, name: a.types[k], href: href({ type: k }) }))]} />
      </div>

      {page === null ? <p role="alert" className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800">{a.loadError}</p>
        : page.items.length === 0 ? <p className="mt-4 rounded-2xl bg-sand p-6 text-center text-muted">{event || type ? a.noMatch : a.empty}</p>
          : (
            <ul className="card mt-4 divide-y divide-line px-4">
              {page.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-1">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold"><Link href={`/${lang}/participantes/${i.roperId}`} className="inline-block py-1.5 hover:text-brand-hot">{i.who}</Link></p>
                    <p className="break-words text-xs text-muted">
                      <Link href={`/${lang}/organizador/eventos/${i.eventSlug}`} className="inline-block py-2 hover:text-brand-hot">{i.eventName}</Link>
                      {" · "}<time dateTime={i.at}>{activityWhen(i.at, i.timezone, lang, a)}</time>
                      {i.roles && ` · ${t.roles[i.roles.from]} → ${t.roles[i.roles.to]}`}
                      {i.amountCents !== null && ` · ${mxn(i.amountCents / 100, lang).replace(" MXN", "")}${i.method ? ` ${(t.pay.method as Record<string, string>)[i.method]?.toLowerCase() ?? ""}` : ""}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${TONE[i.type]}`}>{a.badge[i.type]}</span>
                </li>
              ))}
            </ul>
          )}
      {page?.more && shown < ACTIVITY_MAX && (
        <div className="mt-4 text-center"><Link href={href({ n: shown + ACTIVITY_PAGE })} scroll={false} className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-6 text-sm font-medium hover:border-ink">{t.people.loadMore}</Link></div>
      )}
    </div>
  );
}

async function Page({ props }: { props: PageProps<"/[lang]/organizador/actividad"> }) {
  const lang = await resolveLang(props.params);
  const t = getDictionary(lang);
  const sp = await props.searchParams;
  const event = typeof sp.evento === "string" ? sp.evento.slice(0, 80) : "";
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/actividad`}>
      {(s) => <List s={s} lang={lang} t={t} event={event} type={parseActivityType(sp.tipo)} shown={parseActivityShown(sp.n)} />}
    </Gate>
  );
}

export default function ActividadPage(props: PageProps<"/[lang]/organizador/actividad">) {
  return <Suspense fallback={<PageSkeleton />}><Page props={props} /></Suspense>;
}
