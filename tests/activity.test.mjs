import test from "node:test";
import assert from "node:assert/strict";
import { ACTIVITY_MAX, ACTIVITY_PAGE, activityWhen, mergeActivity, parseActivityShown, parseActivityType } from "../src/lib/activity.ts";

const item = (id, at) => ({ id, at });

test("KIN-747: mezcla las acciones de lo más nuevo a lo más viejo y avisa si hay más", () => {
  const a = [item("a", "2026-11-26T10:00:00Z"), item("c", "2026-11-24T10:00:00Z")];
  const b = [item("b", "2026-11-25T10:00:00Z")];
  assert.deepEqual(mergeActivity([a, b], 2).items.map((x) => x.id), ["a", "b"]);
  assert.equal(mergeActivity([a, b], 2).more, true);
  assert.equal(mergeActivity([a, b], 3).more, false);
});

test("los filtros de la dirección se limitan a lo conocido", () => {
  assert.equal(parseActivityType("pago"), "pago");
  assert.equal(parseActivityType("rol"), "rol");
  assert.equal(parseActivityType("otro"), "");
  assert.equal(parseActivityShown(undefined), ACTIVITY_PAGE);
  assert.equal(parseActivityShown("60"), 60);
  assert.equal(parseActivityShown("9999"), ACTIVITY_MAX);
});

test("la fecha dice hoy o ayer según la zona del evento", () => {
  const l = { today: "hoy", yesterday: "ayer" };
  const now = Date.parse("2026-11-26T20:00:00Z"); // 14:00 en Chihuahua
  const when = (iso) => activityWhen(iso, "America/Chihuahua", "es", l, now);
  assert.equal(when("2026-11-26T16:42:00Z"), "hoy 10:42");
  assert.equal(when("2026-11-26T03:00:00Z"), "ayer 21:00"); // en UTC ya es 26, allá todavía era 25
  assert.match(when("2026-11-03T18:00:00Z"), /^3 nov, 12:00$/);
});
