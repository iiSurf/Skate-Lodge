/* Jump Lab, a second look (2026-12-05): findings 03-b, 03-d, 03-e, 09-c and 09-d of a second reviewer. Each test fails
   without its fix. The page is run on the same made-up page as tests/hunt-jumplab.test.js (copied here, so each file
   stands alone): only the body tracker, the history store, the celebration, the account's sync and the rink list are
   stand-ins. */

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

import { bestOfEach } from "../public/js/jump/best.js";
import { trackWindow } from "../public/js/jump/clip.js";
import { timingFromMoov } from "../public/js/jump/container.js";
import { buildUp, firstsIn } from "../public/js/celebrate/stamps.js";

/* ---------- the tests ---------- */

test("03-b: a second landed waltz jump isn't celebrated as a first because the level picker was left on Double", async () => {
  const jl = await openPage({ jumps: [savedJump(1, { jump: "waltz", level: 1, when: "2026-11-28T10:00", savedAt: "2026-11-28T10:05:00.000Z" })] });
  await trackOne();
  await save({ jump: "waltz", level: "2" });
  assert.equal(jl.celebrations.length, 0, `celebrated again: "${jl.celebrations[0]?.heading}"`);
  assert.equal(jl.history.jumps.at(-1).level, 1, "a waltz jump is saved as one jump, whatever the picker shows");
});

test("03-b: of two landed waltz jumps saved earlier under different levels, only the older one's card says First landed", async () => {
  const jl = await openPage({ jumps: [
    savedJump(1, { jump: "waltz", level: 1, when: "2026-11-28T10:00", savedAt: "2026-11-28T10:05:00.000Z" }),
    savedJump(2, { jump: "waltz", level: 3, when: "2026-11-30T10:00", savedAt: "2026-11-30T10:05:00.000Z" }),
  ] });
  const label = async (r) => {
    jl.celebrations.length = 0;
    (await openRow(r)).find((n) => n.textContent === "Milestone card").click();
    await tick(50);
    return jl.celebrations.at(-1)?.card?.label;
  };
  assert.equal(await label(row("Nov 28")), "FIRST LANDED");
  assert.equal(await label(row("Nov 30")), "LANDED");
});

const ghost = (o) => ({ outcome: "landed", measured: { clear: true, turns: 0.5 }, tried: 0.5, savedAt: "2026-11-29T10:00:00Z", points: { w: 1000, h: 1000, fps: 60, from: 0, frames: [[[0.5, 0.5, 1]]] }, ...o });
test("03-b: a waltz jump has one best ghost, whatever level it was saved under; other jumps keep one per level", () => {
  const best = bestOfEach([ghost({ id: 1, jump: "waltz", level: 1 }), ghost({ id: 2, jump: "waltz", level: 2, savedAt: "2026-11-29T11:00:00Z" })]);
  assert.deepEqual(best.map((j) => j.id), [2]);
  assert.equal(bestOfEach([ghost({ id: 3, jump: "flip", level: 1 }), ghost({ id: 4, jump: "flip", level: 2 })]).length, 2);
});

const tries = (o) => ({ landed: 0, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 0, ...o });
test("09-d: a practice-log waltz first counts Jump Lab's waltz tries saved under any level", () => {
  const jumps = [{ jump: "waltz", level: 2, when: "2026-12-02T10:00", outcome: "fell" }];
  const sessions = [{ date: "2026-12-04", entries: [{ skillId: "pre-free-skate.waltz-jump", tries: tries({ landed: 1 }) }] }];
  const b = buildUp({ skillId: "pre-free-skate.waltz-jump", jump: "waltz", level: 1, sessions, jumps, when: "2026-12-04" });
  assert.deepEqual(b, { sessions: 2, tries: 2, first: "2026-12-02", days: 2 });
  /* A double salchow is still not a single one. */
  const s = buildUp({ skillId: "free-skate-2.salchow", jump: "salchow", level: 1, sessions: [], jumps: [{ jump: "salchow", level: 2, when: "2026-12-02T10:00", outcome: "fell" }], when: "2026-12-04" });
  assert.equal(s.tries, 0);
  /* A waltz landed in Jump Lab under "Double" is already the first: the practice log doesn't celebrate it again. */
  const later = { date: "2026-12-05", entries: [{ skillId: "pre-free-skate.waltz-jump", tries: tries({ landed: 1 }) }] };
  assert.equal(firstsIn(later, [], [{ jump: "waltz", level: 2, outcome: "landed" }]).length, 0);
});

