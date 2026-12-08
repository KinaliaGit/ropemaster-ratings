import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LEGACY_RECOVERY_COOKIE } from "@/lib/password-reset";

// Renueva la sesión de Supabase antes de que cargue la página (los Server Components no pueden escribir cookies).
// Si la persona no tiene cookies de sesión, no hace nada (cero costo para visitantes anónimos).
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims(); // verifica el token y, si caducó, lo renueva (y fija las cookies nuevas)

  // KIN-877: antes el enlace de recuperación iniciaba sesión. Quien lo dejó a medias no debe quedarse dentro sin haber cambiado la contraseña.
  const legacy = request.cookies.get(LEGACY_RECOVERY_COOKIE)?.value;
  if (!legacy) return response;
  if (legacy === data?.claims.sub) await supabase.auth.signOut({ scope: "local" });
  response.cookies.delete(LEGACY_RECOVERY_COOKIE);
  return response;
}
