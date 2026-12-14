/* Audit 01: the redesign's frame and navigation (bottom bar, All sheet, top bar, the cloud, Home's note of the day).
   Tests named "BUG: ..." are expected to FAIL against the current code; every other test should pass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import { barStep, BAR_START, SHRINK_AFTER, GROW_AFTER, TOP } from "../public/js/frame/bar.js";
import { PAGES, DEFAULT_FAVS, readFavs, pageForPath, activeTab, page } from "../public/js/frame/pages.js";
import { noteOfDay } from "../public/js/home/logic.js";
import { WORDS } from "../public/js/words.js";

class Store {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}
const storage = () => new Proxy(new Store(), { ownKeys: (t) => [...t.m.keys()], getOwnPropertyDescriptor: (t, k) => (t.m.has(k) ? { enumerable: true, configurable: true, value: t.m.get(k) } : undefined) });
globalThis.localStorage = storage();
const C = await import("../public/js/frame/cloud.js");
const W = await import("../public/js/account/waiting.js");

const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const signIn = (s, id) => s.setItem("sb-abcdefghij-auth-token", JSON.stringify({ access_token: `${part({ alg: "none" })}.${part({ sub: id, aal: "aal2" })}.x`, user: { id } }));

/* ---------- where every link goes, and which tab is lit ---------- */

test("every bar button and All-sheet tile goes to a path that is read back as the same page", () => {
  for (const p of PAGES) {
    assert.equal(pageForPath(p.path), p.id, `${p.name} links to ${p.path}`);
    assert.equal(page(p.id).path, p.path);
  }
});

test("the lit tab is right on every page, in every URL form the site serves", () => {
  for (const favs of [DEFAULT_FAVS, ["club", "account", "privacy", "coach"]]) {
    for (const p of PAGES) {
      const want = favs.includes(p.id) ? p.id : "all";
      const forms = p.path === "/" ? ["/", "/index", "/index.html", "/?x=1"] : [p.path, `${p.path}.html`, `${p.path}/`, `${p.path}?id=3#x`];
      for (const f of forms) assert.equal(activeTab(f, favs), want, `${f} with ${favs.join(",")}`);
    }
  }
  assert.equal(activeTab("/skill", DEFAULT_FAVS), "practice", "a skill lights Practice");
  assert.equal(activeTab("/review", ["account", "ice", "home", "coach"]), "account", "Reports lights You");
  assert.equal(activeTab("/probe", DEFAULT_FAVS), "all");
});

test("odd stored favourites never add a link and fall back to the default four", () => {
  for (const raw of ["null", '"home"', "4", "true", "{}", '["__proto__","constructor","toString","home"]', "[null,null,null,null]", "", "[]"]) {
    assert.deepEqual(readFavs(raw), DEFAULT_FAVS, raw);
  }
  for (const id of readFavs('["privacy","account","club","friends"]')) assert.ok(page(id), id);
});

/* ---------- the theme ---------- */

function runLook(stored, throws = false) {
  let set = null;
  const ctx = {
    localStorage: { getItem: () => { if (throws) throw new Error("no storage"); return stored; } },
    document: { documentElement: { setAttribute: (k, v) => { set = [k, v]; } } },
  };
  vm.runInNewContext(readFileSync(new URL("../public/js/look.js", import.meta.url), "utf8"), ctx);
  return set;
}

test("the theme is Frost unless a known theme is stored, whatever odd value is there", () => {
  assert.deepEqual(runLook("cabin"), ["data-theme", "cabin"]);
  assert.deepEqual(runLook("frost"), ["data-theme", "frost"]);
  for (const v of [null, "", "Cabin", '"cabin"', "night", "cabin ", "<b>"]) assert.deepEqual(runLook(v), ["data-theme", "frost"], String(v));
  assert.deepEqual(runLook(null, true), ["data-theme", "frost"], "no storage");
});

/* ---------- the bar's shrink and grow thresholds ---------- */

test("shrink and grow thresholds: strictly more than 24 down, strictly more than 48 up, always full within 8 of the top", () => {
  const go = (ys, maxY = 5000) => ys.reduce((s, y) => barStep(s, y, maxY), BAR_START);
  const at100 = { small: false, last: 100, travel: 0 }; // the full bar after a tap, 100 points down
  assert.equal(barStep(at100, 100 + SHRINK_AFTER).small, false, "exactly 24 down");
  assert.equal(barStep(at100, 100 + SHRINK_AFTER + 1).small, true, "25 down");
  assert.equal(go([100, 400, 400 - GROW_AFTER]).small, true, "exactly 48 up");
  assert.equal(go([100, 400, 400 - GROW_AFTER - 1]).small, false, "49 up");
  assert.equal(go([100, 400, TOP]).small, false, "at the top line");
  assert.equal(go([100, 400, TOP + 1]).small, false, "a long way up grows it anyway");
  assert.equal(go([200, 400, 380, 400, 380, 400]).small, true, "a wobble never grows it");
});

