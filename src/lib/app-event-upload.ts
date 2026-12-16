// Lógica pura de `POST /api/app/eventos` (KIN-648, entrega 2): la app crea un evento (y su serie) y lo sube a la web.
// Sin dependencias para poder probarla con `node --test` (ver tests/app-event-upload.test.mjs). El contrato está en docs/SYNC_API.md.
//
// Reglas: el evento nace SIEMPRE como borrador; reenviar el mismo `app_id` no duplica ni modifica nada; solo eventos de equipo (casual).
// `series` es opcional (KIN-922): sin ella el evento nace individual (sin serie), como los que se crean en la web (KIN-750).

export const CONTRACT_VERSION = 1;
export const MAX_BYTES = 8 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DRAW_TYPES = ["round_robin", "lazada_sorteada"] as const;
type DrawType = (typeof DRAW_TYPES)[number];

export type Failure = { ok: false; status: 400 | 413 | 426; code: string; error: string };
const fail = (status: Failure["status"], code: string, error: string): Failure => ({ ok: false, status, code, error });

export type SeriesInput = { id: string | null; app_id: string; slug: string; name: string; start_date: string; end_date: string };
export type EventInput = {
  app_id: string; slug: string; name: string; date: string; venue: string; disciplines: string[]; draw_type: DrawType;
  shots: number | null; rounds: number | null; max_roper_rating: number | null; max_team_rating: number | null; entry_fee_cents: number;
  // KIN-944: lo demás que la app ya sabe del evento. Todo opcional: una app anterior no lo manda y el evento nace como antes.
  city: string; capacity: number | null; capacity_headers: number | null; capacity_heelers: number | null; short_go: boolean;
  lazada_allowed_halves: number[] | null; lazada_halves_enabled: boolean;
};
export type UploadEventBody = { ok: true; event: EventInput; series: SeriesInput | null };

const isRealDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const textOf = (value: unknown, max: number): string | null => (typeof value === "string" ? value.trim().slice(0, max) : null);

// Mismo formato de enlace que la web (nombre sin acentos + sufijo al azar), pero recibe el sufijo para poder probarlo.
export function slugFrom(name: string, suffix: string, fallback: string): string {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || fallback;
  return `${base}-${suffix}`;
}
const randomSuffix = () => Math.random().toString(36).slice(2, 6).padEnd(4, "0");

/** Número con un decimal entre 0 y `max`, o null si no viene. `undefined` si no cumple. */
function ratingOrNull(value: unknown, max: number): number | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) return undefined;
  return Math.round(value * 10) / 10;
}

const MAX_CAPACITY = 100_000;
/** Cupo: entero desde `min`, o null. `undefined` si no cumple. */
function capacityOrNull(value: unknown, min: number): number | null | undefined {
  if (value === undefined || value === null) return null;
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= MAX_CAPACITY ? value : undefined;
}

/** Cantidades de paquetes permitidas, en medios (1 = medio paquete): ordenadas y sin repetir. Vacía o ausente = null. `undefined` si no cumple. */
function halvesOrNull(value: unknown): number[] | null | undefined {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length > 40 || value.some((h) => typeof h !== "number" || !Number.isInteger(h) || h < 1 || h > 198)) return undefined;
  return value.length === 0 ? null : [...new Set(value as number[])].sort((a, b) => a - b);
}

