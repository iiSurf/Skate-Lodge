/* A made-up browser for sweep 23 (coach clips on the page): elements with parents, so a redraw that removes the focused
   button really drops the focus to <body>; dialogs; canvases that draw nothing; a <video> that opens a link; and fetch()
   answered in-process by the real server code (server/clips.js, its local store) so a send goes end to end. Only for
   tests/sweep2-23-*.test.js. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import "./ask-answer.mjs"; // the pages' questions
import { localClips, act, Refused } from "../server/clips.js";

export const PUBLIC = new URL("../public/", import.meta.url);
export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
export async function until(cond, what = "the page", ms = 4000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await tick(2);
  }
}

const FOCUSABLE = new Set(["BUTTON", "INPUT", "TEXTAREA", "SELECT", "A"]);
const ctx = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "measureText" ? () => ({ width: 10 }) : () => {}),
  set: (t, k, v) => ((t[k] = v), true),
});

export class El {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.parentNode = null;
    this._text = "";
    this.attrs = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.checked = false;
    this.className = "";
    this.files = [];
    this.width = 0;
    this.height = 0;
    this.clientWidth = 360;
    const style = { setProperty(k, v) { style[k] = v; } };
    this.style = style;
    const cls = new Set();
    this.classList = { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
  }
  get parentElement() { return this.parentNode || { clientWidth: 360 }; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set textContent(v) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = String(v ?? ""); }
  get allText() { return [this._text, ...this.children.map((c) => c.allText)].join(" ").replace(/\s+/g, " ").trim(); }
  append(...ns) {
    for (const n of ns) {
      if (n == null) continue;
      const node = typeof n === "object" ? n : Object.assign(new El("#text"), { _text: String(n) });
      if (node.parentNode) node.remove();
      node.parentNode = this;
      this.children.push(node);
    }
  }
  replaceChildren(...ns) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = ""; this.append(...ns); }
  remove() {
    const p = this.parentNode;
    if (p) p.children = p.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  get firstChild() { return this.children[0] || null; }
  get options() { return this.children.filter((c) => c.tagName === "OPTION"); }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === globalThis.document?.documentElement; }
  closest() { return null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  dispatch(type, extra = {}) {
    const e = { type, target: this, currentTarget: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    const out = (this.listeners[type] || []).slice().map((fn) => fn.call(this, e));
    if (typeof this["on" + type] === "function") out.push(this["on" + type](e));
    return Promise.all(out).then(() => e);
  }
  /* A disabled button takes no click, as in a browser. */
  click() { return this.disabled ? Promise.resolve() : this.dispatch("click"); }
  focus() { globalThis.document._active = this; }
  blur() { if (globalThis.document._active === this) globalThis.document._active = null; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  setPointerCapture() {}
  getContext() { return (this._ctx ||= ctx()); }
  querySelector(q) {
    if (q === "button, input, textarea") return this.find((n) => n !== this && ["BUTTON", "INPUT", "TEXTAREA"].includes(n.tagName));
    if (!this._picked) this._picked = new Map();
    if (!this._picked.has(q)) this._picked.set(q, new El("span"));
    return this._picked.get(q);
  }
  find(pred) {
    if (pred(this)) return this;
    for (const c of this.children) {
      const f = c.find(pred);
      if (f) return f;
    }
    return null;
  }
  findAll(pred, out = []) {
    if (pred(this)) out.push(this);
    for (const c of this.children) c.findAll(pred, out);
    return out;
  }
  /* Dialogs: modal, the first control takes the focus, and "close" comes a moment later, as in a browser. */
  showModal() {
    this.open = true;
    const first = this.find((n) => n !== this && FOCUSABLE.has(n.tagName) && !n.disabled);
    (first || this).focus();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    setTimeout(() => this.dispatch("close"), 0);
  }
}

