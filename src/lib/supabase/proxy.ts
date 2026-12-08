import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { RECOVERY_COOKIE, recoveryBlocksApi, recoveryHold } from "@/lib/password-reset";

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

  // KIN-838: con el enlace de recuperación y sin contraseña guardada, no se navega por la web como alguien que ya entró.
  const recovering = request.cookies.get(RECOVERY_COOKIE)?.value;
  if (!recovering) return response;
  if (recovering !== data?.claims.sub) { response.cookies.delete(RECOVERY_COOKIE); return response; } // ya no es esa sesión
  const { pathname } = request.nextUrl;
  const hold = recoveryHold(pathname);
  const blocked = recoveryBlocksApi(pathname); // KIN-877
  if (!hold && !blocked) return response;
  const answer = hold ? NextResponse.redirect(new URL(hold, request.url), 303) : NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  response.cookies.getAll().forEach((c) => answer.cookies.set(c));
  return answer;
}
