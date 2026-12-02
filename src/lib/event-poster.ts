// Póster del evento (KIN-767): decide QUÉ lleva el póster y con qué tamaño de letra, a partir de los datos del evento.
// Solo lógica pura y sin dependencias (se prueba con `node --test`, ver tests/event-poster.test.mjs); el dibujo vive en event-poster-image.tsx.
// Los campos opcionales que faltan no dejan huecos: simplemente no aparecen (una celda sin contenido se omite y las demás se reacomodan).

export type PosterLang = "es" | "en";

/** Medidas del lienzo (px): 2:3, 1080 x 1620 (la misma forma que las tarjetas de eventos: así la portada se ve completa). */
export const POSTER = { width: 1080, height: 1620, padX: 68 } as const;
const CONTENT_WIDTH = POSTER.width - POSTER.padX * 2;

export type PosterLabels = {
  organizer: string; signUp: string; registration: string; registrationFrom: string; byCategory: string; place: string; format: string;
  seats: string; headers: string; heelers: string; ratingMax: string; teamMax: string; perPackage: string; free: string;
  shotsPerPackage: string; closesOn: string; more: (n: number) => string;
  roundRobin: string; lazadaSorteada: string; roundsWord: string; shortGoWord: string;
};

// --- Estilo y foto que elige el organizador (KIN-807) -------------------------------------------------------------------------------------------------------
export const POSTER_STYLES = ["limpio", "gigante", "fierro"] as const;
export type PosterStyle = (typeof POSTER_STYLES)[number];
/** Fotos incluidas (src/assets/poster/<id>.jpg, recortadas a 4:5 y sin caras). */
export const POSTER_PHOTOS = ["lazo", "caballo", "espuela", "corral"] as const;
export type PosterPhoto = (typeof POSTER_PHOTOS)[number];
/** Encuadre de una foto propia: qué parte se conserva cuando no es 2:3. */
export const POSTER_FOCUS = ["arriba", "centro", "abajo"] as const;
export type PosterFocus = (typeof POSTER_FOCUS)[number];
export const MAX_PHOTO_BYTES = 1500 * 1024;

/** Tamaño de letra que elige el organizador con un control deslizante (1 = el automático), para el título y para los datos. */
export const TITLE_RANGE = { min: 0.85, max: 1.2, step: 0.05 } as const; // topes probados en los dos estilos: más grande topa con los datos, más chico se pierde
export const TEXT_RANGE = { min: 0.92, max: 1.08, step: 0.02 } as const;
const parseScale = (v: unknown, r: { min: number; max: number }) => {
  const n = typeof v === "string" && v !== "" ? Number(v) : 1;
  return Number.isFinite(n) ? Math.min(r.max, Math.max(r.min, n)) : 1;
};
export const parseTitleScale = (v: unknown) => parseScale(v, TITLE_RANGE);
export const parseTextScale = (v: unknown) => parseScale(v, TEXT_RANGE);

const pick = <T extends string>(options: readonly T[], value: unknown): T => (options.includes(value as T) ? (value as T) : options[0]);
export const parsePosterStyle = (v: unknown) => pick(POSTER_STYLES, v);
export const parsePosterPhoto = (v: unknown) => pick(POSTER_PHOTOS, v);
export const parsePosterFocus = (v: unknown): PosterFocus => (POSTER_FOCUS.includes(v as PosterFocus) ? (v as PosterFocus) : "centro");

export type PosterEvent = {
  name: string; date: string; time: string | null; venue: string; city: string;
  disciplineLabel: string; drawType: "round_robin" | "lazada_sorteada"; shotsPerPackage: number | null;
  rounds: number | null; shortGo: boolean;
  categories: { name: string; fee: number }[];
  capacity: number; capacityHeaders: number | null; capacityHeelers: number | null;
  maxRoperRating: number | null; maxTeamRating: number | null;
  registrationClosesAt: string | null; timezone: string;
  series: string | null; description: string; organizer: string;
};

export type PosterBlock = { label: string; value: string; detail: string };

export type PosterModel = {
  name: { lines: string[]; size: number };
  initials: string; // las del sello del estilo "Fierro"
  kicker: string | null;
  date: PosterBlock; price: PosterBlock | null; place: PosterBlock | null; format: PosterBlock;
  categories: { name: string; fee: string }[]; // solo cuando hay más de una
  moreCategories: string | null;
  notes: string[]; // renglones de la descripción (reglas, premios)
  closing: string | null;
  organizer: string;
};

