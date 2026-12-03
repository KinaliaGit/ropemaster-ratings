import { createServerSupabase } from "@/lib/supabase/server";
import { ACTIVE_DISCIPLINES } from "@/lib/disciplines";
import { fmtRating } from "@/lib/people";
import { TABLE_PAGE_SIZE } from "@/lib/pagination";
import { likePattern, type ParticipantsQuery } from "@/lib/participants-query";
import { directorySearch, wordStartPattern } from "@/lib/roper-directory";
import type { OrgRow } from "@/components/OrgParticipantsTable";

type Row = {
  email: string | null; claimed: boolean;
  ropers: { id: string; full_name: string; roper_ratings: { discipline: string; rating: number | string; events_count: number; wins: number }[] } | null;
};

// Directorio con correos. Solo responde a organizadores verificados y administradores: la base devuelve vacío a cualquier otro.
// Busca y filtra EN LA BASE y trae solo lo que se muestra, para que funcione con miles de lazadores.
export async function listDirectory(lang: "es" | "en", labels: { verified: string; unclaimed: string }, query: ParticipantsQuery): Promise<{ rows: OrgRow[]; total: number; page: number }> {
  const db = await createServerSupabase();
  const run = async (by: "name" | "email", page: number): Promise<{ data: Row[]; total: number; page: number }> => {
    let select = db.from("roper_contacts")
      .select("email, claimed, ropers!inner(id, full_name, roper_ratings(discipline, rating, events_count, wins))", { count: "exact" });
    if (query.perfil) select = select.eq("claimed", query.perfil === "verificados");
    if (query.q && by === "email") select = select.ilike("email", likePattern(query.q));
    else if (query.q) {
      const search = directorySearch(query.q);
      if ("rm" in search) select = select.eq("ropers.rm_number", search.rm);
      else for (const word of search.words) select = select.filter("ropers.full_name", "imatch", wordStartPattern(word));
    }
    const { data, error, count } = await select.order("created_at", { ascending: false }).order("roper_id").range((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE - 1);
    if (error?.code === "PGRST103" && page > 1) return run(by, 1); // esa página ya no existe
    if (error) throw new Error(`No se pudo leer el directorio: ${error.message}`);
    return { data: data as unknown as Row[], total: count ?? 0, page };
  };
  // Nombre y correo están en tablas distintas: con «@» se busca el correo; si no, el nombre y, sin resultados, el correo (3 letras o más).
  let found = await run(query.q.includes("@") ? "email" : "name", query.page);
  if (found.total === 0 && !query.q.includes("@") && query.q.length >= 3) found = await run("email", query.page);
  const rows = found.data.filter((r) => r.ropers).map((r) => {
    const ratings = r.ropers!.roper_ratings;
    const main = ratings.find((x) => x.discipline === ACTIVE_DISCIPLINES[0].id);
    return {
      id: r.ropers!.id, href: `/${lang}/participantes/${r.ropers!.id}`, name: r.ropers!.full_name, email: r.email ?? "–",
      ratings: ACTIVE_DISCIPLINES.map((d) => { const x = ratings.find((y) => y.discipline === d.id); return x ? fmtRating(Number(x.rating)) : "–"; }),
      events: main?.events_count ?? 0, wins: main?.wins ?? 0, profile: r.claimed ? `${labels.verified} ✓` : labels.unclaimed,
    };
  });
  return { rows, total: found.total, page: found.page };
}

export type OrganizerRow = { userId: string; name: string; email: string | null; verified: boolean; licenseUntil: string | null; createdAt: string };
export type AuditRow = { id: string; admin: string; target: string; action: "verify" | "revoke"; at: string };

// Organizadores y auditoría para la pantalla de administración (la base solo lo deja ver a administradores).
export async function listOrganizersForAdmin(): Promise<{ organizers: OrganizerRow[]; audit: AuditRow[] }> {
  const supabase = await createServerSupabase();
  const [orgs, audit] = await Promise.all([
    supabase.from("profiles").select("user_id, display_name, email, organizer_verified, license_valid_until, created_at").eq("role", "organizador")
      .order("organizer_verified", { ascending: true }).order("created_at", { ascending: false }).limit(500),
    supabase.from("admin_audit").select("id, admin_id, target_user_id, action, created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  if (orgs.error) throw new Error(`No se pudieron leer los organizadores: ${orgs.error.message}`);
  const organizers = (orgs.data ?? []).map((p) => ({ userId: p.user_id, name: p.display_name, email: p.email, verified: p.organizer_verified, licenseUntil: p.license_valid_until, createdAt: p.created_at }));
  const names = new Map(organizers.map((o) => [o.userId, o.name]));
  return {
    organizers,
    audit: (audit.data ?? []).map((a) => ({ id: a.id, admin: names.get(a.admin_id) ?? "—", target: names.get(a.target_user_id) ?? "—", action: a.action, at: a.created_at })),
  };
}
