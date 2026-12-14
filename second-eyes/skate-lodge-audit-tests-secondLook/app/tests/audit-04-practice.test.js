/* Audit 04: the practice log, its page, and the shared helpers (util.js, shared.js). Tests named "BUG:" fail on purpose
   against the current code; the rest pin down behaviour that had no test yet. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { cleanLog, sessionFromPlan, OUTCOMES } from "../public/js/practice/log.js";
import { firstsIn } from "../public/js/celebrate/stamps.js";
import { esc, html, raw, todayISO, addDays, daysBetween, weekKey, fmtMinutes, durationParts } from "../public/js/util.js";
import { problemWith, dayChoices, countWords, isSharedKey } from "../public/js/shared.js";

const tries = (o = {}) => Object.fromEntries(OUTCOMES.map((k) => [k, o[k] || 0]));

/* ---------- the practice log's cleaning ---------- */

test("BUG: a stored session on a day that doesn't exist (2026-02-31) is dropped, as ice.js's isDay does", () => {
  const log = cleanLog({ schema: 1, sessions: [{ id: "a", date: "2026-02-31", entries: [{ skillId: "x", stars: 3 }] }] });
  assert.equal(log.sessions.length, 0, `kept a session dated ${log.sessions[0]?.date} with savedAt ${log.sessions[0]?.savedAt}`);
});

test("BUG: saving a session when the log already holds 2000 keeps the new one (not silently dropped)", () => {
  const old = Array.from({ length: 2000 }, (_, i) => ({ id: `s${i}`, date: "2025-01-01", savedAt: new Date(Date.UTC(2025, 0, 1) + i * 60000).toISOString(), entries: [] }));
  const log = cleanLog({ schema: 1, sessions: old });
  const tonight = { id: "tonight", date: "2026-12-04", savedAt: "2026-12-04T05:00:00.000Z", minutes: 60, note: "", entries: [{ skillId: "x", tries: null, stars: 3, target: null, note: "" }] };
  /* Exactly what practice.js does on Save. */
  const after = cleanLog({ ...log, sessions: [...log.sessions, tonight] });
  assert.ok(after.sessions.some((s) => s.id === "tonight"), "tonight's session was dropped while the page says \"Saved.\"");
});

test("a skill's first Solid is 4 stars or more, celebrated once; a jump's tallies are never a Solid", () => {
  const now = { date: "2026-12-04", entries: [{ skillId: "spin", tries: null, stars: 4 }, { skillId: "jump", tries: tries({ fell: 2 }), stars: 0 }] };
  assert.deepEqual(firstsIn(now, []).map((f) => f.kind), ["solid"]);
  assert.deepEqual(firstsIn(now, [{ entries: [{ skillId: "spin", stars: 5 }] }]), [], "already Solid before");
  assert.deepEqual(firstsIn({ entries: [{ skillId: "spin", tries: null, stars: 3 }] }, []), [], "Getting there is not Solid");
});

test("a plan line for a jump starts with every outcome at zero, carrying its target", () => {
  const s = sessionFromPlan({ bookedMin: 45, items: [{ skillId: "j", target: { landed: 3, of: 5 } }, { skillId: "k", target: null }] }, (id) => id === "j", { id: "x", date: "2026-12-04" });
  assert.deepEqual(s.entries[0].tries, tries());
  assert.equal(s.entries[1].tries, null);
  assert.deepEqual(s.entries[0].target, { landed: 3, of: 5 });
  assert.equal(s.minutes, 45);
});

/* ---------- shared helpers ---------- */

test("util: escaping, html templates, and local dates across DST and week boundaries", () => {
  assert.equal(esc(`<a href="x" onclick='y'>&`), "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;");
  assert.equal(esc(null), "");
  assert.equal(String(html`<b title="${'"x'}">${raw("<i>ok</i>")}${["<", raw(">")]}${null}${false}</b>`), `<b title="&quot;x"><i>ok</i>&lt;>false</b>`);
  assert.equal(todayISO(new Date(2026, 11, 4, 23, 59)), "2026-12-04", "local day, not UTC");
  assert.equal(addDays("2026-03-07", 2), "2026-03-09");
  assert.equal(addDays("2026-11-01", -1), "2026-10-31");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(daysBetween("2026-03-07", "2026-03-09"), 2);
  assert.equal(daysBetween("2026-10-31", "2026-11-02"), 2);
  assert.equal(weekKey("2026-12-06"), "2026-11-30", "Sunday belongs to the week that started Monday");
  assert.equal(weekKey("2026-11-30"), "2026-11-30");
  assert.equal(fmtMinutes(65), "1 hr 5 mins");
  assert.equal(fmtMinutes(0), "0 mins");
  assert.deepEqual(durationParts(3613).map((p) => p.n), [1, 0, 13], "a zero in the middle stays");
});