const MAX_CATEGORIES = 4;
/** Ancho útil para el nombre dentro de la hebilla del estilo "Rodeo". */
export const BUCKLE_TEXT = { normal: 660, compact: 560, max: 800 } as const;
const MAX_NOTES = 6;
const MAX_NOTE_CHARS = 46;
const MAX_KICKER_CHARS = 34;

/** Corta un texto sin partir palabras y añade "…". Texto corto se devuelve igual. */
export function cutText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > max * 0.5 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

/** "12:00" -> "12:00 PM". Lo que no es una hora válida (HH:MM) no se muestra. */
export function clockLabel(time: string | null | undefined): string | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

const intlLocale = (lang: PosterLang) => (lang === "es" ? "es-MX" : "en-US");
const capitalize = (s: string, lang: PosterLang) => (s ? s.charAt(0).toLocaleUpperCase(intlLocale(lang)) + s.slice(1) : s);
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

function money(n: number, lang: PosterLang): string {
  return new Intl.NumberFormat(intlLocale(lang), { style: "currency", currency: "MXN", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);
}

/** Día (YYYY-MM-DD) en que cae un instante en la zona del evento; null si no es una fecha válida. */
function dayInZone(iso: string, timeZone: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  }
}

// --- Tamaño del nombre -------------------------------------------------------------------------------------------------------------------------------------------
// Satori no ajusta la letra solo: el tamaño se elige con una estimación conservadora del ancho de cada letra en mayúsculas.
const NAME_SIZES = [176, 156, 138, 122, 108, 96, 86, 76, 68, 60, 52, 46, 40, 34, 30, 26] as const;
const NAME_EM: Record<PosterStyle, number> = { limpio: 0.56, gigante: 0.74, fierro: 0.6 };
const NAME_SPACE_EM = 0.25;
const NAME_LINE_HEIGHT = 1.12;
const MAX_NAME_LINES = 5;