test("09-c: a Jump Lab milestone card opened again later that day counts only the tries up to the first", () => {
  const first = { jump: "toe-loop", level: 1, when: "2026-12-04T10:00", savedAt: "2026-12-04T10:01:00.000Z", outcome: "landed" };
  const before = [{ jump: "toe-loop", level: 1, when: "2026-12-04T09:30", savedAt: "2026-12-04T09:31:00.000Z", outcome: "fell" }, first];
  const args = { skillId: "free-skate-1.toe-loop", jump: "toe-loop", level: 1, sessions: [], when: first.when, savedAt: first.savedAt };
  const atTheTime = buildUp({ ...args, jumps: before });
  const evening = buildUp({ ...args, jumps: [...before,
    { jump: "toe-loop", level: 1, when: "2026-12-04T18:00", savedAt: "2026-12-04T18:01:00.000Z", outcome: "landed" },
    { jump: "toe-loop", level: 1, when: "2026-12-04T10:00", savedAt: "2026-12-04T10:02:00.000Z", outcome: "fell" }] });
  assert.equal(atTheTime.tries, 2);
  assert.deepEqual(evening, atTheTime, "a try saved later, even one in the same minute, isn't counted");
  /* A practice-log first (a day, no time) still counts every Jump Lab try of that day. */
  const day = buildUp({ ...args, savedAt: null, when: "2026-12-04", jumps: [...before, { jump: "toe-loop", level: 1, when: "2026-12-04T18:00", outcome: "fell" }] });
  assert.equal(day.tries, 3);
});

test("03-d: tracking starts on the frame the slider shows, never the one before", () => {
  const bad = [];
  for (const fps of [60, 59.94, 50, 30, 29.97, 120, 240]) for (let i = 0; i < 3000; i++) if (trackWindow(i / fps, 1000, fps).from !== i) bad.push(`${fps} fps frame ${i}`);
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} slider frames tracked from the frame before`);
});

function moov(entries, scale = 600) {
  const box = (type, ...parts) => {
    const body = Buffer.concat(parts), head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const hdlr = Buffer.alloc(24); hdlr.write("vide", 8, "latin1");
  const mdhd = Buffer.alloc(24); mdhd.writeUInt32BE(scale, 12);
  const stts = Buffer.alloc(8 + entries.length * 8); stts.writeUInt32BE(entries.length, 4);
  entries.forEach(([c, d], k) => { stts.writeUInt32BE(c, 8 + k * 8); stts.writeUInt32BE(d, 12 + k * 8); });
  const b = box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts)))));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test("03-e: a 60 fps clip with uneven timing and a stretched first frame reads as 60; a 30 fps clip still reads as 30", () => {
  const jittery = [[1, 20]];
  for (let k = 0; k < 40; k++) jittery.push([1, k % 2 ? 9 : 10], [1, 10]);
  assert.equal(Math.round(timingFromMoov(moov(jittery)).fps), 60);
  assert.equal(timingFromMoov(moov([[1, 40], [100, 20], [1, 30]])).fps, 30, "a steady 30 with a stretched first and last frame");
  const jittery30 = [[1, 40]];
  for (let k = 0; k < 40; k++) jittery30.push([1, k % 2 ? 19 : 21], [1, 20]);
  assert.equal(timingFromMoov(moov(jittery30)).fps, 30, "uneven 30 stays 30, so it is still refused");
  assert.equal(timingFromMoov(moov([[1, 10]])).fps, 60, "a clip of one frame still has a rate");
});