export function parseUploadEventBody(text: string, suffix: () => string = randomSuffix): UploadEventBody | Failure {
  if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413, "payload_too_large", "El cuerpo es demasiado grande.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail(400, "invalid_json", "El cuerpo no es un JSON válido."); }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return fail(400, "invalid_body", "El cuerpo debe ser un objeto JSON.");
  const body = data as Record<string, unknown>;
  if (body.contract_version === undefined) return fail(400, "invalid_body", "Falta contract_version.");
  if (body.contract_version !== CONTRACT_VERSION) {
    return fail(426, "version_unsupported", `Esta web habla la versión ${CONTRACT_VERSION} del contrato. Actualiza la app.`);
  }

  const ev = body.event;
  if (typeof ev !== "object" || ev === null || Array.isArray(ev)) return fail(400, "invalid_body", "Falta event.");
  const e = ev as Record<string, unknown>;
  if (typeof e.app_id !== "string" || !UUID.test(e.app_id)) return fail(400, "invalid_field", "event.app_id debe ser un UUID.");
  const name = textOf(e.name, 120);
  if (!name) return fail(400, "invalid_field", "event.name es obligatorio (hasta 120 caracteres).");
  if (!isRealDate(e.date)) return fail(400, "invalid_field", "event.date debe ser una fecha AAAA-MM-DD.");
  const venue = e.venue === undefined || e.venue === null ? "" : textOf(e.venue, 120);
  if (venue === null) return fail(400, "invalid_field", "event.venue debe ser texto.");
  if (!Array.isArray(e.disciplines) || e.disciplines.length === 0 || e.disciplines.some((d) => d !== "lazo")) {
    return fail(400, "invalid_field", "event.disciplines debe ser una lista no vacía con modalidades activas (hoy solo lazo).");
  }
  const drawType = DRAW_TYPES.find((t) => t === e.draw_type);
  if (!drawType) return fail(400, "invalid_field", "event.draw_type debe ser round_robin o lazada_sorteada.");
  let shots: number | null = null;
  if (drawType === "lazada_sorteada") {
    if (e.lazada_shots_per_package !== undefined && e.lazada_shots_per_package !== null) {
      const n = e.lazada_shots_per_package;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 999) return fail(400, "invalid_field", "event.lazada_shots_per_package debe ser un entero de 1 a 999.");
      shots = n;
    }
  } else if (e.lazada_shots_per_package !== undefined && e.lazada_shots_per_package !== null) {
    return fail(400, "invalid_field", "event.lazada_shots_per_package solo existe en lazada_sorteada.");
  }
  let rounds: number | null = null;
  if (e.rounds !== undefined && e.rounds !== null) {
    if (typeof e.rounds !== "number" || !Number.isInteger(e.rounds) || e.rounds < 1 || e.rounds > 10) return fail(400, "invalid_field", "event.rounds debe ser un entero de 1 a 10.");
    rounds = e.rounds;
  }
  const roper = ratingOrNull(e.max_roper_rating, 10);
  if (roper === undefined) return fail(400, "invalid_field", "event.max_roper_rating debe estar entre 0 y 10.");
  const team = ratingOrNull(e.max_team_rating, 20);
  if (team === undefined) return fail(400, "invalid_field", "event.max_team_rating debe estar entre 0 y 20.");
  const fee = e.entry_fee_cents === undefined || e.entry_fee_cents === null ? 0 : e.entry_fee_cents;
  if (typeof fee !== "number" || !Number.isInteger(fee) || fee < 0 || fee > 100_000_000) return fail(400, "invalid_field", "event.entry_fee_cents debe ser un entero en centavos.");

  const city = e.city === undefined || e.city === null ? "" : textOf(e.city, 120);
  if (city === null) return fail(400, "invalid_field", "event.city debe ser texto.");
  const capacity = capacityOrNull(e.capacity, 1);
  if (capacity === undefined) return fail(400, "invalid_field", "event.capacity debe ser un entero mayor que 0.");
  const headers = capacityOrNull(e.capacity_headers, 0);
  const heelers = capacityOrNull(e.capacity_heelers, 0);
  if (headers === undefined || heelers === undefined) return fail(400, "invalid_field", "event.capacity_headers y capacity_heelers deben ser enteros de 0 en adelante.");
  if (capacity !== null && ((headers ?? 0) > capacity || (heelers ?? 0) > capacity)) return fail(400, "invalid_field", "El cupo por lado no puede pasar del cupo total.");
  if (e.short_go !== undefined && e.short_go !== null && typeof e.short_go !== "boolean") return fail(400, "invalid_field", "event.short_go debe ser verdadero o falso.");
  if (e.lazada_halves_enabled !== undefined && e.lazada_halves_enabled !== null && typeof e.lazada_halves_enabled !== "boolean") {
    return fail(400, "invalid_field", "event.lazada_halves_enabled debe ser verdadero o falso.");
  }
  const allowed = halvesOrNull(e.lazada_allowed_halves);
  if (allowed === undefined) return fail(400, "invalid_field", "event.lazada_allowed_halves debe ser una lista de hasta 40 cantidades en medios paquetes (1 a 198).");
  if (drawType !== "lazada_sorteada" && (allowed !== null || e.lazada_halves_enabled === true)) {
    return fail(400, "invalid_field", "Los paquetes permitidos solo existen en lazada_sorteada.");
  }

  // `series` ausente o null: evento individual (KIN-922). Con ella, el evento y su serie se suben juntos y se vinculan por `series.app_id`.
  let series: SeriesInput | null = null;
  if (body.series !== undefined && body.series !== null) {
    if (typeof body.series !== "object" || Array.isArray(body.series)) return fail(400, "invalid_body", "series debe ser un objeto.");
    const s = body.series as Record<string, unknown>;
    if (typeof s.app_id !== "string" || !UUID.test(s.app_id)) return fail(400, "invalid_field", "series.app_id debe ser un UUID.");
    const sName = textOf(s.name, 120);
    if (!sName || sName.length < 2) return fail(400, "invalid_field", "series.name es obligatorio (de 2 a 120 caracteres).");
    if (!isRealDate(s.start_date) || !isRealDate(s.end_date) || s.end_date < s.start_date) {
      return fail(400, "invalid_field", "series.start_date y series.end_date deben ser fechas AAAA-MM-DD, la de fin no antes que la de inicio.");
    }
    if (s.id !== undefined && s.id !== null && (typeof s.id !== "string" || !UUID.test(s.id))) return fail(400, "invalid_field", "series.id debe ser un UUID.");
    series = { id: typeof s.id === "string" ? s.id.toLowerCase() : null, app_id: s.app_id.toLowerCase(), slug: slugFrom(sName, suffix(), "serie"), name: sName, start_date: s.start_date, end_date: s.end_date };
  }

  return {
    ok: true,
    series,
    event: {
      app_id: e.app_id.toLowerCase(), slug: slugFrom(name, suffix(), "evento"), name, date: e.date, venue, disciplines: ["lazo"], draw_type: drawType,
      shots, rounds, max_roper_rating: roper, max_team_rating: team, entry_fee_cents: fee,
      city, capacity, capacity_headers: headers, capacity_heelers: heelers, short_go: e.short_go !== false,
      lazada_allowed_halves: allowed, lazada_halves_enabled: e.lazada_halves_enabled === true,
    },
  };
}

