/* Audit 03: Jump Lab (public/js/jumplab.js and public/js/jump/*). Pure modules are tested directly; the page itself is run
   in Node with a small fake DOM, and its browser-only modules (body tracking, IndexedDB history, the celebration, accounts)
   replaced by stubs through a module loader hook. Tests named "BUG:" are expected to FAIL against the current code. */

import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { trackWindow } from "../public/js/jump/clip.js";
import { timingFromMoov } from "../public/js/jump/container.js";
import { bestOfEach } from "../public/js/jump/best.js";
import { countJump } from "../public/js/jump/turns.js";

/* ---------------- pure parts ---------------- */

test("BUG: the tracking window starts on the frame the slider shows (no float off-by-one)", () => {
  /* jumplab.js passes slider frame i as i / fps seconds; trackWindow floors start * fps back, which can give i - 1. */
  const bad = [];
  for (const fps of [60, 59.94, 50]) for (let i = 0; i < 1000; i++) if (trackWindow(i / fps, 100, fps).from !== i) bad.push(`${fps}fps frame ${i}`);
  assert.deepEqual(bad.slice(0, 5), [], `slider frame -> tracked from frame - 1 in ${bad.length} cases`);
});

/* A minimal moov holding one video track (same shape as tests/jump.test.js). */
function madeUpMoov({ scale = 600, entries }) {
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

test("BUG: a variable-frame-rate 60 fps clip with a stretched first frame reads as 60, not 30", () => {
  /* Run-length entries of count 1 each (variable timing): delta 10 (60 fps at 600 ticks/s) is by far the most common gap,
     but the code takes the single *entry* with the biggest count, so the first (stretched) entry wins. */
  const entries = [[1, 20]];
  for (let k = 0; k < 40; k++) entries.push([1, k % 2 ? 9 : 10], [1, 10]);
  const t = timingFromMoov(madeUpMoov({ entries }));
  assert.equal(Math.round(t.fps), 60, `read as ${t.fps} frames a second`);
});

const pts = { w: 1000, h: 1000, fps: 60, from: 0, frames: [[[0.5, 0.5, 1]]] };
const rec = (o) => ({ outcome: "landed", measured: { clear: true, turns: 0.5 }, tried: 0.5, savedAt: "2026-11-29T10:00:00Z", points: pts, ...o });

test("BUG: a waltz jump has one 'best' ghost, whatever the level picker was left on", () => {
  const best = bestOfEach([rec({ id: 1, jump: "waltz", level: 1 }), rec({ id: 2, jump: "waltz", level: 2, savedAt: "2026-11-29T11:00:00Z" })]);
  assert.equal(best.length, 1, `two "Your best waltz jump" entries: ids ${best.map((j) => j.id)}`);
});

test("best of each: landed beats not landed, then clear, then closest to tried, then newest", () => {
  const a = rec({ id: 1, jump: "flip", level: 2, tried: 2, outcome: "fell", measured: { clear: true, turns: 2 } });
  const b = rec({ id: 2, jump: "flip", level: 2, tried: 2, measured: { clear: false, turns: 2 } });
  const c = rec({ id: 3, jump: "flip", level: 2, tried: 2, measured: { clear: true, turns: 1.4 } });
  const d = rec({ id: 4, jump: "flip", level: 2, tried: 2, measured: { clear: true, turns: 1.9 } });
  const e = rec({ id: 5, jump: "flip", level: 2, tried: 2, measured: { clear: true, turns: 1.9 }, savedAt: "2026-11-30T10:00:00Z" });
  assert.equal(bestOfEach([a, b])[0].id, 2);
  assert.equal(bestOfEach([b, c])[0].id, 3);
  assert.equal(bestOfEach([c, d])[0].id, 4);
  assert.equal(bestOfEach([d, e])[0].id, 5);
  assert.equal(bestOfEach([e, d])[0].id, 5);
  assert.equal(bestOfEach([rec({ id: 9, jump: "flip", level: 2, points: { frames: [null] } })]).length, 0, "no body points, no ghost");
});

test("the turn counter never gives NaN or Infinity on empty, all-null or tiny inputs", () => {
  assert.equal(countJump([], { w: 1000, h: 1000, fps: 60 }), null);
  assert.equal(countJump(Array.from({ length: 50 }, (_, i) => ({ i, p: null })), { w: 1000, h: 1000, fps: 60 }), null);
  assert.equal(countJump(Array.from({ length: 50 }, (_, i) => ({ i, p: null })), { w: 0, h: 0, fps: 60 }), null);
});

/* ---------------- the page, in a fake DOM ---------------- */

const STUBS = {
  "/js/jump/tracker.js": ["loadTracker", "findPeople", "nearest", "hipCentre", "track"],
  "/js/jump/history.js": ["saveJump", "listJumps", "deleteJump", "deleteAll", "keepStorage", "getClip", "putJump", "countJumps"],
  "/js/celebrate/celebrate.js": ["celebrate"],
  "/js/celebrate/stamps.js": ["buildUp", "stampsFor", "sinceLine", "skillForJump"],
  "/js/place.js": ["fillPlaces", "chosenPlace", "cleanPlace"],
  "/js/practice/log.js": ["cleanLog"],
  "/js/account/auto.js": ["autoSync", "syncSoon", "forgetJump", "deleteRemoteAll", "inAccount"],
};
const hooks = `
const STUBS = ${JSON.stringify(STUBS)};
export async function resolve(spec, ctx, next) {
  const r = await next(spec, ctx);
  if (!(ctx.parentURL || "").includes("/public/js/")) return r;
  for (const [end, names] of Object.entries(STUBS)) if (r.url.split("?")[0].endsWith("/public" + end)) {
    const src = names.map((n) => "export const " + n + " = (...a) => globalThis.__jl." + n + "(...a);").join("\\n");
    return { url: "data:text/javascript," + encodeURIComponent(src), shortCircuit: true };
  }
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

class El {
  constructor(id = "", tag = "div") {
    Object.assign(this, { id, tagName: tag.toUpperCase(), hidden: false, textContent: "", className: "", value: "", checked: false, disabled: false, dataset: {}, style: {}, children: [], attrs: {}, listeners: {} });
    this.parentElement = { clientWidth: 360 };
    this.classList = { add() {}, remove() {} };
    this.files = [];
  }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
  emit(t, extra = {}) { for (const f of [...(this.listeners[t] || [])]) f({ type: t, currentTarget: this, preventDefault() {}, ...extra }); }
  click() { this.emit("click"); }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  querySelector() { return new El(); }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  getContext() { return new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true }); }
  replaceChildren(...c) { this.children = c; }
  append(...c) { this.children.push(...c); }
  get firstChild() { return this.children[0]; }
  get options() { return this.children; }
  showModal() { globalThis.__jl.onDialog?.(this); }
}

function makeVideo() {
  const v = new El("video", "video");
  Object.assign(v, { readyState: 1, duration: 4, videoWidth: 1000, videoHeight: 1000, playbackRate: 1, onseeked: null });
  let t = 0;
  Object.defineProperty(v, "currentTime", { get: () => t, set: (x) => { t = x; queueMicrotask(() => v.onseeked?.()); } });
  v.play = () => Promise.resolve();
  v.pause = () => {};
  v.load = () => {};
  return v;
}

function setupDom() {
  const els = new Map();
  els.set("video", makeVideo());
  const outcomes = ["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((o) => Object.assign(new El(), { dataset: { outcome: o } }));
  globalThis.document = {
    getElementById: (id) => (els.has(id) || els.set(id, new El(id)), els.get(id)),
    querySelectorAll: (s) => (s === "[data-outcome]" ? outcomes : []),
    createElement: (tag) => new El("", tag),
    body: new El(),
  };
  globalThis.window = { addEventListener() {}, innerHeight: 800, devicePixelRatio: 1 };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
  globalThis.HTMLVideoElement = class {};
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.confirm = () => true;
  globalThis.alert = () => {};
  return { $: (id) => document.getElementById(id), outcomes };
}

/* A made-up double: 80 frames, in the air (feet together) 20 to 50, turning twice. */
function madeUpFrames(from = 0) {
  return Array.from({ length: 80 }, (_, k) => {
    const i = from + k, air = k >= 20 && k <= 50, angle = air ? (2 * Math.PI * 2 * (k - 20)) / 30 : 0;
    const p = Array.from({ length: 33 }, () => [0.5, 0.5, 1]), half = 0.05 * Math.cos(angle);
    p[0] = [0.5, 0.3, 1]; p[11] = [0.5 - half, 0.4, 1]; p[12] = [0.5 + half, 0.4, 1];
    p[23] = [0.48, 0.55, 1]; p[24] = [0.52, 0.55, 1];
    p[27] = air ? [0.49, 0.8, 1] : [0.35, 0.8, 1]; p[28] = air ? [0.51, 0.8, 1] : [0.65, 0.8, 1];
    return { i, p };
  });
}

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
async function settle() { for (let k = 0; k < 30; k++) await tick(2); }

let n = 0;
async function loadPage({ history = [], dialog = "use" } = {}) {
  const dom = setupDom();
  const calls = { track: 0, findPeople: 0, celebrate: [], saved: [] };
  const person = { p: madeUpFrames()[0].p, box: [0.3, 0.2, 0.7, 0.9] };
  globalThis.__jl = {
    calls,
    onDialog: (d) => { if (dialog) { d.returnValue = dialog; d.onclose(); } },
    loadTracker: async () => ({}),
    findPeople: async () => (calls.findPeople++, [person]),
    nearest: (found) => (found.length ? { person: found[0], distance: 0 } : null),
    hipCentre: (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2],
    track: async (_v, o) => { calls.track++; return globalThis.__jl.trackImpl(o); },
    trackImpl: async (o) => ({ w: 1000, h: 1000, fps: o.fps, from: o.from, to: o.from + 80, frames: madeUpFrames(o.from), msPerFrame: 50 }),
    saveJump: async (r) => (calls.saved.push(r), calls.saved.length + 100),
    listJumps: async () => history,
    deleteJump: async () => {}, deleteAll: async () => {}, keepStorage: async () => true, getClip: async () => null,
    celebrate: async (o) => { calls.celebrate.push(o); },
    buildUp: () => ({}), stampsFor: () => [], sinceLine: () => "", skillForJump: () => null,
    fillPlaces: () => {}, chosenPlace: () => null, cleanLog: () => ({ sessions: [] }),
    autoSync: () => {}, syncSoon: () => Promise.resolve(false), forgetJump: () => {}, deleteRemoteAll: async () => true, inAccount: async () => false,
  };
  await import(`../public/js/jumplab.js?page=${++n}`);
  await settle();
  return dom;
}

/* Choose a clip that has no timing table and can't be timed (no requestVideoFrameCallback): its frame rate is unknown. */
async function chooseClip($, name = "clip.webm") {
  $("file").files = [new File([Buffer.from("not an mp4")], name, { lastModified: Date.now() - 86400000 })];
  $("file").emit("change");
  await settle();
}
async function toTracked($) {
  await chooseClip($);
  $("find-go").click();
  await settle();
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  await settle();
}
const factsOf = ($) => {
  const c = $("facts").children, out = {};
  for (let k = 0; k < c.length; k += 2) out[c[k].textContent] = c[k + 1].textContent + c[k + 1].children.map((x) => x.textContent).join("");
  return out;
};

test("the four steps: choose -> find (step 2) -> tap yourself (step 3) -> tracking -> replay, result and save", async () => {
  const { $ } = await loadPage();
  await chooseClip($);
  assert.equal($("step-find").hidden, false, "step 2 after choosing (and 'Use it anyway')");
  assert.equal($("step-who").hidden, true);
  $("find-go").click();
  await settle();
  assert.equal($("step-who").hidden, false, "'Start here' goes to step 3");
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  await settle();
  for (const id of ["step-replay", "step-result", "step-save"]) assert.equal($(id).hidden, false, `${id} shown after tracking`);
  assert.match(factsOf($).Turns, /between 1½ and 2½|between 2 and 3/);
});

test("'Choose another' on the frame-rate pop-up goes back to step 1", async () => {
  const { $ } = await loadPage({ dialog: "other" });
  await chooseClip($);
  assert.equal($("step-find").hidden, true);
  assert.equal($("clip-facts").textContent, "Choose another clip.");
});

test("BUG: a clip whose frame rate couldn't be measured isn't reported (or saved) as 60 frames a second", async () => {
  const { $, outcomes } = await loadPage();
  await toTracked($);
  const facts = factsOf($);
  assert.doesNotMatch(facts["Frame rate"], /^60 frames a second/, `result says: "${facts["Frame rate"]}"`);
  $("save-jump").value = "flip"; $("save-level").value = "1";
  outcomes[1].click();
  $("save-form").emit("submit");
  await settle();
  assert.notEqual(globalThis.__jl.calls.saved[0].measured.fps, 60, "saved with measured.fps 60");
});

test("BUG: a second landed waltz jump is not celebrated as a 'first' because the unused level picker changed", async () => {
  const prior = { id: 1, jump: "waltz", level: 1, outcome: "landed", savedAt: "2026-11-28T10:00:00Z", measured: {}, points: { frames: [] } };
  const { $, outcomes } = await loadPage({ history: [prior] });
  await toTracked($);
  $("save-jump").value = "waltz"; $("save-level").value = "2"; // the "Tried" picker means nothing for a waltz jump
  outcomes[0].click();
  $("save-form").emit("submit");
  await settle();
  assert.equal(globalThis.__jl.calls.celebrate.length, 0, `celebrated again: "${globalThis.__jl.calls.celebrate[0]?.heading}"`);
});

test("BUG: 'Another jump' is not named 'single another jump' on its card", async () => {
  const { $, outcomes } = await loadPage();
  await toTracked($);
  $("save-jump").value = "other"; $("save-level").value = "1";
  outcomes[0].click();
  $("save-form").emit("submit");
  await settle();
  const c = globalThis.__jl.calls.celebrate[0];
  assert.ok(c, "a first landed jump is celebrated");
  assert.doesNotMatch(c.heading, /single another jump/i, `heading: "${c.heading}"`);
});

test("BUG: choosing a new clip while tracking doesn't jump the new clip straight to step 3", async () => {
  const { $ } = await loadPage({ dialog: null }); // the second clip's frame-rate pop-up stays open
  globalThis.__jl.onDialog = (d) => { if (globalThis.__jl.calls.findPeople < 1 || $("file").files[0].name === "clip.webm") { d.returnValue = "use"; d.onclose(); } };
  globalThis.__jl.trackImpl = (o) => new Promise((_, reject) => o.signal.addEventListener("abort", () => reject(new DOMException("Stopped", "AbortError"))));
  await chooseClip($);
  $("find-go").click();
  await settle();
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  await settle();
  const before = globalThis.__jl.calls.findPeople;
  await chooseClip($, "second.webm"); // its frame-rate pop-up is still open: step 2 hasn't happened
  assert.equal($("step-find").hidden, true, "step 2 is not shown yet");
  assert.equal($("step-who").hidden, true, `step 3 ("Tap yourself") is shown for the new clip; people searched ${globalThis.__jl.calls.findPeople - before} more time(s)`);
});

test("a double tap on yourself starts tracking once, not twice at the same time", async () => {
  const { $ } = await loadPage();
  await chooseClip($);
  $("find-go").click();
  await settle();
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  await settle();
  assert.equal(globalThis.__jl.calls.track, 1, `tracking started ${globalThis.__jl.calls.track} times over the same video`);
});

test("Stop while tracking goes back to step 3 so the skater can tap again", async () => {
  const { $ } = await loadPage();
  globalThis.__jl.trackImpl = (o) => new Promise((_, reject) => o.signal.addEventListener("abort", () => reject(new DOMException("Stopped", "AbortError"))));
  await chooseClip($);
  $("find-go").click();
  await settle();
  $("who-canvas").emit("click", { clientX: 50, clientY: 50 });
  await settle();
  $("status-cancel").click(); // "Stop"
  await settle();
  assert.equal($("step-who").hidden, false);
  assert.equal($("step-replay").hidden, true);
});
