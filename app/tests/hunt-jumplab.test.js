/* Jump Lab and the probe page, from the bug hunt (2026-12-04). Each test is for one finding (JL-1 to JL-20, the report's
   numbers) and fails without its fix.

   Most of them run the real page code (public/js/jumplab.js) on a made-up page: elements by id, a <video> that seeks, canvases
   that draw nothing, a pop-up. Only the parts bound to a browser are stand-ins: the body tracker, the history store, the
   celebration, the account's sync and the rink list. The turn counter, the clip checks, the status bar, the practice log and
   the stamps are the real ones. The body tracker and the history store are also run for real, against a made-up download
   and a made-up IndexedDB. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import "./ask-answer.mjs"; // the pages' questions

const PUBLIC = new URL("../public/", import.meta.url);
const read = (f) => readFileSync(new URL(f, PUBLIC), "utf8");

/* ---------- the stand-ins, swapped in by a module hook ---------- */

const STUBS = {
  tracker: `
    const T = () => globalThis.__jl.tracker;
    export const hipCentre = (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2];
    export function nearest(found, x, y) {
      let best = null, bestD = Infinity;
      for (const f of found) { const [hx, hy] = hipCentre(f.p), d = Math.hypot(hx - x, hy - y); if (d < bestD) (best = f), (bestD = d); }
      return best ? { person: best, distance: bestD } : null;
    }
    export async function loadTracker({ onProgress } = {}) { T().calls.push("load"); onProgress?.(24, 24); return {}; }
    export async function findPeople(video, t) { T().calls.push({ find: video.src, t }); return [{ p: T().pose(0), box: [0.4, 0.3, 0.6, 0.8] }]; }
    export async function track(video, { fps, from, to, onProgress, signal }) {
      T().calls.push({ track: video.src, from, to });
      const frames = [];
      for (let i = from; i < to; i++) {
        if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
        if (T().failAt === i) throw new Error("the tracker ran out of memory");
        await (T().perFrameMs ? new Promise((r) => setTimeout(r, T().perFrameMs)) : null);
        frames.push({ i, p: T().pose(i - from) });
        onProgress?.(i - from + 1, to - from);
      }
      return { w: 1000, h: 1000, fps, from, to, frames, msPerFrame: 5 };
    }`,
  history: `
    const H = () => globalThis.__jl.history;
    export async function saveJump(record, clip) { const db = H(), id = db.next++; db.jumps.push({ ...record, id, hasClip: !!clip }); if (clip) db.clips.set(id, clip); return id; }
    export async function listJumps() { return H().jumps.map((j) => ({ ...j })).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1)); }
    export async function listJumpHeads() { return (await listJumps()).map(({ points, ...j }) => ({ ...j, bodyFrames: points?.frames?.filter((f) => f?.length).length || 0 })); }
    export async function getJump(id) { const j = H().jumps.find((x) => x.id === id); return j ? { ...j } : null; }
    export async function deleteJump(id) { const db = H(), kept = db.jumps.find((j) => j.id === id); db.jumps = db.jumps.filter((j) => j.id !== id); db.clips.delete(id); return kept ? { ...kept } : null; }
    export async function deleteAll() { H().jumps = []; H().clips.clear(); }
    export async function keepStorage() { return true; }
    export async function getClip(id) { return H().clips.get(id); }`,
  celebrate: `export async function celebrate(o) { globalThis.__jl.celebrations.push(o); }`,
  auto: `
    export const autoSync = async () => null;
    export const syncSoon = () => Promise.resolve(false);
    export const forgetJump = (id) => globalThis.__jl.forgot.push(id);
    export const deleteRemoteAll = async (kind, local) => { if (local) await local(); return true; };
    export const inAccount = async () => false;`,
  place: `
    export const fillPlaces = () => {};
    export const chosenPlace = () => null;
    export function cleanPlace(p) {
      if (!p || typeof p !== "object") return null;
      const name = typeof p.name === "string" ? p.name.trim().slice(0, 80) : "";
      return name ? { id: p.id || "other", name } : null;
    }`,
  vision: `
    export const FilesetResolver = { forVisionTasks: async () => ({}) };
    export class PoseLandmarker {
      static POSE_CONNECTIONS = [];
      static async createFromOptions() { const l = { close() {} }; globalThis.__jl.built.push(l); return l; }
    }`,
  integrity: `export const checkedModel = async (bytes) => new Uint8Array(bytes);`,
};

const HOOKS = `
  let stubs = {};
  const as = (name) => ({ url: "data:text/javascript," + encodeURIComponent(stubs[name]), shortCircuit: true });
  export async function initialize(data) { stubs = data; }
  export async function resolve(specifier, context, next) {
    if (specifier === "/vendor/mediapipe-1.2.3/vision_bundle.mjs") return as("vision");
    const r = await next(specifier, context);
    if (r.url.endsWith("/js/jump/integrity.js") && (context.parentURL || "").includes("/js/jump/tracker.js?real")) return as("integrity");
    for (const [end, name] of [["/js/jump/tracker.js", "tracker"], ["/js/jump/history.js", "history"], ["/js/celebrate/celebrate.js", "celebrate"], ["/js/account/auto.js", "auto"], ["/js/place.js", "place"]]) {
      if (r.url.endsWith(end)) return as(name);
    }
    return r;
  }`;
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: STUBS });

