import test from "node:test";
import assert from "node:assert/strict";
import { buildPoster, checkImage, checkPosterLogo, clockLabel, cutText, descriptionNotes, fitName, initials, MAX_LOGO_BYTES, MAX_PHOTO_BYTES, nameLines, parsePosterFocus, parsePosterPhoto, parsePosterStyle, parseTextScale, parseTitleScale, POSTER } from "../src/lib/event-poster.ts";

const es = {
  organizer: "Organiza", signUp: "Inscríbete en Rope Master", registration: "Inscripción", registrationFrom: "Inscripción desde", byCategory: "según categoría", place: "Lugar", format: "Formato",
  seats: "lugares", headers: "cabeceros", heelers: "pialadores", ratingMax: "Rating máx.", teamMax: "Equipo máx.", perPackage: "por paquete", free: "Gratis",
  shotsPerPackage: "tiros por paquete", closesOn: "Inscripciones hasta el", more: (n) => `+${n} más`,
  roundRobin: "Round Robin", lazadaSorteada: "Lazada Sorteada", roundsWord: "rondas", shortGoWord: "short-go",
};
const en = { ...es, closesOn: "Registration open until", seats: "spots", more: (n) => `+${n} more`, roundsWord: "rounds", shortGoWord: "short-go" };

// Evento completo (lo mismo que el boceto aprobado).
const full = {
  name: "Las Tunas Thanksgiving Invitacional", date: "2026-11-21", time: "12:00", venue: "Arena Las Tunas", city: "Chihuahua, Chih.",
  disciplineLabel: "Lazo", drawType: "lazada_sorteada", shotsPerPackage: 8, rounds: 3, shortGo: true,
  categories: [{ name: "Libre", fee: 6000 }, { name: "Amateur", fee: 3500 }],
  capacity: 40, capacityHeaders: 20, capacityHeelers: 20, maxRoperRating: 6, maxTeamRating: 10,
  registrationClosesAt: "2026-11-20T05:59:59.000Z", timezone: "America/Mexico_City", series: "Serie Invierno 2026",
  description: "Primer novillo a las 12:00, puntualidad estricta.", organizer: "Rancho Las Tunas",
};
// Solo lo que un evento publicado siempre tiene (publicar exige ciudad, lugar, cupo y categorías) y nada de lo opcional.
const minimal = {
  ...full, name: "Lazada de Primavera", time: null, drawType: "round_robin", shotsPerPackage: null, rounds: null, shortGo: true,
  categories: [{ name: "Libre", fee: 1500 }], capacityHeaders: null, capacityHeelers: null, maxRoperRating: null, maxTeamRating: null,
  registrationClosesAt: null, series: null, description: "",
};

test("el evento completo: nombre, fecha, precio desde, lugar, formato, categorías, reglas y cierre", () => {
  const m = buildPoster(full, "es", es);
  assert.deepEqual(m.date, { label: "sábado", value: "21 NOV", detail: "12:00 PM" });
  assert.deepEqual(m.price, { label: "Inscripción desde", value: "$3,500", detail: "según categoría, por paquete" });
  assert.deepEqual(m.place, { label: "Lugar", value: "Arena Las Tunas", detail: "Chihuahua, Chih." });
  assert.equal(m.format.value, "Lazada Sorteada");
  assert.equal(m.format.detail, "Lazo · 2 rondas + short-go · 8 tiros por paquete · 20 cabeceros + 20 pialadores · Rating máx. 6 · Equipo máx. 10", "3 rondas con short-go son 2 normales + 1 short-go");
  assert.deepEqual(m.categories, [{ name: "Libre", fee: "$6,000" }, { name: "Amateur", fee: "$3,500" }]);
  assert.deepEqual(m.notes, ["Primer novillo a las 12:00, puntualidad…"]);
  assert.equal(m.kicker, "Serie Invierno 2026");
  assert.equal(m.organizer, "Rancho Las Tunas");
  assert.equal(m.closing, "Inscripciones hasta el 19 de noviembre", "las 23:59 del 19 en México son las 05:59 UTC del 20: el día se cuenta en la zona del evento");
});

test("sin lo opcional no quedan huecos: sin hora, serie, rondas, límites, cierre ni descripción esos datos no aparecen", () => {
  const m = buildPoster(minimal, "es", es);
  assert.equal(m.date.detail, "2026", "sin hora va el año");
  assert.equal(m.kicker, null);
  assert.equal(m.closing, null);
  assert.deepEqual(m.notes, []);
  assert.deepEqual(m.categories, [], "con una sola categoría no se repite la lista");
  assert.deepEqual(m.price, { label: "Inscripción", value: "$1,500", detail: "Libre" }, "en Round Robin el costo no es por paquete");
  assert.equal(m.format.detail, "Lazo · 40 lugares");
});

