/* A small fake page for the first-day setup (sweep 24). Only what js/firstday.js touches. */
import { readFileSync } from "node:fs";

const PUB = new URL("../public/", import.meta.url);
export class El {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.hidden = false;
    this.dataset = {};
    this.style = { setProperty() {} };
    this._text = "";
    this.className = "";
    const cls = new Set();
    this.classList = { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
    this.offsetWidth = 0;
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent ?? "").join(""); }
  set textContent(v) { this._text = String(v); this.children = []; }
  append(...n) { for (const c of n) if (c && typeof c === "object") { c.parent = this; this.children.push(c); } else this._text += String(c); }
  replaceChildren(...n) { this.children = []; this._text = ""; this.append(...n); }
  replaceWith(...n) { const p = this.parent; if (!p) return; const i = p.children.indexOf(this); p.children.splice(i, 1, ...n); n.forEach((c) => (c.parent = p)); }
  remove() { const p = this.parent; if (p) p.children = p.children.filter((c) => c !== this); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  click() { for (const f of this.listeners.click || []) f({ target: this, preventDefault() {} }); }
  focus() { globalThis.__focus = this; }
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  all(pred, out = []) { for (const c of this.children) if (c && c.all) { if (pred(c)) out.push(c); c.all(pred, out); } return out; }
  querySelector(sel) {
    const m = /^\[([a-z-]+)(?:="([^"]*)")?\]$/.exec(sel);
    const cls = /^\.([\w-]+)$/.exec(sel);
    const pred = (n) => (m ? (m[2] === undefined ? n.attrs[m[1]] !== undefined || n.dataset[m[1].replace(/^data-/, "")] !== undefined : n.attrs[m[1]] === m[2]) : cls ? n.className.split(/\s+/).includes(cls[1]) : false);
    return this.all(pred)[0] || null;
  }
  find(cls) { return this.all((n) => n.className.split(/\s+/).includes(cls)); }
}

export function setup({ hash = "", store = {}, week = null, failSet = false } = {}) {
  const els = new Map();
  const get = (id) => (els.has(id) ? els.get(id) : (els.set(id, new El("div", id)), els.get(id)));
  const items = { ...store };
  const storage = {};
  for (const [k, f] of Object.entries({
    getItem: (k) => (k in items ? items[k] : null),
    setItem: (k, v) => { if (failSet) throw new Error("full"); items[k] = String(v); },
    removeItem: (k) => { delete items[k]; },
    key: (i) => Object.keys(items)[i] ?? null,
  })) Object.defineProperty(storage, k, { value: f, enumerable: false });
  Object.defineProperty(storage, "length", { get: () => Object.keys(items).length });
  const store_ = new Proxy(storage, { ownKeys: () => Object.keys(items), getOwnPropertyDescriptor: (t, k) => (k in items ? { value: items[k], enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(t, k)), get: (t, k) => (k in t ? t[k] : items[k]) });
  const nav = [];
  globalThis.document = { getElementById: get, createElement: (t) => new El(t), createElementNS: (_n, t) => new El(t), body: new El("body"), documentElement: new El("html") };
  globalThis.localStorage = store_;
  globalThis.sessionStorage = store_;
  globalThis.location = { hash, href: "/first-day", pathname: "/first-day", replace: (u) => nav.push(u) };
  Object.defineProperty(globalThis.location, "href", { get: () => "/first-day", set: (u) => nav.push(u) });
  globalThis.history = { replaceState: (_a, _b, u) => { if (typeof u === "string" && u.startsWith("#")) globalThis.location.hash = u; } };
  globalThis.scrollTo = () => {};
  globalThis.CSS = { escape: (s) => s };
  globalThis.window = globalThis;
  globalThis.addEventListener = () => {};
  globalThis.dispatchEvent = () => {};
  globalThis.fetch = async (u) => {
    const url = String(u);
    if (url.startsWith("/api/week")) return { ok: true, status: 200, json: async () => week || { rinks: [], sources: [], sessions: [] } };
    if (url.startsWith("/data/skills/")) return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(new URL(url.slice(1), PUB), "utf8")) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { get, items, nav, storage: store_ };
}
export const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