/* ---------- a made-up page ---------- */

const IDS = new Set([...read("jumplab.html").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
async function until(cond, what = "the page", ms = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await tick(2);
  }
}

class El {
  constructor(tag = "div", id = null) {
    Object.assign(this, { tagName: tag.toUpperCase(), id, hidden: false, textContent: "", className: "", value: "", disabled: false, checked: false, children: [], listeners: {}, attrs: {}, dataset: {}, style: { setProperty() {} }, files: [] });
    this.classList = { set: new Set(), add: (c) => this.classList.set.add(c), remove: (c) => this.classList.set.delete(c), contains: (c) => this.classList.set.has(c) };
    this.parentElement = { clientWidth: 360 };
    this.width = 0;
    this.height = 0;
    this.picked = new Map();
  }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  dispatch(t, extra = {}) {
    const e = { type: t, target: this, currentTarget: this, preventDefault() {}, ...extra };
    const out = (this.listeners[t] || []).map((fn) => fn.call(this, e));
    if (this["on" + t]) out.push(this["on" + t](e));
    return Promise.all(out);
  }
  click() { return this.dispatch("click"); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...n) { for (const c of n) this.children.push(typeof c === "string" ? Object.assign(new El("#text"), { textContent: c }) : c); }
  replaceChildren(...n) { this.children = []; this.append(...n); }
  remove() {}
  get firstChild() { return this.children[0] || null; }
  get options() { return this.children.filter((c) => c.tagName === "OPTION"); }
  querySelector(q) { if (!this.picked.has(q)) this.picked.set(q, new El("span")); return this.picked.get(q); }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  getContext() {
    if (this.ctx) return this.ctx;
    const el = this;
    el.strokes = [];
    return (this.ctx = { drawImage() { el.strokes = []; }, strokeRect() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { el.strokes.push(this.strokeStyle); }, arc() {}, fill() {}, fillRect() {}, fillText() {}, measureText: () => ({ width: 10 }) });
  }
  /* The pop-up: closed after a moment with the answer the test chose. A button sets returnValue to its value; Esc or a back
     swipe (answer null) closes it without touching returnValue, as the HTML standard says. */
  showModal() {
    this.open = true;
    setTimeout(() => {
      this.open = false;
      const answer = page.dialogAnswers.length ? page.dialogAnswers.shift() : "use";
      if (answer !== null) this.returnValue = answer;
      this.onclose?.();
    }, 5);
  }
  get allText() { return [this.textContent, ...this.children.map((c) => c.allText)].join(" ").replace(/\s+/g, " ").trim(); }
  find(pred) {
    if (pred(this)) return this;
    for (const c of this.children) {
      const f = c.find(pred);
      if (f) return f;
    }
    return null;
  }
}

class Video extends El {
  constructor() {
    super("video", "video");
    Object.assign(this, { t: 0, duration: 10, videoWidth: 1000, videoHeight: 1000, readyState: 0, paused: true, playbackRate: 1, src: "" });
  }
  get currentTime() { return this.t; }
  set currentTime(t) {
    this.t = Math.max(0, Math.min(t, this.duration));
    setTimeout(() => this.onseeked?.(), 1);
  }
  load() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.dispatch("loadedmetadata"); }, 2); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  requestVideoFrameCallback(fn) { this.frameCallback = fn; }
}
class HTMLVideoElement {}
HTMLVideoElement.prototype.requestVideoFrameCallback = function () {};
globalThis.HTMLVideoElement = HTMLVideoElement;
globalThis.window = globalThis;
globalThis.innerHeight = 800;
globalThis.devicePixelRatio = 2;
const winOn = {};
globalThis.addEventListener = (t, fn) => (winOn[t] = fn);
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false });
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 1);
globalThis.alert = () => {};
let urls = 0;
URL.createObjectURL = () => `blob:clip-${++urls}`;
URL.revokeObjectURL = () => {};
const timers = new Set(), setIntervalReal = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = setIntervalReal(...a); timers.add(t); return t; };

let page = null, loads = 0;
const $ = (id) => document.getElementById(id);

