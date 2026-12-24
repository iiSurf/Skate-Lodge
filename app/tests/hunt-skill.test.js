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
const IDS = ["loading", "none", "waiting", "page", "unchecked", "sk-title", "sk-sub", "t-skill", "t-ice", "t-video", "t-drills", "p-skill", "p-ice", "p-video", "p-drills",
  "stage", "edge", "turns", "callout", "steps", "play", "scrub", "speed", "cue-h", "cue", "mistakes", "rink", "drills", "videos-list", "videos-note", "video-box",
  "p-coach", "coach-dots", "coach-sub", "coach-duo", "coach-more"];

let opened = 0;
const settle = () => new Promise((r) => setTimeout(r, 20));
/* Opens /skill#id=<id> with the real skill.js. at(t) moves the slider there and draws, as a skater dragging it does. */
async function open(id) {
  const byId = Object.fromEntries(IDS.map((i) => [i, new El(i === "stage" || i === "rink" ? "canvas" : "div", i)]));
  Object.assign(byId.rink, { width: 640, height: 760 });
  for (const i of ["none", "waiting", "page", "unchecked", "p-ice", "p-video", "p-drills"]) byId[i].hidden = true;
  const tabs = new El("div");
  for (const t of ["t-skill", "t-ice", "t-video", "t-drills"]) byId[t].parentElement = tabs;
  const mem = {};
  Object.assign(globalThis, {
    document: { getElementById: (i) => byId[i] || null, createElement: (t) => new El(t), title: "" },
    location: { hash: `#id=${id}`, reload() {} },
    matchMedia: () => ({ matches: false }),
    devicePixelRatio: 2,
    addEventListener: () => {},
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    requestAnimationFrame: () => 0,
  });
  const errors = [];
  const caught = (e) => errors.push(e);
  process.on("unhandledRejection", caught);
  await import(`../public/js/skill.js?open=${++opened}`);
  await settle();
  process.off("unhandledRejection", caught);
  const card = CARDS[id];
  const page = {
    byId, card, errors,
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

/* ---------- measuring the skater ---------- */

const group = (g) => g.children.find((c) => c.isGroup);
/* Each skate (the foot joint with its boot and blade): l and r. */
function skates(root) {
  const legs = group(root).children.filter((c) => c.isGroup && c.position.x !== 0);
  const foot = (th) => group(group(group(th)));
  return { l: foot(legs.find((c) => c.position.x > 0)), r: foot(legs.find((c) => c.position.x < 0)) };
}
const cm = (y) => Math.round(y * 1000) / 10;
/* The lowest point of each skate, and of its toe pick's front, in cm above the ice. */
function feet(root) {
  const out = {};
  for (const [side, ft] of Object.entries(skates(root))) {
    out[side] = cm(new THREE.Box3().setFromObject(ft, true).min.y);
    out[side + "Toe"] = cm(new THREE.Vector3(0, -0.19 + 0.75 * 0.15 ** 2 + 0.005, 0.2).applyMatrix4(ft.matrixWorld).y);
  }
  return out;
}
/* Which edges glow, as "l:out" and so on. */
function lit(root) {
  const on = [];
  for (const [side, ft] of Object.entries(skates(root))) ft.traverse((o) => o.userData.edge && o.visible && on.push(`${side}:${o.userData.edge}`));
  return on.sort();
}
/* The time a key of the card is reached: the first key at or after t. */
const keyAt = (card, t) => card.keys.find((k) => k[0] >= t - 1e-9)[0];
const stepNamed = (card, re) => card.steps.find((s) => re.test(s[4]));

/* ---------- the tests ---------- */

test("SK-1: the Drills tab lists every drill, on cards with no right-and-wrong pictures too", async () => {
  for (const id of ["free-skate-1.half-flip", "basic-1.march", "adult-1.march", "free-skate-4.flip", "pre-free-skate.waltz-jump"]) {
    const p = await open(id);
    assert.deepEqual(p.errors.map(String), [], `${id}: the page runs without an error`);
    assert.ok(p.card.drills.length > 0, id);
    assert.equal(p.byId.drills.children.length, p.card.drills.length, `${id}: one row per drill`);
  }
});

/* A camera straight above the ice, the skater's way forward (+z) pointing up the screen: the true view from above. */
const above = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
above.position.set(0, 40, 0);
above.up.set(0, 0, 1);
above.lookAt(0, 0, 0);
above.updateMatrixWorld();
const fromAbove = ([x, z]) => { const v = new THREE.Vector3(x, 0, z).project(above); return [v.x, v.y]; };
/* How far a line turns, in degrees: + counterclockwise, with y pointing up. */
function turning(pts) {
  let s = 0;
  for (let i = 2; i < pts.length; i++) {
    const a = [pts[i - 1][0] - pts[i - 2][0], pts[i - 1][1] - pts[i - 2][1]], b = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]];
    s += Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
  }
  return (s * 180) / Math.PI;
}
/* On the ice, as drawn: page points with y turned to point up. */
async function drawing(id) {
  const p = await open(id);
  p.byId["t-ice"].fire("click");
  return { ...p, drawn: p.byId.rink.getContext().sketch };
}
const up = (pts) => pts.map(([u, v]) => [u, -v]);