export class Video extends El {
  constructor() {
    super("video");
    Object.assign(this, { t: 0, duration: 4, videoWidth: 1000, videoHeight: 1000, readyState: 0, paused: true, playbackRate: 1, src: "" });
  }
  get currentTime() { return this.t; }
  set currentTime(t) { this.t = Math.max(0, Math.min(t, this.duration)); setTimeout(() => this.onseeked?.(), 1); }
  load() {
    this.readyState = 0;
    if (!this.src) return;
    setTimeout(() => { this.readyState = 1; this.dispatch("loadedmetadata"); }, 2);
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  requestVideoFrameCallback(fn) { this.frameCallback = fn; }
}

/* A fresh document. ids: the page's own elements, made on first ask and put in the page. lists: querySelectorAll answers. */
export function makeDocument({ ids = null, lists = {} } = {}) {
  const root = new El("html");
  const body = new El("body");
  root.append(body);
  const els = new Map();
  const doc = {
    documentElement: root,
    body,
    _active: null,
    get activeElement() { return this._active && this._active.isConnected ? this._active : body; },
    getElementById(id) {
      if (ids && !ids.has(id)) return null;
      if (!els.has(id)) {
        const n = id === "video" ? new Video() : new El(/^save-(jump|level|rink)$|^ghost-pick$/.test(id) ? "select" : id === "file" ? "input" : "div", id);
        n.id = id;
        els.set(id, n);
        body.append(n);
      }
      return els.get(id);
    },
    createElement: (t) => (t === "video" ? new Video() : new El(t)),
    createElementNS: (_ns, t) => new El(t),
    createTextNode: (t) => Object.assign(new El("#text"), { _text: String(t) }),
    querySelectorAll: (q) => lists[q] || [],
    querySelector: () => null,
  };
  globalThis.document = doc;
  return doc;
}

/* The browser around the page. */
export function makeWindow({ search = "", pathname = "/jumplab" } = {}) {
  globalThis.window = globalThis;
  globalThis.location = { search, pathname, hash: "", href: `http://local${pathname}${search}` };
  globalThis.history = { state: null, pushState(s) { this.state = s; }, replaceState(s) { this.state = s; }, back() { this.state = null; } };
  globalThis.innerHeight = 800;
  globalThis.devicePixelRatio = 2;
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 1);
  globalThis.alert = () => {};
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  class HTMLVideoElement {}
  HTMLVideoElement.prototype.requestVideoFrameCallback = function () {};
  globalThis.HTMLVideoElement = HTMLVideoElement;
  let n = 0;
  URL.createObjectURL = () => `blob:clip-${++n}`;
  URL.revokeObjectURL = () => {};
  return store;
}

/* The server: the real act() over a local store in a temp folder, reached by fetch("/api/coach-clip") as the page does.
   calls: every ask, in order. delay[what]: ms (or a function of the body) before answering. override[what]: answer this
   instead (body, token) => answer. */
export function makeServer() {
  const dir = mkdtempSync(join(tmpdir(), "sweep2-23-"));
  const clips = localClips(pathToFileURL(dir + "/"));
  const server = { clips, calls: [], delay: {}, override: {}, done: () => rmSync(dir, { recursive: true, force: true }) };
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === "/api/config") return json({ accounts: false, localClips: true });
    if (u !== "/api/coach-clip") throw new Error(`unexpected fetch ${u}`);
    const body = JSON.parse(init.body || "{}");
    const token = String(init.headers?.authorization || "").replace(/^Bearer /, "");
    server.calls.push({ do: body.do, body, token });
    const d = server.delay[body.do];
    const ms = typeof d === "function" ? d(body) : d;
    if (ms) await tick(ms);
    if (server.override[body.do]) return json(await server.override[body.do](body, token));
    try {
      return json((await act(clips, token, body)) ?? { ok: false });
    } catch (e) {
      if (e instanceof Refused) return json({ ok: false, why: e.why }, e.status);
      throw e;
    }
  };
  server.as = (who, body) => act(clips, `local:${who}`, body);
  server.count = (what) => server.calls.filter((c) => c.do === what).length;
  return server;
}

