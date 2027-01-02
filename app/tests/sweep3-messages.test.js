/* Sweep 3 (SWEEP.md, 2026-12-23): messages, club and friends. The real page modules run on a small made-up page read from
   the real HTML, with a made-up account that can be slow, fail, or sign out. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const PUBLIC = new URL("../public/", import.meta.url);
/* "/vendor/…" is from the site's own root. */
registerHooks({ resolve: (what, ctx, next) => next(what.startsWith("/vendor/") ? new URL(what.slice(1), PUBLIC).href : what, ctx) });
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/* Up to 9 seconds by the clock: the page looks for news every 4, and that look may only just have gone by. */
async function until(cond, what) {
  for (const from = performance.now(); performance.now() - from < 9000; await tick(5)) if (await cond()) return;
  throw new Error(`timed out waiting for ${what}`);
}

/* ---------- the made-up page ---------- */

class Ev {
  constructor(type, o = {}) { Object.assign(this, { type, bubbles: true, defaultPrevented: false }, o); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
  stopImmediatePropagation() { this.stopped = this.atOnce = true; }
}
class Target {
  constructor() { this.on = {}; }
  addEventListener(t, f, o) { (this.on[t] ||= []).push({ f, once: o?.once }); }
  removeEventListener(t, f) { this.on[t] = (this.on[t] || []).filter((x) => x.f !== f); }
  dispatchEvent(e) {
    e.target ||= this;
    for (let n = this; n; n = e.bubbles && !e.stopped ? n.parentNode : null) {
      e.currentTarget = n;
      for (const x of [...(n.on[e.type] || [])]) {
        if (e.atOnce) break;
        if (x.once) n.removeEventListener(e.type, x.f);
        x.f.call(n, e);
      }
      n[`on${e.type}`]?.(e);
    }
    return !e.defaultPrevented;
  }
}
const camel = (s) => s.replace(/-(.)/g, (_, c) => c.toUpperCase());
class El extends Target {
  getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; }
  constructor(tag) {
    super();
    Object.assign(this, { tagName: tag.toUpperCase(), kids: [], parentNode: null, attrs: {}, dataset: {}, hidden: false, disabled: false, checked: false, _v: "", text: null, scrollHeight: 0, scrollTop: 0, clientHeight: 0, selectionStart: 0, selectionEnd: 0 });
    this.style = { setProperty() {} };
    const el = this, list = () => el.className.split(/\s+/).filter(Boolean);
    this.className = "";
    this.classList = {
      contains: (c) => list().includes(c), add: (...c) => (el.className = [...new Set([...list(), ...c])].join(" ")), remove: (...c) => (el.className = list().filter((x) => !c.includes(x)).join(" ")),
      toggle(c, on = !this.contains(c)) { on ? this.add(c) : this.remove(c); },
    };
  }
  get value() { return this.tagName === "SELECT" ? this._v || this.kids[0]?.value || "" : this._v; }
  set value(v) { this._v = String(v ?? ""); }
  get children() { return this.kids.filter((k) => k.tagName !== "#TEXT"); }
  get childNodes() { return this.kids; }
  get lastChild() { return this.kids.at(-1) || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === globalThis.document?.body; }
  get textContent() { return this.text ?? this.kids.map((k) => k.textContent).join(""); }
  set textContent(t) { this.replaceChildren(...(t == null || t === "" ? [] : [String(t)])); }
  node(n) { if (n instanceof El) return n; const t = new El("#text"); t.text = String(n); return t; }
  put(at, ns) { for (const x of ns) { const n = this.node(x); n.remove(); n.parentNode = this; this.kids.splice(at++, 0, n); } }
  append(...ns) { this.put(this.kids.length, ns); }
  appendChild(n) { this.append(n); return n; }
  prepend(...ns) { this.put(0, ns); }
  insertBefore(n, b) { n.remove(); this.put(b ? this.kids.indexOf(b) : this.kids.length, [n]); return n; }
  before(...ns) { this.parentNode.put(this.parentNode.kids.indexOf(this), ns); }
  after(...ns) { this.parentNode.put(this.parentNode.kids.indexOf(this) + 1, ns); }
  replaceWith(...ns) { const p = this.parentNode, i = p.kids.indexOf(this); this.remove(); p.put(i, ns); }
  replaceChildren(...ns) { for (const k of this.kids) k.parentNode = null; this.kids = []; this.append(...ns); }
  remove() { if (this.parentNode) this.parentNode.kids = this.parentNode.kids.filter((k) => k !== this); this.parentNode = null; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id" || k === "href") this[k] = String(v); if (k === "class") this.className = v; if (k.startsWith("data-")) this.dataset[camel(k.slice(5))] = v; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : k === "class" ? this.className : this[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  is(sel) {
    return (sel.match(/[#.]?[\w-]+|\[[^\]]+\]|:[\w-]+/g) || []).every((p) => {
      if (p[0] === "#") return this.id === p.slice(1);
      if (p[0] === ".") return this.classList.contains(p.slice(1));
      if (p === ":checked") return this.checked;
      if (p[0] !== "[") return this.tagName === p.toUpperCase();
      const [, k, v] = /^\[([\w-]+)(?:="?([^"]*)"?)?\]$/.exec(p), has = k.startsWith("data-") ? this.dataset[camel(k.slice(5))] : k === "open" ? (this.open ? "" : null) : this.attrs[k] ?? this[k] ?? null;
      return has != null && (v === undefined || String(has) === v);
    });
  }
  matches(sel) {
    return sel.split(",").some((s) => {
      const parts = s.trim().replace(/\s*>\s*/g, " ").split(/\s+/);
      if (!this.is(parts.pop())) return false;
      for (let n = this.parentNode; parts.length; n = n.parentNode) {
        if (!n) return false;
        if (n.is(parts.at(-1))) parts.pop();
      }
      return true;
    });
  }
  querySelectorAll(sel) { return this.children.flatMap((k) => [...(k.matches(sel) ? [k] : []), ...k.querySelectorAll(sel)]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let n = this; n; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  focus() { document.activeElement = this; }
  click() { if (!this.disabled) this.dispatchEvent(new Ev("click")); }
  requestSubmit() { this.dispatchEvent(new Ev("submit")); }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  showModal() { this.open = true; }
  close() { if (this.open) { this.open = false; this.dispatchEvent(new Ev("close", { bubbles: false })); } }
  cloneNode() {
    const n = new El(this.tagName.toLowerCase());
    for (const k of ["text", "hidden", "disabled", "checked", "_v", "className", "id", "href", "type"]) if (this[k] !== undefined) n[k] = this[k];
    n.attrs = { ...this.attrs };
    n.dataset = { ...this.dataset };
    n.append(...this.kids.map((k) => k.cloneNode()));
    return n;
  }
  getContext() { return new Proxy({}, { get: () => () => ({}), set: () => true }); }
}
const VOID = new Set(["INPUT", "BR", "META", "LINK", "IMG"]);
function pageOf(html) {
  const body = new El("body");
  let at = body;
  for (const [, shut, tag, attrs, text] of html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    if (text) { if (text.trim()) at.append(text); continue; }
    if (shut) { at = at.parentNode; continue; }
    const n = new El(tag);
    for (const [, k, v] of attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      n.setAttribute(k, v ?? "");
      if (k === "hidden" || k === "disabled" || k === "checked") n[k] = true;
      if (["value", "type", "name"].includes(k)) n[k] = v;
      if (k === "maxlength") n.maxLength = +v;
    }
    at.append(n);
    if (!VOID.has(n.tagName)) at = n;
  }
  return body;
}

/* ---------- the made-up account ---------- */

const KEY = "sb-fake-auth-token";
const session = (user) => JSON.stringify({ user: { id: user }, access_token: `h.${btoa('{"aal":"aal2"}')}.s` });
let A, live = 0, busy = 0, holds = [], reloads = 0; // the account's side of things: { rpc, api, log, hold, fail }
async function answer(name, run) {
  const e = { name, ...run.args };
  A.log.push(e);
  busy++;
  try {
    return await answered(e, run, A);
  } finally {
    busy--;
  }
}
async function answered({ name }, run, mine) {
  const holding = mine.hold[name], failing = mine.fail[name];
  if (typeof failing === "number" && failing > 0) mine.fail[name]--;
  if (holding) await holding;
  if (failing) throw new Error("no signal");
  return structuredClone(await run.f(run.args));
}
const names = () => A.log.map((x) => x.name);
function held(name) {
  let free;
  A.hold[name] = new Promise((r) => (free = r));
  holds.push(free);
  return () => ((A.hold[name] = null), free());
}

let timers = [];
const real = { setInterval, clearInterval };
/* The last page finishes what it was doing before the next one takes its place. */
async function quiet() {
  for (const t of timers) real.clearInterval(t);
  for (const free of holds) free();
  timers = [];
  holds = [];
  for (let calm = 0; calm < 5; ) {
    await tick(2);
    calm = busy ? 0 : calm + 1;
  }
}
/* Each page is a fresh copy of its module on a fresh page. */
async function openPage(file, module, { hash = "", wide = false, account }) {
  await quiet();
  reloads = 0;
  A = { log: [], hold: {}, fail: {}, ...account };
  const win = new Target(), doc = new Target();
  doc.body = pageOf(readFileSync(new URL(file, PUBLIC), "utf8"));
  const find = (sel) => doc.body.querySelectorAll(sel);
  Object.assign(doc, {
    visibilityState: "visible", readyState: "complete", activeElement: doc.body, documentElement: { scrollHeight: 0 }, createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createTextNode: (t) => doc.body.node(t),
    getElementById: (id) => find(`#${id}`)[0] || null, querySelector: (s) => find(s)[0] || null, querySelectorAll: find,
  });
  const url = new URL(`http://127.0.0.1/${file.replace(".html", "")}${hash}`);
  const go = (to, quiet = false) => {
    const was = url.hash, next = new URL(to, url);
    url.pathname = next.pathname;
    url.hash = next.hash;
    if (!quiet && url.hash !== was) setTimeout(() => win.dispatchEvent(new Ev("hashchange")));
  };
  const store = (m = {}) => Object.defineProperties(m, { getItem: { value: (k) => m[k] ?? null }, setItem: { value: (k, v) => void (m[k] = String(v)) }, removeItem: { value: (k) => void delete m[k] } });
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  put("document", doc);
  put("window", globalThis);
  put("location", { get hash() { return url.hash; }, set hash(h) { go(h || "#"); }, get pathname() { return url.pathname; }, search: "", origin: "http://127.0.0.1", get href() { return url.href; }, replace: (to) => go(to), assign: (to) => go(to), reload() { reloads++; } });
  put("history", { state: null, replaceState: (s, _, to) => to && go(to, true), pushState: (s, _, to) => to && go(to, true), back() {} });
  put("localStorage", store({ [KEY]: session("me") }));
  put("sessionStorage", store());
  for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) put(k, win[k].bind(win));
  put("matchMedia", (q) => ({ matches: wide && !/reduced/.test(q), addEventListener() {} }));
  put("scrollTo", () => {});
  put("innerHeight", 800);
  put("scrollY", 0);
  put("CSS", { escape: (s) => s });
  put("Option", function (t, v) { const o = new El("option"); o.textContent = t; o.value = v ?? t; return o; });
  put("setInterval", (f, ms) => { const t = real.setInterval(f, ms === 1000 ? 20 : ms); t.unref?.(); timers.push(t); return t; });
  put("supabase", { createClient: () => ({
    auth: { mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: localStorage.getItem(KEY) ? "aal2" : null } }) }, getSession: async () => ({ data: { session: JSON.parse(localStorage.getItem(KEY)) } }), getUser: async () => ({ data: { user: A.profile ? { id: "me" } : null } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { closed_at: null, ...(A.profile || {}) } }) }) }) }),
    rpc: (name, args) => answer(name, { args, f: A.rpc[name] || (() => null) }).then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
  }) });
  put("fetch", async (path, o) => {
    if (path === "/api/config") return { ok: true, json: async () => ({ accounts: true, supabaseUrl: "http://127.0.0.1", publishableKey: "x" }) };
    if (path !== "/api/messages") return { ok: true, json: async () => ({}) };
    const { do: what, ...args } = JSON.parse(o.body);
    const r = await answer(what, { args: { ...args, who: JSON.parse(atob(o.headers.authorization.split(".")[1])).aal }, f: A.api[what] });
    return { ok: true, json: async () => r };
  });
  const mod = await import(`${new URL(module, PUBLIC).href}?sweep3=${++live}`);
  return {
    mod,
    $: doc.getElementById, one: doc.querySelector, all: find, go,
    button: (text, from = doc) => from.querySelectorAll("button").find((b) => b.textContent.includes(text) || (b.attrs["aria-label"] || "").includes(text)),
    signIn: (user) => { user ? localStorage.setItem(KEY, session(user)) : localStorage.removeItem(KEY); win.dispatchEvent(new Ev("storage", { key: KEY })); },
    type: (n, t) => { n.value = t; n.selectionStart = n.selectionEnd = t.length; n.dispatchEvent(new Ev("input")); },
  };
}
test.after(quiet);