/* ---------- the cloud ---------- */

test("the You page itself never shows the asking cloud (it asks on the page)", () => {
  for (const path of ["/account", "/account.html", "/account/"]) {
    const onYouPage = pageForPath(path) === "account";
    assert.equal(C.decide({ user: "u1", lastUser: null, at: null, hasLog: true, onYouPage }).cloud, null, path);
  }
});

/* frame.js line 275: const onYouPage = pageForPath(location.pathname) === "account"; (an existing test in cloud.test.js
   pins that text). pageForPath sends /profile and /review to "account" so the bar lights You there, but those pages
   don't ask the move-in question: only account.js does (moveInStep). So on them the cloud is hidden and nothing asks. */
test("BUG: the asking cloud shows on Profile and Reports, which don't ask the move-in question themselves", () => {
  for (const path of ["/profile", "/review"]) {
    const onYouPage = pageForPath(path) === "account";
    assert.equal(C.decide({ user: "u1", lastUser: null, at: null, hasLog: true, onYouPage }).cloud, "ask", `${path}: the cloud is hidden, but only /account asks`);
  }
});

/* phoneFacts reads `waiting?.at` without checking its type. An array or string has a built-in .at method, so `at`
   becomes a function and the cloud says something is waiting, while waiting.js (clean: typeof at === "string") says
   nothing is, so no sync ever clears it. A number does the same. */
test("BUG: an odd stored waiting value never shows the cloud when waiting.js says nothing is waiting", () => {
  for (const raw of ["[]", '"x"', '{"at":12345}', "[1,2]"]) {
    const s = storage();
    signIn(s, "u1");
    s.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1" }));
    s.setItem(C.WAITING_KEY, raw);
    assert.equal(W.somethingWaiting(s), false, `${raw}: waiting.js sees nothing`);
    const d = C.decide(C.phoneFacts(s, Date.parse("2026-12-04T12:00:00Z")));
    assert.equal(d.cloud, null, `${raw}: the cloud says saves are waiting, though waiting.js says none are`);
  }
});

/* ---------- the note of the day ---------- */

function notesIn(tz, days) {
  const code = `import { noteOfDay } from ${JSON.stringify(new URL("../public/js/home/logic.js", import.meta.url).href)};
    const L = Array.from({ length: 13 }, (_, i) => "line " + i);
    console.log(JSON.stringify(${JSON.stringify(days)}.map((d) => noteOfDay(d, L))));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
const consecutiveDiffer = (notes, days, tz) => {
  for (let i = 1; i < notes.length; i++) assert.notEqual(notes[i], notes[i - 1], `${tz}: ${days[i - 1]} and ${days[i]} show the same note`);
};

test("the note changes every day across Seattle's clock changes, months and the new year", () => {
  const days = ["2026-03-07", "2026-03-08", "2026-03-09", "2026-10-31", "2026-11-01", "2026-11-02", "2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01"];
  const notes = notesIn("America/Los_Angeles", days);
  for (let i = 1; i < 3; i++) assert.notEqual(notes[i], notes[i - 1]);
  for (let i = 4; i < 6; i++) assert.notEqual(notes[i], notes[i - 1]);
  assert.notEqual(notes[7], notes[6], "new year");
  assert.notEqual(notes[9], notes[8], "end of February");
});

test("the note with no lines, or a bad list, is empty", () => {
  assert.equal(noteOfDay("2026-12-04", []), "");
  assert.equal(noteOfDay("2026-12-04", null), "");
  assert.equal(noteOfDay("2026-12-04", "not a list"), "");
  assert.equal(noteOfDay("2026-12-04", ["only one"]), "only one");
  assert.ok(WORDS.any.lines.includes(noteOfDay("2026-12-04", WORDS.any.lines)));
});

/* noteOfDay rounds local midnight / 86400000. In a zone at UTC+12 that becomes UTC+13 for summer time (New Zealand),
   local midnight is exactly half a day off, so Math.round goes one way before the change and the other way after it. */
test("BUG: the note of the day changes the next day in New Zealand when the clocks go forward", () => {
  const days = ["2026-09-26", "2026-09-27", "2026-09-28", "2026-09-29"];
  consecutiveDiffer(notesIn("Pacific/Auckland", days), days, "Pacific/Auckland");
});
