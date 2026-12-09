// Lógica pura de subir y actualizar series desde la app (KIN-924, parte C de KIN-912). Sin dependencias para probarla con `node --test`
// (tests/app-series-upload.test.mjs). Contrato en docs/SYNC_API.md.
//   POST  /api/app/series        { contract_version, series: { app_id, name, start_date, end_date } }   -> 201 creada / 200 ya existía
//   PATCH /api/app/series/<id>   { contract_version, force?, changes: { name|start_date|end_date: { from, to } } }
// La plantilla de la serie es solo de la web: nunca viaja. Nada se publica ni cambia de visibilidad.
// Constantes y `slugFrom` repetidos de app-event-upload.ts a propósito: node --test no resuelve imports sin extensión y tsc no admite `.ts`.
const CONTRACT_VERSION = 1;
const MAX_BYTES = 8 * 1024;
function slugFrom(name: string, suffix: string, fallback: string): string {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || fallback;
  return `${base}-${suffix}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SeriesFailure = { ok: false; status: 400 | 413 | 426; code: string; error: string };
const fail = (status: SeriesFailure["status"], code: string, error: string): SeriesFailure => ({ ok: false, status, code, error });

const isRealDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

function readBody(text: string): Record<string, unknown> | SeriesFailure {
  if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413, "payload_too_large", "El cuerpo es demasiado grande.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail(400, "invalid_json", "El cuerpo no es un JSON válido."); }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return fail(400, "invalid_body", "El cuerpo debe ser un objeto JSON.");
  const body = data as Record<string, unknown>;
  if (body.contract_version === undefined) return fail(400, "invalid_body", "Falta contract_version.");
  if (body.contract_version !== CONTRACT_VERSION) return fail(426, "version_unsupported", `Esta web habla la versión ${CONTRACT_VERSION} del contrato. Actualiza la app.`);
  return body;
}
const isFailure = (value: Record<string, unknown> | SeriesFailure): value is SeriesFailure => (value as SeriesFailure).ok === false;

export type SeriesUploadInput = { app_id: string; slug: string; name: string; start_date: string; end_date: string };

export function parseUploadSeriesBody(text: string, suffix: () => string = () => Math.random().toString(36).slice(2, 6).padEnd(4, "0")): { ok: true; series: SeriesUploadInput } | SeriesFailure {
  const body = readBody(text);
  if (isFailure(body)) return body;
  const s = body.series;
  if (typeof s !== "object" || s === null || Array.isArray(s)) return fail(400, "invalid_body", "Falta series.");
  const row = s as Record<string, unknown>;
  if (typeof row.app_id !== "string" || !UUID.test(row.app_id)) return fail(400, "invalid_field", "series.app_id debe ser un UUID.");
  const name = typeof row.name === "string" ? row.name.trim().slice(0, 120) : "";
  if (name.length < 2) return fail(400, "invalid_field", "series.name es obligatorio (de 2 a 120 caracteres).");
  if (!isRealDate(row.start_date) || !isRealDate(row.end_date) || row.end_date < row.start_date) {
    return fail(400, "invalid_field", "series.start_date y series.end_date deben ser fechas AAAA-MM-DD, la de fin no antes que la de inicio.");
  }
  return { ok: true, series: { app_id: row.app_id.toLowerCase(), slug: slugFrom(name, suffix(), "serie"), name, start_date: row.start_date, end_date: row.end_date } };
}

export type UploadSeriesRow = { id: string; slug: string; created: boolean };
export const buildUploadSeriesResponse = (row: UploadSeriesRow) => ({ contract_version: CONTRACT_VERSION, created: row.created, series: { id: row.id, slug: row.slug } });

export const SERIES_UPDATABLE_FIELDS = ["name", "start_date", "end_date"] as const;
export type SeriesUpdatableField = (typeof SERIES_UPDATABLE_FIELDS)[number];
export type SeriesFieldChange = { from: string | null; to: string };

export function parseUpdateSeriesBody(text: string): { ok: true; changes: Partial<Record<SeriesUpdatableField, SeriesFieldChange>>; force: boolean } | SeriesFailure {
  const body = readBody(text);
  if (isFailure(body)) return body;
  if (body.force !== undefined && typeof body.force !== "boolean") return fail(400, "invalid_field", "force debe ser verdadero o falso.");
  const raw = body.changes;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail(400, "invalid_body", "Falta changes.");
  const keys = Object.keys(raw);
  if (keys.length === 0) return fail(400, "invalid_body", "changes no trae ningún campo.");
  const changes: Partial<Record<SeriesUpdatableField, SeriesFieldChange>> = {};
  for (const key of keys) {
    const field = SERIES_UPDATABLE_FIELDS.find((f) => f === key);
    if (!field) return fail(400, "invalid_field", `changes.${key} no se puede actualizar desde la app.`);
    const entry = (raw as Record<string, unknown>)[key];
    if (typeof entry !== "object" || entry === null || Array.isArray(entry) || !("from" in entry) || !("to" in entry)) {
      return fail(400, "invalid_field", `changes.${key} debe traer from y to.`);
    }
    const { from, to } = entry as { from: unknown; to: unknown };
    if (from !== null && typeof from !== "string") return fail(400, "invalid_field", `changes.${key}.from debe ser texto o null.`);
    if (field === "name") {
      const name = typeof to === "string" ? to.trim().slice(0, 120) : "";
      if (name.length < 2) return fail(400, "invalid_field", "changes.name.to es obligatorio (de 2 a 120 caracteres).");
      changes.name = { from, to: name };
    } else {
      if (!isRealDate(to)) return fail(400, "invalid_field", `changes.${key}.to debe ser una fecha AAAA-MM-DD.`);
      changes[field] = { from, to };
    }
  }
  return { ok: true, changes, force: body.force === true };
}

export type UpdateSeriesRow = {
  outcome: "updated" | "unchanged" | "not_found" | "changed_on_web" | "events_outside_range";
  fields?: unknown; conflicts?: unknown; first_event?: string; last_event?: string;
};

export function buildUpdateSeriesResponse(row: UpdateSeriesRow): { status: 200 | 404 | 409 | 422; body: Record<string, unknown> } {
  switch (row.outcome) {
    case "updated": return { status: 200, body: { contract_version: CONTRACT_VERSION, updated: true, fields: row.fields ?? [] } };
    case "unchanged": return { status: 200, body: { contract_version: CONTRACT_VERSION, updated: false, fields: [] } };
    case "changed_on_web": return { status: 409, body: { code: "changed_on_web", error: "Alguien cambió la serie en la web después de la última vez que la app la supo.", conflicts: row.conflicts ?? [] } };
    case "events_outside_range": return { status: 422, body: { code: "events_outside_range", error: "Las fechas nuevas dejarían fuera a eventos de la serie.", first_event: row.first_event ?? null, last_event: row.last_event ?? null } };
    default: return { status: 404, body: { code: "series_not_found", error: "La serie no existe o no es tuya." } };
  }
}

export function seriesDbFailure(message: string): { status: 400 | 409; code: string; error: string } | null {
  if (message.includes("invalid_range")) return { status: 400, code: "invalid_field", error: "La fecha de fin no puede ser anterior a la de inicio." };
  if (message.includes("event_series_slug_key")) return { status: 409, code: "slug_taken", error: "El enlace de la serie ya existe. Reintenta." };
  return null;
}
