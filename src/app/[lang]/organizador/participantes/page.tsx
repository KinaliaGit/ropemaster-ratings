import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Gate } from "@/components/Gate";
import { OrgParticipantsTable } from "@/components/OrgParticipantsTable";
import { AddParticipantForm } from "@/components/AddParticipantForm";
import { listDirectory } from "@/lib/data/directory";
import { parseParticipantsQuery } from "@/lib/participants-query";
import { ACTIVE_DISCIPLINES } from "@/lib/disciplines";
import { getDictionary, resolveLang } from "@/lib/i18n";

async function Page({ props }: { props: PageProps<"/[lang]/organizador/participantes"> }) {
  const lang = await resolveLang(props.params);
  const sp = await props.searchParams;
  const query = parseParticipantsQuery((k) => sp[k]);
  const t = getDictionary(lang);
  const d = t.org.dir;
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/participantes`}>
      {async (s) => {
        // Solo organizadores verificados (o admin) ven correos; la base devuelve vacío a cualquier otro.
        const canSee = s.verified || s.isAdmin;
        const { rows, total, page } = canSee ? await listDirectory(lang, { verified: d.verified, unclaimed: d.unclaimed }, query) : { rows: [], total: 0, page: 1 };
        return (
          <>
            <div className="page">
              <h1 className="text-3xl font-semibold">{d.title}</h1>
              <p className="mt-1 text-sm text-muted">{d.blurb}</p>
              {!canSee
                ? <div role="note" className="mt-6 rounded-2xl border border-line bg-sand p-4 text-sm"><p className="font-semibold">{s.license === "expired" ? t.org.license.expiredTitle : t.org.license.noneTitle}</p><p className="mt-1 text-muted">{s.license === "expired" ? t.org.license.expiredText : t.org.license.noneText}</p></div>
                : <>
                    <AddParticipantForm l={{ title: d.addTitle, blurb: d.addBlurb, name: d.addName, email: d.addEmail, emailHint: d.addEmailHint, consent: d.addConsent, btn: d.addBtn, added: d.added, duplicate: d.duplicate, errors: d.errors }} />
                    {total === 0 && !query.q && !query.perfil
                      ? <p className="mt-6 rounded-2xl bg-sand p-6 text-center text-muted">{d.empty}</p>
                      : <OrgParticipantsTable rows={rows} total={total} query={{ ...query, page }} l={{ all: d.all, verified: d.verifiedPlural, unclaimed: d.unclaimedPlural, pager: t.common.pager, search: d.search, noResults: t.people.noResults, name: d.name, email: d.email, ratingHeads: ACTIVE_DISCIPLINES.map((x) => t.disc[x.id].label), events: d.events, wins: d.wins, profile: d.profile }} />}
                  </>}
            </div>
          </>
        );
      }}
    </Gate>
  );
}

export default function ParticipantesOrg(props: PageProps<"/[lang]/organizador/participantes">) {
  return <Suspense fallback={<PageSkeleton />}><Page props={props} /></Suspense>;
}