test("SK-2: On the ice is the view from above: the left foot's line is on the left, and circles turn the way the skater does", async () => {
  // Gliding on two feet: the left foot (+x in the 3-D skater) traces the line on the left of the page.
  const g = await drawing("basic-1.two-foot-glide");
  const [left, right] = g.card.path.map(([, pts]) => pts[0][0] > 0 ? "left" : "right");
  const [a, b] = g.drawn.lines;
  assert.ok(fromAbove([0.075, 0])[0] < fromAbove([-0.075, 0])[0], "seen from above, the skater's left foot is on the left");
  assert.equal(left, "left");
  assert.equal(right, "right");
  assert.ok(a.pts[0][0] < b.pts[0][0], "the left foot's line is drawn on the left of the page");
  // Circles: every line on the drawing turns the same way as seen from above, and the way the card's words say.
  for (const id of ["basic-4.fwd-crossovers", "basic-3.half-swizzle-pumps", "adult-3.fwd-chasses", "basic-4.fo-edge", "basic-3.moving-two-foot-turns", "free-skate-5.five-step-mohawk", "basic-4.fi-edge"]) {
    const d = await drawing(id);
    // The lines are drawn in the order of the card's tracing (toe pick dots aside).
    const traced = d.card.path.filter(([k]) => k !== "pick");
    assert.equal(d.drawn.lines.length, traced.length, id);
    traced.forEach(([, pts], i) => {
      const truth = turning(pts.map(fromAbove)), drawn = turning(up(d.drawn.lines[i].pts));
      if (Math.abs(truth) > 15) assert.equal(Math.sign(drawn), Math.sign(truth), `${id}: line ${i} turns ${drawn.toFixed(0)}° on the drawing, ${truth.toFixed(0)}° from above`);
    });
    // The dot (where the skater is) goes round the drawing the way the skater goes round seen from above, and the way
    // the card's words say.
    const dots = [], seen = [];
    for (let t = 0; t <= 1.0001; t += 0.02) {
      const root = d.at(t);
      dots.push(d.drawn.dots.find((o) => o.r === 14));
      seen.push(fromAbove([root.position.x, root.position.z]));
    }
    const drawn = turning(up(dots.map((o) => [o.u, o.v]))), truth = turning(seen);
    assert.ok(Math.abs(truth) > 30, id);
    assert.equal(Math.sign(drawn), Math.sign(truth), `${id}: the dot turns ${drawn.toFixed(0)}° on the drawing, ${truth.toFixed(0)}° from above`);
    const says = d.card.steps.map((s) => s[5]).join(" ").match(/\b(Counterclockwise|Clockwise)\b/)?.[0];
    if (says) assert.equal(drawn > 0, says === "Counterclockwise", `${id} says ${says}`);
  }
});

