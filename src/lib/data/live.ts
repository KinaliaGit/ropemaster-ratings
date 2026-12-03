import { adminClient } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import type { LiveRow } from "@/lib/app-live";

// Lectura de la foto en vivo de un evento (KIN-787) con el permiso correcto (KIN-859). La base (`get_live_snapshot`, migración 0071) decide:
//   - evento PÚBLICO publicado o finalizado: lo lee cualquiera (aquí, con la llave de servicio, que NUNCA abre un privado: no hay sesión de nadie);
//   - evento PRIVADO: solo quien puede verlo (`can_view_event`: organizador, inscritos, en espera, invitados), y por eso se lee con SU sesión.
// Jamás se guarda en una caché compartida lo que devuelve la versión del espectador.

export type LiveRead = { row: LiveRow | null; scope: "public" | "viewer" | null };

export async function readPublicLiveRow(eventUuid: string): Promise<LiveRow | null> {
  const db = adminClient();
  if (!db) return null;
  const { data, error } = await db.rpc("get_live_snapshot", { p_event: eventUuid });
  if (error) throw new Error(`No se pudo leer la foto en vivo: ${error.message}`);
  return (data as LiveRow[] | null)?.[0] ?? null;
}

export async function readViewerLiveRow(eventUuid: string): Promise<LiveRow | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("get_live_snapshot", { p_event: eventUuid });
  if (error) throw new Error(`No se pudo leer la foto en vivo: ${error.message}`);
  return (data as LiveRow[] | null)?.[0] ?? null;
}

// Primero lo público (rápido y compartible); si no hay, lo que esta persona puede ver por ser de un evento privado. `scope` dice de cuál salió.
export async function readLiveRow(eventUuid: string, opts: { tryViewer: boolean }): Promise<LiveRead> {
  const row = await readPublicLiveRow(eventUuid);
  if (row) return { row, scope: "public" };
  if (!opts.tryViewer) return { row: null, scope: null };
  const own = await readViewerLiveRow(eventUuid);
  return own ? { row: own, scope: "viewer" } : { row: null, scope: null };
}