/* A club with two channels, and one thread in the first. */
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function chatAccount({ many = 3 } = {}) {
  const now = Date.now(), msgs = [], S = { msgs, stamp: 1, can: true, hidden: new Set(), friends: [{ username: "new_friend", chat: null, can_write: true, new: 0 }], extra: [] };
  let seq = 0;
  S.say = (words, o = {}) => (msgs.push({ id: o.id || id(1000 + ++seq), seq: ++seq * 10, chat: 11, parent: null, at: new Date(now + seq).toISOString(), from: "rowan", mine: false, words, reactions: [], ...o }), S.stamp++, msgs.at(-1));
  S.root = S.say("the thread's start", { id: id(1) });
  for (let i = 1; i < many; i++) S.say(`message ${i}`);
  S.say("first reply", { parent: id(1) });
  const see = ({ chat, ...m }) => ({ ...m, replies: null });
  S.account = {
    rpc: {
      my_chats: () => ({ on: true, me: "me_skater", closed: [], closed_channels: [], friends: S.friends, clubs: [{ id: 1, name: "Alpha Club", channels: [{ id: 11, name: "general", can_write: S.can, new: 0 }, { id: 12, name: "carpools", can_write: true, new: 0 }, ...S.extra] }] }),
      chat_stamp: () => S.stamp,
      mark_chat_read: () => ({ ok: true }),
      block_user: ({ p_username }) => (S.hidden.add(p_username), { ok: true }),
      chat_with: () => ({ ok: true, chat: 31 }),
    },
    api: {
      read: ({ chat, thread = null, before }) => {
        const root = thread && msgs.find((m) => m.id === thread);
        if (root && S.hidden.has(root.from)) return { ok: false };
        const all = msgs.filter((m) => m.chat === chat && m.parent === thread && !m.gone && !S.hidden.has(m.from) && !(m.seq >= before));
        return { ok: true, stamp: S.stamp, more: all.length > 50, last: all.at(-1)?.seq || 0, threads: [], people: {}, root: root ? see(root) : null, messages: all.slice(-50).map(see), chat: { id: chat, name: chat === 12 ? "carpools" : "general", club: "Alpha Club", club_id: 1, sign: { name: "AC", logo: null }, can_write: S.can, small: !S.can, ...S.says, with: null } };
      },
      send: ({ chat, thread = null, id: n, words }) => (msgs.some((m) => m.id === n) || S.say(words, { id: n, chat, parent: thread, mine: true, from: "me_skater" }), { ok: true }),
    },
  };
  S.sent = () => msgs.filter((m) => m.mine).map((m) => m.words);
  return S;
}
const openChat = async (S, o = {}) => {
  const p = await openPage("messages.html", "js/messages.js", { hash: "#c=11", account: S.account, ...o });
  await until(() => p.$("ms-log").children.length > 1, "the chat");
  return p;
};
const paneOf = (p) => ({ words: () => p.one(".ms-side-form textarea"), send: () => p.one(".ms-side-form .ms-send"), form: () => p.one(".ms-side-form"), text: () => p.one(".ms-side-log").textContent });
const openThread = async (p, S) => {
  location.hash = `#c=11&t=${S.root.id}`;
  await until(() => paneOf(p).text().includes("first reply"), "the pane");
  return paneOf(p);
};

/* ---------- messages ---------- */

test("A8: signed out in another tab, nothing of the chats stays; losing the signal clears nothing", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S);
  p.type(p.$("ms-words"), "half written");
  p.type(pane.words(), "half a reply");
  A.fail = { chat_stamp: true, my_chats: true, read: true };
  await tick(4300);
  assert.match(p.$("ms-log").textContent, /message 1/, "no signal: it stays");
  assert.equal(p.$("ms-words").value, "half written");
  A.fail = {};
  const free = held("my_chats");
  p.signIn(null);
  const all = document.body.textContent + p.$("ms-words").value + pane.words().value;
  assert.doesNotMatch(all, /message 1|first reply|half|rowan|carpools|Alpha/);
  assert.equal(p.$("chat").hidden && p.$("list").hidden, true);
  free();
  await until(() => !p.$("need").hidden, "the account card");
  assert.doesNotMatch(document.body.textContent, /carpools/, "a late answer doesn't bring it back");
});

test("the list of chats is asked for once when it opens, not again a second later (the sweep, 2027-01-01)", async () => {
  const S = chatAccount(), chats = S.account.rpc.my_chats;
  let asked = 0;
  S.account.rpc.my_chats = () => (asked++, chats());
  const p = await openPage("messages.html", "js/messages.js", { account: S.account });
  await until(() => p.$("list").textContent.includes("carpools"), "the list");
  await tick(2500);
  assert.equal(asked, 1);
});