test("shared: a suggestion's day is today up to 35 days ahead; counts only from 3; shared keys are uuids", () => {
  const ok = { kind: "freestyle", date: "2026-12-04", start: "18:00", end: "19:00" };
  assert.equal(problemWith(ok, "2026-12-04"), "");
  assert.notEqual(problemWith({ ...ok, date: "2026-12-03" }, "2026-12-04"), "");
  assert.equal(problemWith({ ...ok, date: "2027-01-08" }, "2026-12-04"), "");
  assert.notEqual(problemWith({ ...ok, date: "2027-01-09" }, "2026-12-04"), "");
  assert.notEqual(problemWith({ ...ok, start: "19:00", end: "18:00" }, "2026-12-04"), "");
  const days = dayChoices("2026-12-30");
  assert.equal(days.length, 36);
  assert.equal(days[0].label, "Today");
  assert.equal(days[35].date, "2027-02-03");
  assert.equal(countWords(2), "");
  assert.equal(countWords(3, true), "You and 3 others picked this");
  assert.equal(isSharedKey("shared:0f8fad5b-d9cb-469f-a165-70867728950e"), true);
  assert.equal(isSharedKey("shared:../x"), false);
});

/* ---------- the practice page itself, in a pretend browser ---------- */

/* Swap the page's account, Jump Lab, celebration and kiss-and-cry modules (and place.js, for practice.js only) for
   stand-ins that do nothing, so practice.js can run in Node. */
const STUBS = {
  "/public/js/account/auto.js": ["autoSync", "syncSoon", "forgetSession", "forgetPlan", "deleteRemoteAll", "inAccount", "myProgress", "setWeeklyGoal", "myName", "canReport", "reportSession", "gameCall"],
  "/public/js/jump/history.js": ["listJumps", "keepStorage"],
  "/public/js/celebrate/celebrate.js": ["celebrate"],
  "/public/js/game/kisscry.js": ["showKissAndCry"],
  "/public/js/place.js": ["fillPlaces", "chosenPlace"],
};
const hooks = `
const STUBS = ${JSON.stringify(STUBS)};
export async function resolve(spec, ctx, next) {
  const r = await next(spec, ctx);
  for (const [end, names] of Object.entries(STUBS)) {
    if (!r.url.endsWith(end)) continue;
    if (end === "/public/js/place.js" && !(ctx.parentURL || "").includes("/public/js/practice.js")) continue;
    const src = names.map((n) => "export const " + n + " = (...a) => globalThis.__audit04[" + JSON.stringify(n) + "](...a);").join("\\n");
    return { url: "data:text/javascript," + encodeURIComponent(src), shortCircuit: true };
  }
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

class Store {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
class El {
  constructor(tag = "div") {
    Object.assign(this, { tagName: tag.toUpperCase(), value: "", textContent: "", hidden: false, disabled: false, children: [], dataset: {}, attrs: {}, on: {} });
    this.style = { setProperty() {} };
  }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  fire(t, extra = {}) { for (const f of this.on[t] || []) f({ target: this, ...extra }); }
  click() { this.fire("click"); }
  replaceChildren(...c) { this.children = c; }
  append(...c) { this.children.push(...c); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return new El("label"); }
  get nextElementSibling() { return new El(); }
  remove() {}
}
globalThis.Option = class extends El {
  constructor(text = "", value = "") { super("option"); this.textContent = text; this.value = value; }
};

const SKILLS = new URL("../public/data/skills/", import.meta.url);
const serveSkills = async (url) => ({ json: async () => JSON.parse(readFileSync(new URL(String(url).replace("/data/skills/", ""), SKILLS), "utf8")) });
let run = 0;

/* Opens /practice with this storage. Returns the page's elements by id. */
async function openPractice({ store, skillsLoad = true }) {
  const els = new Map();
  globalThis.document = {
    getElementById: (id) => (els.has(id) || els.set(id, new El()), els.get(id)),
    createElement: (t) => new El(t),
    createElementNS: (_, t) => new El(t),
    body: new El("body"),
  };
  globalThis.localStorage = store;
  globalThis.window = { print() {} };
  globalThis.confirm = () => true;
  globalThis.fetch = skillsLoad ? serveSkills : async () => { throw new Error("offline"); };
  const calls = { kissAndCry: 0 };
  globalThis.__audit04 = {
    autoSync() {}, syncSoon: async () => false, forgetSession() {}, forgetPlan() {}, deleteRemoteAll: async () => true, inAccount: async () => false,
    myProgress: async () => ({ signedIn: false }), setWeeklyGoal: async () => null, myName: async () => null, canReport: async () => false,
    reportSession: async () => null, gameCall: async () => null, listJumps: async () => [], keepStorage() {}, celebrate: async () => {},
    showKissAndCry: async () => { calls.kissAndCry++; }, fillPlaces: async () => [], chosenPlace: () => null,
  };
  let error = null;
  try {
    await import(`../public/js/practice.js?run=${++run}`);
  } catch (e) {
    error = e;
  }
  await new Promise((r) => setTimeout(r, 20));
  return { $: (id) => els.get(id) || document.getElementById(id), calls, error };
}

const localDay = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return todayISO(d);
};
const WALTZ = "pre-free-skate.waltz-jump";
const storeWith = (draft, items) => {
  const s = new Store();
  s.setItem("skatelodge.practice.v1", JSON.stringify({ schema: 1, plan: { bookedMin: 60, items }, sessions: [] }));
  if (draft) s.setItem("skatelodge.practice.v1.draft", JSON.stringify(draft));
  return s;
};

test("the practice page opens in the pretend browser and keeps tonight's tallies", async () => {
  const draft = { id: "d1", date: localDay(), savedAt: new Date().toISOString(), minutes: 60, note: "", entries: [{ skillId: WALTZ, tries: tries({ landed: 3, fell: 1 }), stars: 0, target: null, note: "" }] };
  const store = storeWith(draft, [{ skillId: WALTZ, target: null }]);
  const { error } = await openPractice({ store });
  assert.equal(error, null);
  const kept = JSON.parse(store.getItem("skatelodge.practice.v1.draft"));
  assert.deepEqual(kept.entries[0].tries, tries({ landed: 3, fell: 1 }));
});

test("BUG: when the skill lists can't load, the page still starts: no crash, and the history is shown", async () => {
  const store = storeWith(null, [{ skillId: WALTZ, target: null }]);
  const log = JSON.parse(store.getItem("skatelodge.practice.v1"));
  log.sessions = [{ id: "s1", date: "2026-12-01", savedAt: "2026-12-01T20:00:00.000Z", minutes: 60, entries: [{ skillId: WALTZ, tries: tries({ landed: 1 }) }] }];
  store.setItem("skatelodge.practice.v1", JSON.stringify(log));
  const { $, error } = await openPractice({ store, skillsLoad: false });
  assert.equal(error, null, `the page threw: ${error}`);
  assert.equal($("sessions").children.length, 1, "Your sessions is drawn");
});

test("BUG: when the skill lists can't load, tonight's jump tallies in the draft are not wiped", async () => {
  const draft = { id: "d1", date: localDay(), savedAt: new Date().toISOString(), minutes: 60, note: "", entries: [{ skillId: WALTZ, tries: tries({ landed: 3, fell: 1 }), stars: 0, target: null, note: "" }] };
  const store = storeWith(draft, [{ skillId: WALTZ, target: null }]);
  await openPractice({ store, skillsLoad: false });
  const kept = JSON.parse(store.getItem("skatelodge.practice.v1.draft"));
  assert.deepEqual(kept.entries[0].tries, tries({ landed: 3, fell: 1 }), `the saved draft's tallies became ${JSON.stringify(kept.entries[0].tries)}`);
});

