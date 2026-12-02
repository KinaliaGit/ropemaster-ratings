import { createServerSupabase } from "@/lib/supabase/server";
import { mergeActivity, type ActivityItem, type ActivityType } from "@/lib/activity";

// KIN-747: actividad de TODOS los eventos del organizador. Se lee con su sesión y filtrando por sus eventos: la base también le deja ver sus
// propias inscripciones en eventos de otros, y eso no es actividad suya como organizador.
type Row = {
  id: string; roper_id: string; amount_cents?: number; payment_method?: string | null; created_at?: string; paid_at?: string; removed_at?: string;
  marked_by?: string | null; removed_by?: string | null; changed_at?: string; changed_by?: string | null; from_role?: "header" | "heeler"; to_role?: "header" | "heeler";
  events: { slug: string | null; name: string; timezone: string } | null; ropers: { full_name: string } | null;
};

const JOIN = "events!inner(slug, name, timezone), ropers!inner(full_name)";
const SOURCES = {
  inscripcion: { table: "registrations", columns: "id, roper_id, amount_cents, created_at", at: "created_at" },
  pago: { table: "registrations", columns: "id, roper_id, amount_cents, payment_method, paid_at, marked_by", at: "paid_at" },
  rol: { table: "registration_role_changes", columns: "id, roper_id, from_role, to_role, changed_at, changed_by", at: "changed_at" },
  baja: { table: "registration_removals", columns: "id, roper_id, amount_cents, removed_at, removed_by", at: "removed_at" },
} as const;

export async function listActivity(organizerId: string, f: { type: ActivityType | ""; event: string; shown: number }) {
  const supabase = await createServerSupabase();
  const types = f.type ? [f.type] : (Object.keys(SOURCES) as ActivityType[]);
  const lists = await Promise.all(types.map(async (type): Promise<ActivityItem[]> => {
    const source = SOURCES[type];
    let q = supabase.from(source.table).select(`${source.columns}, ${JOIN}`).eq("events.organizer_id", organizerId);
    if (type === "pago") q = q.eq("payment_status", "pagado").not("paid_at", "is", null);
    if (f.event) q = q.eq("events.slug", f.event);
    const { data, error } = await q.order(source.at, { ascending: false }).limit(f.shown + 1);
    // Si la migración 0068 aún no está aplicada, se muestra el resto de la actividad en lugar de fallar toda la pantalla.
    if (error && type === "rol" && ["42P01", "PGRST205"].includes(error.code)) return [];
    if (error) throw new Error(`No se pudo leer la actividad: ${error.message}`);
    return ((data ?? []) as unknown as Row[]).filter((r) => r.events?.slug).map((r) => ({
      id: `${type}-${r.id}`, type, at: r[source.at] as string, who: r.ropers?.full_name ?? "—", roperId: r.roper_id,
      eventSlug: r.events!.slug as string, eventName: r.events!.name, timezone: r.events!.timezone,
      by: r.marked_by ?? r.removed_by ?? r.changed_by ?? null, amountCents: type === "pago" ? r.amount_cents ?? null : null, method: type === "pago" ? r.payment_method ?? null : null,
      roles: r.from_role && r.to_role ? { from: r.from_role, to: r.to_role } : null,
    }));
  }));
  return mergeActivity(lists, f.shown);
}