test("sin cupo ni categorías esos datos se omiten; un costo de 0 dice Gratis", () => {
  const free = buildPoster({ ...minimal, capacity: 0, categories: [{ name: "Libre", fee: 0 }] }, "es", es);
  assert.equal(free.price.value, "Gratis");
  assert.equal(free.format.detail, "Lazo");
  assert.equal(buildPoster({ ...minimal, categories: [] }, "es", es).price, null);
});

test("sin arena ni ciudad no hay lugar; con una sola de las dos, solo esa", () => {
  assert.equal(buildPoster({ ...full, venue: "", city: "" }, "es", es).place, null);
  assert.deepEqual(buildPoster({ ...full, venue: "Arena Las Tunas", city: "" }, "es", es).place, { label: "Lugar", value: "Arena Las Tunas", detail: "" });
  assert.equal(buildPoster({ ...full, venue: "  ", city: "Chihuahua" }, "es", es).place.value, "Chihuahua");
});

test("el idioma manda: fecha y textos salen en inglés si el usuario lo tiene así", () => {
  const m = buildPoster(full, "en", en);
  assert.equal(m.date.label, "Saturday");
  assert.equal(m.date.value, "21 NOV");
  assert.equal(m.closing, "Registration open until November 19");
});

test("con muchas categorías se muestran 4 y el resto se resume", () => {
  const cats = ["A", "B", "C", "D", "E", "F"].map((name, i) => ({ name, fee: 1000 * (i + 1) }));
  const m = buildPoster({ ...full, categories: cats }, "es", es);
  assert.equal(m.categories.length, 4);
  assert.equal(m.moreCategories, "+2 más");
  assert.equal(m.price.value, "$1,000");
});

test("la descripción se parte en renglones cortos y se limita a 6", () => {
  assert.deepEqual(descriptionNotes("- Se banderean las patas.\n• Inválido crossfire\n\nBarrera corta. Fishing es 0."), ["Se banderean las patas", "Inválido crossfire", "Barrera corta", "Fishing es 0"]);
  const many = descriptionNotes(Array.from({ length: 12 }, (_, i) => `Regla número ${i} ${"muy larga ".repeat(10)}`).join("\n"));
  assert.equal(many.length, 6);
  assert.ok(many.every((x) => x.length <= 46));
});

test("el cierre de otro año lleva el año; una fecha inválida no rompe el póster", () => {
  assert.equal(buildPoster({ ...full, registrationClosesAt: "2027-01-10T12:00:00.000Z" }, "es", es).closing, "Inscripciones hasta el 10 de enero de 2027");
  const bad = buildPoster({ ...full, date: "no-es-fecha", registrationClosesAt: "tampoco" }, "es", es);
  assert.equal(bad.date.value, "–");
  assert.equal(bad.date.detail, "12:00 PM");
  assert.equal(bad.closing, null);
});

test("la hora se muestra en formato de 12 horas y lo que no es hora se ignora", () => {
  assert.equal(clockLabel("00:30"), "12:30 AM");
  assert.equal(clockLabel("12:00"), "12:00 PM");
  assert.equal(clockLabel("09:05"), "9:05 AM");
  assert.equal(clockLabel("23:59"), "11:59 PM");
  for (const bad of [null, undefined, "", "24:00", "9:00", "12:60", "mediodía"]) assert.equal(clockLabel(bad), null, String(bad));
});

test("cutText no parte palabras y deja el texto corto igual", () => {
  assert.equal(cutText("  hola   mundo  ", 50), "hola mundo");
  assert.equal(cutText("uno dos tres cuatro cinco", 14), "uno dos tres…");
  assert.ok(cutText("x".repeat(100), 20).length <= 20);
});

test("el nombre se ajusta solo en los dos estilos y SIEMPRE sale completo: corto va grande, largo baja y usa más renglones", () => {
  const short = fitName("Las Tunas", 420);
  const long = fitName("Gran Copa Internacional de Lazo por Parejas Memorial Don Ramón Villalobos 2026", 420);
  assert.ok(short.size > long.size, `${short.size} debe ser mayor que ${long.size}`);
  assert.equal(short.lines.join(" "), "LAS TUNAS", "va en mayúsculas");
  for (const style of ["limpio", "gigante", "fierro"]) {
    for (const name of ["Gran Lazada Anual de la Feria de San Francisco", "Copa Internacional de Lazo Memorial Don Ramón Villalobos de la Sierra Tarahumara 2026", "A"]) {
      for (const [maxHeight, width] of [[190, 520], [250, 660], [420, 944]]) {
        const { lines, size } = fitName(name, maxHeight, style, "es", width);
        assert.equal(lines.join(" "), name.toLocaleUpperCase("es-MX"), `${style}: no se recorta nada`);
        assert.ok(lines.every((line) => nameLines(line, size, style, width)), `${name}: ningún renglón se sale`);
        assert.ok(lines.length * size * 1.12 <= maxHeight + 0.001, `${style} ${name} en ${maxHeight}px: ${lines.length} líneas de ${size}px`);
      }
    }
  }
});