/* A fresh copy of the page: its own elements, history, practice log and stand-ins, and its own run of jumplab.js. */
async function openPage({ jumps = [], practice = null, pose = madeUpPose } = {}) {
  for (const t of timers) clearInterval(t);
  timers.clear();
  const els = new Map();
  const lists = {
    "[data-speed]": ["1", "0.5", "0.25", "0.125"].map((s) => Object.assign(new El("button"), { dataset: { speed: s } })),
    "[data-outcome]": ["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((o) => Object.assign(new El("button"), { dataset: { outcome: o } })),
  };
  page = { dialogAnswers: [], missing: new Set() };
  globalThis.document = {
    getElementById(id) {
      if (!IDS.has(id)) page.missing.add(id);
      if (!els.has(id)) els.set(id, id === "video" ? new Video() : new El(/^save-(jump|level|rink)$|^ghost-pick$/.test(id) ? "select" : "div", id));
      return els.get(id);
    },
    createElement: (t) => new El(t),
    querySelectorAll: (q) => lists[q] || [],
    body: new El("body"),
  };
  for (const id of ["step-find", "step-who", "step-replay", "step-result", "step-save", "status", "status-slow", "status-bar", "history-clear", "save-when-note"]) $(id).hidden = true;
  const store = new Map();
  if (practice) store.set("skatelodge.practice.v1", JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: practice }));
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.__jl = {
    tracker: { calls: [], perFrameMs: 0, failAt: null, pose },
    history: { jumps: jumps.map((j) => ({ ...j })), clips: new Map(), next: Math.max(0, ...jumps.map((j) => j.id)) + 1 },
    celebrations: [], forgot: [], built: [],
  };
  await import(new URL(`js/jumplab.js?page=${++loads}`, PUBLIC).href);
  await tick(5);
  return globalThis.__jl;
}

/* A made-up skater as in tests/jump.test.js: standing with feet apart, then from frame `a` to `b` in the air, feet together,
   turning `turns` times. Further stretches can be added: [from, to, turns, airLike]. */
function madeUpPose(i, segments = [[20, 50, 2, true]]) {
  const seg = segments.find(([a, b]) => i >= a && i <= b);
  const angle = seg ? (2 * Math.PI * seg[2] * (i - seg[0])) / (seg[1] - seg[0]) : 0, air = seg ? seg[3] : false;
  const p = Array.from({ length: 33 }, () => [0.5, 0.5, 1]);
  const half = 0.05 * Math.cos(angle);
  p[0] = [0.5, 0.3, 1];
  p[11] = [0.5 - half, 0.4, 1];
  p[12] = [0.5 + half, 0.4, 1];
  p[23] = [0.48, 0.55, 1];
  p[24] = [0.52, 0.55, 1];
  p[27] = air ? [0.49, 0.8, 1] : [0.35, 0.8, 1];
  p[28] = air ? [0.51, 0.8, 1] : [0.65, 0.8, 1];
  return p;
}
const framesOf = (total, segments) => Array.from({ length: total }, (_, i) => ({ i, p: madeUpPose(i, segments) }));

/* A file the page can read: an MP4/MOV header whose timing table says `fps` frames a second, or (fps null) no table at all. */
function clipFile({ fps = 60, name = "clip.mov", lastModified = Date.now() - 86400000 } = {}) {
  if (!fps) return Object.assign(new Blob([Buffer.from("not an mp4 at all")]), { name, lastModified });
  const box = (type, ...parts) => {
    const body = Buffer.concat(parts), head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const hdlr = Buffer.alloc(24); hdlr.write("vide", 8, "latin1");
  const mdhd = Buffer.alloc(24); mdhd.writeUInt32BE(600, 12);
  const stts = Buffer.alloc(16); stts.writeUInt32BE(1, 4); stts.writeUInt32BE(600, 8); stts.writeUInt32BE(Math.round(600 / fps), 12);
  const moov = box("moov", box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts))))));
  return Object.assign(new Blob([box("ftyp", Buffer.alloc(8)), moov]), { name, lastModified });
}

async function pick(file) {
  $("file").files = [file];
  await $("file").dispatch("change");
}
const tapSkater = () => $("who-canvas").dispatch("click", { clientX: 50, clientY: 55 });
/* Open a clip, start at `at` (a frame), tap the one person, and wait for the result. */
async function trackOne({ file = clipFile(), at = 0 } = {}) {
  await pick(file);
  await until(() => !$("step-find").hidden, "step 2");
  $("find-at").value = String(at);
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  await tapSkater();
  await until(() => !$("step-result").hidden, "the result");
  await tick(10);
}
async function save({ jump, level = "1", outcome = "landed", when = "2026-12-04T18:00" }) {
  $("save-jump").value = jump;
  $("save-level").value = level;
  await document.querySelectorAll("[data-outcome]").find((b) => b.dataset.outcome === outcome).click();
  $("save-when").value = when;
  await $("save-form").dispatch("submit");
  await tick(20);
}
const statusShown = () => ({ shown: !$("status").hidden, text: $("status-text").textContent, buttons: [$("status-retry"), $("status-cancel")].filter((b) => !b.hidden).map((b) => b.textContent) });
const fact = (term) => {
  const kids = $("facts").children, k = kids.findIndex((c) => c.textContent === term);
  return k < 0 ? null : kids[k + 1].allText;
};
const row = (text) => $("history").children.find((r) => r.allText.includes(text));
/* A tap on a jump's picture opens it (#jump=<id>), with everything about it beside its replay (2026-12-24). */
async function openRow(r) {
  globalThis.location = { hash: "" };
  await winOn.hashchange();
  location.hash = r.children[0].href;
  await winOn.hashchange();
  await until(() => $("saved").children[1]?.children.length, "the jump's own page");
  return $("saved").children[1];
}
const hasCardButton = async (r) => !!(await openRow(r)).find((n) => n.textContent === "Milestone card");

