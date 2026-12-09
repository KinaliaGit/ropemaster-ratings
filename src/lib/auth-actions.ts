"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { LEGAL } from "@/lib/legal";
import { signInError } from "@/lib/sign-in";
import { ensureProfile } from "@/lib/account";
import { parseRatingInput } from "@/lib/rating-input";
import { parseRoleChoice } from "@/lib/roles";
import { isEmailShape, resetUpdateError, validateNewPassword } from "@/lib/password-reset";
import { clearRecovery, hasPendingRecovery, openRecovery } from "@/lib/recovery";

const lang = (v: FormDataEntryValue | null) => (v === "en" ? "en" : "es");
const str = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Solo rutas internas: evita redirecciones abiertas (//otro-sitio.com o https://...).
function safeNext(next: FormDataEntryValue | null, fallback: string) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

// ---- Cuentas reales (organizadores y participantes) con correo y contraseña ----

type Role = "organizador" | "participante";
const roleOf = (v: FormDataEntryValue | null): Role => (v === "participante" ? "participante" : "organizador");
const home = (l: string, role: Role) => `/${l}/${role === "organizador" ? "organizador" : "mi-cuenta"}`;

// Entrar: el rol elegido es el espacio al que se llega. Una cuenta de organizador también puede entrar a su perfil de lazador;
// una cuenta de participante no tiene espacio de organizador (eso pasa por licencia o aprobación).
// Si es la primera vez tras confirmar el correo, aquí se crea su perfil (ensureProfile); un participante enlaza su perfil con el
// que un organizador pudo crear con su correo.
export async function signIn(formData: FormData) {
  const l = lang(formData.get("lang"));
  const role = roleOf(formData.get("role"));
  const next = str(formData.get("next"), 300);
  const back = (error: string) => redirect(`/${l}/entrar?role=${role}&error=${error}${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  const supabase = await createServerSupabase();
  // KIN-877: un intento nuevo (p. ej. desde una pestaña vieja) cierra antes la sesión de este navegador: si falla, se queda como visitante.
  await supabase.auth.signOut({ scope: "local" });
  await clearRecovery();
  const { data, error } = await supabase.auth.signInWithPassword({ email: str(formData.get("email"), 200), password: str(formData.get("password"), 100) });
  if (error || !data.user) return back(signInError(error));
  const profile = await ensureProfile(supabase, data.user);
  if (!profile || (role === "organizador" && profile.role !== "organizador")) { await supabase.auth.signOut({ scope: "local" }); return back(profile ? "role" : "invalid"); }
  redirect(safeNext(next, home(l, role)));
}

const siteOrigin = async () => {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
};

// Crea la cuenta y deja en sus metadatos el rol, el nombre y la versión de términos aceptados. Con sesión inmediata crea el perfil
// y la constancia al instante; si el proyecto exige confirmar el correo, se crean al confirmar o al entrar por primera vez (ensureProfile).
export async function registerAccount(formData: FormData) {
  const l = lang(formData.get("lang"));
  const role = roleOf(formData.get("role"));
  const fail = (error: string) => redirect(`/${l}/registro?role=${role}&error=${error}`);
  if (formData.get("accept") !== "on") return fail("terms");

  const name = str(formData.get("name"), 80);
  const email = str(formData.get("email"), 200).toLowerCase();
  const password = str(formData.get("password"), 100);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("generic");
  if (password.length < 8) return fail("password");
  // Un participante dice con qué rol compite (cabecero, pialador o ambos y su favorito). Viaja en los metadatos del registro y se guarda al crear su perfil.
  const roleChoice = role === "participante" ? parseRoleChoice(formData.get("roperRole"), formData.get("roperFavorite")) : null;
  if (role === "participante" && !roleChoice) return fail("role");
  // Y con qué rating arranca (1 a 10, un decimal). Obligatorio para participantes; se valida aquí, en el servidor, no solo en el formulario.
  const rating = role === "participante" ? parseRatingInput(formData.get("roperRating")) : null;
  if (role === "participante" && rating === null) return fail("rating");

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/confirm?lang=${l}`, data: { display_name: name, role, lang: l, terms_version: LEGAL.version, ...(roleChoice ? { roper_role: roleChoice.role, roper_favorite: roleChoice.favorite } : {}), ...(rating !== null ? { roper_rating: rating } : {}) } },
  });
  if (error) return fail(/registered|exists/i.test(error.message) ? "exists" : /password/i.test(error.message) ? "password" : "generic");
  if (!data.session || !data.user) redirect(`/${l}/registro?role=${role}&check=email&email=${encodeURIComponent(email)}`);

  const profile = await ensureProfile(supabase, data.user);
  if (!profile) {
    await supabase.auth.signOut({ scope: "local" }); // no dejar una cuenta a medias (sin perfil, sin constancia o sin participante)
    return fail("generic");
  }
  redirect(`${home(l, role)}?bienvenido=1`);
}

