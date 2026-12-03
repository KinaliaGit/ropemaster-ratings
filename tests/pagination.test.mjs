import test from "node:test";
import assert from "node:assert/strict";
import { paginate, parsePage } from "../src/lib/pagination.ts";

test("KIN-847: diez por página, con «11–20 de 47»", () => {
  assert.deepEqual(paginate(47, 2), { page: 2, pages: 5, start: 10, end: 20, from: 11, to: 20, total: 47 });
  assert.equal(paginate(47, 5).to, 47);
  assert.equal(paginate(10, 1).pages, 1);
});

test("una página que ya no existe cae en la última, y sin registros no truena", () => {
  assert.equal(paginate(20, 3).page, 2);
  assert.deepEqual(paginate(0, 4), { page: 1, pages: 1, start: 0, end: 0, from: 0, to: 0, total: 0 });
  for (const v of ["0", "-1", "x", ["2"], undefined]) assert.equal(parsePage(v), 1);
  assert.equal(parsePage("3"), 3);
});