const savedJump = (id, { jump = "salchow", level = 1, outcome = "landed", when = "2026-11-30T18:00", savedAt = "2026-11-30T18:05:00.000Z", syncId = "s" + id } = {}) => ({
  id, savedAt, syncId, jump, level, tried: level, outcome, note: "", when, rink: null,
  measured: { fps: 60, rough: false, turnsLow: 1, turnsHigh: 2, turns: 1.2, clear: true, share: 0.5, msPerFrame: 50 },
  points: { w: 1000, h: 1000, fps: 60, from: 0, frames: Array.from({ length: 80 }, (_, k) => madeUpPose(k, [[20, 40, 1, true]])) },
});
const practiceDay = (date, landed) => ({
  id: "p-" + date, date, savedAt: date + "T20:00:00.000Z", minutes: 60, note: "", rink: null,
  entries: [{ skillId: "free-skate-2.salchow", tries: { landed, "two-footed": 2, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 1 }, stars: 2, target: null, note: "" }],
});

/* ---------- the tests ---------- */

test("JL-1: choosing a new clip while tracking ends the old tracking quietly, without opening step 3 for the new clip", async () => {
  const jl = await openPage();
  await pick(clipFile({ name: "A.mov" }));
  await until(() => !$("step-find").hidden, "step 2");
  $("find-at").value = "300"; // 5 s into clip A
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  jl.tracker.perFrameMs = 3;
  tapSkater();
  await until(() => /About \d+ s left/.test($("status-text").textContent), "tracking");
  const before = jl.tracker.calls.length, seen = new Set();
  const watch = setIntervalReal(() => seen.add(`${$("status").hidden ? "-" : $("status-text").textContent} | step 3 ${$("step-who").hidden ? "hidden" : "shown"}`), 1);
  const opening = pick(clipFile({ name: "B.mov" }));
  $("video").duration = 3;
  await opening;
  await until(() => !$("step-find").hidden, "clip B's step 2");
  await tick(40);
  clearInterval(watch);
  const clipB = $("video").src, later = jl.tracker.calls.slice(before);
  assert.deepEqual(later.filter((c) => c.find === clipB || c.track === clipB), [], "nothing is looked for or tracked on clip B at clip A's time");
  assert.equal($("step-who").hidden, true, "step 3 waits for clip B's own Start here");
  assert.ok(![...seen].some((s) => s.includes("step 3 shown") || s.startsWith("Getting body tracking")), [...seen].join("\n"));
  await tapSkater();
  await tick(20);
  assert.ok(!jl.tracker.calls.slice(before).some((c) => c.track === clipB), "a tap on the hidden step 3 tracks nothing");
  /* Clip B's own Start here looks at clip B's own time. */
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "clip B's step 3");
  assert.ok(jl.tracker.calls.at(-1).find === clipB && jl.tracker.calls.at(-1).t < 0.1, JSON.stringify(jl.tracker.calls.at(-1)));
});