/** Reparte el nombre en renglones; null si una palabra sola no cabe en el ancho. */
export function nameLines(text: string, size: number, style: PosterStyle, width: number = CONTENT_WIDTH): string[] | null {
  const em = NAME_EM[style] * size;
  const lines: string[] = [];
  for (const word of text.split(" ").filter(Boolean)) {
    if (word.length * em > width) return null;
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length * em + NAME_SPACE_EM * size + word.length * em <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * La letra más grande con la que el nombre cabe en `maxHeight`. El nombre SIEMPRE sale completo: si es muy largo se achica y usa
 * más renglones; una palabra más ancha que el espacio se parte. Nunca se recorta con "…".
 */
export function fitName(name: string, maxHeight: number, style: PosterStyle = "limpio", lang: PosterLang = "es", width: number = CONTENT_WIDTH): { lines: string[]; size: number } {
  const text = name.replace(/\s+/g, " ").trim().toLocaleUpperCase(intlLocale(lang));
  for (const size of NAME_SIZES) {
    const lines = nameLines(text, size, style, width);
    if (lines && lines.length <= MAX_NAME_LINES && lines.length * size * NAME_LINE_HEIGHT <= maxHeight) return { lines, size };
  }
  const size = NAME_SIZES[NAME_SIZES.length - 1];
  const max = Math.max(3, Math.floor(width / (NAME_EM[style] * size)));
  const pieces = text.split(" ").flatMap((word) => word.match(new RegExp(`.{1,${max}}`, "gu")) ?? []);
  return { lines: nameLines(pieces.join(" "), size, style, width) ?? pieces, size };
}

/** Aplica el tamaño elegido al nombre ya ajustado. El nombre sigue saliendo completo; si no cabe a lo ancho, usa más renglones. */
function scaleName(name: string, fitted: { lines: string[]; size: number }, scale: number, style: PosterStyle, lang: PosterLang, width: number, maxHeight: number) {
  if (scale === 1) return fitted;
  const text = name.replace(/\s+/g, " ").trim().toLocaleUpperCase(intlLocale(lang));
  for (let size = Math.round(fitted.size * scale); size > 20; size -= 2) {
    const lines = nameLines(text, size, style, width);
    if (lines && lines.length <= MAX_NAME_LINES && lines.length * size * NAME_LINE_HEIGHT <= maxHeight) return { lines, size };
  }
  return fitted;
}

/** Las iniciales para el sello: de las palabras que no son artículos ni preposiciones, hasta tres; con una sola, sus dos primeras letras. */
export function initials(name: string, lang: PosterLang = "es"): string {
  const words = name.toLocaleUpperCase(intlLocale(lang)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const main = words.filter((w) => !["DE", "DEL", "LA", "LAS", "EL", "LOS", "Y", "EN", "THE", "OF", "AND"].includes(w));
  const use = main.length > 1 ? main : words;
  return use.length > 1 ? use.slice(0, 3).map((w) => w[0]).join("") : (use[0] ?? "").slice(0, 2);
}

/** Pone un tope de letra al nombre ya ajustado. */
function capName(name: string, fitted: { lines: string[]; size: number }, max: number, style: PosterStyle, lang: PosterLang, width: number) {
  if (fitted.size <= max) return fitted;
  const text = name.replace(/\s+/g, " ").trim().toLocaleUpperCase(intlLocale(lang));
  return { lines: nameLines(text, max, style, width) ?? fitted.lines, size: max };
}

/** La descripción del evento como renglones cortos (uno por línea o por frase), para reglas y premios. */
export function descriptionNotes(description: string): string[] {
  return description.split(/\n|(?<=\.)\s+/).map((x) => x.replace(/^[\s•*-]+/, "").replace(/\.$/, "").trim()).filter(Boolean)
    .slice(0, MAX_NOTES).map((x) => cutText(x, MAX_NOTE_CHARS));
}

/** Todo lo que lleva el póster, ya formateado. Lo que falta no deja hueco: simplemente no aparece. */
export function buildPoster(e: PosterEvent, lang: PosterLang, l: PosterLabels, style: PosterStyle = "limpio", hasLogo = false, titleScale = 1): PosterModel {
  const date = isDay(e.date) ? new Date(`${e.date}T00:00:00Z`) : null;
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(lang), { ...o, timeZone: "UTC" });
  const upper = (x: string) => x.toLocaleUpperCase(intlLocale(lang));
  const dateBlock: PosterBlock = {
    label: date ? fmt({ weekday: "long" }).format(date) : "",
    value: date ? upper(`${date.getUTCDate()} ${fmt({ month: "short" }).format(date).replace(".", "")}`) : "–",
    detail: clockLabel(e.time) ?? (date ? String(date.getUTCFullYear()) : ""),
  };

  const lazada = e.drawType === "lazada_sorteada";
  const cats = e.categories.filter((c) => c.name.trim() !== "");
  const fee = (n: number) => (n > 0 ? money(n, lang) : l.free);
  let price: PosterBlock | null = null;
  if (cats.length === 1) price = { label: l.registration, value: fee(cats[0].fee), detail: lazada ? l.perPackage : cutText(cats[0].name, 28) };
  else if (cats.length > 1) price = { label: l.registrationFrom, value: fee(Math.min(...cats.map((c) => c.fee))), detail: lazada ? `${l.byCategory}, ${l.perPackage}` : l.byCategory };

  const venue = e.venue.trim();
  const city = e.city.trim();
  const place: PosterBlock | null = venue || city ? { label: l.place, value: cutText(venue || city, 44), detail: venue ? cutText(city, 44) : "" } : null;

  const roundsText = e.rounds === null ? "" : `${e.shortGo !== false && e.rounds >= 2 ? e.rounds - 1 : e.rounds} ${l.roundsWord}${e.shortGo !== false && e.rounds >= 2 ? ` + ${l.shortGoWord}` : ""}`;
  const shots = lazada && e.shotsPerPackage ? `${e.shotsPerPackage} ${l.shotsPerPackage}` : "";
  const sides = e.capacityHeaders !== null && e.capacityHeelers !== null ? `${e.capacityHeaders} ${l.headers} + ${e.capacityHeelers} ${l.heelers}` : "";
  const limits = [
    e.capacity > 0 ? sides || `${e.capacity} ${l.seats}` : sides,
    e.maxRoperRating !== null ? `${l.ratingMax} ${Number(e.maxRoperRating)}` : "",
    e.maxTeamRating !== null ? `${l.teamMax} ${Number(e.maxTeamRating)}` : "",
  ].filter(Boolean).join(" · ");
  const format: PosterBlock = {
    label: l.format,
    value: lazada ? l.lazadaSorteada : l.roundRobin,
    detail: [e.disciplineLabel, roundsText, shots, limits].filter(Boolean).join(" · "),
  };

  let closing: string | null = null;
  const closeDay = e.registrationClosesAt ? dayInZone(e.registrationClosesAt, e.timezone) : null;
  if (closeDay && isDay(closeDay)) {
    const sameYear = date !== null && Number(closeDay.slice(0, 4)) === date.getUTCFullYear();
    const text = fmt(sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${closeDay}T00:00:00Z`));
    closing = `${l.closesOn} ${text}`;
  }

  const categories = cats.length > 1 ? cats.slice(0, MAX_CATEGORIES).map((c) => ({ name: cutText(c.name, 22), fee: fee(c.fee) })) : [];
  const notes = descriptionNotes(e.description);
  const crowded = categories.length > 0 || notes.length > 2;

  return {
    // Con mucho texto abajo, el nombre tiene menos alto disponible.
    // En "Rodeo" (gigante) el nombre va DENTRO de la hebilla: menos ancho y menos alto.
    initials: initials(e.name, lang),
    name: scaleName(e.name, style === "fierro"
      ? capName(e.name, fitName(e.name, crowded ? 170 : 230, style, lang, 900), 104, style, lang, 900)
      : style === "gigante"
      ? fitName(e.name, crowded || hasLogo ? 190 : 250, style, lang, crowded ? BUCKLE_TEXT.compact : BUCKLE_TEXT.normal)
      : fitName(e.name, (crowded ? 340 : 420) - (hasLogo ? 60 : 0), style, lang), titleScale, style, lang,
      style === "fierro" ? 900 : style === "gigante" ? Math.min(BUCKLE_TEXT.max, (crowded ? BUCKLE_TEXT.compact : BUCKLE_TEXT.normal) * titleScale) : CONTENT_WIDTH,
      // Tope de alto: más que esto el título toparía con los datos.
      style === "fierro" ? (crowded ? 210 : 300) : (crowded ? 440 : 560) - (hasLogo ? 70 : 0)),
    kicker: e.series && e.series.trim() ? cutText(e.series, MAX_KICKER_CHARS) : null,
    date: dateBlock, price, place, format, categories,
    moreCategories: cats.length > MAX_CATEGORIES ? l.more(cats.length - MAX_CATEGORIES) : null,
    notes, closing,
    organizer: cutText(e.organizer, 60),
  };
}

// --- Logo del organizador (opcional, nunca se guarda) -------------------------------------------------------------------------------------------------------
/** El logo que llega con la petición: PNG o JPG ya reducido por el navegador. Se mira por sus bytes reales, no por lo que diga el nombre o el tipo. */
export const MAX_LOGO_BYTES = 400 * 1024;
export type LogoCheck = { ok: true; mime: "image/png" | "image/jpeg" } | { ok: false; reason: "empty" | "too_big" | "not_image" };

export const checkPosterLogo = (bytes: Uint8Array): LogoCheck => checkImage(bytes, MAX_LOGO_BYTES);

/** PNG o JPG reales y dentro del tope (sirve para el logo y para la foto propia). */
export function checkImage(bytes: Uint8Array, maxBytes: number): LogoCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > maxBytes) return { ok: false, reason: "too_big" };
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length > 8 && png.every((b, i) => bytes[i] === b)) return { ok: true, mime: "image/png" };
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ok: true, mime: "image/jpeg" };
  return { ok: false, reason: "not_image" }; // SVG, GIF, WebP sin convertir, HTML, ejecutables disfrazados...
}

// --- Póster como portada del evento ---------------------------------------------------------------------------------------------------------------------
// Al generarlo, el póster también queda como foto y portada del evento. Se reconoce por su nombre de archivo (sin columna ni migración) para reemplazar el
// anterior en cada generación y no acumular archivos: el evento tiene como máximo un póster guardado.
export const posterStoragePath = (eventId: string, stamp: number, ext: "png" | "jpg" = "png") => `${eventId}/poster-${stamp}.${ext}`;
export const isPosterPath = (eventId: string, path: string) => path.startsWith(`${eventId}/poster-`) && /^\d+\.(png|jpg)$/.test(path.slice(eventId.length + 8));
