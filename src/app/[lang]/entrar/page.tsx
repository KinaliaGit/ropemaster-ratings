import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { RoleToggle } from "@/components/RoleToggle";
import { signIn } from "@/lib/auth-actions";
import { getDictionary, resolveLang } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import { signedInDestination } from "@/lib/sign-in";

const field = "mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 outline-none focus:border-ink";

async function Form({ props }: { props: PageProps<"/[lang]/entrar"> }) {
  const lang = await resolveLang(props.params);
  const t = getDictionary(lang);
  const a = t.auth;
  const sp = await props.searchParams;
  // KIN-877: con sesión abierta no se muestra el formulario (junto al menú y los avisos de esa cuenta parecía que se había entrado con la otra).
  const session = await getSession();
  if (session) redirect(signedInDestination(lang, session.role, sp.role, sp.next));
  const next = typeof sp.next === "string" ? sp.next : "";
  const role = sp.role === "participante" ? "participante" : "organizador";
  const q = (r: string) => `/${lang}/entrar?role=${r}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  const errors: Record<string, string> = { invalid: a.errorInvalid, role: a.errorRoleOrganizer, unconfirmed: a.errorUnconfirmed, confirm: a.errorConfirm };
  return (
    <div className="page-narrow">
      <h1 className="text-3xl font-semibold">{a.signInTitle}</h1>
      {typeof sp.error === "string" && <p id="form-error" role="alert" className="notice notice-error mt-4">{errors[sp.error] ?? a.errorGeneric}</p>}
      {next && !sp.error && <p className="mt-4 rounded-xl bg-brand-soft p-3 text-sm">{a.needAccount}</p>}

      <RoleToggle role={role} href={q} labels={{ organizador: a.organizer, participante: a.participant }} />
      <form action={signIn} className="card mt-4 space-y-4 p-6">
        <p className="label">{role === "organizador" ? a.organizerAccess : a.participantAccess}</p>
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="role" value={role} />
        <input type="hidden" name="next" value={next} />
        <label className="block text-sm font-medium">{a.email}<input required type="email" name="email" autoComplete="email" aria-invalid={sp.error ? true : undefined} aria-describedby={sp.error ? "form-error" : undefined} className={field} /></label>
        <label className="block text-sm font-medium">{a.password}<input required type="password" name="password" autoComplete="current-password" aria-invalid={sp.error ? true : undefined} aria-describedby={sp.error ? "form-error" : undefined} className={field} /></label>
        <button className="btn btn-primary w-full">{a.signInBtn}</button>
        <p className="text-center text-sm"><Link href={`/${lang}/recuperar?role=${role}`} className="inline-block py-2 font-medium text-brand-hot hover:text-ink">{t.recovery.forgot}</Link></p>
      </form>
      <p className="mt-6 text-center text-sm text-muted">{a.firstTime} <Link href={`/${lang}/registro?role=${role}`} className="font-medium text-brand-hot hover:text-ink">{a.createAccount}</Link></p>
    </div>
  );
}

export default function Entrar(props: PageProps<"/[lang]/entrar">) {
  return <Suspense fallback={<PageSkeleton />}><Form props={props} /></Suspense>;
}
