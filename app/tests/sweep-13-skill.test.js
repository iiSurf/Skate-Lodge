/* The skill cards' bug hunt (2026-12-04): each test runs the real page script (skill.js) with the real cards, poses and
   three.js skater on a small stand-in page, and fails without its fix. Node has no WebGL, so three.js's renderer is
   swapped for one that keeps the last scene it was given; account/auto.js answers as the owner, who sees unchecked
   cards. Heights are measured on the real skater with three.js's own bounding boxes, in centimetres above the ice. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

const PUB = new URL("../public/", import.meta.url).href;
const THREE_FILE = `${PUB}vendor/three-0.160.0/three.module.min.js`;
const SHIM = `export * from ${JSON.stringify(THREE_FILE)};
export class WebGLRenderer { constructor(o = {}) { this.canvas = o.canvas; } setPixelRatio() {} setSize() {}
  render(scene, camera) { (globalThis.__skillRenders ||= new Map()).set(this.canvas, { scene, camera }); } }`;
const AUTO = "export async function gameCall(name) { const g = globalThis.__skillGame || {}; return name in g ? g[name] : null; } export async function autoSync() { return null; } export async function syncSoon() { return false; }";
const url = (src) => `data:text/javascript,${encodeURIComponent(src)}`;
register(url(`
const PUB = ${JSON.stringify(PUB)}, SHIM = ${JSON.stringify(url(SHIM))}, AUTO = ${JSON.stringify(url(AUTO))};
export async function resolve(spec, ctx, next) {
  if (spec === "/vendor/three-0.160.0/three.module.min.js") return { url: SHIM, shortCircuit: true };
  if (spec === "./account/auto.js" && String(ctx.parentURL).includes("/js/skill.js")) return { url: AUTO, shortCircuit: true };
  if (spec.startsWith("/js/") || spec.startsWith("/vendor/")) return next(PUB + spec.slice(1), ctx);
  return next(spec, ctx);
}`));

const THREE = await import("/vendor/three-0.160.0/three.module.min.js");
const { CARDS } = await import("../public/js/skill/cards.js");
const { skater } = await import("../public/js/skill/skater.js");
const { DEFAULT } = await import("../public/js/skill/outfit.js");
globalThis.__skillGame = { am_i_owner: true, my_students: [], my_outfit: null };

/* ---------- a stand-in page with the elements skill.html has ---------- */

