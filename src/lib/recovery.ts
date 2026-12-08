import { createServerClient } from "@supabase/ssr";
import { createClient, type EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { RECOVERY_COOKIE } from "@/lib/password-reset";

// KIN-877: el enlace de recuperación NO inicia sesión en el navegador. Lo que Supabase entrega al validarlo se guarda en una cookie que solo
// lee el servidor y que solo usa la pantalla de la contraseña nueva; la sesión se abre hasta guardarla. Para el resto de la web es un visitante.
// Solo se llama desde rutas y acciones de servidor (son las que pueden escribir cookies).

const URL_ = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Una hora: lo que dura el enlace del correo. Pasado eso se pide otro.
async function keep(refreshToken: string) {
  (await cookies()).set(RECOVERY_COOKIE, refreshToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 });
}

export const hasPendingRecovery = async () => (await cookies()).has(RECOVERY_COOKIE);
export const clearRecovery = async () => { (await cookies()).delete(RECOVERY_COOKIE); };

/** Valida el enlace (formato `token_hash` o `code`) sin dejar sesión. `false` = enlace vencido o ya usado. */
export async function startRecovery(tokenHash: string | null, code: string | null): Promise<boolean> {
  const store = await cookies();
  const client = createServerClient(URL_(), KEY(), {
    cookies: {
      getAll: () => store.getAll(), // el formato `code` necesita la cookie que dejó el navegador al pedir el enlace
      // De lo que Supabase quiera guardar solo se acepta borrar esa cookie de un solo uso; la sesión nunca llega al navegador.
      setAll: (list) => list.filter((c) => c.name.includes("code-verifier") && !c.value).forEach((c) => store.set(c.name, c.value, c.options)),
    },
  });
  const type: EmailOtpType = "recovery";
  const result = tokenHash ? await client.auth.verifyOtp({ type, token_hash: tokenHash }) : code ? await client.auth.exchangeCodeForSession(code) : null;
  const token = result && !result.error ? result.data.session?.refresh_token : undefined;
  if (!token) return false;
  await keep(token);
  return true;
}

/**
 * El permiso pendiente, listo para cambiar la contraseña con él. El cliente vive solo en esta petición.
 * `expired`: ya no sirve (o no había). `retry`: Supabase no respondió; el permiso se conserva.
 */
export async function openRecovery() {
  const token = (await cookies()).get(RECOVERY_COOKIE)?.value;
  if (!token) return "expired" as const;
  const client = createClient(URL_(), KEY(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await client.auth.refreshSession({ refresh_token: token });
  if (error?.name === "AuthRetryableFetchError") return "retry" as const;
  if (error || !data.session || !data.user) { await clearRecovery(); return "expired" as const; }
  await keep(data.session.refresh_token); // Supabase cambia el permiso cada vez que se usa
  return { client, user: data.user };
}