test("SK-2: the arrows to the centre of the circle point at it, from above and on the drawing", async () => {
  for (const [id, centre] of [["basic-4.fwd-crossovers", [4, 0]], ["pre-free-skate.bkwd-xovers-bo-glide", [4, 0]], ["basic-4.fo-edge", [3, 0]]]) {
    const d = await drawing(id);
    const [text, x, z] = d.card.labels.find(([t]) => /Centre/.test(t));
    const arrow = /←/.test(text) ? -1 : /→/.test(text) ? 1 : 0;
    assert.notEqual(arrow, 0, id);
    // From above (the camera): which side of the label's point the centre is on.
    assert.equal(Math.sign(fromAbove(centre)[0] - fromAbove([x, z])[0]), arrow, `${id}: "${text}" points at the centre seen from above`);
    // On the drawing: where the centre lands, worked out from where the first line's two ends were drawn.
    const [, pts] = d.card.path[0], line = d.drawn.lines[0];
    const [w0, w1] = [pts[0], pts[pts.length - 1]], [p0, p1] = [line.pts[0], line.pts[line.pts.length - 1]];
    const k = (p1[0] - p0[0]) / (w1[0] - w0[0]);
    const uCentre = p0[0] + (centre[0] - w0[0]) * k, word = d.drawn.words.find((w) => w.text === text);
    const anchor = p0[0] + (x - w0[0]) * k;
    assert.equal(Math.sign(uCentre - anchor), arrow, `${id}: on the drawing too`);
    // The words run from the label's point toward the arrow's side (kept inside the page).
    assert.equal(Math.sign(word.u + word.w / 2 - anchor), arrow, `${id}: the label sits on the arrow's side of its point`);
  }
});

test("SK-4: in the toe-pick jumps the toe pick goes into the ice at the pick", async () => {
  for (const id of ["free-skate-1.toe-loop", "free-skate-1.half-flip", "free-skate-2.half-lutz", "free-skate-4.flip", "free-skate-5.lutz", "pre-free-skate.mazurka", "free-skate-4.split-stag-leaf", "free-skate-3.waltz-toe-or-sal-toe"]) {
    const p = await open(id);
    const s = stepNamed(p.card, /toe pick in/);
    const side = /left toe pick/i.test(s[4]) ? "l" : "r", other = side === "l" ? "r" : "l";
    const f = feet(p.at(keyAt(p.card, s[0])));
    assert.ok(f[side] > -3 && f[side] < 1.5, `${id}: at "${s[1]}" the ${side} skate is at ${f[side]} cm`);
    assert.ok(f[side + "Toe"] - f[side] < 2, `${id}: it is the toe pick that touches (toe ${f[side + "Toe"]} cm)`);
    assert.ok(f[other] > -5 && f[other] < 2, `${id}: the skating foot stays on the ice (${f[other]} cm)`);
  }
  // The Lutz glides in with the free leg reaching back off the ice: the pick goes in only at the pick.
  for (const id of ["free-skate-2.half-lutz", "free-skate-5.lutz"]) {
    const p = await open(id);
    assert.ok(feet(p.at(0.08)).r > 5, `${id}: the right toe is off the ice while gliding in`);
  }
});

test("SK-5: the half flip, half Lutz, mazurka and split jump land on the right toe pick, as their step says", async () => {
  for (const id of ["free-skate-1.half-flip", "free-skate-2.half-lutz", "pre-free-skate.mazurka", "free-skate-4.split-stag-leaf"]) {
    const p = await open(id);
    const s = stepNamed(p.card, /^Right toe pick, then the left foot/);
    const f = feet(p.at(keyAt(p.card, s[0])));
    assert.ok(f.r > -3 && f.r < 1.5 && f.rToe - f.r < 2, `${id}: at "${s[1]}" the right toe pick is on the ice (${f.r} cm, toe ${f.rToe})`);
    assert.ok(f.l > 3, `${id}: the left foot is not down yet (${f.l} cm)`);
    assert.ok(feet(p.at(1)).l < 1.5, `${id}: then the skater steps onto the left`);
  }
});