export type UploadEventRow = {
  r_event_id: string; r_event_slug: string; r_event_created: boolean;
  r_series_id: string | null; r_series_slug: string | null; r_series_created: boolean;
};

export function buildUploadEventResponse(row: UploadEventRow) {
  return {
    contract_version: CONTRACT_VERSION,
    created: row.r_event_created,
    full_event: true, // KIN-944: esta web guarda también ciudad, cupos, Short Go y paquetes permitidos
    event: { id: row.r_event_id, slug: row.r_event_slug, status: "borrador" as const },
    series: row.r_series_id ? { id: row.r_series_id, slug: row.r_series_slug as string, created: row.r_series_created } : null,
  };
}

/** Errores de la base (`raise exception '<código>'`) que son culpa de los datos y no del servidor. */
export function dbFailure(message: string): { status: 409 | 422; code: string; error: string } | null {
  if (message.includes("outside_series")) return { status: 422, code: "outside_series", error: "La fecha del evento cae fuera de las fechas de su serie." };
  if (message.includes("series_not_found")) return { status: 422, code: "series_not_found", error: "La serie no existe en la web o no es tuya." };
  if (message.includes("rounds_locked")) return { status: 422, code: "fields_locked", error: "Las rondas ya no se pueden cambiar: el evento tiene resultados." };
  if (message.includes("draw_type_locked")) return { status: 422, code: "fields_locked", error: "El tipo de sorteo ya no se puede cambiar: el evento tiene inscritos o resultados." };
  if (message.includes("series_full")) return { status: 422, code: "series_full", error: "La serie ya tiene 30 eventos en la web." };
  if (message.includes("events_slug_key") || message.includes("event_series_slug_key")) return { status: 409, code: "slug_taken", error: "El enlace del evento ya existe. Reintenta." };
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Actualizar un evento ya subido (KIN-923): `PATCH /api/app/eventos/<id>`.
// El cuerpo trae SOLO los campos que la app cambió, cada uno con `from` (lo que la app creía que había en la web) y `to` (lo nuevo). La web
// compara por campo: si el valor actual ya no es el `from`, alguien lo cambió en la web y responde `changed_on_web` sin tocar nada, salvo
// que venga `force: true` (el organizador eligió sobrescribir). Contrato en docs/SYNC_API.md.

export const UPDATABLE_FIELDS = [
  "name", "date", "venue", "rounds", "max_roper_rating", "max_team_rating", "draw_type", "shots", "entry_fee_cents",
  "city", "capacity", "capacity_headers", "capacity_heelers", "short_go", "allowed_halves",
] as const;
export type UpdatableField = (typeof UPDATABLE_FIELDS)[number];
export type FieldValue = string | number | boolean | number[] | null;
export type FieldChange = { from: FieldValue; to: FieldValue };
export type UpdateEventBody = { ok: true; changes: Partial<Record<UpdatableField, FieldChange>>; force: boolean };

/** Valida y normaliza el valor nuevo (`to`) de un campo con las mismas reglas que la subida. `undefined` = no cumple. */
function updatedValue(field: UpdatableField, value: unknown): FieldValue | undefined {
  switch (field) {
    case "name": { const t = textOf(value, 120); return t ? t : undefined; }
    case "date": return isRealDate(value) ? value : undefined;
    case "venue":
    case "city": return value === null || value === undefined ? "" : (textOf(value, 120) ?? undefined);
    case "capacity": return capacityOrNull(value, 1);
    case "capacity_headers":
    case "capacity_heelers": return capacityOrNull(value, 0);
    case "short_go": return typeof value === "boolean" ? value : undefined;
    case "allowed_halves": return halvesOrNull(value);
    case "rounds": return value === null ? null : typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10 ? value : undefined;
    case "max_roper_rating": return ratingOrNull(value, 10);
    case "max_team_rating": return ratingOrNull(value, 20);
    case "draw_type": return DRAW_TYPES.find((t) => t === value);
    case "shots": return value === null ? null : typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 999 ? value : undefined;
    case "entry_fee_cents": return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100_000_000 ? value : undefined;
  }
}

export function parseUpdateEventBody(text: string): UpdateEventBody | Failure {
  if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413, "payload_too_large", "El cuerpo es demasiado grande.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { return fail(400, "invalid_json", "El cuerpo no es un JSON válido."); }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return fail(400, "invalid_body", "El cuerpo debe ser un objeto JSON.");
  const body = data as Record<string, unknown>;
  if (body.contract_version === undefined) return fail(400, "invalid_body", "Falta contract_version.");
  if (body.contract_version !== CONTRACT_VERSION) return fail(426, "version_unsupported", `Esta web habla la versión ${CONTRACT_VERSION} del contrato. Actualiza la app.`);
  if (body.force !== undefined && typeof body.force !== "boolean") return fail(400, "invalid_field", "force debe ser verdadero o falso.");
  const raw = body.changes;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail(400, "invalid_body", "Falta changes.");
  const keys = Object.keys(raw);
  if (keys.length === 0) return fail(400, "invalid_body", "changes no trae ningún campo.");
  const changes: Partial<Record<UpdatableField, FieldChange>> = {};
  for (const key of keys) {
    const field = UPDATABLE_FIELDS.find((f) => f === key);
    if (!field) return fail(400, "invalid_field", `changes.${key} no se puede actualizar desde la app.`);
    const entry = (raw as Record<string, unknown>)[key];
    if (typeof entry !== "object" || entry === null || Array.isArray(entry) || !("from" in entry) || !("to" in entry)) {
      return fail(400, "invalid_field", `changes.${key} debe traer from y to.`);
    }
    const { from, to } = entry as { from: unknown; to: unknown };
    const simple = from === null || ["string", "number", "boolean"].includes(typeof from);
    if (!simple && !(field === "allowed_halves" && Array.isArray(from) && from.every((h) => typeof h === "number"))) {
      return fail(400, "invalid_field", `changes.${key}.from no es válido.`);
    }
    const value = updatedValue(field, to);
    if (value === undefined) return fail(400, "invalid_field", `changes.${key}.to no es válido.`);
    changes[field] = { from: from as FieldChange["from"], to: value };
  }
  if (changes.draw_type?.to === "round_robin" && ((changes.shots && changes.shots.to !== null) || (changes.allowed_halves && changes.allowed_halves.to !== null))) {
    return fail(400, "invalid_field", "Los tiros y los paquetes permitidos solo existen en lazada_sorteada.");
  }
  return { ok: true, changes, force: body.force === true };
}

export type UpdateRow = {
  outcome: "updated" | "unchanged" | "not_found" | "event_finished" | "fields_locked" | "changed_on_web" | "capacity_sides";
  fields?: unknown; conflicts?: unknown;
};

export function buildUpdateEventResponse(row: UpdateRow): { status: 200 | 404 | 409 | 422; body: Record<string, unknown> } {
  switch (row.outcome) {
    case "updated": return { status: 200, body: { contract_version: CONTRACT_VERSION, updated: true, fields: row.fields ?? [] } };
    case "unchanged": return { status: 200, body: { contract_version: CONTRACT_VERSION, updated: false, fields: [] } };
    case "event_finished": return { status: 409, body: { code: "event_finished", error: "El evento ya terminó o tiene los resultados cerrados: no se actualiza." } };
    case "fields_locked": return { status: 422, body: { code: "fields_locked", error: "Con inscritos o resultados hay campos que ya no se pueden cambiar.", fields: row.fields ?? [] } };
    case "capacity_sides": return { status: 422, body: { code: "capacity_sides", error: "El cupo total no puede quedar por debajo del cupo de cabeceros o de pialadores." } };
    case "changed_on_web": return { status: 409, body: { code: "changed_on_web", error: "Alguien cambió el evento en la web después de la última vez que la app lo supo.", conflicts: row.conflicts ?? [] } };
    default: return { status: 404, body: { code: "event_not_found", error: "El evento no existe o no es tuyo." } };
  }
}
