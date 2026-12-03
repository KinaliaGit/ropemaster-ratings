import test from "node:test";
import assert from "node:assert/strict";
import { scrollToRestore } from "../src/lib/keep-scroll.ts";

const saved = { path: "/es/organizador/eventos/x", y: 1200, at: 1000 };

test("KIN-837: se vuelve a la misma altura solo si se sigue en la misma página", () => {
  assert.equal(scrollToRestore(saved, saved.path, "", 2000), 1200);
  assert.equal(scrollToRestore(saved, "/es/organizador", "", 2000), null);
  assert.equal(scrollToRestore(saved, saved.path, "#eventos", 2000), null);
  assert.equal(scrollToRestore(saved, saved.path, "", 60_000), null);
  assert.equal(scrollToRestore(null, saved.path, "", 2000), null);
});
