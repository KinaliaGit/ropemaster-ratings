// KIN-849: «en 2» en las tarjetas de resultados no decía de qué era el número. Ahora dice «en 2 rondas» (y «en 1 ronda»).
// Los diccionarios importan con el alias «@/», que Node no resuelve: se leen como texto.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (lang) => readFileSync(new URL(`../src/dictionaries/${lang}.ts`, import.meta.url), "utf8");
const textOf = (source, key) => source.match(new RegExp(`\\b${key}: "([^"]*)"`))?.[1];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k]));
const DICTS = { es: read("es"), en: read("en") };

test("el texto de «en N rondas» existe en singular y plural, en español e inglés", () => {
  for (const [lang, source] of Object.entries(DICTS)) {
    assert.equal(typeof textOf(source, "onOne"), "string", `${lang}.onOne`);
    assert.match(textOf(source, "onCount"), /\{n\}/, `${lang}.onCount lleva {n}`);
    assert.notEqual(textOf(source, "onOne"), textOf(source, "onCount"), lang);
  }
});

test("el número siempre va acompañado de la palabra «ronda(s)» / «round(s)»", () => {
  const { es, en } = DICTS;
  assert.equal(textOf(es, "onOne"), "en 1 ronda");
  assert.equal(fill(textOf(es, "onCount"), { n: 2 }), "en 2 rondas");
  assert.equal(fill(textOf(es, "onCount"), { n: 12 }), "en 12 rondas");
  assert.equal(textOf(en, "onOne"), "in 1 round");
  assert.equal(fill(textOf(en, "onCount"), { n: 2 }), "in 2 rounds");
});