test("A8: signed out after a chat wouldn't open, it asks to sign in, not to check the signal", async () => {
  const S = chatAccount(), p = await openChat(S);
  A.fail.chat_with = true;
  location.hash = "#u=new_friend";
  await until(() => !p.$("need").hidden, "the card");
  assert.match(p.$("need").textContent, /Can't reach your account/);
  p.signIn(null);
  await until(() => !p.$("need").hidden, "the account card");
  assert.match(p.$("need").textContent, /Messages need an account/);
});

test("A8: someone else signed in starts from their own list, never the last person's words", async () => {
  const S = chatAccount(), p = await openChat(S);
  p.type(p.$("ms-words"), "for rowan only");
  const mine = A.rpc.my_chats;
  A.rpc.my_chats = () => ({ ...mine(), me: "other", clubs: [{ id: 2, name: "Beta Club", channels: [{ id: 11, name: "general", can_write: true, new: 0 }] }] });
  p.signIn("other");
  assert.doesNotMatch(p.$("ms-log").textContent, /message/);
  await until(() => p.$("list").textContent.includes("general") && !p.$("list").hidden, "their list");
  assert.doesNotMatch(p.$("list").textContent, /carpools/);
  location.hash = "#c=11";
  await until(() => !p.$("chat").hidden, "the chat");
  assert.equal(p.$("ms-words").value, "");
  assert.deepEqual(S.sent(), []);
});

/* The newest line of each chat (0069), beside its name. */
const withLines = (S, words) => {
  S.account.api.lines = () => ({ ok: true, lines: [{ chat: 11, id: id(1), at: new Date().toISOString(), mine: false, official: false, from: "rowan", photo: false, forwarded: false, words: words() }] });
  return S;
};
test("the list shows each chat's newest line, and nothing of it stays once you're signed out", async () => {
  const S = withLines(chatAccount(), () => "8:15 tonight!"), p = await openPage("messages.html", "js/messages.js", { account: S.account });
  await until(() => p.$("list").textContent.includes("rowan: 8:15 tonight!"), "the line");
  assert.ok(!names().includes("read") && !names().includes("mark_chat_read"), "the list opens no chat and marks nothing");
  const free = held("lines");
  location.hash = "#n=1";
  location.hash = "";
  await until(() => names().filter((n) => n === "lines").length > 1, "a second look");
  p.signIn(null);
  assert.doesNotMatch(document.body.textContent, /8:15|rowan/);
  free();
  await tick(80);
  assert.doesNotMatch(document.body.textContent, /8:15|rowan/, "a late answer doesn't bring it back");
});
test("the last person's lines never land in the next one's list, and without them the list still works", async () => {
  let who = "for me only";
  const S = withLines(chatAccount(), () => who), p = await openPage("messages.html", "js/messages.js", { account: S.account }), free = held("lines");
  await until(() => names().includes("lines"), "the ask");
  A.api.lines = () => ({ ok: false });
  p.signIn("other");
  free();
  await until(() => !p.$("list").hidden && p.$("list").textContent.includes("general"), "their list");
  await tick(80);
  assert.doesNotMatch(p.$("list").textContent, /for me only/);
});
test("in a wide window the open chat's own line follows what's written in it", async () => {
  const S = withLines(chatAccount(), () => "the thread's start"), p = await openChat(S, { wide: true });
  p.type(p.$("ms-words"), "on my way");
  p.$("ms-write").requestSubmit();
  await until(() => p.$("list").textContent.includes("You: on my way"), "my own line");
});

test("B7: a reply on its way when the pane is closed and opened again is sent once", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S), free = held("send");
  p.type(pane.words(), "see you at 6");
  pane.form().requestSubmit();
  await until(() => names().includes("send"), "the send");
  location.hash = "#c=11";
  await until(() => p.one(".ms-side").hidden, "the pane closed");
  await openThread(p, S);
  assert.equal(pane.send().disabled, true, "still on its way");
  free();
  await until(() => !pane.send().disabled, "Send again");
  assert.equal(pane.words().value, "");
  pane.form().requestSubmit();
  await tick(50);
  assert.deepEqual(S.sent(), ["see you at 6"]);
});

test("B7: opened wide while it's on its way, the full box is emptied too", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S), free = held("send");
  p.type(pane.words(), "wide words");
  pane.form().requestSubmit();
  p.button("Open this thread wide").click();
  await until(() => p.$("ms-over").textContent === "# general", "the thread's own page");
  assert.equal(p.$("ms-words").value, "wide words");
  free();
  await until(() => !p.$("ms-send").disabled, "Send again");
  assert.equal(p.$("ms-words").value, "");
  assert.deepEqual(S.sent(), ["wide words"]);
});

test("B7: a reply that failed stays in its box, and trying again uses the same number", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S);
  A.fail.send = 1;
  p.type(pane.words(), "again");
  pane.form().requestSubmit();
  await until(() => names().includes("send") && !pane.send().disabled, "the answer");
  assert.equal(pane.words().value, "again");
  pane.form().requestSubmit();
  await until(() => S.sent().length, "the second try");
  const [a, b] = A.log.filter((x) => x.name === "send");
  assert.equal(a.id, b.id);
});

test("B8: a reply the pane couldn't read comes with the next look", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S), read = A.api.read;
  let failed = 0;
  A.api.read = (a) => (a.thread && !failed++ ? { ok: false, why: "server" } : read(a));
  S.say("missed reply", { parent: S.root.id });
  await until(() => failed === 1, "the failed read");
  await until(() => pane.text().includes("missed reply"), "the next look");
});

test("B9: a look that never answers doesn't stop the next one", { timeout: 30000 }, async () => {
  const S = chatAccount(), p = await openChat(S);
  held("chat_stamp");
  await until(() => names().includes("chat_stamp") || tick(20), "the look").catch(() => {});
  while (!names().includes("chat_stamp")) await tick(50);
  A.hold.chat_stamp = null;
  S.say("after the stall");
  for (let i = 0; i < 300 && !p.$("ms-log").textContent.includes("after the stall"); i++) await tick(50);
  assert.match(p.$("ms-log").textContent, /after the stall/);
});

test("C8: a long chat keeps every row, reads side by side, and still loses what was deleted or blocked", async () => {
  const S = chatAccount({ many: 0 });
  for (let i = 1; i <= 330; i++) S.say(`bulk ${i}.`, { from: i % 7 ? "rowan" : "toe_pixel" });
  const p = await openChat(S), rows = () => p.all("#ms-log .ms-m").length;
  while (!p.$("ms-older-row").hidden) {
    const n = rows();
    p.$("ms-older").click();
    await until(() => rows() > n, "earlier messages");
  }
  assert.equal(rows(), 331);
  S.msgs.find((m) => m.words === "bulk 100.").gone = true;
  S.hidden.add("toe_pixel");
  A.log.length = 0;
  let now = 0, most = 0;
  const read = A.api.read;
  A.api.read = async (a) => ((most = Math.max(most, ++now)), await tick(10), now--, read(a));
  for (let i = 1; i <= 15; i++) S.say(`new ${i}.`);
  await until(() => p.$("ms-log").textContent.includes("new 15."), "the new ones").catch(() => {});
  for (let i = 0; i < 400 && !p.$("ms-log").textContent.includes("new 15."); i++) await tick(10);
  const text = p.$("ms-log").textContent;
  assert.doesNotMatch(text, /bulk 100\.|bulk 7\.|bulk 329\./, "deleted, and blocked");
  assert.equal(rows(), 331 + 15 - 1 - 47, "every other row, once");
  assert.ok(text.includes("the thread's start") && text.includes("bulk 1."));
  assert.ok(most > 2 && most <= 6, `reads side by side, at most six: ${most}`);
});

test("C8: reading again never grows the page or loses its place", async () => {
  const S = chatAccount({ many: 0 });
  for (let i = 1; i <= 400; i++) S.say(`bulk ${i}.`);
  await openChat(S);
  const { readBack } = await import(new URL("js/messages/api.js", PUBLIC).href), top = S.msgs.filter((m) => !m.parent);
  for (const n of [50, 51, 60, 90, 91, 130, 173, 271, 401]) {
    const shown = top.slice(-n), r = await readBack({ chat: 11, thread: null }, shown);
    assert.deepEqual(r.messages.map((m) => m.seq), shown.map((m) => m.seq), `${n}`);
    assert.equal(r.more, n < 401, `${n}`);
  }
  A.fail.read = true;
  assert.equal((await readBack({ chat: 11, thread: null }, top)).ok, false);
});

test("D3: blocking the writer of the thread you're in goes back to the chat and says so", async () => {
  const S = chatAccount();
  S.say("someone else", { from: "toe_pixel" });
  const p = await openPage("messages.html", "js/messages.js", { hash: `#c=11&t=${S.root.id}`, account: S.account });
  await until(() => p.$("ms-log").textContent.includes("first reply"), "the thread");
  p.one("#ms-log .ms-opt").click();
  p.one("dialog .ms-dots").click();
  p.button("Block rowan", p.one("dialog")).click();
  p.all("dialog button").find((b) => b.textContent === "Block").click();
  await until(() => p.$("ms-msg").textContent, "the words");
  assert.match(p.$("ms-msg").textContent, /^rowan is blocked\./);
  assert.equal(location.hash, "#c=11");
  assert.match(p.$("ms-log").textContent, /someone else/);
  assert.equal(p.$("ms-said").textContent, "");
});

test("D17: picking a new friend puts the last chat away at once", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), free = held("chat_with");
  location.hash = "#u=new_friend";
  await until(() => names().includes("chat_with"), "the ask");
  assert.equal(p.$("chat").hidden, true);
  p.type(p.$("ms-words"), "hi");
  p.$("ms-write").requestSubmit();
  await tick(100);
  assert.ok(!names().includes("send"));
  assert.equal(names().filter((n) => n === "chat_with").length, 1, "asked once");
  free();
  await until(() => location.hash === "#c=31" && !p.$("chat").hidden, "the friend's chat");
});

test("D17: a channel that opens with its fourth member opens on the page too", { timeout: 60000 }, async () => {
  const S = chatAccount();
  S.can = false;
  const p = await openChat(S, { wide: true }), later = Date.now;
  assert.equal(p.$("ms-write").hidden, true);
  S.can = true; // its number doesn't change
  Date.now = () => later() + 40000;
  try {
    await until(() => !p.$("ms-write").hidden, "the box");
  } finally {
    Date.now = later;
  }
});

test("D20: a locked channel shut because the club lost its Checked mark says so", async () => {
  const S = chatAccount(), shut = async (says, can = false) => {
    S.can = can;
    S.says = says;
    const n = (await openChat(S)).$("ms-shut");
    return n.hidden ? "" : n.textContent;
  };
  assert.equal(await shut({ locked: true, small: false, unchecked: true }), "Nobody can write here until Skate Lodge has checked the club again.");
  assert.match(await shut({ locked: true, small: true, unchecked: false }), /once four people are in it/);
  assert.match(await shut({ locked: true, small: true }), /once four people are in it/, "before 0059 the answer hasn't the word");
  assert.equal(await shut({ locked: true, small: false, unchecked: false }, true), "");
});

