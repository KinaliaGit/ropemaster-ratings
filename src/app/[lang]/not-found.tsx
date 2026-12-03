import Link from "next/link";
import { Suspense } from "react";
import { InviteSignIn } from "@/components/InviteSignIn";
import { getDictionary } from "@/lib/i18n";

// KIN-624: una ruta que no existe (o un evento/perfil borrado) muestra una página amable con el botón de regreso, nunca una pantalla en blanco.
// Esta página no recibe el idioma: se muestran los dos.
const signIn = "font-medium underline hover:text-brand-hot";

export default function NotFound() {
  const es = getDictionary("es").account;
  const en = getDictionary("en").account;
  return (
    <div className="page-narrow text-center">
      <p className="label">404</p>
      <h1 className="mt-2 text-3xl font-semibold">{es.notFoundTitle}</h1>
      <p className="mt-2 text-muted">{es.notFoundText}</p>
      <p className="mt-6 text-sm text-muted">{en.notFoundTitle}. {en.notFoundText}</p>
      <p className="mt-6 text-sm" data-testid="invite-hint">{es.notFoundInvite} <Suspense fallback={<Link href="/es/entrar?role=participante" className={signIn}>{es.notFoundSignIn}</Link>}><InviteSignIn lang="es" className={signIn}>{es.notFoundSignIn}</InviteSignIn></Suspense></p>
      <p className="mt-1 text-sm text-muted">{en.notFoundInvite} <Suspense fallback={<Link href="/en/entrar?role=participante" className={signIn}>{en.notFoundSignIn}</Link>}><InviteSignIn lang="en" className={signIn}>{en.notFoundSignIn}</InviteSignIn></Suspense></p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/es" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hot">{es.notFoundBack}</Link>
        <Link href="/en" className="rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:border-ink">{en.notFoundBack}</Link>
      </div>
    </div>
  );
}