class El {
  constructor(tag, id) {
    Object.assign(this, { tagName: tag.toUpperCase(), id, children: [], hidden: false, attrs: {}, dataset: {}, ev: {}, _t: "", value: "0", tabIndex: 0 });
    Object.assign(this, { clientWidth: 360, scrollWidth: 360, offsetLeft: 0, offsetWidth: 60, width: 300, height: 300 });
    const on = new Set();
    this.classList = { toggle: (c, v) => (v ? on.add(c) : on.delete(c)), add: (c) => on.add(c), contains: (c) => on.has(c) };
  }
  get textContent() { return this._t + this.children.map((c) => c.textContent).join(""); }
  set textContent(v) { this._t = String(v ?? ""); this.children = []; }
  append(...n) { for (const x of n) this.children.push(typeof x === "string" ? Object.assign(new El("#text"), { _t: x }) : x); }
  replaceChildren(...n) { this.children = []; this.append(...n); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.ev[t] ||= []).push(f); }
  fire(t, e = {}) { for (const f of this.ev[t] || []) f(e); }
  setPointerCapture() {}
  focus() {}
  getContext() { return this.ctx ||= sketch(); }
}
/* A 2-D canvas that keeps what was last drawn: each stroked line's points, the round dots, the words. */
function sketch() {
  const s = { lines: [], dots: [], words: [] };
  let pts = [];
  const ctx = {
    fillRect: () => { s.lines = []; s.dots = []; s.words = []; },
    beginPath: () => { pts = []; },
    moveTo: (u, v) => pts.push([u, v]),
    lineTo: (u, v) => pts.push([u, v]),
    stroke: () => { if (pts.length > 1) s.lines.push({ colour: ctx.strokeStyle, pts }); },
    arc: (u, v, r) => s.dots.push({ u, v, r }),
    fillText: (text, u, v) => s.words.push({ text, u, v, w: ctx.measureText(text).width }),
    measureText: (t) => ({ width: String(t).length * 11 }),
    sketch: s,
  };
  return new Proxy(ctx, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
}
const IDS = ["loading", "none", "page", "unchecked", "sk-title", "sk-sub", "sk-show", "p-ice", "p-video", "p-drills",
  "stage", "edge", "turns", "steps", "play", "slide", "scrub", "speed", "cue-h", "cue", "mistakes", "rink", "drills", "videos-list", "videos-note", "video-box",
  "sk-you", "you-none", "you-canvas", "facts", "coach-face", "coach-watch", "videos-count", "p-coach", "coach-dots", "coach-sub", "coach-duo", "coach-more"];

let opened = 0;
const settle = () => new Promise((r) => setTimeout(r, 20));
/* Opens /skill#id=<id> with the real skill.js. at(t) moves the slider there and draws, as a skater dragging it does. */
async function open(id, { mem = {}, reduce = false, raf = [] } = {}) {
  const byId = Object.fromEntries(IDS.map((i) => [i, new El(i === "stage" || i === "rink" ? "canvas" : "div", i)]));
  Object.assign(byId.rink, { width: 640, height: 760 });
  for (const i of ["none", "page", "unchecked", "p-ice", "p-video", "p-drills"]) byId[i].hidden = true;
  Object.assign(globalThis, {
    document: { getElementById: (i) => byId[i] || null, createElement: (t) => new El(t), createElementNS: (ns, t) => new El(t), title: "" },
    location: { pathname: "/skill", hash: `#id=${id}`, reload() {} },
    matchMedia: () => ({ matches: reduce }),
    devicePixelRatio: 2,
    addEventListener: () => {},
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    requestAnimationFrame: (f) => (raf.push(f), raf.length),
  });
  const errors = [];
  const caught = (e) => errors.push(e);
  process.on("unhandledRejection", caught);
  await import(`../public/js/skill.js?open=${++opened}`);
  await settle();
  process.off("unhandledRejection", caught);
  const card = CARDS[id];
  const page = {
    raf, mem, byId, card, errors,
    at(t) {
      byId.scrub.value = String(Math.round(t * 1000));
      byId.scrub.fire("input");
      const { scene } = globalThis.__skillRenders.get(byId.stage);
      scene.updateMatrixWorld(true);
      return scene.children.find((c) => c.isGroup);
    },
  };
  return page;
}



import { readFileSync } from "node:fs";
const skillIds = () => {
  const ids = [];
  for (const f of JSON.parse(readFileSync(new URL("../public/data/skills/index.json", import.meta.url), "utf8")).lists.map((l) => l.id)) for (const l of JSON.parse(readFileSync(new URL(`../public/data/skills/${f}.json`, import.meta.url), "utf8")).levels) for (const s of l.skills) ids.push(s.id);
  return ids;
};

test("every skill in the lists has a card", () => {
  assert.deepEqual(skillIds().filter((i) => !Object.hasOwn(CARDS, i)), []);
});

test("slider ends: both ends draw, first step lit at 0, last step at 1", async () => {
  const p = await open("pre-free-skate.waltz-jump");
  p.at(0);
  assert.equal(p.byId.cue_h?.textContent ?? p.byId["cue-h"].textContent, p.card.steps[0][6] || p.card.steps[0][1]);
  p.at(1);
  assert.equal(p.byId["cue-h"].textContent, p.card.steps.at(-1)[6] || p.card.steps.at(-1)[1]);
});

test("play runs to the end, stops with the play label, and play again starts over", async () => {
  const p = await open("basic-1.two-foot-hop");
  const { play } = p.byId;
  play.fire("click");
  assert.equal(play.getAttribute("aria-label"), "Pause");
  let t = 1000;
  for (let i = 0; i < 400 && p.raf.length; i++) p.raf.shift()((t += 100));
  assert.equal(play.getAttribute("aria-label"), "Play");
  assert.equal(p.byId.scrub.value, "1000");
  play.fire("click");
  assert.equal(play.getAttribute("aria-label"), "Pause");
});

test("Reduce Motion: play steps to the next step and starts no animation loop", async () => {
  const p = await open("basic-1.two-foot-hop", { reduce: true });
  const before = p.raf.length;
  p.byId.play.fire("click");
  assert.equal(p.raf.length, before);
  assert.ok(Number(p.byId.scrub.value) > 0);
});

for (const odd of ["{}", "null", "5"]) {
  test(`BUG: odd stored drills (${odd}) must not stop the card from opening`, async () => {
    const id = "basic-1.two-foot-hop";
    const p = await open(id, { mem: { [`skatelodge.drills.v1.${id}`]: odd } });
    assert.deepEqual(p.errors.map(String), [], "page runs");
    assert.equal(p.byId.drills.children.length, p.card.drills.length, "drills still listed");
  });
}