test("the pane reads its thread once when it opens, and once after a reply", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true });
  const threads = () => A.log.filter((x) => x.name === "read" && x.thread).length;
  const pane = await openThread(p, S);
  await tick(100);
  assert.equal(threads(), 1);
  p.type(pane.words(), "one");
  pane.form().requestSubmit();
  await until(() => pane.text().includes("one"), "the reply");
  await tick(100);
  assert.equal(threads(), 2);
});

test("C13: forwarding goes to a few chats at a time, once each", async () => {
  const S = chatAccount();
  S.extra = Array.from({ length: 8 }, (_, i) => ({ id: 40 + i, name: `room-${i}`, can_write: true, new: 0 }));
  const p = await openChat(S);
  location.hash = `#c=11&f=${S.root.id}`;
  await until(() => p.all("#forward input").length > 9, "the places");
  const boxes = p.all("#forward input").filter((i) => i.type === "checkbox");
  for (const b of boxes) (b.checked = true), b.dispatchEvent(new Ev("change"));
  let now = 0, most = 0;
  const send = A.api.send;
  A.api.send = async (a) => ((most = Math.max(most, ++now)), await tick(20), now--, send(a));
  p.$("forward").requestSubmit();
  boxes[0].dispatchEvent(new Ev("change"));
  p.$("forward").requestSubmit();
  await until(() => location.hash === "#c=11", "back in the chat");
  const sent = A.log.filter((x) => x.name === "send");
  assert.equal(most, 4);
  assert.equal(sent.length, boxes.length);
  assert.equal(new Set(sent.map((x) => x.chat)).size, boxes.length);
  assert.ok(!sent.some((x) => x.chat === 11));
});

test("a late answer after signing out puts no name back: a report, a block, and the box's own words", async () => {
  const S = chatAccount(), mine = S.account.rpc.my_chats;
  S.account.rpc.my_chats = () => ({ ...mine(), closed: ["toe_pixel"] });
  S.account.rpc.report_closed_chat = () => ({ ok: true });
  let p = await openPage("messages.html", "js/messages.js", { account: S.account }), free = held("report_closed_chat");
  await until(() => p.button("Report toe_pixel"), "the closed chat");
  p.button("Report toe_pixel").click();
  p.one("dialog form").requestSubmit();
  await until(() => names().includes("report_closed_chat"), "the report");
  p.signIn(null);
  free();
  await tick(60);
  assert.doesNotMatch(document.body.textContent, /toe_pixel/);

  p = await openPage("messages.html", "js/messages.js", { hash: `#c=11&t=${S.root.id}`, account: S.account });
  await until(() => p.$("ms-log").textContent.includes("first reply"), "the thread");
  p.type(p.$("ms-words"), "x");
  free = held("block_user");
  p.one("#ms-log .ms-opt").click();
  p.one("dialog .ms-dots").click();
  p.button("Block rowan", p.one("dialog")).click();
  p.all("dialog button").find((b) => b.textContent === "Block").click();
  await until(() => names().includes("block_user"), "the block");
  p.signIn(null);
  free();
  await tick(60);
  assert.doesNotMatch(document.body.textContent, /rowan/);
  assert.equal(location.hash, "");
  assert.doesNotMatch(`${p.$("ms-words").placeholder}|${p.$("ms-words").getAttribute("aria-label")}`, /general|thread|carpools/i);
});

/* ---------- the club page ---------- */

const NAMES = { 1: "Alpha Club", 2: "Beta Club" };
const clubAccount = () => ({
  api: {},
  rpc: {
    my_clubs: () => ({ clubs: [1, 2].map((n) => ({ id: n, name: NAMES[n], role: "admin" })) }),
    club_roster: ({ p_club }) => ({ ok: true, role: "admin", name: NAMES[p_club], checked: true, grown: true, members: [{ username: "me_skater", me: true, role: "admin" }, { username: "rowan", role: "skater" }, { username: `only_in_${p_club}`, role: "skater" }], link: null, asks: [], history: [] }),
    remove_member: () => ({ ok: true }), hand_over_club: () => ({ ok: true }), make_club_invite: () => ({ ok: false, why: "no" }),
    see_club_link: () => ({ ok: false, why: "code" }), use_club_invite: () => ({ ok: true, club: "Beta Club", id: 2, role: "skater" }),
  },
});
const openClub = async (o = {}) => {
  const p = await openPage("club.html", "js/club.js", { account: clubAccount(), ...o });
  if (!o.hash) await until(() => p.$("roster-list").children.length, "the members");
  p.do = (what) => {
    p.button("More for rowan").click();
    p.button(what, p.one("dialog")).click();
    const asked = p.one("dialog").textContent;
    return asked;
  };
  return p;
};

test("A2: Remove, president and invites go to the club whose names are on the screen", async () => {
  const p = await openClub(), free = held("club_roster");
  p.button("Beta Club").click();
  await until(() => A.log.filter((x) => x.name === "club_roster").length > 1, "the ask");
  assert.match(p.do("Remove from the club"), /Remove rowan from Alpha Club\?/);
  p.all("dialog button").find((b) => b.textContent === "Remove").click();
  await until(() => names().includes("remove_member"), "the removal");
  p.one("dialog").close();
  assert.match(p.do("Make them the president"), /president of Alpha Club\?/);
  p.button("Make them president", p.one("dialog")).click();
  await until(() => names().includes("hand_over_club"), "the hand-over");
  p.button("As a skater").click();
  await until(() => names().includes("make_club_invite"), "the invite");
  for (const n of ["remove_member", "hand_over_club", "make_club_invite"]) assert.equal(A.log.find((x) => x.name === n).p_club, 1, n);
  free();
});

