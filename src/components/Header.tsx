import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { getMyBell, type NotificationItem } from "@/lib/data/notifications";
import { logout } from "@/lib/auth-actions";
import { NoticeBanner } from "@/components/NoticeBanner";
import { NotificationBell } from "@/components/NotificationBell";
import { InvitationPopup } from "@/components/InvitationPopup";
import { getMyInvitations } from "@/lib/data/invitations";
import { NavLinks, type NavItem } from "@/components/NavLinks";
import { AccountMenu } from "@/components/AccountMenu";
import { GuestMenu } from "@/components/GuestMenu";
import { initials, publicAvatarUrl } from "@/lib/people";
import type { Dict } from "@/dictionaries/es";
import { fmtDate, type Lang } from "@/lib/format";

async function Account({ lang, t }: { lang: Lang; t: Dict }) {
  const s = await getSession();
  if (!s) return (
    <div className="flex items-center gap-2">
      <Link href={`/${lang}/entrar`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-ink px-4 text-sm font-medium text-white transition hover:bg-brand-hot sm:min-h-0 sm:py-2">
        <span className="sm:hidden">{t.nav.signIn}</span><span className="hidden sm:inline">{t.nav.signInOrUp}</span>
      </Link>
      <GuestMenu label={t.nav.menu} items={publicItems(lang, t).map(({ href, label }) => ({ href, label }))} />
    </div>
  );
  const org = s.role === "organizador";
  // Los últimos 5 avisos para el menú de la campana (null si la consulta falla: queda el enlace a Avisos) y las invitaciones pendientes a eventos privados (KIN-753).
  const [bell, invites] = await Promise.all([getMyBell(), getMyInvitations(lang)]);
  const nt = t.notifications;
  const titleOf = (i: NotificationItem) => (i.kind === "removed" ? nt.removedTitle(i.eventName) : i.kind === "promoted" ? nt.promotedTitle(i.eventName) : nt.deletedTitle(i.eventName));
  const base = `/${lang}/organizador`;
  // En celular la barra se guarda aquí: estos enlaces solo salen en el menú en pantallas chicas. «Mi panel» ya es el primero del menú.
  const phone = barItems(lang, t, org).filter((i) => i.href !== base).map((i) => ({ href: i.href, label: i.label, className: "sm:hidden" }));
  return (
    <>
    {bell ? (
      <NotificationBell lang={lang} userId={s.id} href={`/${lang}/notificaciones`} total={bell.total} unread={bell.unread.count} latest={bell.unread.latest}
        items={bell.items.map((i) => ({ id: i.id, title: titleOf(i), dateLabel: fmtDate(i.createdAt.slice(0, 10), lang), reason: i.kind === "promoted" ? null : i.reason || null, read: i.read, refundPending: i.refundPending }))}
        labels={{ bell: nt.bell, title: nt.title, empty: nt.empty, markAll: nt.markAll, markRead: nt.markRead, isNew: nt.new, viewAll: nt.viewAll, refund: nt.refundShort, reason: nt.reason }}
        invitations={invites} inviteLabels={nt.invites} />
    ) : (
      <Link href={`/${lang}/notificaciones`} aria-label={nt.bell} className="relative mr-2 grid size-9 place-items-center rounded-full hover:bg-sand">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      </Link>
    )}
    <InvitationPopup lang={lang} items={invites} l={nt.invites} />
    <AccountMenu
      initials={initials(s.name)} photo={publicAvatarUrl(s.avatarPath)} name={s.name} roleLabel={org ? t.org.accountType : t.account.type} lang={lang}
      dashboardHref={`/${lang}/${org ? "organizador" : "mi-cuenta"}`} dashboardLabel={org ? t.nav.myPanel : t.nav.myAccount}
      // Menú corto (KIN-761): las series son una pestaña del panel y «App local» un enlace al final de él.
      extras={[...phone, ...(org ? [
        { href: `/${lang}/mi-cuenta`, label: s.hasRoper ? t.nav.myLazador : t.nav.createLazador },
      ] : [])]}
      signOutLabel={t.nav.signOut} signOut={logout}
    />
    </>
  );
}

// Enlaces de la barra. El organizador ve su panel (ahí están sus eventos), «Eventos» (la portada), el directorio de participantes y
// los pagos; los demás, las páginas públicas. Cada página vuelve a comprobar el permiso.
const publicItems = (lang: Lang, t: Dict): NavItem[] => [
  { href: `/${lang}`, label: t.nav.events, exact: true },
  { href: `/${lang}/series`, label: t.nav.series }, // KIN-867: listado público de series
  { href: `/${lang}/participantes`, label: t.nav.participants },
];

function barItems(lang: Lang, t: Dict, organizer: boolean): NavItem[] {
  if (!organizer) return publicItems(lang, t);
  const base = `/${lang}/organizador`;
  return [
    { href: base, label: t.nav.panel, except: [`${base}/pagos`] },
    { href: `/${lang}`, label: t.nav.events, exact: true }, // la portada pública de eventos
    publicItems(lang, t)[1], // Series: el listado público (la administración de series sigue siendo una pestaña del panel)
    publicItems(lang, t)[2], // Participantes: el mismo directorio que ve todo el mundo, con la info de cada lazador
    { href: `${base}/pagos`, label: t.nav.payments },
  ];
}

// En celular los enlaces van en un menú: el de la cuenta con sesión, o el ☰ sin ella.
async function Links({ lang, t }: { lang: Lang; t: Dict }) {
  const s = await getSession();
  return <div className="hidden sm:block"><NavLinks items={s ? barItems(lang, t, s.role === "organizador") : publicItems(lang, t)} /></div>;
}

// El logo lleva al inicio de cada quien: el panel para el organizador y la portada para los demás.
async function Brand({ lang, t }: { lang: Lang; t: Dict }) {
  const s = await getSession();
  return <Logo href={s?.role === "organizador" ? `/${lang}/organizador` : `/${lang}`} t={t} />;
}

function Logo({ href, t }: { href: string; t: Dict }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2.5 text-[17px] font-semibold tracking-tight">
      <Image src="/logo.png" alt="" width={32} height={32} loading="eager" className="size-8" />
      <span className="hidden min-[360px]:inline sm:hidden lg:inline">{t.common.brand}</span>
    </Link>
  );
}

// Navbar sin fondo (solo desenfoque): logo · enlaces centrados · cuenta. El idioma va en un botón flotante (LangSwitch).
export function Header({ lang, t }: { lang: Lang; t: Dict }) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-cream/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-5 sm:gap-3 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Suspense fallback={<Logo href={`/${lang}`} t={t} />}><Brand lang={lang} t={t} /></Suspense>
        <div className="md:justify-self-center"><Suspense fallback={<div className="hidden sm:block"><NavLinks items={publicItems(lang, t)} /></div>}><Links lang={lang} t={t} /></Suspense></div>
        <div className="flex items-center justify-end">
          <Suspense fallback={<span className="size-9" />}><Account lang={lang} t={t} /></Suspense>
        </div>
      </div>
      <Suspense fallback={null}><NoticeBanner lang={lang} t={t} /></Suspense>
    </header>
  );
}
