// Los textos de los formularios de evento y de serie se pasan enteros a componentes de cliente: una función dentro tumba la página
// con «A server error occurred». Los diccionarios importan con el alias «@/», que Node no resuelve: se transpilan sin los imports.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

async function dictionary(lang) {
  const source = readFileSync(new URL(`../src/dictionaries/${lang}.ts`, import.meta.url), "utf8").replace(/^import .*$/gm, "");
  const js = ts.transpileModule(`const MAX_UPLOAD_MB = 1;\n${source}`, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return (await import(`data:text/javascript,${encodeURIComponent(js)}`))[lang];
}

const functionsIn = (value, path) => Object.entries(value).flatMap(([key, v]) =>
  typeof v === "function" ? [`${path}.${key}`] : v && typeof v === "object" ? functionsIn(v, `${path}.${key}`) : []);

for (const lang of ["es", "en"]) {
  test(`${lang}: los textos que recibe el formulario de evento y el de serie no llevan funciones`, async () => {
    const t = await dictionary(lang);
    assert.deepEqual(functionsIn(t.org.form, "org.form"), []);
    assert.deepEqual(functionsIn(t.org.series.form, "org.series.form"), []);
    assert.deepEqual(functionsIn(t.org.arenas.picker, "org.arenas.picker"), []);
    assert.deepEqual(functionsIn(t.uploader, "uploader"), []);
  });
}
