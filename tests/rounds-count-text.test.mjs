// KIN-849: «en 2» en las tarjetas de resultados no decía de qué era el número. Ahora dice «en 2 rondas» (y «en 1 ronda»).
// Los diccionarios importan con el alias «@/», que Node no resuelve: se leen como texto.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (lang) => readFileSync(new URL(`../src/dictionaries/${lang}.ts`, import.meta.url), "utf8");
const textOf = (source, key) => source.match(new RegExp(`\\b${key}: "([^"]*)"`))?.[1];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k]));
const KEYS = ["onCountOne", "onCountMany", "totalOnOne", "totalOnMany", "statTotalOnOne", "statTotalOnMany"];
const DICTS = { es: read("es"), en: read("en") };

test("cada texto de «en N rondas» existe en singular y plural, en español e inglés", () => {
  for (const [lang, source] of Object.entries(DICTS)) {
    for (const key of KEYS) {
      const text = textOf(source, key);
      assert.equal(typeof text, "string", `${lang}.${key}`);
      assert.match(text, /\{n\}/, `${lang}.${key} lleva {n}`);
    }
    assert.notEqual(textOf(source, "onCountOne"), textOf(source, "onCountMany"), lang);
  }
});

test("el número siempre va acompañado de la palabra «ronda(s)» / «round(s)»", () => {
  const { es, en } = DICTS;
  assert.equal(fill(textOf(es, "onCountOne"), { n: 1 }), "en 1 ronda");
  assert.equal(fill(textOf(es, "onCountMany"), { n: 2 }), "en 2 rondas");
  assert.equal(fill(textOf(es, "onCountMany"), { n: 12 }), "en 12 rondas");
  assert.equal(fill(textOf(en, "onCountOne"), { n: 1 }), "in 1 round");
  assert.equal(fill(textOf(en, "onCountMany"), { n: 2 }), "in 2 rounds");
  assert.equal(fill(textOf(es, "totalOnMany"), { total: "18.20", n: 2 }), "18.20 en 2 rondas");
  assert.equal(fill(textOf(en, "statTotalOnOne"), { n: 1 }), "Aggregate in 1 round");
});

test("ya no queda el texto suelto «en {n}» ni su uso en el código", () => {
  for (const source of Object.values(DICTS)) {
    for (const key of ["onCount", "totalOn", "statTotalOn"]) assert.equal(textOf(source, key), undefined, key);
  }
  for (const file of ["../src/components/LiveBoard.tsx", "../src/lib/event-results-view.ts"]) {
    const code = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(code, /\.(onCount|totalOn|statTotalOn)\b/, file);
  }
});