test("BUG: a date the skater picked for tonight's log stays picked after the plan changes", async () => {
  const store = storeWith(null, [{ skillId: "pre-free-skate.forward-spiral", target: null }]);
  const { $ } = await openPractice({ store });
  const yesterday = localDay(-1);
  $("log-date").value = yesterday;
  $("log-date").fire("change");
  assert.equal(JSON.parse(store.getItem("skatelodge.practice.v1.draft")).date, yesterday, "the pick is stored");
  $("booked").value = "90";
  $("booked").fire("change");
  assert.equal($("log-date").value, yesterday, `the picked date ${yesterday} went back to ${$("log-date").value} when the ice time changed`);
});

test("saving logs the session once, keeps only filled lines, and starts a fresh draft for today", async () => {
  const draft = { id: "d1", date: localDay(), savedAt: new Date().toISOString(), minutes: 60, note: "", entries: [{ skillId: WALTZ, tries: tries({ landed: 2 }), stars: 0, target: { landed: 2, of: 4 }, note: "" }] };
  const store = storeWith(draft, [{ skillId: WALTZ, target: { landed: 2, of: 4 } }, { skillId: "pre-free-skate.forward-spiral", target: null }]);
  const { $, calls } = await openPractice({ store });
  $("log-save").click();
  await new Promise((r) => setTimeout(r, 30));
  const log = JSON.parse(store.getItem("skatelodge.practice.v1"));
  assert.equal(log.sessions.length, 1);
  assert.equal(log.sessions[0].id, "d1");
  assert.deepEqual(log.sessions[0].entries.map((e) => e.skillId), [WALTZ], "the empty spiral line is left out");
  assert.match($("log-msg").textContent, /^Saved\. Targets met: 1 of 1\./);
  assert.equal(calls.kissAndCry, 1);
  const next = JSON.parse(store.getItem("skatelodge.practice.v1.draft"));
  assert.notEqual(next.id, "d1");
  assert.equal(next.date, localDay());
  assert.equal(next.entries[0].tries.landed, 0);
});

test("homework links open the skill card at the homework's own skill id", () => {
  const src = readFileSync(new URL("../public/js/from-coach.js", import.meta.url), "utf8");
  assert.match(src, /words\.href = `\/skill#id=\$\{encodeURIComponent\(h\.skill\)\}`/);
  const cards = readFileSync(new URL("../public/js/skill/cards.js", import.meta.url), "utf8");
  assert.match(cards, /\^#id=\(\[a-z0-9\.-\]\{3,80\}\)\$/, "the card page reads #id=<skill>");
});