/* The page's module stand-ins (a module hook): the account's sync, and for Jump Lab the tracker, the history store, the
   celebration and the rink list, as in tests/hunt-jumplab.test.js. Everything in coachclip/ is the real code. */
export const STUBS = {
  auto: `
    export const autoSync = async () => null;
    export const syncSoon = () => Promise.resolve(false);
    export const forgetJump = (id) => (globalThis.__jl?.forgot || []).push(id);
    export const deleteRemoteAll = async (kind, local) => { if (local) await local(); return true; };
    export const inAccount = async () => false;
    export const gameCall = async () => ({ ok: true });
    export const myName = async () => ({ username: "me_ex", colour: null });
    export const myProfile = async () => globalThis.__profile ?? null;
    export const forgetPlan = () => {};`,
  tracker: `
    const T = () => globalThis.__jl.tracker;
    export const hipCentre = (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2];
    export function nearest(found, x, y) { return found.length ? { person: found[0], distance: 0 } : null; }
    export async function loadTracker() { return {}; }
    export async function findPeople() { return [{ p: T().pose(0), box: [0.4, 0.3, 0.6, 0.8] }]; }
    export async function track(video, { fps, from, to, onProgress }) {
      const frames = [];
      for (let i = from; i < to; i++) { frames.push({ i, p: T().pose(i - from) }); onProgress?.(i - from + 1, to - from); }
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
  celebrate: `export async function celebrate() {}`,
  place: `
    export const fillPlaces = () => {};
    export const chosenPlace = () => null;
    export function cleanPlace(p) {
      if (!p || typeof p !== "object") return null;
      const name = typeof p.name === "string" ? p.name.trim().slice(0, 80) : "";
      return name ? { id: p.id || "other", name } : null;
    }`,
};
export const HOOKS = `
  let stubs = {};
  const as = (name) => ({ url: "data:text/javascript," + encodeURIComponent(stubs[name]), shortCircuit: true });
  export async function initialize(data) { stubs = data; }
  export async function resolve(specifier, context, next) {
    const r = await next(specifier, context);
    for (const [end, name] of [["/js/account/auto.js", "auto"], ["/js/jump/tracker.js", "tracker"], ["/js/jump/history.js", "history"], ["/js/celebrate/celebrate.js", "celebrate"], ["/js/place.js", "place"]]) {
      if (r.url.split("?")[0].endsWith(end)) return as(name);
    }
    return r;
  }`;

/* A made-up skater (as in tests/hunt-jumplab.test.js): standing, then turning in the air. Every value is 0 to 1. */
export function madeUpPose(i, segments = [[20, 50, 2, true]]) {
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
export const savedJump = (id, { jump = "salchow", level = 1, outcome = "landed", syncId = "s" + id, savedAt = "2026-12-10T18:05:00.000Z" } = {}) => ({
  id, savedAt, syncId, jump, level, tried: level, outcome, note: "", when: "2026-12-10T18:00", rink: null,
  measured: { fps: 60, rough: false, turnsLow: 1, turnsHigh: 2, turns: 1.2, clear: true, share: 0.5, msPerFrame: 50 },
  points: { w: 1000, h: 1000, fps: 60, from: 0, frames: Array.from({ length: 80 }, (_, k) => madeUpPose(k, [[20, 40, 1, true]])) },
});
export const FACTS = (jumpRef, jump = "salchow") => ({ jump, level: 1, outcome: "landed", turnsLow: 0.9, turnsHigh: 1.1, clear: true, rough: false, bodyPct: 96, jumpRef });
export const POINTS = { w: 1000, h: 1000, fps: 60, from: 0, frames: Array.from({ length: 40 }, (_, k) => madeUpPose(k, [[10, 30, 1, true]])) };

export const buttons = (root) => root.findAll((n) => n.tagName === "BUTTON");
export const buttonNamed = (root, re) => buttons(root).find((b) => re.test(b.textContent));
export const dialogs = () => document.body.children.filter((n) => n.tagName === "DIALOG");
export const videosInPage = () => document.body.findAll((n) => n.tagName === "VIDEO");