test("A2: a club that won't load gives its tab back, and says so", async () => {
  const p = await openClub(), pressed = () => p.$("club-tabs").children.filter((b) => b.attrs["aria-pressed"] === "true").map((b) => b.textContent);
  A.fail.club_roster = 1;
  p.button("Beta Club").click();
  await until(() => p.$("roster-msg").textContent, "the words");
  assert.match(p.$("roster-msg").textContent, /^Beta Club couldn't be opened/);
  assert.deepEqual(pressed(), ["Alpha Club"]);
  p.button("Beta Club").click();
  await until(() => p.$("roster-list").textContent.includes("only_in_2"), "the other club");
  assert.deepEqual(pressed(), ["Beta Club"]);
  assert.equal(p.$("roster-msg").textContent, "");
});

/* Alpha's names on the screen, Beta's on their way. */
const between = async (rpc = {}, api = {}) => {
  const account = clubAccount(), roster = account.rpc.club_roster;
  account.rpc.club_roster = (a) => ({ ...roster(a), short: a.p_club === 1 ? "ALPHA" : "BETA", general: a.p_club, link: { code: a.p_club === 1 ? "ABCDEFGH22" : "ABCDEFGH33", until: "2027-01-01T00:00:00Z", used: 0, most: 60, ask: true }, asks: ["toe_pixel", "axel_fan"].map((username) => ({ username, at: "2026-12-22T00:00:00Z" })) });
  Object.assign(account.rpc, rpc);
  Object.assign(account.api, api);
  const p = await openClub({ account });
  p.beta = async () => {
    const free = held("club_roster");
    location.hash = "";
    await tick(5);
    p.button("Beta Club", p.$("club-tabs")).click();
    await until(() => A.log.at(-1).p_club === 2, "the ask");
    return async () => (free(), await until(() => p.$("club-over").textContent === "Beta Club" || p.$("club-h").textContent === "Beta Club", "Beta"));
  };
  return p;
};
const goTo = async (p, hash, shown) => ((location.hash = hash), await until(() => !p.$(shown).hidden, shown));

test("the signing form is never Alpha's words saved to Beta", async () => {
  const p = await between({}, { sign: () => ({ ok: true }) }), arrive = await p.beta();
  await goTo(p, "#sign", "sign");
  p.type(p.$("sign-short"), "ALPHA 2");
  await arrive();
  assert.equal(p.$("sign-short").value, "BETA", "drawn afresh for the club above it");
  p.$("sign").requestSubmit();
  await until(() => names().includes("sign"), "the save");
  assert.deepEqual(A.log.filter((x) => x.name === "sign").map((x) => [x.club, x.short]), [[2, "BETA"]]);
});

test("a save that ends after another club opened says whose it was, and opens nothing over it", async () => {
  const p = await between({}, { sign: () => ({ ok: true }) }), save = (await goTo(p, "#sign", "sign"), held("sign"));
  p.type(p.$("sign-short"), "ALPHA 2");
  p.$("sign").requestSubmit();
  await until(() => names().includes("sign"), "the save");
  await (await p.beta())();
  await goTo(p, "#sign", "sign");
  save();
  await until(() => p.$("sign-msg").textContent, "the words");
  await tick(30);
  assert.equal(A.log.find((x) => x.name === "sign").club, 1);
  assert.equal(p.$("sign-msg").textContent, "Alpha Club: Saved.");
  assert.equal(p.$("sign-short").value, "BETA");
  assert.equal(p.$("club-over").textContent, "Beta Club");
});

test("who asked to join: each opens the one screen for the club above it, and letting all in goes to Alpha", async () => {
  const p = await between({ decide_asks: ({ p_yes }) => ({ ok: true, n: p_yes.length }) }), row = (n) => p.all("#asks-list a").map((a) => a.href).find((h) => h.endsWith(`u=${n}`));
  await goTo(p, "#asks", "asks");
  assert.equal(row("toe_pixel"), "/team#c=1&v=letin&u=toe_pixel");
  const free = held("decide_asks");
  p.$("asks-yes").click();
  await until(() => names().includes("decide_asks"), "the answer");
  await (await p.beta())();
  await goTo(p, "#asks", "asks");
  assert.equal(row("toe_pixel"), "/team#c=2&v=letin&u=toe_pixel");
  free();
  await until(() => p.$("asks-msg").textContent, "the words");
  await tick(30);
  assert.equal(p.$("asks-msg").textContent, "Alpha Club: 2 people are in the club now.");
  assert.equal(p.$("club-over").textContent, "Beta Club");
  assert.deepEqual(A.log.filter((x) => x.name === "decide_asks").map((x) => x.p_club), [1]);
});

test("turning Alpha's link off doesn't open anything over Beta, and a half-made new link isn't carried over", async () => {
  const p = await between({ end_club_link: () => ({ ok: true }) });
  await goTo(p, "#invite", "invite");
  const free = held("end_club_link");
  p.button("Turn this link off").click();
  await until(() => names().includes("end_club_link"), "the ask");
  p.button("Make a different link").click();
  await (await p.beta())();
  await goTo(p, "#invite", "invite");
  assert.match(p.$("link").textContent, /Turn this link off/);
  const asked = A.log.length;
  free();
  await tick(60);
  assert.equal(A.log.find((x) => x.name === "end_club_link").p_club, 1);
  assert.ok(!A.log.slice(asked).some((x) => x.name === "club_roster"));
  assert.equal(p.$("club-over").textContent, "Beta Club");
});

test("Leave asks about, and leaves, the club on the screen", async () => {
  const p = await between({ leave_club: () => ({ ok: true }) }), arrive = await p.beta();
  p.$("leave").click();
  p.$("leave").click();
  assert.equal(p.all("dialog").length, 1, "a double tap asks once");
  const asked = p.one("dialog").textContent;
  p.button("Cancel", p.one("dialog")).click();
  await tick(5);
  assert.deepEqual([p.one("dialog"), names().includes("leave_club")], [null, false], "Cancel leaves everything as it was");
  p.$("leave").click();
  p.button("Leave", p.one("dialog")).click();
  await until(() => names().includes("leave_club"), "leaving");
  assert.match(asked, /^Leave Alpha Club\?/);
  assert.equal(A.log.find((x) => x.name === "leave_club").p_club, 1);
  await arrive();
});

/* ---------- someone else, in another tab ---------- */

for (const who of [null, "other"]) test(`Club and Friends show nothing of the last skater once ${who ? "someone else signs in" : "they sign out"} in another tab`, async () => {
  let p = await openClub();
  p.type(p.$("join-code"), "ABC");
  await goTo(p, "#sign", "sign");
  p.button("More for rowan").click();
  A.fail = { club_roster: true, my_clubs: true };
  window.dispatchEvent(new Ev("storage", { key: KEY }));
  document.dispatchEvent(new Ev("visibilitychange"));
  assert.equal(p.one("main").hidden || reloads > 0, false, "the same skater, with no signal: it stays");
  p.signIn(who);
  assert.deepEqual([p.$("club-over").textContent, p.$("club-logo").textContent, p.$("club-faces").textContent], ["", "", ""]);
  assert.deepEqual([p.one("main").hidden, p.$("club-h").textContent, document.title, p.$("join-code").value, p.one("dialog"), reloads], [true, "Club", "Skate Lodge: club", "", null, 1]);

  const code = "skatelodge.friendcode.v1";
  p = await openPage("friends.html", "js/friends.js", { account: { api: {}, rpc: { my_friends: () => ({ friends: [{ username: "rowan", since: "2026-12-01T00:00:00Z" }], asked_me: [], i_asked: [], adult: true, who_may_ask: "anyone" }) } } });
  await until(() => p.$("friends-list").textContent.includes("rowan"), "the list");
  sessionStorage.setItem(code, "ABCDEFGH23");
  p.$("fr-h").textContent = "rowan"; // as with a friend's card open
  p.signIn(who);
  assert.deepEqual([p.one("main").hidden, p.$("fr-h").textContent, sessionStorage.getItem(code), reloads], [true, "Friends", null, 1]);
});

test("B10: a lost answer while joining keeps the invite and offers to try again", async () => {
  const code = "ABCDEFGH23", p = await openClub();
  A.fail.use_club_invite = 1;
  p.$("join-code").value = code;
  p.$("join").requestSubmit();
  await until(() => !p.$("meet").hidden, "the waiting invite");
  assert.equal(p.$("joined").hidden, true);
  assert.equal(p.$("meet-h").textContent, "Your invite is waiting");
  assert.equal(sessionStorage.getItem("skatelodge.clubcode.v1"), code);
  p.$("meet-yes").click();
  await until(() => !p.$("joined").hidden, "the answer");
  assert.equal(p.$("joined-title").textContent, "You're in Beta Club");
  assert.equal(sessionStorage.getItem("skatelodge.clubcode.v1"), null);
});
test("B10: an invite that worked as the signal went isn't called dead", async () => {
  const p = await openClub();
  A.fail.use_club_invite = 1;
  A.rpc.use_club_invite = () => ({ ok: false, why: "code" });
  p.$("join-code").value = "ABCDEFGH23";
  p.$("join").requestSubmit();
  await until(() => !p.$("meet").hidden, "the waiting invite");
  p.$("meet-yes").click();
  await until(() => !p.$("joined").hidden, "the answer");
  assert.match(p.$("joined-note").textContent, /It may have worked/);
});

/* ---------- friends: who may ask, on Profile since the new look ---------- */

const openWho = async (account) => {
  const p = await openPage("account.html", "js/friends/choices.js", { account });
  await p.mod.drawChoices(() => true);
  return p;
};

test("B11: a choice of who may ask that wasn't saved goes back, and says so", async () => {
  let kept = "anyone";
  const p = await openWho({ api: {}, rpc: { my_friends: () => ({ friends: [], asked_me: [], i_asked: [], adult: true, who_may_ask: kept }), set_who_may_ask: ({ p_choice }) => ((kept = p_choice), { ok: true }) } });
  const pick = (v) => p.all('input[name="who"]').find((r) => r.value === v), tap = (v) => (p.all('input[name="who"]').forEach((r) => (r.checked = r.value === v)), pick(v).dispatchEvent(new Ev("change")));
  await until(() => pick("anyone").checked, "the page");
  A.fail = { set_who_may_ask: true, my_friends: true };
  tap("nobody");
  await until(() => !pick("nobody").checked, "the old choice");
  assert.equal(pick("anyone").checked, true);
  assert.match(p.$("who-note").textContent, /wasn't saved/);
  A.fail = {};
  tap("fof");
  tap("nobody");
  await until(() => A.log.filter((x) => x.name === "set_who_may_ask").length === 3 && kept === "nobody", "both saves");
  await tick(50);
  assert.equal(pick("nobody").checked, true, "the last tap wins");
});

test("a save of who may ask that never answers lets the next one through", async () => {
  let kept = "anyone";
  const p = await openWho({ api: {}, rpc: { my_friends: () => ({ friends: [], asked_me: [], i_asked: [], adult: true, who_may_ask: kept }), set_who_may_ask: ({ p_choice }) => ((kept = p_choice), { ok: true }) } });
  const all = p.all('input[name="who"]'), tap = (v) => (all.forEach((r) => (r.checked = r.value === v)), all.find((r) => r.value === v).dispatchEvent(new Ev("change")));
  await until(() => all.some((r) => r.checked), "the page");
  held("set_who_may_ask");
  const wait = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => wait(f, ms === 15000 ? 40 : ms, ...a);
  try {
    tap("fof");
    await until(() => names().includes("set_who_may_ask"), "the first save");
    A.hold.set_who_may_ask = null;
    tap("nobody");
    await until(() => kept === "nobody", "the second save");
  } finally {
    globalThis.setTimeout = wait;
  }
});

/* ---------- names in a club (0064; design/club-names.jpg) ---------- */

test("0064: asking to join needs a name, sends it with the code, and leads on to the setup", async () => {
  const account = clubAccount(), code = "ABCDEFGH23";
  Object.assign(account.rpc, { see_club_link: () => ({ ok: true, id: 2, club: "Beta Club", sign: "Beta", logo: null, ask: true, in: false, checked: true }), use_club_link: ({ p_name }) => (/\d/.test(p_name) ? { ok: false, why: "name" } : { ok: true, id: 2, club: "Beta Club", joined: false }) });
  const p = await openClub({ account, hash: `#join=${code}` });
  await until(() => !p.$("meet").hidden, "the club");
  assert.equal(p.$("meet-as").hidden, false);
  p.$("meet-yes").click();
  await tick(20);
  assert.match(p.$("meet-msg").textContent, /Type the name/);
  assert.ok(!names().includes("use_club_link"), "nothing is asked without one");
  p.$("meet-name").value = "Eddy 2";
  p.$("meet-yes").click();
  await until(() => /Use letters/.test(p.$("meet-msg").textContent), "a no");
  p.$("meet-name").value = "  Eddy Flores ";
  p.$("meet-yes").click();
  await until(() => !p.$("joined").hidden, "asked");
  assert.deepEqual(A.log.filter((x) => x.name === "use_club_link").map((x) => [x.p_code, x.p_name]), [[code, "Eddy 2"], [code, "Eddy Flores"]]);
  await until(() => !p.$("joined-setup").hidden, "the setup");
  assert.match(p.$("joined-setup").href, /\/first-day#rinks$/);
  /* Not now is kept, so Home doesn't open it a moment later. */
  assert.equal(p.$("joined-ok").textContent, "Not now");
  p.$("joined-ok").click();
  await until(() => JSON.parse(localStorage.getItem("skatelodge.firstday.v1") || "{}").notNow === true, "the no");
});

test("0064: the members page shows names with usernames, asks a member without one, and still works when names can't be had", async () => {
  const account = clubAccount();
  let mine = null;
  Object.assign(account.rpc, { club_names: () => ({ ok: true, mine, names: { rowan: "Rowan Ito", ...(mine ? { me_skater: mine } : {}) }, asks: {} }), set_club_name: ({ p_name }) => ({ ok: true, name: (mine = p_name) }) });
  const p = await openClub({ account });
  assert.match(p.$("roster-list").textContent, /Rowan Ito.*rowan/);
  p.button("More for Rowan Ito (rowan)");
  assert.equal(p.$("my-name").hidden, false);
  assert.equal(p.$("rename").hidden, true);
  p.$("my-name-in").value = "Mika Sol";
  p.$("my-name").requestSubmit();
  await until(() => p.$("my-name").hidden, "saved");
  assert.equal(A.log.find((x) => x.name === "set_club_name").p_name, "Mika Sol");
  await until(() => /Mika Sol/.test(p.$("roster-list").textContent), "my name");
  const q = await openClub();
  assert.match(q.$("roster-list").textContent, /rowan/);
  assert.equal(q.$("my-name").hidden, true, "a database from before isn't asked again and again");
});

test("0064: what one account was told never reaches the next one on the same device, and a stuck answer holds nothing up", async () => {
  const { clubNames, called } = await import("../public/js/club/names.js");
  const account = clubAccount();
  let whole = true;
  account.rpc.club_names = () => ({ ok: true, mine: null, names: { rowan: whole ? "Rowan Ito" : "Rowan" }, asks: null });
  const p = await openClub({ account });
  assert.equal(called(await clubNames(1), "rowan"), "Rowan Ito", "the president");
  whole = false;
  p.signIn("someone_else");
  assert.equal(called(await clubNames(1), "rowan"), "Rowan", "asked again for the next person");
  /* One on its way when the account changes. */
  const free = held("club_names"), asked = clubNames(2, { fresh: true });
  p.signIn("a_third");
  free();
  assert.equal((await asked).names.size, 0);
  const stuck = held("club_names"), from = Date.now(), r = await clubNames(2, { fresh: true });
  assert.equal(r.names.size, 0);
  assert.ok(Date.now() - from < 7000, "usernames after a few seconds");
  stuck();
});

test("0064: under 18, the page says what the club will see before it's sent", async () => {
  const account = clubAccount();
  Object.assign(account.rpc, { club_names: () => ({ ok: true, mine: null, names: {}, asks: null }) });
  account.profile = { username: "me_skater", age_band: "13-17" };
  const p = await openClub({ account });
  await until(() => /under|Until/.test(p.$("my-name-note").textContent), "the note");
  p.type(p.$("my-name-in"), "Yan-Li Kowalski");
  assert.equal(p.$("my-name-sees").textContent, "The club will see: Yan");
});

/* ---------- the separate review of the five pages in the new look (2026-12-24) ---------- */

const mates = (over = {}) => ({ api: {}, profile: { username: "me_skater" }, rpc: {
  my_friends: () => ({ friends: [{ username: "rowan", since: "2026-12-01T00:00:00Z", on: { step: "now" } }, { username: "mossy", since: "2026-12-02T00:00:00Z" }], asked_me: [], i_asked: [], adult: true, who_may_ask: "anyone" }),
  friend_card: ({ p_username: u }) => ({ ok: true, username: u, colour: "#9fd3f5", skater_name: "Biscuit", outfit: null, wearing: null, on: { step: "now" }, level: 4, since: "2026-12-01T00:00:00Z" }),
  friend_profile: ({ p_username: u }) => ({ ok: true, username: u, skater_name: "Biscuit", title: "Spinner", level: 4, badge_count: 2, badges: [], stamps: 3, since: "2026-12-01T00:00:00Z" }), my_rink_sharing: () => null, ...over } });
const seenNow = (n = document.body) => (n.hidden ? "" : n.text ?? n.kids.map(seenNow).join(" "));
const backOut = () => dispatchEvent(Object.assign(new Ev("popstate"), { state: null }));

test("review 1: in the list, only the club's own post is marked Official, whatever a member is called", async () => {
  const S = chatAccount(), line = { chat: 11, id: id(1), at: new Date().toISOString(), mine: false, photo: false, forwarded: false, words: "Ice is cancelled tonight" };
  S.account.rpc.club_names = () => ({ ok: true, mine: null, names: { rowan: "Alpha Ramirez" }, asks: {} });
  for (const official of [false, true]) {
    S.account.api.lines = () => ({ ok: true, lines: [{ ...line, official, from: official ? "Alpha" : "rowan" }] });
    const p = await openPage("messages.html", "js/messages.js", { account: S.account });
    await until(() => p.$("list").textContent.includes("cancelled"), "the line");
    const row = [...p.$("list").querySelectorAll("small")].find((n) => n.textContent.includes("cancelled"));
    assert.equal(Boolean(row.querySelector(".ms-official")), official);
    assert.match(row.textContent.trim(), official ? /^Official Ice is cancelled tonight$/ : /^(Alpha|rowan): Ice is cancelled tonight$/);
  }
});
test("review 2: a friend who has removed or blocked you doesn't open again from what the page kept", async () => {
  let friends = true;
  const yes = mates().rpc, p = await openPage("friends.html", "js/friends.js", { account: mates({ friend_card: (a) => (friends ? yes.friend_card(a) : { ok: false }), friend_profile: (a) => (friends ? yes.friend_profile(a) : { ok: false }) }) });
  await until(() => p.one(".fr-on"), "friends");
  p.one(".fr-on").click();
  await until(() => !p.$("mate").hidden, "their page");
  backOut();
  await tick(20);
  friends = false;
  p.one(".fr-on").click();
  await until(() => p.$("list-msg").textContent, "the words");
  assert.ok(p.$("mate").hidden);
  assert.match(p.$("list-msg").textContent, /rowan isn't a friend or a clubmate any more/);
});
test("review 3: who's in a channel still lands when a thread was opened before it came", async () => {
  const S = chatAccount();
  S.account.rpc.channel_people = () => ({ ok: true, people: [{ username: "me_skater", me: true, role: "skater" }, { username: "rowan", role: "admin" }] });
  let free;
  S.account.hold = { channel_people: new Promise((r) => (free = r)) };
  const p = await openChat(S, { wide: true });
  await openThread(p, S);
  A.hold.channel_people = null;
  free();
  await until(() => p.$("ms-log").textContent.includes("President"), "the president's mark");
  assert.match(p.$("ms-over").textContent, /2 people/);
  assert.equal(names().filter((n) => n === "channel_people").length, 1);
});
test("review 4: a message that is only a link or a photo can be held, and the tap at its end opens nothing", async () => {
  const S = chatAccount({ many: 1 });
  S.say("https://example.com/some/long/address", {});
  const p = await openPage("messages.html", "js/messages.js", { hash: "#c=11", account: S.account });
  await until(() => p.$("ms-log").querySelector(".ms-url"), "the link");
  const url = p.$("ms-log").querySelector(".ms-url");
  url.dispatchEvent(new Ev("pointerdown", { button: 0, clientX: 5, clientY: 5 }));
  await until(() => p.one("dialog.ms-sheet"), "the sheet");
  const js = readFileSync(new URL("js/messages.js", PUBLIC), "utf8");
  assert.match(js, /if \(e\.button \|\| \(on && !on\.matches\("\.ms-photo, \.ms-url"\)\)\) return;/);
  assert.match(js, /w\.addEventListener\("click", \(e\) => \{\s*if \(!held\) return;[\s\S]{0,120}e\.stopPropagation\(\);\s*\}, true\);/);
  p.one("dialog.ms-sheet").close();
});
test("review 5: sharing rinks says what a yes means beside the yes, and lists everyone you share with, each with End", async () => {
  let ended = false;
  const p = await openPage("friends.html", "js/friends.js", { account: mates({ my_rink_sharing: () => ({ on: true, sharing: ended ? [] : [{ username: "mossy" }], asked_me: [{ username: "rowan" }], i_asked: [] }), end_rink_share: () => ((ended = true), { ok: true }) }) });
  await until(() => !p.$("asked-me").hidden && !p.$("shares").hidden, "both");
  assert.match(p.$("asked-me").textContent, /You and rowan would see each other on the rink map while you're both sharing at a rink\. Either of you can end it, and the other isn't told\./);
  assert.match(p.$("shares-list").textContent, /mossy/);
  p.button("End sharing rinks with mossy", p.$("shares")).click();
  await until(() => p.$("shares").hidden, "ended");
  assert.deepEqual(A.log.filter((x) => x.name === "end_rink_share").map((x) => x.p_username), ["mossy"]);
});
test("review 6: a chat and a thread say who can read them, and that Skate Lodge could", async () => {
  const S = chatAccount({ many: 3 }), p = await openChat(S, { wide: true });
  assert.match(p.$("ms-lock").textContent, /Everyone in Alpha Club\s*Skate Lodge opens a message only if it's reported/);
  await openThread(p, S);
  await until(() => p.one(".ms-side-who"), "the thread's line");
  assert.equal(p.one(".ms-side-who").textContent, "Everyone in # general can read this");
});
test("review 7: words that were deleted or blocked leave the list beside the chat at once", async () => {
  const S = chatAccount({ many: 1 });
  S.msgs.length = 0;
  const m = S.say("a secret word", { mine: true, from: "me_skater" });
  S.account.api.lines = () => ({ ok: true, lines: m.gone ? [] : [{ chat: 11, id: m.id, at: m.at, mine: true, official: false, from: "me_skater", photo: false, forwarded: false, words: m.words }] });
  const p = await openPage("messages.html", "js/messages.js", { hash: "#c=11", account: S.account, wide: true });
  await until(() => p.$("list").textContent.includes("a secret word"), "the line");
  m.gone = true;
  S.stamp++;
  await until(() => !p.$("ms-log").textContent.includes("a secret word"), "the chat");
  assert.doesNotMatch(p.$("list").textContent, /a secret word/);
});
test("review 7: blocking someone in one channel takes their words out of every other row", async () => {
  const S = chatAccount();
  S.account.api.lines = () => ({ ok: true, lines: S.hidden.has("rowan") ? [] : [{ chat: 12, id: id(2), at: new Date().toISOString(), mine: false, official: false, from: "rowan", photo: false, forwarded: false, words: "something nasty" }] });
  const p = await openChat(S, { wide: true });
  await until(() => p.$("list").textContent.includes("nasty"), "the line");
  p.$("ms-log").querySelectorAll(".ms-opt")[0].click();
  await tick(5);
  p.one("dialog").querySelectorAll("button").find((b) => /More/.test(b.attrs["aria-label"] || b.textContent)).click();
  p.button("Block", p.one("dialog")).click();
  const slow = held("lines");
  p.one("dialog").querySelectorAll("button").find((b) => b.textContent === "Block").click();
  await until(() => S.hidden.has("rowan"), "the block");
  await until(() => !p.$("list").textContent.includes("nasty"), "gone, before the next answer comes");
  slow();
});
test("review 8: signed out in another tab, no friend's name stays on the page, at the top either", async () => {
  for (const one of [false, true]) {
    const p = await openPage("friends.html", "js/friends.js", { account: mates() });
    await until(() => p.one(".fr-on"), "friends");
    if (one) {
      p.one(".fr-on").click();
      await until(() => !p.$("mate").hidden, "their page");
      await tick(30);
    }
    p.signIn(one ? null : "other");
    assert.doesNotMatch(seenNow(), /rowan|mossy|Biscuit|Spinner|On now|on now/);
  }
});
test("review 9: a late answer for the last person never sets the next one's choices", async () => {
  const d = (who, on) => ({ friends: [], asked_me: [], i_asked: [], adult: true, who_may_ask: who, show_online: on });
  const p = await openPage("account.html", "js/friends/choices.js", { account: { api: {}, rpc: { my_friends: () => d("anyone", true) } } });
  let n = 0, free, person = 1;
  const gate = new Promise((r) => (free = r));
  A.rpc.my_friends = async () => (++n === 1 ? (await gate, d("nobody", false)) : d("anyone", true));
  const a = p.mod.drawChoices(() => person === 1);
  await tick(10);
  person = 2;
  await p.mod.drawChoices(() => person === 2);
  free();
  await a;
  assert.deepEqual([p.$("v-who").textContent, p.$("show-on").checked], ["Anyone", true]);
});
test("review 10: at the day's limit, the page says tomorrow", async () => {
  const p = await openPage("friends.html", "js/friends.js", { hash: "#u=clubby", account: mates({ friend_card: () => ({ ok: false }), friend_profile: () => ({ ok: false, why: "limit" }) }) });
  await until(() => p.$("list-msg").textContent, "the words");
  assert.match(p.$("list-msg").textContent, /Try again tomorrow/);
});
test("review 11: signed out, friends' skaters leave this device and yours stay", async () => {
  const at = (x) => `https://x.test${x}`, kept = new Set(["/skater-pictures/me/sit-1", "/skater-pictures-friends/a/out-1-1", "/skater-pictures-mate/b/out-1-1", "/skater-pictures-mate-jumps/b/free-skate-2.salchow~176x230-day-bones-1", "/skater-pictures-coach/d/2-1", "/skater-pictures-club-out-2/e/out-2-1", "/skater-pictures-someone-new/f/1", "/skater-faces/1/head/abc", "/skater-pictures-sets/c/2-1", "/skater-pictures-sets-one/c/2-1"].map(at));
  globalThis.caches = { open: async () => ({ keys: async () => [...kept].map((url) => ({ url })), delete: async (r) => kept.delete(r.url) }) };
  const { dropOthers } = await import("../public/js/skill/pictures.js");
  await dropOthers();
  delete globalThis.caches;
  assert.deepEqual([...kept], ["/skater-pictures/me/sit-1", "/skater-pictures-sets/c/2-1", "/skater-pictures-sets-one/c/2-1"].map(at));
  assert.match(readFileSync(new URL("js/account.js", PUBLIC), "utf8"), /if \(!user && !sessionError\) import\("\.\/skill\/pictures\.js"\)\.then\(\(m\) => m\.dropOthers\(\)\)/);
});
test("review 12: Profile draws your skater again when the account's clothes aren't this device's", () => {
  assert.match(readFileSync(new URL("js/account/home.js", PUBLIC), "utf8"), /if \(worn && JSON\.stringify\(localWorn\(\)\) !== before\) yourPictures\(/);
});

/* ---------- messages between clubmates (0079) ---------- */
const { forgetNames: noNames } = await import("../public/js/club/names.js");
const clubPeople = (S, open = true) => {
  const ask = [], who = (username, role, o = {}) => ({ username, role, friend: false, can_message: open, ...o });
  noNames(); // names an earlier test's club had
  Object.assign(S.account.rpc, {
    club_people: ({ p_club }) => ({ ok: true, name: "Alpha Club", open, people: [who("me_skater", "skater", { me: true, can_message: false }), who("rowan", "admin"), who("wren", "skater"), who("ash", "skater", { friend: true, can_message: true })] }),
    club_names: () => ({ ok: true, mine: null, names: { rowan: "Rowan Hill" }, asks: {} }),
    ask_friend: ({ p_username }) => (ask.push(p_username), { ok: true }),
    chat_with: ({ p_username }) => (p_username === "rowan" ? { ok: true, chat: 31 } : { ok: false }),
    set_club_messages: ({ p_on }) => ((open = p_on), { ok: true, open: p_on }),
  });
  return ask;
};
const rowsIn = (p) => p.$("people").querySelectorAll("button").filter((b) => String(b.className).includes("ms-row"));
const cardOf = (p, name) => {
  rowsIn(p).find((b) => b.textContent.includes(name)).click();
  const d = p.one("dialog");
  return { d, button: (t) => d.querySelectorAll("button").find((b) => b.textContent.includes(t)) };
};
test("0079: Messages opens on its list, never in a channel; a wide window has the club's members beside it", async () => {
  for (const wide of [false, true]) {
    const S = chatAccount();
    clubPeople(S);
    const p = await openPage("messages.html", "js/messages.js", { account: S.account, wide });
    await until(() => (wide ? p.$("people") : p.$("list")).textContent.includes(wide ? "Rowan Hill" : "Club members"), "the first screen");
    assert.equal(location.hash, wide ? "#m=1" : "");
    assert.equal(p.$("ms-write").hidden || p.$("chat").hidden, true, "no channel was opened");
  }
});
test("0079: every clubmate has the same card, so nothing points out who is under 18; a refusal says one thing and offers friends", async () => {
  const S = chatAccount(), ask = clubPeople(S), p = await openPage("messages.html", "js/messages.js", { account: S.account, hash: "#m=1" });
  await until(() => p.$("people").textContent.includes("Rowan Hill"), "the members");
  assert.deepEqual(rowsIn(p).map((b) => b.querySelector("b").textContent), ["Rowan Hill", "ash", "wren"], "the president first, then by name; you're there without a button");
  const w = cardOf(p, "wren");
  w.button("Direct message").click();
  await until(() => /isn't taking messages from clubmates/.test(w.d.textContent), "the one answer");
  assert.equal(w.button("Direct message"), undefined);
  w.button("Add as a friend").click();
  await until(() => /they'll see yours/.test(w.d.textContent), "the words");
  assert.deepEqual(ask, ["wren"]);
  w.d.close();
  await tick(5);
  const r = cardOf(p, "Rowan Hill");
  assert.equal(r.d.querySelector(".ms-card-pic").href, "/friends#u=rowan", "their picture goes to their profile");
  r.button("Direct message").click();
  await until(() => location.hash === "#c=31", "the chat");
});
test("0079: the switch changes the rows where they are, and what's typed in the search stays", async () => {
  const S = chatAccount();
  clubPeople(S);
  const p = await openPage("messages.html", "js/messages.js", { account: S.account, hash: "#m=1" });
  await until(() => p.$("people").textContent.includes("Rowan Hill"), "the members");
  const first = rowsIn(p), shows = () => rowsIn(p).map((b) => !b.querySelector(".ms-can").hidden), sw = p.$("people").querySelector(".lk-switch");
  assert.deepEqual(shows(), [true, true, true]);
  sw.checked = false;
  sw.dispatchEvent(new Ev("change"));
  await until(() => !shows()[0], "off");
  assert.deepEqual(shows(), [false, true, false], "a friend can still be written to");
  assert.ok(rowsIn(p).every((b, i) => b === first[i]), "the same rows, not drawn again");
});
test("0079: another club's people never stand under this club's name", async () => {
  const S = chatAccount(), more = S.account.rpc.my_chats;
  clubPeople(S);
  const people = S.account.rpc.club_people;
  S.account.rpc.my_chats = () => { const r = more(); return { ...r, clubs: [...r.clubs, { id: 2, name: "Beta Club", channels: [] }] }; };
  S.account.rpc.club_people = (a) => { if (a.p_club === 2) throw new Error("no signal"); return people(a); };
  const p = await openPage("messages.html", "js/messages.js", { account: S.account, hash: "#m=1" });
  await until(() => p.$("people").textContent.includes("Rowan Hill"), "the first club");
  p.go("#m=2");
  await until(() => !p.$("people").textContent.includes("Rowan Hill"), "cleared");
  await tick(20);
  assert.ok(p.$("people").hidden);
});
test("0079: Home forgets the newest message when the account changes, and follows another tab", () => {
  const home = readFileSync(new URL("js/home.js", PUBLIC), "utf8"), club = readFileSync(new URL("js/home/club.js", PUBLIC), "utf8");
  assert.match(home, /onlyFor\("Home"/);
  assert.match(club, /if \(drawnFor && drawnFor !== me\) clear\(\);/);
  assert.match(club, /for \(const id of \["hm-chal", "hm-msgs", "hm-club", "hm-level", "hm-seat"\]\)/);
});

/* ---------- the separate review of the messages code, 2026-12-26: each failed before its fix ---------- */

test("night: words typed while a message is on its way go out alone, in the chat and beside it", async () => {
  const S = chatAccount(), p = await openChat(S, { wide: true }), pane = await openThread(p, S);
  for (const [box, form] of [[p.$("ms-words"), p.$("ms-write")], [pane.words(), pane.form()]]) {
    const free = held("send"), had = S.sent().length;
    p.type(box, "Running late");
    form.requestSubmit();
    await until(() => names().filter((n) => n === "send").length > had, "the send");
    p.type(box, "Running lateSave me a spot");
    free();
    await until(() => box.value === "Save me a spot", "only the new words");
    await until(() => !(form === p.$("ms-write") ? p.$("ms-send") : pane.send()).disabled, "Send again");
    form.requestSubmit();
    await until(() => S.sent().length === had + 2, "the second one");
    assert.deepEqual(S.sent().slice(had), ["Running late", "Save me a spot"]);
  }
});
test("night: the arrow goes back when the chat was opened from the list, and swaps the place when it wasn't", async () => {
  const S = chatAccount(), p = await openPage("messages.html", "js/messages.js", { account: S.account });
  await until(() => p.$("list").textContent.includes("general"), "the list");
  let backs = 0, state = history.state;
  Object.defineProperty(globalThis, "history", { configurable: true, value: { get state() { return state; }, replaceState: (s, _, to) => ((state = s), to && p.go(to, true)), back: () => { backs++; state = { from: null }; p.go("/messages#"); } } });
  /* As a browser says it: a new place has no state yet, and the event names the old address. */
  const visit = async (hash, from) => { state = null; p.go(hash, true); const e = new Ev("hashchange"); e.oldURL = `http://127.0.0.1/messages${from}`; dispatchEvent(e); await until(() => p.$("ms-log").children.length > 1 && !p.$("chat").hidden, "the chat"); };
  await visit("#c=11", "");
  assert.deepEqual(state, { from: "" });
  p.$("ms-back").click();
  p.$("ms-back").click(); // twice, by accident
  await until(() => !location.hash && !p.$("list").hidden, "the list");
  assert.equal(backs, 1);
  await visit("#c=11", "#m=1");
  p.$("ms-back").click();
  await until(() => !location.hash && !p.$("list").hidden, "the list");
  assert.equal(backs, 1, "opened from the members: Back would have gone there, so it's swapped");
});
test("night: an invite tapped twice is used once, and its card goes when it has worked", async () => {
  const p = await openClub();
  A.fail.use_club_invite = 1;
  p.$("join-code").value = "ABCDEFGH23";
  p.$("join").requestSubmit();
  await until(() => !p.$("meet").hidden, "the waiting invite");
  const free = held("use_club_invite"), asked = () => names().filter((n) => n === "use_club_invite").length, before = asked();
  p.$("meet-yes").click();
  p.$("meet-yes").click();
  await until(() => asked() > before, "the ask");
  free();
  await until(() => !p.$("joined").hidden, "the answer");
  await tick(30);
  assert.equal(asked(), before + 1);
  assert.ok(p.$("meet").hidden);
});
test("night: a reaction keeps the keyboard's place, and one that works takes the last failure's words away", () => {
  const m = readFileSync(new URL("js/messages.js", PUBLIC), "utf8"), react = m.slice(m.indexOf("async function react("), m.indexOf("/* ---------- hold a message"));
  assert.doesNotMatch(react, /disabled/);
  assert.match(react, /\$\("ms-msg"\)\.textContent = "";\n  await refresh\(\);/);
  assert.match(m, /for \(const d of document\.querySelectorAll\("dialog\[open\]"\)\) d\.close\(\); \/\/ its buttons are about a chat that's gone/);
});

/* ---------- the outside check, 2026-12-27 ---------- */

test("Club comes on whole: nothing of it shows until the hours, doors and challenge have answered, or a second and a half has passed", async () => {
  const p = await openPage("club.html", "js/club.js", { account: { ...clubAccount(), hold: {} } });
  await until(() => !p.$("page").hidden, "the club");
  assert.equal(p.$("loading").hidden, true);
  for (const slow of ["club_life", "club_challenge"]) {
    let free = null;
    const wait = new Promise((r) => (free = r)), acc = clubAccount();
    acc.rpc[slow] = () => wait;
    const q = await openPage("club.html", "js/club.js", { account: acc });
    await until(() => q.$("roster-list").children.length, "the members");
    assert.equal(q.$("page").hidden, true, `${slow}: "Have an invite?" and the list wait`);
    assert.equal(q.$("loading").hidden, false);
    free(null);
    await until(() => !q.$("page").hidden, "the club, once it answered");
    assert.equal(q.$("loading").hidden, true);
  }
  const none = clubAccount();
  none.rpc.my_clubs = () => ({ clubs: [] });
  const n = await openPage("club.html", "js/club.js", { account: none });
  await until(() => !n.$("page").hidden, "someone in no club sees the invite box at once");
});

test("a friend's page draws Show mine to friends once they show theirs, and a tap turns it on", async () => {
  let on = false;
  const p = await openPage("friends.html", "js/friends.js", { hash: "#u=mossy", account: mates({
    friend_card: () => ({ ok: true, username: "mossy", level: 3, since: "2026-12-01T00:00:00Z" }),
    friend_profile: () => ({ ok: true, username: "mossy", level: 3, since: "2026-12-01T00:00:00Z", badges: [], badge_count: 0, stamps: 0, jumps: ["loop"] }),
    show_jumps: (a) => { if (typeof a?.p_on === "boolean") on = a.p_on; return { ok: true, on }; },
  }) });
  await until(() => p.one('[data-k="jumps"]'), "the switch");
  const box = p.one('[data-k="jumps"]').querySelectorAll("input")[0];
  assert.equal(p.one('[data-k="jumps"]').tagName.toLowerCase(), "label", "a real browser refuses a tag name with spaces");
  assert.equal(p.one('[data-k="jumps"]').querySelectorAll("b")[0].textContent, "Show mine to friends");
  box.checked = true;
  box.dispatchEvent(new Ev("change"));
  await until(() => on, "kept");
});

test("an invite opened while Club is still loading has no Loading above it", async () => {
  let free = null;
  const wait = new Promise((r) => (free = r)), acc = clubAccount();
  acc.hold = { club_roster: wait };
  acc.rpc.see_club_link = () => ({ ok: true, id: 9, club: "Gamma Club", sign: "Gamma", checked: true });
  const p = await openPage("club.html", "js/club.js", { account: acc });
  holds.push(free); // let go whatever happens
  await until(() => names().includes("club_roster"), "the club asked for");
  assert.equal(p.$("loading").hidden, false);
  p.go("#join=ABCDE23456");
  await until(() => !p.$("meet").hidden, "the invite");
  assert.equal(p.$("loading").hidden, true);
  free();
  await until(() => p.$("roster-list").children.length, "the club behind it");
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(p.$("loading").hidden, true, "nor once the club has come");
  assert.equal(p.$("meet").hidden, false);
});

test("an invite turned down when the club can't be read again leaves the club on the screen, never only Loading", async () => {
  let free = null, n = 0;
  const wait = new Promise((r) => (free = r)), acc = clubAccount(), roster = acc.rpc.club_roster;
  acc.hold = { club_roster: wait };
  acc.rpc.club_roster = (a) => { if (++n > 1) throw new Error("no signal"); return roster(a); };
  acc.rpc.see_club_link = () => ({ ok: true, id: 9, club: "Gamma Club", sign: "Gamma", checked: true });
  const p = await openPage("club.html", "js/club.js", { account: acc });
  holds.push(free);
  await until(() => names().includes("club_roster"), "the club asked for");
  p.go("#join=ABCDE23456");
  await until(() => !p.$("meet").hidden, "the invite");
  free();
  await until(() => p.$("roster-list").children.length, "the club behind it");
  assert.equal(p.$("page").hidden, true, "never beside the invite");
  p.$("meet-no").click();
  await until(() => !p.$("page").hidden, "the club");
  assert.equal(p.$("loading").hidden, true);
});