test("una palabra imposible de acomodar se parte, sin perder letras", () => {
  const fit = fitName("A".repeat(200), 250);
  assert.equal(fit.lines.join("").replaceAll(" ", ""), "A".repeat(200));
  assert.ok(!fit.lines.join("").includes("…"));
});

test("estilo, foto y encuadre solo aceptan sus valores; lo demás cae en el de siempre", () => {
  assert.equal(parsePosterStyle("gigante"), "gigante");
  assert.equal(parsePosterStyle("otro"), "limpio");
  assert.equal(parsePosterPhoto("corral"), "corral");
  assert.equal(parsePosterPhoto("../../.env.local"), "lazo", "nunca se lee un archivo fuera de la lista");
  assert.equal(parsePosterFocus("abajo"), "abajo");
  assert.equal(parsePosterFocus(null), "centro");
});

test("el control de tamaño agranda de verdad el título, en los dos estilos y con mucho texto, sin recortarlo", () => {
  assert.equal(parseTitleScale("1.2"), 1.2);
  assert.equal(parseTitleScale("9"), 1.2);
  assert.equal(parseTitleScale(null), 1);
  assert.equal(parseTextScale("0.1"), 0.92);
  assert.equal(parseTextScale("hola"), 1);
  const name = "Gran Lazada Anual de la Feria de San Francisco";
  for (const style of ["limpio", "gigante", "fierro"]) {
    const [small, normal, big] = [0.85, 1, 1.2].map((k) => buildPoster({ ...full, name }, "es", es, style, false, k).name);
    assert.ok(small.size < normal.size && normal.size < big.size, `${style}: ${small.size} < ${normal.size} < ${big.size}`);
    for (const n of [small, normal, big]) assert.equal(n.lines.join(" "), name.toLocaleUpperCase("es-MX"));
  }
});

test("las iniciales del sello saltan artículos y sirven con una sola palabra", () => {
  assert.equal(initials("Gran Lazada de San Francisco"), "GLS");
  assert.equal(initials("Las Tunas"), "LT");
  assert.equal(initials("Lazada"), "LA");
  assert.equal(initials("Copa de la Sierra"), "CS");
});

test("la foto propia debe ser PNG o JPG real y no pasar del tope", () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  assert.deepEqual(checkImage(jpg, MAX_PHOTO_BYTES), { ok: true, mime: "image/jpeg" });
  assert.deepEqual(checkImage(new Uint8Array(MAX_PHOTO_BYTES + 1), MAX_PHOTO_BYTES), { ok: false, reason: "too_big" });
  assert.equal(checkImage(new TextEncoder().encode("<svg></svg>"), MAX_PHOTO_BYTES).ok, false);
});

test("el póster es 2:3 (1080 x 1620), como las tarjetas", () => {
  assert.equal(POSTER.width * 3, POSTER.height * 2);
  assert.equal(POSTER.width, 1080);
});

test("el logo solo acepta PNG o JPG reales, con tope de peso; SVG, GIF, WebP sin convertir y HTML no", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  assert.deepEqual(checkPosterLogo(png), { ok: true, mime: "image/png" });
  assert.deepEqual(checkPosterLogo(jpg), { ok: true, mime: "image/jpeg" });
  assert.deepEqual(checkPosterLogo(new Uint8Array(0)), { ok: false, reason: "empty" });
  assert.deepEqual(checkPosterLogo(new Uint8Array(MAX_LOGO_BYTES + 1).fill(0xff)), { ok: false, reason: "too_big" });
  const enc = (s) => new TextEncoder().encode(s);
  for (const fake of [enc('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), enc("GIF89a......"), enc("<html><script>alert(1)</script></html>"), enc("RIFF....WEBPVP8 ")]) {
    assert.deepEqual(checkPosterLogo(fake), { ok: false, reason: "not_image" });
  }
  // Un archivo con nombre .png pero contenido distinto no pasa: solo cuentan los bytes.
  assert.equal(checkPosterLogo(enc("esto no es un png")).ok, false);
});

test("el póster guardado se reconoce por su nombre y solo en su evento (para reemplazar el anterior sin tocar otras fotos)", async () => {
  const { isPosterPath, posterStoragePath } = await import("../src/lib/event-poster.ts");
  const path = posterStoragePath("abc-123", 1700000000000);
  assert.equal(path, "abc-123/poster-1700000000000.png");
  assert.equal(isPosterPath("abc-123", path), true);
  assert.equal(posterStoragePath("abc-123", 5, "jpg"), "abc-123/poster-5.jpg");
  assert.equal(isPosterPath("abc-123", "abc-123/poster-5.jpg"), true); // la portada ligera (KIN-807) también se reemplaza
  assert.equal(isPosterPath("abc-123", "abc-123/0b1e-4c2f.jpg"), false); // una foto normal
  assert.equal(isPosterPath("abc-123", "abc-123/poster-x.png"), false);
  assert.equal(isPosterPath("abc-123", "otro-evento/poster-1700000000000.png"), false);
  assert.equal(isPosterPath("a.c", "abc/poster-1.png"), false); // el id no se interpreta como patrón
});
