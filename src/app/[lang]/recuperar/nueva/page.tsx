import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { cancelRecovery, setNewPassword } from "@/lib/auth-actions";
import { getDictionary, resolveLang } from "@/lib/i18n";
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/password-reset";
import { hasPendingRecovery } from "@/lib/recovery";
import { createServerSupabase } from "@/lib/supabase/server";

const field = "mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 outline-none focus:border-ink";

// Elegir la contraseña nueva (KIN-601). Se llega por el enlace del correo, que deja un permiso pendiente (no una sesión, KIN-877); sin él ni sesión se pide otro.
async function Form({ props }: { props: PageProps<"/[lang]/recuperar/nueva"> }) {
  await connection();
  const lang = await resolveLang(props.params);
  if (!(await hasPendingRecovery()) && !(await (await createServerSupabase()).auth.getUser()).data.user) redirect(`/${lang}/recuperar?error=expired`);
  const r = getDictionary(lang).recovery;
  const sp = await props.searchParams;
  const errors: Record<string, string> = { short: r.errorShort, long: r.errorLong, mismatch: r.errorMismatch, same: r.errorSame, weak: r.errorWeak };
  return (
    <div className="page-narrow">
      <h1 className="text-3xl font-semibold">{r.newTitle}</h1>
      <p className="mt-2 text-muted">{r.newIntro}</p>
      {typeof sp.error === "string" && <p id="form-error" role="alert" className="notice notice-error mt-4">{errors[sp.error] ?? r.errorGeneric}</p>}
      <form action={setNewPassword} className="card mt-4 space-y-4 p-6">
        <input type="hidden" name="lang" value={lang} />
        <label className="block text-sm font-medium">{r.newPassword}<input required type="password" name="password" autoComplete="new-password" aria-invalid={sp.error ? true : undefined} aria-describedby={sp.error ? "form-error" : undefined} minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} className={field} /></label>
        <label className="block text-sm font-medium">{r.confirmPassword}<input required type="password" name="confirm" autoComplete="new-password" aria-invalid={sp.error ? true : undefined} aria-describedby={sp.error ? "form-error" : undefined} minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} className={field} /></label>
        <button className="btn btn-primary w-full">{r.save}</button>
      </form>
      <form action={cancelRecovery} className="mt-4 text-center">
        <input type="hidden" name="lang" value={lang} />
        <button className="inline-block py-2 text-sm font-medium text-brand-hot hover:text-ink">{r.cancel}</button>
      </form>
    </div>
  );
}

export default function NuevaContrasena(props: PageProps<"/[lang]/recuperar/nueva">) {
  return <Suspense fallback={<PageSkeleton />}><Form props={props} /></Suspense>;
}