test("SK-6: every spin exits on the right foot, left leg back, travelling backward", async () => {
  const ids = Object.keys(CARDS).filter((id) => { const s = CARDS[id].steps.at(-1); return CARDS[id].turns === "spin" && s[1] === "Exit"; });
  assert.ok(ids.length >= 10, ids.join());
  for (const id of new Set(ids.map((i) => CARDS[i]))) {
    const name = ids.find((i) => CARDS[i] === id);
    const p = await open(name);
    const s = p.card.steps.at(-1);
    assert.equal(s[4], "Right back outside edge", name);
    const before = p.at(0.97).position.clone(), root = p.at(1), f = feet(root);
    assert.ok(f.r > -3 && f.r < 1.5, `${name}: the right skate is on the ice (${f.r} cm)`);
    assert.ok(f.l > 5, `${name}: the left is off the ice (${f.l} cm)`);
    const ry = root.rotation.y, fwd = [Math.sin(ry), Math.cos(ry)];
    const lft = skates(root).l.getWorldPosition(new THREE.Vector3());
    assert.ok((lft.x - root.position.x) * fwd[0] + (lft.z - root.position.z) * fwd[1] < 0, `${name}: the left leg is behind`);
    const moved = [root.position.x - before.x, root.position.z - before.z];
    assert.ok(moved[0] * fwd[0] + moved[1] * fwd[1] < 0, `${name}: travelling backward`);
  }
});

test("SK-11: the lit blade and the words at the top follow the skater when the foot changes within a step", async () => {
  // Forward power stroking: from the last pushes on, the skater is back on the left.
  let p = await open("free-skate-1.fwd-power-stroking");
  const buttons = p.card.steps.filter((s) => s[7] == null).length;
  assert.equal(p.byId.steps.children.length, buttons, "no new buttons in the step bar");
  for (const t of [0.8, 1]) {
    const root = p.at(t);
    assert.match(p.byId.edge.textContent, /^Left forward outside edge/, `t=${t}`);
    assert.deepEqual(lit(root), ["l:out"], `t=${t}: the left outside edge glows`);
    assert.ok(feet(root).l < 1.5, `t=${t}: and the skater is on the left`);
    assert.equal(p.byId.steps.children.find((b) => b.getAttribute("aria-current") === "step")?.textContent, "Deep push", "the step's own button stays lit");
  }
  // March: each foot in turn.
  p = await open("basic-1.march");
  for (const [t, words, side] of [[0.4, "Right blade flat", "r"], [0.6, "Left blade flat", "l"], [0.8, "Right blade flat", "r"]]) {
    const f = feet(p.at(t));
    assert.equal(p.byId.edge.textContent, words, `march t=${t}`);
    assert.ok(f[side] < f[side === "l" ? "r" : "l"], `march t=${t}: standing on ${side}`);
  }
  // Half swizzle pumps: the glides light the left outside edge, the pumps the right inside.
  p = await open("basic-3.half-swizzle-pumps");
  for (const k of p.card.keys.slice(2)) {
    p.at(k[0]);
    const want = k[1] === "glideL" ? ["l:out"] : ["r:in"];
    assert.deepEqual(lit(p.at(k[0])), want, `pumps t=${k[0]}`);
  }
  // Swizzles and snowplows name inside edges: they glow.
  for (const [id, t] of [["basic-1.fwd-swizzles", 0.25], ["basic-1.snowplow-stop", 1], ["basic-2.bkwd-swizzles", 0.25]]) {
    p = await open(id);
    const root = p.at(t);
    assert.match(p.byId.edge.textContent, /inside edges/, id);
    assert.deepEqual(lit(root), ["l:in", "r:in"], `${id}: both inside edges glow`);
  }
  // The one-foot snowplows scrape on the right until they stop: the words at the top stay on the right inside edge.
  for (const id of ["basic-2.moving-snowplow-stop", "basic-3.bkwd-snowplow-stop"]) {
    p = await open(id);
    const root = p.at(1);
    assert.equal(p.byId.edge.textContent, "Right inside edge, scraping", id);
    assert.deepEqual(lit(root), ["r:in"], `${id}: the right inside edge glows`);
  }
  // Wherever the foot changes within a step, the foot named at the top is on the ice there (touching it, or no higher
  // than the other foot).
  for (const [id, card] of Object.entries(CARDS)) {
    const more = card.steps.filter((s) => s[7] != null && (s[3] === "l" || s[3] === "r"));
    if (!more.length) continue;
    p = await open(id);
    for (const s of more) {
      const t = keyAt(card, s[0]), f = feet(p.at(t)), other = s[3] === "l" ? "r" : "l";
      assert.ok(f[s[3]] < 1 || f[s[3]] <= f[other] + 0.5, `${id} t=${t} "${s[4]}": the ${s[3]} skate is at ${f[s[3]]} cm, the ${other} at ${f[other]} cm`);
    }
  }
  // In a combination, the glide from one landing to the next jump stays on the landing's foot and edge.
  p = await open("free-skate-1.bonus-jump-options");
  const glide = p.card.keys.filter((k) => k[1] === "backR").at(-1)[0], root = p.at(glide);
  assert.equal(p.byId.edge.textContent, "Right back outside edge", "the glide into the last waltz jump");
  assert.deepEqual(lit(root), ["r:out"], "the glide into the last waltz jump: the right outside edge glows");
});

