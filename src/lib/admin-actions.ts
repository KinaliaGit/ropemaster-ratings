"use server";
import { parsePage } from "@/lib/pagination";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Verificar o revocar a un organizador. Solo administradores: la verificación real la hace la función de la base
// (admin_set_organizer_verified), que vuelve a comprobar que quien llama es admin y deja el registro de auditoría.
export async function setOrganizerVerified(formData: FormData) {
  const lang = formData.get("lang") === "en" ? "en" : "es";
  const s = await getSession();
  const target = formData.get("target");
  if (!s?.isAdmin || typeof target !== "string" || !UUID.test(target)) redirect(`/${lang}/organizador`);
  const value = formData.get("value") === "true";
  const { error } = await (await createServerSupabase()).rpc("admin_set_organizer_verified", { target, value });
  // KIN-847: se vuelve a las mismas páginas de las tablas; solo se aceptan sus dos números.
  const asked = new URLSearchParams(String(formData.get("query") ?? ""));
  const back = new URLSearchParams(["pend", "ver"].filter((k) => parsePage(asked.get(k) ?? "") > 1).map((k) => [k, asked.get(k)!]));
  if (error) back.set("error", "1");
  redirect(`/${lang}/organizador/admin${back.size ? `?${back}` : ""}`);
}
