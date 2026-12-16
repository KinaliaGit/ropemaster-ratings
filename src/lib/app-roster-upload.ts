// Lógica pura de `POST /api/app/eventos/<id>/inscritos` (KIN-944): el organizador sube el roster que capturó en la app.
// Sin dependencias para poder probarla con `node --test` (ver tests/app-roster-upload.test.mjs). El contrato está en docs/SYNC_API.md.

export const CONTRACT_VERSION = 1;
export const MAX_BYTES = 64 * 1024;
export const MAX_ROPERS = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = ["header", "heeler", "both"] as const;

export type RosterInput = {
  app_id: string; name: string; email: string | null; global_id: string | null; role: (typeof ROLES)[number]; header_halves: number; heeler_halves: number;
};
export type RosterBody = { ok: true; ropers: RosterInput[] };
export type Failure = { ok: false; status: 400 | 413 | 426; code: string; error: string };
const fail = (status: Failure["status"], code: string, error: string): Failure => ({ ok: false, status, code, error });

const halvesOf = (value: unknown): number | undefined =>
  value === undefined || value === null ? 0 : typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 198 ? value : undefined;

export function parseRosterBody(text: string): RosterBody | Failure {
  if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413, "payload_too_large", "El cuerpo es demasiado grande.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail(400, "invalid_json", "El cuerpo no es un JSON válido."); }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return fail(400, "invalid_body", "El cuerpo debe ser un objeto JSON.");
  const body = data as Record<string, unknown>;
  if (body.contract_version === undefined) return fail(400, "invalid_body", "Falta contract_version.");
  if (body.contract_version !== CONTRACT_VERSION) return fail(426, "version_unsupported", `Esta web habla la versión ${CONTRACT_VERSION} del contrato. Actualiza la app.`);
  const list = body.ropers;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_ROPERS) return fail(400, "invalid_body", `ropers debe ser una lista de 1 a ${MAX_ROPERS} personas.`);

  const seen = new Set<string>();
  const ropers: RosterInput[] = [];
  for (const [index, item] of list.entries()) {
    const at = `ropers[${index}]`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) return fail(400, "invalid_body", `${at} debe ser un objeto.`);
    const r = item as Record<string, unknown>;
    if (typeof r.app_id !== "string" || !UUID.test(r.app_id)) return fail(400, "invalid_field", `${at}.app_id debe ser un UUID.`);
    const appId = r.app_id.toLowerCase();
    if (seen.has(appId)) return fail(400, "invalid_field", `${at}.app_id está repetido.`);
    seen.add(appId);
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 120) : "";
    if (!name) return fail(400, "invalid_field", `${at}.name es obligatorio.`);
    if (r.email !== undefined && r.email !== null && typeof r.email !== "string") return fail(400, "invalid_field", `${at}.email debe ser texto.`);
    const email = typeof r.email === "string" ? r.email.trim().toLowerCase().slice(0, 254) : "";
    if (r.global_id !== undefined && r.global_id !== null && (typeof r.global_id !== "string" || !UUID.test(r.global_id))) return fail(400, "invalid_field", `${at}.global_id debe ser un UUID.`);
    const role = ROLES.find((x) => x === r.role);
    if (!role) return fail(400, "invalid_field", `${at}.role debe ser header, heeler o both.`);
    const header = halvesOf(r.header_halves);
    const heeler = halvesOf(r.heeler_halves);
    if (header === undefined || heeler === undefined) return fail(400, "invalid_field", `${at}: los medios paquetes deben ser enteros de 0 a 198.`);
    ropers.push({ app_id: appId, name, email: email || null, global_id: typeof r.global_id === "string" ? r.global_id.toLowerCase() : null, role, header_halves: header, heeler_halves: heeler });
  }
  return { ok: true, ropers };
}

export type RosterRow = { outcome: "ok" | "not_found" | "event_finished" | "several_categories"; results?: unknown };

export function buildRosterResponse(row: RosterRow, eventId: string): { status: 200 | 404 | 409 | 422; body: Record<string, unknown> } {
  switch (row.outcome) {
    case "ok": return { status: 200, body: { contract_version: CONTRACT_VERSION, event_id: eventId, results: row.results ?? [] } };
    case "event_finished": return { status: 409, body: { code: "event_finished", error: "El evento ya terminó o tiene los resultados cerrados: no se agregan inscritos." } };
    case "several_categories": return { status: 422, body: { code: "several_categories", error: "El evento tiene varias categorías: inscribe desde la web." } };
    default: return { status: 404, body: { code: "event_not_found", error: "El evento no existe o no es tuyo." } };
  }
}