test("SK-12: the waltz jump card jumps as high as the waltz jumps in the combinations, not a metre", async () => {
  const highest = async (id, from, to) => {
    const p = await open(id);
    let top = -Infinity;
    for (let t = from; t <= to; t += 0.01) { const f = feet(p.at(t)); top = Math.max(top, Math.min(f.l, f.r)); }
    return top;
  };
  const card = await highest("pre-free-skate.waltz-jump", 0.4, 0.8);
  const combo = await highest("free-skate-1.bonus-jump-options", 0.1, 0.3);
  assert.ok(card < 70, `the card's waltz jump is ${card} cm off the ice`);
  assert.ok(Math.abs(card - combo) < 5, `about as high as in the combination (${combo} cm)`);
});

test("SK-13: pushing blades are on the ice, and no skate goes through it, in the poses named", async () => {
  // Every step that names a push, a scrape or a pump: that foot is on the ice at each key the step reaches.
  const pushes = [];
  for (const id of ["basic-3.fwd-stroking", "basic-4.fo-edge", "basic-2.scooter-pushes", "basic-4.fwd-crossovers", "pre-free-skate.bkwd-xovers-bo-glide", "basic-5.bkwd-crossovers",
    "basic-6.bkwd-stroking", "free-skate-1.fwd-power-stroking", "basic-2.moving-snowplow-stop", "basic-4.bkwd-half-swizzle-pumps"]) {
    const p = await open(id);
    for (const k of p.card.keys) {
      const s = [...p.card.steps].reverse().find((x) => k[0] >= x[0]);
      const m = /^(Pushing from the (left|right)|(Left|Right) (inside |outside )?edge, (pushing|scraping|pumping))/i.exec(s[4]);
      if (!m) continue;
      const side = /left/i.test(m[2] || m[3]) ? "l" : "r", f = feet(p.at(k[0]));
      pushes.push(id);
      assert.ok(f[side] > -5 && f[side] < 2, `${id} t=${k[0]} "${s[4]}": the ${side} blade is at ${f[side]} cm`);
    }
  }
  assert.ok(new Set(pushes).size >= 9, "the pushes were found");
  const at = async (id, t) => feet((await open(id)).at(t));
  // The chassé lifts the free foot just off the ice, not into it.
  let f = await at("adult-3.fwd-chasses", 0.2);
  assert.ok(f.l > 0.5 && f.l < 6 && f.r < 1.5, `chassé: lifted ${f.l} cm, on the right at ${f.r} cm`);
  // The lunge: the left blade on the ice, and the inner side of the right boot resting on it. Never the right blade or toe
  // pick: a blade there turns the skater and a toe pick stops them (the owner, 2026-12-22).
  for (const t of [0.5, 0.6]) {
    const root = (await open("basic-4.fwd-lunges")).at(t), right = skates(root).r, skate = right.children[0], low = (o) => cm(new THREE.Box3().setFromObject(o, true).min.y);
    f = feet(root);
    const blade = low(skate.children.at(-1)), boot = Math.min(...skate.children.slice(0, -1).map(low)), inner = new THREE.Vector3(1, 0, 0).transformDirection(right.matrixWorld);
    assert.ok(Math.abs(f.l) < 1.5, `lunge: the left blade at ${f.l} cm`);
    assert.ok(Math.abs(boot) < 1, `lunge: the right boot at ${boot} cm`);
    assert.ok(blade > 1.5, `lunge: the right blade is clear of the ice (${blade} cm)`);
    assert.ok(inner.y < -0.95, `lunge: the inner side of the right boot faces down (${inner.y})`);
  }
  // Pivots: neither skate goes into the ice.
  for (const id of ["pre-free-skate.bkwd-inside-pivots", "basic-3.fwd-pivots", "free-skate-6.bkwd-outside-pivot"]) {
    const p = await open(id);
    for (const k of p.card.keys) { const g = feet(p.at(k[0])); assert.ok(g.l > -3 && g.r > -3 && Math.min(g.l, g.r) < 1.5, `${id} t=${k[0]}: ${g.l}, ${g.r} cm`); }
  }
  // Sitting on the ice, and kneeling to get up: the heels and the front foot rest on the ice.
  f = await at("basic-1.sit-stand", 0.2);
  assert.ok(f.l > -3 && f.r > -3 && f.l < 2, `sitting: ${f.l}, ${f.r} cm`);
  f = await at("basic-1.sit-stand", 2 / 3);
  assert.ok(Math.abs(f.l) < 3, `kneeling: the front foot at ${f.l} cm`);
  // Landing a bunny hop on the toe pick: on the ice, not through it.
  f = await at("basic-6.bunny-hop", 0.56);
  assert.ok(f.l > -3 && f.l < 1.5, `bunny hop toe: ${f.l} cm`);
});

test("SK-14: the laces criss-cross up the boot", () => {
  const p = skater(DEFAULT);
  const turns = [];
  p.lft.traverse((o) => { const g = o.geometry?.parameters; if (o.isMesh && g && g.width === 0.05 && g.height === 0.004 && g.depth === 0.006) turns.push(o.rotation.y); });
  assert.equal(turns.length, 6);
  for (let i = 1; i < turns.length; i++) assert.equal(Math.sign(turns[i]), -Math.sign(turns[i - 1]), `lace ${i} turns the other way from the one below`);
});

test("Play works when the first frame's clock is a little before the tap (2026-12-22)", async () => {
  const p = await open("pre-free-skate.waltz-jump"), frames = [];
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  p.byId.play.fire("click");
  const t = performance.now();
  assert.doesNotThrow(() => frames.shift()(t - 50));
  assert.equal(p.byId.scrub.value, "0");
  frames.shift()(t + 300);
  assert.ok(Number(p.byId.scrub.value) > 0, "and the skater moves on");
});