// Reenvía el correo de confirmación.
export async function resendConfirmation(formData: FormData) {
  const l = lang(formData.get("lang"));
  const role = roleOf(formData.get("role"));
  const email = str(formData.get("email"), 200).toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await (await createServerSupabase()).auth.resend({ type: "signup", email, options: { emailRedirectTo: `${await siteOrigin()}/auth/confirm?lang=${l}` } });
  }
  redirect(`/${l}/registro?role=${role}&check=email&resent=1&email=${encodeURIComponent(email)}`);
}

// Recuperar la contraseña (KIN-601). Pide el enlace: la respuesta es SIEMPRE la misma, tenga cuenta el correo o no (y aunque Supabase
// rechace el envío por límite), para no revelar qué correos existen. El enlace del correo lo arma la plantilla de Supabase con `token_hash`
// (funciona abierto en otro dispositivo); `redirectTo` solo sirve al formato con `code`, que hace falta en el mismo navegador.
export async function requestPasswordReset(formData: FormData) {
  const l = lang(formData.get("lang"));
  const role = roleOf(formData.get("role"));
  const email = str(formData.get("email"), 200).toLowerCase();
  if (!isEmailShape(email)) redirect(`/${l}/recuperar?role=${role}&error=email`);
  try {
    await (await createServerSupabase()).auth.resetPasswordForEmail(email, { redirectTo: `${await siteOrigin()}/auth/confirm?type=recovery&lang=${l}` });
  } catch {
    // Misma respuesta: no se enseña si el envío falló.
  }
  redirect(`/${l}/recuperar?role=${role}&sent=1`);
}

// Guarda la contraseña nueva. Con el enlace del correo (KIN-877) todavía no hay sesión: se cambia con el permiso pendiente y hasta entonces
// se inicia sesión. Cierra las otras sesiones y lo deja dentro con un aviso. Sin permiso ni sesión (enlace ya usado o vencido) se pide otro.
export async function setNewPassword(formData: FormData) {
  const l = lang(formData.get("lang"));
  const password = str(formData.get("password"), 200);
  const problem = validateNewPassword(password, str(formData.get("confirm"), 200));
  if (problem) redirect(`/${l}/recuperar/nueva?error=${problem}`);
  const supabase = await createServerSupabase();
  const recovery = (await hasPendingRecovery()) ? await openRecovery() : null;
  if (recovery === "retry") redirect(`/${l}/recuperar/nueva?error=generic`);
  if (recovery === "expired") redirect(`/${l}/recuperar?error=expired`);
  const client = recovery?.client ?? supabase; // sin enlace: alguien con su sesión normal abierta
  const user = recovery?.user ?? (await supabase.auth.getUser()).data.user;
  if (!user) redirect(`/${l}/recuperar?error=expired`);
  const { error } = await client.auth.updateUser({ password });
  if (error) redirect(`/${l}/recuperar/nueva?error=${resetUpdateError(error.message)}`);
  await client.auth.signOut({ scope: "others" });
  if (recovery) {
    await clearRecovery();
    const { data } = await recovery.client.auth.getSession();
    const opened = data.session ? await supabase.auth.setSession(data.session) : null;
    if (!opened || opened.error) redirect(`/${l}/entrar`); // la contraseña ya quedó guardada
  }
  const profile = await ensureProfile(supabase, user);
  redirect(`${home(l, profile?.role === "organizador" ? "organizador" : "participante")}?contrasena=1`);
}

// KIN-838: salir de «elegir contraseña nueva» sin cambiarla. Anula el permiso del enlace; no toca las sesiones de otros equipos.
export async function cancelRecovery(formData: FormData) {
  const recovery = (await hasPendingRecovery()) ? await openRecovery() : null;
  if (recovery && typeof recovery === "object") await recovery.client.auth.signOut({ scope: "local" });
  await (await createServerSupabase()).auth.signOut({ scope: "local" });
  await clearRecovery();
  redirect(`/${lang(formData.get("lang"))}/entrar`);
}

export async function logout(formData: FormData) {
  await (await createServerSupabase()).auth.signOut();
  await clearRecovery();
  redirect(`/${lang(formData.get("lang"))}`);
}
