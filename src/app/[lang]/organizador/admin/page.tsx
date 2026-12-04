import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Gate } from "@/components/Gate";
import { Pager } from "@/components/Pager";
import { ListSearch } from "@/components/ListSearch";
import { parseSearch } from "@/lib/search";
import { normalize } from "@/lib/registration-filter";
import { TABLE_PAGE_SIZE, paginate, parsePage } from "@/lib/pagination";
import { setOrganizerVerified } from "@/lib/admin-actions";
import { listOrganizersForAdmin, type OrganizerRow } from "@/lib/data/directory";
import { fmtDate } from "@/lib/format";
import { getDictionary, resolveLang } from "@/lib/i18n";
import type { Lang } from "@/lib/format";

function Table({ rows: all, lang, a, verify, page, query, pager, href }: { rows: OrganizerRow[]; lang: Lang; a: ReturnType<typeof getDictionary>["org"]["admin"]; verify: boolean; page: number; query: string; pager: ReturnType<typeof getDictionary>["common"]["pager"]; href: (page: number) => string }) {
  const at = paginate(all.length, page);
  const rows = all.slice(at.start, at.end);
  if (!all.length) return <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{a.none}</p>;
  const lic = (o: OrganizerRow) => (!o.licenseUntil ? a.noLicense : o.licenseUntil === "infinity" ? a.licenseNoExpiry : new Date(o.licenseUntil) > new Date() ? `${a.licenseUntil} ${fmtDate(o.licenseUntil.slice(0, 10), lang)}` : a.licenseExpired);
  const button = (o: OrganizerRow) => (
    <form action={setOrganizerVerified}>
      <input type="hidden" name="lang" value={lang} /><input type="hidden" name="target" value={o.userId} /><input type="hidden" name="value" value={verify ? "true" : "false"} /><input type="hidden" name="query" value={query} />
      <button className={verify ? "min-h-9 rounded-full bg-brand px-4 text-xs font-medium text-white hover:bg-brand-hot" : "min-h-9 rounded-full border border-line px-4 text-xs font-medium hover:border-ink"}>{verify ? a.verify : a.revoke}</button>
    </form>
  );
  return (
    <>
    {/* Celular: una tarjeta por organizador. */}
    <div className="mt-3 space-y-3 sm:hidden">
      {rows.map((o) => (
        <div key={o.userId} className="card p-4">
          <p className="font-semibold">{o.name}</p>
          <p className="break-all text-sm text-muted">{o.email ?? "–"}</p>
          <p className="mt-1 text-sm text-muted">{a.since} {fmtDate(o.createdAt.slice(0, 10), lang)} · {lic(o)}</p>
          <div className="mt-3">{button(o)}</div>
        </div>
      ))}
    </div>
    <div className="card mt-3 hidden overflow-x-auto sm:block">
      <table className="w-full text-left text-sm">
        <thead className="bg-sand label"><tr><th className="p-3">{a.name}</th><th>{a.email}</th><th>{a.since}</th><th>{a.license}</th><th></th></tr></thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.userId} className="border-t border-line">
              <td className="p-3 font-medium">{o.name}</td>
              <td>{o.email ?? "–"}</td>
              <td className="tabular-nums">{fmtDate(o.createdAt.slice(0, 10), lang)}</td>
              <td className="text-muted">{!o.licenseUntil ? a.noLicense : o.licenseUntil === "infinity" ? a.licenseNoExpiry : new Date(o.licenseUntil) > new Date() ? `${a.licenseUntil} ${fmtDate(o.licenseUntil.slice(0, 10), lang)}` : a.licenseExpired}</td>
              <td className="pr-3 text-right">
                <form action={setOrganizerVerified}>
                  <input type="hidden" name="lang" value={lang} /><input type="hidden" name="target" value={o.userId} /><input type="hidden" name="value" value={verify ? "true" : "false"} /><input type="hidden" name="query" value={query} />
                  <button className={verify ? "min-h-9 rounded-full bg-brand px-4 text-xs font-medium text-white hover:bg-brand-hot" : "min-h-9 rounded-full border border-line px-4 text-xs font-medium hover:border-ink"}>{verify ? a.verify : a.revoke}</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <Pager at={at} l={pager} href={href} />
    </>
  );
}

async function Page(props: PageProps<"/[lang]/organizador/admin">) {
  const lang = await resolveLang(props.params);
  const sp = await props.searchParams;
  const t = getDictionary(lang);
  const a = t.org.admin;
  // Cada tabla lleva su página en la dirección: ?pend=2&ver=3.
  const pages = { pend: parsePage(sp.pend), ver: parsePage(sp.ver) };
  const q = parseSearch(sp.q);
  const query = new URLSearchParams({ pend: String(pages.pend), ver: String(pages.ver) }).toString();
  const href = (key: "pend" | "ver") => (page: number) => `/${lang}/organizador/admin?${new URLSearchParams({ pend: String(pages.pend), ver: String(pages.ver), ...(q ? { q } : {}), [key]: String(page) })}`;
  return (
    <Gate lang={lang} role="organizador" next={`/${lang}/organizador/admin`}>
      {async (s) => {
        if (!s.isAdmin) redirect(`/${lang}/organizador`);
        const { organizers, audit } = await listOrganizersForAdmin();
        const found = organizers.filter((o) => normalize(`${o.name} ${o.email ?? ""}`).includes(normalize(q)));
        return (
          <>
            <div className="page">
              <h1 className="text-3xl font-semibold">{a.title}</h1>
              <p className="mt-1 text-sm text-muted">{a.blurb}</p>
              {sp.error === "1" && <p role="alert" className="mt-4 rounded-2xl bg-sand p-4 text-sm font-medium">{a.error}</p>}
              {(organizers.length > TABLE_PAGE_SIZE || q) && <ListSearch action={`/${lang}/organizador/admin`} query={q} placeholder={a.search} />}
              <h2 className="mt-8 text-xl font-semibold">{a.pending}</h2>
              <Table rows={found.filter((o) => !o.verified)} lang={lang} a={a} verify page={pages.pend} query={query} pager={t.common.pager} href={href("pend")} />
              <h2 className="mt-8 text-xl font-semibold">{a.verifiedTitle}</h2>
              <Table rows={found.filter((o) => o.verified)} lang={lang} a={a} verify={false} page={pages.ver} query={query} pager={t.common.pager} href={href("ver")} />
              <h2 className="mt-8 text-xl font-semibold">{a.audit}</h2>
              {audit.length === 0 ? <p className="mt-3 text-sm text-muted">{a.auditNone}</p> : (
                <ul className="mt-3 space-y-1 text-sm">
                  {audit.map((r) => <li key={r.id}><span className="tabular-nums text-muted">{fmtDate(r.at.slice(0, 10), lang)}</span> · {r.admin} {r.action === "verify" ? a.actionVerify : a.actionRevoke} {r.target}</li>)}
                </ul>
              )}
            </div>
          </>
        );
      }}
    </Gate>
  );
}

export default function AdminPage(props: PageProps<"/[lang]/organizador/admin">) {
  return <Suspense fallback={<PageSkeleton />}><Page {...props} /></Suspense>;
}
