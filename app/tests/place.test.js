/* Picking a rink (public/js/place.js), with a fake <select> and storage: a slow connection must not lose the rink
   (bug hunt, 2026-12-04). */
import { test } from "node:test";
import assert from "node:assert/strict";

const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: (k) => delete store[k] };
globalThis.Option = class { constructor(text, value) { this.textContent = text; this.value = value; } };
const { fillPlaces, chosenPlace, rememberPlace } = await import("../public/js/place.js");

function select() {
  const on = {};
  return {
    options: [], value: "", on,
    get selectedOptions() { return this.options.filter((o) => o.value === this.value); },
    replaceChildren(...o) { this.options = o; },
    addEventListener(t, f) { on[t] = f; },
  };
}
const box = () => ({ value: "", hidden: true, addEventListener() {} });
const tick = () => new Promise((r) => setTimeout(r, 5));

test("on a slow connection the box is filled at once from the kept list, with the remembered rink", async () => {
  for (const k of Object.keys(store)) delete store[k];
  store["skatelodge.rinks.v1"] = JSON.stringify([{ id: "kent", name: "Kent Valley Ice Centre" }, { id: "brem", name: "Bremerton Ice Center" }]);
  rememberPlace({ id: "kent", name: "Kent Valley Ice Centre" });
  let answer;
  globalThis.fetch = () => new Promise((r) => (answer = r));
  const sel = select(), other = box();
  const done = fillPlaces(sel, other);
  await tick();
  assert.equal(sel.value, "kent", "chosen before the rink page answers");
  assert.deepEqual(chosenPlace(sel, other), { id: "kent", name: "Kent Valley Ice Centre" });
  sel.value = "brem";
  sel.on.change();
  answer({ ok: true, json: async () => ({ rinks: [{ id: "kent", name: "Kent Valley Ice Centre" }, { id: "brem", name: "Bremerton Ice Center" }, { id: "new", name: "New Rink" }] }) });
  await done;
  assert.equal(sel.options.length, 5, "the fresh list replaces the kept one");
  assert.equal(sel.value, "brem", "and the skater's own choice meanwhile is kept");
});

test("saving before the box is filled at all keeps the remembered rink and doesn't wipe it", () => {
  rememberPlace({ id: "kent", name: "Kent Valley Ice Centre" });
  const sel = select(), other = box();
  assert.deepEqual(chosenPlace(sel, other), { id: "kent", name: "Kent Valley Ice Centre" });
  assert.equal(JSON.parse(store["skatelodge.lastRink.v1"]).id, "kent");
});

test("a rink typed in, and Not at a rink, are kept as chosen", async () => {
  globalThis.fetch = async () => ({ ok: false });
  rememberPlace({ id: "other", name: "Backyard pond" });
  const sel = select(), other = box();
  await fillPlaces(sel, other);
  assert.equal(sel.value, "other");
  assert.equal(other.value, "Backyard pond");
  sel.value = "";
  assert.equal(chosenPlace(sel, other), null);
  assert.equal(store["skatelodge.lastRink.v1"], "null", "Not at a rink, chosen, is remembered");
});

test("with no list kept yet, the remembered rink keeps its id", async () => {
  for (const k of Object.keys(store)) delete store[k];
  rememberPlace({ id: "kent", name: "Kent Valley Ice Centre" });
  globalThis.fetch = () => new Promise(() => {});
  const sel = select(), other = box();
  fillPlaces(sel, other);
  await tick();
  assert.deepEqual(chosenPlace(sel, other), { id: "kent", name: "Kent Valley Ice Centre" });
});