test("JL-2: a long stretch that looked like the air, with no fast turning, isn't described as fast turning", async () => {
  const { countJump } = await import("../public/js/jump/turns.js");
  const glide = framesOf(300, [[50, 200, 1, true]]), spin = framesOf(300, [[60, 240, 9, true]]);
  assert.equal(countJump(glide, { w: 1000, h: 1000, fps: 60 }).seen, "long-air");
  assert.equal(countJump(spin, { w: 1000, h: 1000, fps: 60 }).seen, "long-air");
  assert.equal(countJump(framesOf(80, [[20, 50, 2, true]]), { w: 1000, h: 1000, fps: 60 }).seen, "air");
  /* The page's words, on a tracked glide. */
  await openPage({ pose: (i) => madeUpPose(i, [[50, 200, 1, true]]) });
  await trackOne();
  const turns = fact("Turns");
  assert.ok(!turns.includes("saw the fast turning"), turns);
  assert.match(turns, /^between .* Rough: Jump Lab didn't see the fast turning of a jump\. .*may be a spin or a glide\.$/);
});

test("JL-3: a first landed jump already in the practice log isn't celebrated again in Jump Lab", async () => {
  const jl = await openPage({ practice: [practiceDay("2026-11-30", 1)] });
  await trackOne();
  await save({ jump: "salchow" });
  assert.equal(jl.celebrations.length, 0);
  assert.equal($("save-msg").textContent, "Saved on this device.");
  /* Two-footed in the practice log isn't landed: Jump Lab's landing is still the first. */
  const jl2 = await openPage({ practice: [practiceDay("2026-11-30", 0)] });
  await trackOne();
  await save({ jump: "salchow" });
  assert.equal(jl2.celebrations.length, 1);
});

test("JL-4: every landed jump keeps its milestone card, and only the first one's says First landed", async () => {
  const label = async (r) => {
    jl.celebrations.length = 0;
    (await openRow(r)).find((n) => n.textContent === "Milestone card").click();
    await new Promise((go) => setTimeout(go, 50));
    return jl.celebrations.at(-1)?.card?.label;
  };
  let jl = await openPage();
  await trackOne();
  await save({ jump: "salchow", when: "2026-11-30T18:00" });
  await trackOne();
  await save({ jump: "salchow", when: "2026-12-04T18:00" });
  assert.equal(jl.history.jumps.length, 2);
  assert.equal(await hasCardButton(row("Dec 4")), true, "a later landed jump can make its card again (the plan of 2026-11-26)");
  assert.equal(await label(row("Nov 30")), "First landed", "Monday's, the first");
  assert.equal(await label(row("Dec 4")), "Landed", "Friday's is the second landed salchow");
  /* The practice log had it landed the day before: no Jump Lab jump is the first. A landing logged later doesn't change it. */
  jl = await openPage({ jumps: [savedJump(1)], practice: [practiceDay("2026-11-29", 1)] });
  assert.equal(await label(row("Salchow")), "Landed");
  jl = await openPage({ jumps: [savedJump(1)], practice: [practiceDay("2026-12-02", 1)] });
  assert.equal(await label(row("Salchow")), "First landed");
});

test("JL-5: When keeps to the years the account takes (2000 to 2099), so one jump can't stop every sync", async () => {
  const input = read("jumplab.html").match(/<input type="datetime-local" id="save-when"[^>]*>/)[0];
  assert.match(input, /min="2000-01-02T00:00"/);
  assert.match(input, /max="2099-12-31T00:00"/);
  const jl = await openPage();
  await trackOne();
  for (const when of ["1999-12-04T18:00", "0026-12-04T18:00", "2100-06-01T18:00"]) {
    await save({ jump: "toe-loop", outcome: "fell", when });
    assert.equal(jl.history.jumps.length, 0, when);
    assert.match($("save-msg").textContent, /Check the date under When/, when);
  }
  await save({ jump: "toe-loop", outcome: "fell", when: "2026-12-04T18:00" });
  assert.equal(jl.history.jumps.length, 1);
  /* A file dated 1980 isn't taken as when it was filmed: When starts at now, and the skater is asked to set it. */
  await openPage();
  await trackOne({ file: clipFile({ lastModified: Date.UTC(1980, 0, 1) }) });
  assert.ok($("save-when").value.startsWith(String(new Date().getFullYear())), $("save-when").value);
  assert.equal($("save-when-note").hidden, false);
});

test("JL-7: the ghost of a deleted or replaced jump stops being drawn when the menu goes back to None", async () => {
  const GOLD = "rgba(244, 192, 78, 0.85)";
  for (const how of ["delete everything", "a newer best"]) {
    await openPage({ jumps: [savedJump(7, { outcome: how === "a newer best" ? "two-footed" : "landed" })] });
    await trackOne();
    $("ghost-pick").value = "7";
    await $("ghost-pick").dispatch("change");
    await $("replay-fwd").click();
    await tick(10);
    assert.ok($("replay-canvas").strokes.includes(GOLD), "the ghost is drawn");
    if (how === "delete everything") await $("history-clear").click();
    else await save({ jump: "salchow", when: "2026-12-04T18:00" }); // landed beats two-footed
    await tick(20);
    assert.ok(!$("ghost-pick").options.some((o) => o.value === "7"), how);
    assert.equal($("ghost-pick").value, "");
    await $("replay-fwd").click();
    await tick(10);
    assert.ok(!$("replay-canvas").strokes.includes(GOLD), `${how}: the ghost is no longer drawn`);
    assert.equal($("ghost-note").textContent, "", how);
  }
});

test("JL-8: a frame rate that wasn't measured is never shown or saved as 60", async () => {
  const keep = HTMLVideoElement.prototype.requestVideoFrameCallback;
  delete HTMLVideoElement.prototype.requestVideoFrameCallback; // the browser can't time frames either
  try {
    const jl = await openPage();
    await trackOne({ file: clipFile({ fps: null, name: "clip.webm" }) });
    assert.equal(fact("Frame rate"), "couldn't be measured on this device So these numbers are rough.");
    await save({ jump: "loop", outcome: "fell" });
    assert.equal(jl.history.jumps[0].measured.fps, null);
    assert.equal(jl.history.jumps[0].points.fps, 60, "the frames were still stepped through 60 a second");
  } finally {
    HTMLVideoElement.prototype.requestVideoFrameCallback = keep;
  }
  /* A measured 15 frames a second says 15. */
  const jl = await openPage();
  await trackOne({ file: clipFile({ fps: 15 }) });
  assert.equal(fact("Frame rate"), "15 frames a second Under 60, so these numbers are rough.");
  await save({ jump: "loop", outcome: "fell" });
  assert.equal(jl.history.jumps[0].measured.fps, 15);
});

test("JL-9: when tracking fails, the status bar offers Try again and Choose another clip, and Try again works", async () => {
  const jl = await openPage();
  await pick(clipFile());
  await until(() => !$("step-find").hidden, "step 2");
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  jl.tracker.failAt = 40;
  await tapSkater();
  await until(() => $("status-text").textContent.startsWith("Tracking stopped"), "the failure");
  assert.deepEqual(statusShown().buttons, ["Try again", "Choose another clip"]);
  jl.tracker.failAt = null;
  const finds = jl.tracker.calls.filter((c) => c.find).length;
  await $("status-retry").click();
  await until(() => jl.tracker.calls.filter((c) => c.find).length > finds && $("status").hidden, "a new search");
  assert.match($("who-note").textContent, /One person found/);
});

test("JL-10: two overlapping loads of body tracking download it once and build one tracker", async () => {
  globalThis.__jl = { built: [] };
  const fetched = [];
  let failNext = true;
  globalThis.fetch = async (path) => {
    fetched.push(path);
    if (failNext) return { ok: false };
    let sent = 0;
    return { ok: true, body: { getReader: () => ({ read: async () => (await tick(15), sent++ < 3 ? { done: false, value: new Uint8Array(1000) } : { done: true }) }) } };
  };
  const { loadTracker } = await import(new URL("js/jump/tracker.js?real", PUBLIC).href);
  await assert.rejects(loadTracker(), /couldn't be downloaded/);
  failNext = false;
  fetched.length = 0;
  const heard = { first: 0, second: 0 };
  const first = loadTracker({ onProgress: () => heard.first++ });
  await tick(20); // a second tap while the first download runs
  const second = loadTracker({ onProgress: () => heard.second++ });
  const [a, b] = await Promise.all([first, second]);
  assert.equal(fetched.length, 2, fetched.join(", "));
  assert.equal(globalThis.__jl.built.length, 1);
  assert.equal(a, b);
  assert.ok(heard.first > 0 && heard.second > 0, "both hear how far along it is");
  assert.equal(await loadTracker(), a, "after that it's kept");
});

test("JL-12: a replay left playing is paused by a new clip or a new tracking, and the button says Play", async () => {
  const jl = await openPage();
  await trackOne();
  await $("replay-play").click();
  assert.equal($("replay-play").textContent, "Pause");
  await pick(clipFile());
  assert.equal($("video").paused, true);
  assert.equal($("replay-play").textContent, "Play");
  await until(() => !$("step-find").hidden, "step 2");
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  await tapSkater();
  await until(() => !$("step-result").hidden, "the result");
  /* Playing, then tracking again from step 3: the tracker steps through the clip alone. */
  await $("replay-play").click();
  assert.equal($("video").paused, false);
  jl.tracker.perFrameMs = 2;
  const tracks = jl.tracker.calls.filter((c) => c.track).length;
  tapSkater();
  await until(() => jl.tracker.calls.filter((c) => c.track).length > tracks, "tracking");
  assert.equal($("video").paused, true);
  assert.equal($("replay-play").textContent, "Play");
  await until(() => !$("step-result").hidden, "the result");
});

test("JL-13: one tracked jump is saved once, however often Save is tapped, until the next tracking", async () => {
  const jl = await openPage();
  await trackOne();
  $("save-jump").value = "toe-loop";
  $("save-level").value = "1";
  await document.querySelectorAll("[data-outcome]")[1].click();
  $("save-when").value = "2026-12-04T18:00";
  await Promise.all([$("save-form").dispatch("submit"), $("save-form").dispatch("submit")]); // a double tap
  await $("save-form").dispatch("submit"); // and again later
  assert.equal(jl.history.jumps.length, 1);
  assert.equal($("save-go").disabled, true);
  /* Saved with the wrong jump, then deleted: it can be saved again without tracking it again. */
  await (await openRow(row("Toe loop"))).find((n) => n.textContent === "Delete").click();
  await tick(10);
  assert.equal(jl.history.jumps.length, 0);
  assert.equal($("save-go").disabled, false);
  $("save-jump").value = "salchow";
  await $("save-form").dispatch("submit");
  await $("save-form").dispatch("submit");
  assert.deepEqual(jl.history.jumps.map((j) => j.jump), ["salchow"]);
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  await tapSkater();
  await until(() => !$("step-result").hidden, "the result");
  assert.equal($("save-go").disabled, false, "a new tracking can be saved");
  await $("save-form").dispatch("submit");
  assert.equal(jl.history.jumps.length, 2);
});

test("JL-14: the replay's skeleton follows the frame shown, even when its time comes a microsecond early", async () => {
  await openPage();
  await trackOne();
  await $("replay-play").click();
  const video = $("video");
  for (let k = 1; k < 12; k++) {
    video.frameCallback(0, { mediaTime: Math.floor((k / 60) * 1e6) / 1e6 }); // whole microseconds, as Chromium keeps them
    assert.equal($("replay-at").value, k, `frame ${k}`);
  }
});

test("JL-15: Another jump is never celebrated as a first, and is named Other double jump", async () => {
  const jl = await openPage();
  await trackOne();
  await save({ jump: "other", level: "2" });
  assert.equal(jl.celebrations.length, 0);
  assert.equal($("save-msg").textContent, "Saved on this device.");
  const r = $("history").children[0];
  assert.match(r.allText, /^Other double jump /);
  assert.equal(await hasCardButton(r), false);
});

test("JL-16: after tracking (or a failure), tapping someone in step 3 tracks again, and a double tap tracks once", async () => {
  const jl = await openPage();
  await pick(clipFile());
  await until(() => !$("step-find").hidden, "step 2");
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  jl.tracker.failAt = 40;
  await tapSkater();
  await until(() => $("status-text").textContent.startsWith("Tracking stopped"), "the failure");
  jl.tracker.failAt = null;
  const tracks = () => jl.tracker.calls.filter((c) => c.track).length;
  await Promise.all([tapSkater(), tapSkater()]);
  await until(() => !$("step-result").hidden, "the result");
  assert.equal(tracks(), 2, "the failed one, then one more for the double tap");
  await tapSkater(); // after a result: the skater scrolls back and taps again
  await until(() => tracks() === 3, "tracking again");
});

test("JL-17: a frame-rate pop-up closed without a button doesn't count as Use it anyway", async () => {
  await openPage();
  page.dialogAnswers.push("use", null); // the first clip: Use it anyway; the next: Esc
  await trackOne({ file: clipFile({ fps: 30 }) });
  await pick(clipFile({ fps: 30 }));
  await until(() => $("clip-facts").textContent === "Choose another clip.", "the page to ask for another clip");
  assert.equal($("step-find").hidden, true);
});

test("a new clip chosen while the replay is moving to a frame: the old jump isn't drawn once it's gone", async () => {
  await openPage();
  await trackOne();
  $("replay-at").value = "3";
  $("replay-at").dispatch("input"); // the video is still getting there...
  await pick(clipFile()); // ...when another clip is chosen
  await tick(80); // a throw here fails the test
  assert.equal($("step-replay").hidden, true);
});

test("JL-18: the probe page times frames on a video that is off screen, not hidden", () => {
  const video = read("probe.html").match(/<video id="video"[^>]*>/)[0];
  assert.ok(!/\shidden[\s>]/.test(video), video);
  assert.match(video, /class="offstage"/);
  assert.match(read("css/app.css"), /\.offstage, video\.offstage \{ position: fixed;/);
});

test("JL-19: a window at more than 60 frames a second keeps to 480 frames, all that the account keeps", async () => {
  const { trackWindow, MOST_FRAMES } = await import("../public/js/jump/clip.js");
  assert.equal(MOST_FRAMES, 480);
  assert.deepEqual(trackWindow(1, 20, 120), { from: 120, to: 600, seconds: 4 });
  assert.equal(trackWindow(0, 20, 240).to, 480);
  assert.deepEqual(trackWindow(1, 20, 60), { from: 60, to: 540, seconds: 8 }, "60 frames a second still gets 8 seconds");
});

test("JL-20: deleting an old jump uses the sync id a sync gave it after the list was drawn", async () => {
  const jl = await openPage({ jumps: [{ ...savedJump(3), syncId: undefined }] });
  jl.history.jumps[0].syncId = "given-by-a-sync"; // the sync keeps it on the phone; the list on screen is older
  await (await openRow(row("Salchow"))).find((n) => n.textContent === "Delete").click();
  await tick(10);
  assert.deepEqual(jl.forgot, ["given-by-a-sync"]);
  assert.equal(jl.history.jumps.length, 0);
});

/* ---------- the real history store, on a made-up IndexedDB ---------- */

function madeUpIndexedDB() {
  const stores = new Map();
  let nextKey = 1;
  const later = (fn) => setTimeout(fn, 0);
  return {
    open() {
      const db = {
        objectStoreNames: { contains: (n) => stores.has(n) },
        createObjectStore: (n) => stores.set(n, new Map()),
        close() {},
        transaction(names) {
          const tx = { pending: 0, done: false };
          tx.check = () => {
            if (!tx.done && tx.pending === 0) (tx.done = true), tx.oncomplete?.();
          };
          const ask = (work) => {
            const req = {};
            tx.pending++;
            later(() => {
              req.result = work();
              tx.pending--;
              req.onsuccess?.();
              later(tx.check);
            });
            return req;
          };
          tx.objectStore = (n) => {
            const s = stores.get(n);
            const copy = (v) => (v && typeof v === "object" && !(v instanceof Blob) ? structuredClone(v) : v);
            return {
              add: (v) => ask(() => { const key = nextKey++; s.set(key, copy({ ...v, id: key })); return key; }),
              put: (v, key) => ask(() => { s.set(key ?? v.id, copy(v)); return key ?? v.id; }),
              get: (key) => ask(() => copy(s.get(key))),
              getAll: () => ask(() => [...s.values()].map(copy)),
              delete: (key) => ask(() => void s.delete(key)),
              clear: () => ask(() => void s.clear()),
              count: () => ask(() => s.size),
            };
          };
          later(tx.check);
          return tx;
        },
      };
      const req = { result: db };
      later(() => {
        if (!stores.size) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

test("JL-20: the real store's deleteJump hands back the jump as it was kept, and deletes its clip", async () => {
  globalThis.indexedDB = madeUpIndexedDB();
  const store = await import(new URL("js/jump/history.js?real", PUBLIC).href);
  const clip = new Blob(["a clip"]);
  const id = await store.saveJump({ savedAt: "2026-11-01T10:00:00.000Z", jump: "loop", level: 1, outcome: "fell" }, clip);
  assert.equal(await store.getClip(id), clip);
  const [listed] = await store.listJumps();
  assert.equal(listed.syncId, undefined, "an old jump, saved before sync ids");
  assert.equal(await store.putJump({ ...listed, syncId: "given-by-a-sync" }), true);
  const gone = await store.deleteJump(id);
  assert.equal(gone?.syncId, "given-by-a-sync");
  assert.deepEqual(await store.listJumps(), []);
  assert.equal(await store.getClip(id), undefined);
  assert.equal(await store.deleteJump(id), null, "a jump already gone");
});

test("JL-11: a clear jump stays clear when a longer spin later in the window has more half turns", async () => {
  const { countJump } = await import("../public/js/jump/turns.js");
  const d = { w: 1000, h: 1000, fps: 60 };
  const r = countJump(framesOf(400, [[40, 70, 2, true], [190, 310, 6, true]]), d);
  assert.equal(r.clear, true);
  assert.deepEqual([r.from, r.to, r.low, r.high], [40, 70, 1.5, 2.5]);
  /* A long air-like stretch alone, with no fast turning, is still kept as before, marked rough. */
  assert.equal(countJump(framesOf(300, [[50, 200, 1, true]]), d).clear, false);
});

test("the page asked only for elements that are in jumplab.html", () => {
  assert.deepEqual([...page.missing], []);
});

test("picking Waltz jump makes it half a turn at once, and it stays that on the saved jump; what was counted is kept as it was", async () => {
  /* Nothing with fast turning in it, as in a real waltz jump. */
  const jl = await openPage({ pose: (i) => madeUpPose(i, []) });
  await trackOne();
  assert.deepEqual([$("turns-n").textContent, $("turns-u").textContent], ["–", "no jump found"]);
  $("save-jump").value = "waltz";
  $("save-jump").dispatch("change");
  assert.deepEqual([$("turns-n").textContent, $("turns-u").textContent], ["½", "turn"]);
  assert.match(fact("Turns"), /^½ A waltz jump is always half a turn, so this comes from the jump you picked\.$/);
  $("save-jump").value = "loop";
  $("save-jump").dispatch("change");
  assert.deepEqual([$("turns-n").textContent, $("turns-u").textContent], ["–", "no jump found"], "another jump isn't guessed");
  await save({ jump: "waltz" });
  const j = jl.history.jumps.at(-1);
  assert.deepEqual([j.jump, j.tried, j.measured.turns, j.measured.turnsLow], ["waltz", 0.5, null, null]);
});

test("a jump opened from Home opens again from the list after the page's own back arrow", async () => {
  const kept = [globalThis.location, globalThis.history], stack = ["(home)", "#jump=5"], says = () => setTimeout(() => winOn.hashchange?.(), 0);
  const loc = { h: "#jump=5", pathname: "/jumplab", get hash() { return this.h; }, set hash(v) { if (v !== this.h) (this.h = v), stack.push(v), says(); } };
  globalThis.location = loc;
  globalThis.history = { state: null, replaceState(_s, _t, u) { loc.h = u.startsWith("#") ? u : ""; }, back() { stack.pop(); loc.h = stack.at(-1); says(); } };
  try {
    await openPage({ jumps: [{ id: 5, syncId: "a5", jump: "loop", level: 1, outcome: "landed", savedAt: "2026-12-25T03:00:00Z", measured: { turns: 1 }, points: null }] });
    await until(() => !$("saved").hidden, "the jump from Home");
    await $("jl-back").click();
    await tick(50);
    assert.equal($("saved").hidden, true, "the jump that was left is closed");
    loc.hash = "#jump=5";
    await until(() => !$("saved").hidden, "the same jump again");
  } finally {
    [globalThis.location, globalThis.history] = kept;
  }
});
