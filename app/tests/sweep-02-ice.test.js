/* Sweep 02: the Ice page. The phone is set to New York time before anything loads. */
process.env.TZ = "America/New_York";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs } from "../public/js/ice.js";
import { joinBlocks } from "../public/js/schedule.js";
import { seasonOf, seasonBefore, dueSeason } from "../public/js/season/model.js";

const noop = () => {};
class El {
  constructor(t) { this.tagName = t.toUpperCase(); this.children = []; this.dataset = {}; this.style = { setProperty: noop }; this.attrs = {}; this._html = ""; this.classList = { add: noop, remove: noop, toggle: noop, contains: () => false }; }
  set innerHTML(v) { this._html = String(v); } get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; }
  appendChild(c) { this.children.push(c); } append(...c) { this.children.push(...c); }
  remove() {} addEventListener() {} querySelector() { return null; } querySelectorAll() { return []; } closest() { return null; } focus() {}
}

async function iceAt(utcNow, today, session) {
  const ids = new Map(), store = new Map();
  globalThis.document = { getElementById: (id) => (ids.has(id) ? ids.get(id) : (ids.set(id, new El("div")), ids.get(id))), createElement: (t) => new El(t), body: new El("body"), documentElement: new El("html"), querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, head: new El("head"), styleSheets: [] };
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.window = globalThis; globalThis.addEventListener = noop; globalThis.scrollTo = noop;
  globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  store.set("skatelodge.iceview.v1", "all");
  globalThis.fetch = async (u) => {
    const start = new URL(String(u), "http://x").searchParams.get("start");
    return { ok: true, json: async () => ({ start, today, rinks: [{ id: "r1", name: "Rink One", city: "X", color: "#5fd8e6", schedule_page: "https://r1.example/s" }], sources: [{ id: "s1", rinkId: "r1", label: "R1" }], sessions: start === "2026-12-14" ? [session] : [], checks: {}, reports: [] }) };
  };
  const Real = Date, fixed = Real.parse(utcNow);
  globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(fixed); } static now() { return fixed; } };
  try {
    await import("../public/js/week.js?sweep02");
    await new Promise((r) => setTimeout(r, 200));
    return ids.get("main").innerHTML;
  } finally { globalThis.Date = Real; }
}

test("BUG: a session later today in Pacific time is not 'Finished' on a phone in New York", async () => {
  /* 2:00 pm Pacific (22:00Z, Monday 14 Dec) is 5:00 pm in New York; the 3 to 4 pm Pacific session has not started. */
  const html = await iceAt("2026-12-14T22:00:00Z", "2026-12-14", { sourceId: "s1", rinkId: "r1", date: "2026-12-14", start: "15:00", end: "16:00", kind: "public", title: "" });
  assert.ok(html.includes("Public skate"), "page drew the session");
  assert.doesNotMatch(html, /Finished for today/, "week.js:337 compares the Pacific session with the phone's own clock");
});

test("BUG: buildIcs lets a bare CR in a title start a new calendar line", () => {
  const text = buildIcs([{ id: "x", rinkId: "r", kind: "public", date: "2026-12-14", days: [], start: "10:00", end: "11:00", note: "Hi\rATTACH:http://evil.example/x", price: null, skip: [] }], [{ id: "r", name: "R", city: "C" }]);
  assert.equal(text.replace(/\r\n/g, "").includes("\r"), false, "ice.js:450 icsText only escapes \\r?\\n");
});

test("slots of one rink join even with another rink's session between them", () => {
  const s = (rinkId, start, end) => ({ date: "2026-12-14", rinkId, kind: "freestyle", title: "", start, end });
  const out = joinBlocks([s("a", "06:00", "06:30"), s("b", "06:15", "06:45"), s("a", "06:30", "07:00")]);
  assert.equal(out.length, 2);
  assert.equal(out[0].end, "07:00");
});

test("a season ends the day before the next; July default", () => {
  assert.deepEqual([seasonOf("2026-03-01").start, seasonOf("2026-03-01").end], ["2025-07-01", "2026-06-30"]);
  assert.equal(seasonBefore("2026-07-02").start, "2025-07-01");
  assert.equal(dueSeason([{ date: "2026-06-30" }], 7, "2026-07-02", "2025-07-01"), null);
  assert.equal(dueSeason([{ date: "2026-06-30" }], 7, "2026-07-02", null).start, "2025-07-01");
});
