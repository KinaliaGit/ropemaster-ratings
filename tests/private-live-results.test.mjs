import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// KIN-859: la foto en vivo y los resultados de un evento PRIVADO los ve solo quien puede ver el evento. Estas pruebas cuidan la FORMA del código
// (el permiso real lo prueban `npm run test:db` y la prueba manual): lo privado nunca entra en caché compartida ni en una respuesta pública.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const fn = (src, name) => {
  const start = src.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `no se encontró ${name}`);
  const next = src.indexOf("\nexport ", start + 1);
  return src.slice(start, next < 0 ? undefined : next);
};

test("los lectores PÚBLICOS de resultados usan la llave anónima y caché; los DEL ESPECTADOR usan su sesión y NO usan caché", () => {
  const src = read("src/lib/data/event-results.ts");
  for (const name of ["getEventResults", "getRoundsOfResults", "getEventResultRounds"]) {
    const body = fn(src, name);
    assert.match(body, /"use cache"/, `${name} es público y se cachea`);
    assert.match(body, /createPublicClient\(\)/, `${name} lee con la llave anónima`);
  }
  for (const name of ["getEventResultsForViewer", "searchEventResultsForViewer", "getRoundsOfResultsForViewer", "getEventResultRoundsForViewer"]) {
    const body = fn(src, name);
    assert.doesNotMatch(body, /use cache/, `${name} es de un evento privado: jamás en la caché compartida`);
    assert.match(body, /createServerSupabase\(\)/, `${name} lee con la sesión de quien visita`);
    assert.doesNotMatch(body, /createPublicClient|adminClient/, `${name} no usa llave anónima ni de servicio`);
  }
});

test("la ruta de la foto en vivo: lo público se comparte, lo privado es private/no-store y el 404 no se cachea", () => {
  const src = read("src/app/api/eventos/[id]/en-vivo/route.ts");
  assert.match(src, /scope === "public"/, "solo lo que salió de la lectura pública lleva caché pública");
  assert.match(src, /"Cache-Control": "private, no-store"/);
  assert.match(src, /Vary: "Cookie"/);
  assert.doesNotMatch(src, /adminClient/, "la ruta no habla con la base directo: pasa por readLiveRow");
  const notFound = src.slice(src.indexOf("if (!read.row)"), src.indexOf("const etag"));
  assert.doesNotMatch(notFound, /public/, "un 404 no se guarda en la CDN: quien sí tiene permiso lo vería vacío");
});

test("la lectura de la foto: primero lo público (llave de servicio) y solo después, con la sesión del espectador", () => {
  const src = read("src/lib/data/live.ts");
  assert.match(fn(src, "readPublicLiveRow"), /adminClient\(\)/);
  assert.match(fn(src, "readViewerLiveRow"), /createServerSupabase\(\)/);
  const read2 = fn(src, "readLiveRow");
  assert.ok(read2.indexOf("readPublicLiveRow") < read2.indexOf("readViewerLiveRow"), "primero lo público");
  assert.match(read2, /opts\.tryViewer/, "sin sesión no se prueba el camino del espectador");
});

test("las rutas de resultados: el privado responde con private/no-store y solo al espectador", () => {
  for (const p of ["src/app/api/eventos/[id]/resultados/route.ts", "src/app/api/eventos/[id]/resultados/[result]/rondas/route.ts"]) {
    const src = read(p);
    assert.match(src, /getEventForViewer/, `${p} prueba con la sesión cuando el evento no es público`);
    assert.match(src, /private, no-store/, `${p} no comparte lo privado`);
    assert.match(src, /public, max-age/, `${p} conserva la caché de lo público`);
  }
});

test("las páginas leen lo privado con la sesión de quien visita", () => {
  const live = read("src/app/[lang]/eventos/[id]/en-vivo/page.tsx");
  assert.match(live, /getEventForViewer/);
  assert.match(live, /readLiveRow\(e\.uuid, \{ tryViewer: viewer \}\)/);
  assert.doesNotMatch(live, /adminClient/);
  const detail = read("src/app/[lang]/eventos/[id]/page.tsx");
  assert.match(detail, /readLiveRow\(e\.uuid, \{ tryViewer: viewer \}\)/);
  assert.match(detail, /EventResultsSection[^>]*viewer=\{viewer\}/);
  const org = read("src/app/[lang]/organizador/eventos/[id]/page.tsx");
  assert.match(org, /EventResultsSection[^>]* viewer \/>/, "el panel del organizador lee sus resultados (privados incluidos) con su sesión");
  assert.match(read("src/components/EventResultsSection.tsx"), /viewer\s*=\s*false/);
});

test("la migración 0071: el privado solo para quien lo puede ver, y la llave de servicio no lo abre", () => {
  const sql = read("supabase/migrations/0071_en_vivo_de_eventos_privados.sql");
  assert.match(sql, /can_view_event\(/);
  assert.match(sql, /e\.visibility = 'publico'/);
  assert.match(sql, /e\.status in \('publicado', ?'finalizado'\)/);
  assert.match(sql, /revoke all on function public\.get_live_snapshot\(uuid\) from public/i);
  assert.match(sql, /grant execute on function public\.get_live_snapshot\(uuid\) to anon, authenticated, service_role/i);
});
