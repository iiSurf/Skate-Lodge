/* Audit 11: alerts, push, the bell, the service worker and the kept files. Tests whose name starts with "BUG:" are
   expected to fail against the current code; the rest should pass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import vm from "node:vm";
import { swList } from "../tools/sw-files.mjs";
import { encrypt } from "../server/webpush.js";

/* ---------- the bell, with a pretend page and a pretend account ---------- */

/* bell.js imports ../account/auto.js (the real one needs Supabase): swap in a pretend one driven by globalThis.__auto. */
const FAKE_AUTO = `export const myInbox = (...a) => globalThis.__auto.myInbox(...a);
export const markInboxRead = (...a) => globalThis.__auto.markInboxRead(...a);`;
const HOOKS = `export async function resolve(specifier, context, next) {
  if (specifier.endsWith("/account/auto.js") && String(context.parentURL || "").includes("/game/bell.js")) {
    return { url: "data:text/javascript," + encodeURIComponent(${JSON.stringify(FAKE_AUTO)}), shortCircuit: true };
  }
  return next(specifier, context);
}`;
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url);

class El {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.hidden = false;
    this.textContent = "";
    this.className = "";
    this.style = { setProperty() {} };
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), contains: (c) => cls.has(c) || this.className.split(" ").includes(c) };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...n) { this.children.push(...n.filter((x) => typeof x === "object")); }
  prepend(...n) { this.children.unshift(...n); }
  replaceChildren(...n) { this.children = n; }
  remove() {}
  focus() {}
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  async fire(t, e = {}) { for (const fn of this.listeners[t] || []) await fn({ target: this, ...e }); }
  showModal() { this.open = true; }
  close() { this.open = false; this.fire("close"); }
  find(pred) {
    if (pred(this)) return this;
    for (const c of this.children) {
      const hit = c instanceof El ? c.find(pred) : null;
      if (hit) return hit;
    }
    return null;
  }
}

function storage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), m };
}

let n = 0;
async function loadBell({ inbox, session = {}, local = {}, mark = async () => true } = {}) {
  const band = new El("div");
  band.className = "top-acts";
  const body = new El("body");
  const calls = { myInbox: 0, mark: [] };
  globalThis.document = {
    querySelector: (s) => (s === ".top-acts" ? band : null),
    createElement: (t) => new El(t),
    createElementNS: (_, t) => new El(t),
    body,
  };
  globalThis.sessionStorage = storage(session);
  globalThis.localStorage = storage(local);
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.__auto = {
    myInbox: async () => (calls.myInbox++, typeof inbox === "function" ? inbox() : inbox),
    markInboxRead: async (keys) => (calls.mark.push(keys), mark(keys)),
  };
  await import(`../public/js/game/bell.js?audit11=${++n}`);
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
  const btn = band.children.find((c) => c.className === "bell-btn") || null;
  const dot = btn && btn.children.find((c) => c.className === "bell-dot");
  return { band, body, btn, dot, calls };
}
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };

const INBOX = {
  unread: 2,
  items: [
    { key: "ice:live:7", kind: "ice", title: "Cancelled: Freestyle", detail: "Made-up Rink · Sat 6 to 7 PM", day: "2026-12-04", new: true },
    { key: "stamp:r1", kind: "stamp", title: "New stamp: Made-up Rink", detail: "Your 1st rink", day: "2026-12-03", new: true },
    { key: "level:2", kind: "level", title: "Level 2", detail: "See what it unlocks", day: "2026-12-01", new: false },
  ],
};

test("the bell shows the server's unread count, 9+ past nine, and nothing when signed out with nothing kept", async () => {
  const a = await loadBell({ inbox: INBOX });
  assert.ok(a.btn, "a bell when signed in");
  assert.equal(a.dot.textContent, "2");
  assert.equal(a.dot.hidden, false);
  assert.equal(a.btn.getAttribute("aria-label"), "Inbox, 2 new");
  const b = await loadBell({ inbox: { unread: 12, items: INBOX.items } });
  assert.equal(b.dot.textContent, "9+");
  const c = await loadBell({ inbox: { unread: 0, items: [] } });
  assert.equal(c.dot.hidden, true);
  assert.equal(c.btn.getAttribute("aria-label"), "Inbox");
  const d = await loadBell({ inbox: null });
  assert.equal(d.btn, null, "signed out: no bell");
});

test("the bell rings only when there is more new than this phone last saw", async () => {
  const a = await loadBell({ inbox: INBOX, local: { "skatelodge.bell.v1": "1" } });
  assert.equal(a.btn.classList.contains("ring"), true);
  const b = await loadBell({ inbox: INBOX, local: { "skatelodge.bell.v1": "2" } });
  assert.equal(b.btn.classList.contains("ring"), false);
});

test("closing the inbox marks exactly the new items read, and the count goes to 0", async () => {
  const a = await loadBell({ inbox: () => structuredClone(INBOX) });
  await a.btn.fire("click");
  const dialog = a.body.children.find((c) => c.className === "bell-sheet");
  assert.ok(dialog && dialog.open, "the inbox opened");
  dialog.close();
  await settle();
  assert.deepEqual(a.calls.mark, [["ice:live:7", "stamp:r1"]]);
  assert.equal(a.dot.hidden, true);
  assert.equal(localStorage.getItem("skatelodge.bell.v1"), "0");
});

test("BUG: after signing out, the bell isn't shown from the last account's kept inbox", async () => {
  /* The account page signs out in this tab (account.js "signout"), then the skater (or the next person on this phone)
     opens another page within 2 minutes. The server says signed out (myInbox() is null), but the tab still holds the
     previous account's inbox in sessionStorage. bell.js's header: "Signed out, there's no bell." */
  const kept = JSON.stringify({ at: Date.now() - 30_000, data: INBOX });
  const a = await loadBell({ inbox: null, session: { "skatelodge.bell.cache.v1": kept } });
  let shown = "";
  if (a.btn) {
    await a.btn.fire("click");
    const dialog = a.body.children.find((c) => c.className === "bell-sheet");
    shown = dialog ? dialog.find((x) => x.tagName === "b")?.textContent || "" : "";
  }
  assert.equal(a.btn === null, true,
    `BUG: a signed-out page shows a bell with the previous account's count (${a.dot && a.dot.textContent} new), and tapping it lists "${shown}"`);
});

/* ---------- the service worker: tapping an alert ---------- */

const SW = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
function loadSw({ windows = [] } = {}) {
  const handlers = {};
  const calls = { opened: [], shown: null };
  const self = {
    location: new URL("https://skate-lodge.vercel.app/sw.js"),
    addEventListener: (t, fn) => (handlers[t] = fn),
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async (opts) => ((calls.matchOpts = opts), windows),
      openWindow: async (u) => void calls.opened.push(u),
    },
    registration: { showNotification: async (title, opts) => (calls.shown = { title, opts }) },
  };
  vm.runInNewContext(SW, { self, caches: {}, fetch: async () => {}, URL, Set, Map, Promise, Error, Boolean, JSON });
  const click = async () => {
    let p;
    let closed = false;
    handlers.notificationclick({ notification: { close: () => (closed = true) }, waitUntil: (x) => (p = x) });
    await p;
    return closed;
  };
  return { handlers, calls, click };
}
const win = (url, { navigate = null } = {}) => {
  const w = { url, focused: false, focus: async () => ((w.focused = true), w) };
  w.navigate = navigate || (async (u) => ((w.went = u), w));
  return w;
};

test("tapping an alert with the app open focuses it and takes it to the week (/), without a second window", async () => {
  const w = win("https://skate-lodge.vercel.app/practice?tab=log");
  const sw = loadSw({ windows: [w] });
  assert.equal(await sw.click(), true, "the alert closes");
  assert.equal(w.focused, true);
  assert.equal(w.went, "/");
  assert.deepEqual(sw.calls.opened, []);
  assert.equal(JSON.stringify(sw.calls.matchOpts), JSON.stringify({ type: "window", includeUncontrolled: true }));
});

test("tapping an alert never uses another site's window: it opens the week in a new one", async () => {
  const other = win("https://evil.example.com/");
  const sw = loadSw({ windows: [other] });
  await sw.click();
  assert.equal(other.focused, false);
  assert.equal(other.went, undefined);
  assert.deepEqual(sw.calls.opened, ["/"]);
});

test("tapping an alert with a window the worker can't steer, or none, opens the week", async () => {
  const stuck = win("https://skate-lodge.vercel.app/account", { navigate: async () => { throw new TypeError("not controlled"); } });
  const a = loadSw({ windows: [stuck] });
  await a.click();
  assert.deepEqual(a.calls.opened, ["/"]);
  const b = loadSw({ windows: [] });
  await b.click();
  assert.deepEqual(b.calls.opened, ["/"]);
});

test("an alert is shown with the fixed words, one at a time (tag) and with the app's icon, which is a kept file", async () => {
  const sw = loadSw();
  let p;
  sw.handlers.push({ waitUntil: (x) => (p = x) });
  await p;
  assert.equal(sw.calls.shown.title, "Skate Lodge");
  assert.equal(sw.calls.shown.opts.body, "A session you picked changed. Open Skate Lodge to see it.");
  assert.equal(sw.calls.shown.opts.tag, "ice");
  assert.ok(swList().files.includes(sw.calls.shown.opts.icon));
});

/* ---------- the kept files cover what the pages ask for ---------- */

const PUB = fileURLToPath(new URL("../public/", import.meta.url));
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
}

test("every page's own scripts, styles, icons and every static import are kept files (or a library kept when used)", () => {
  const list = swList();
  const kept = new Set(list.files);
  const covered = (p) => kept.has(p) || list.libDirs.some((d) => p.startsWith(d));
  const missing = [];
  for (const f of walk(PUB)) {
    const rel = "/" + relative(PUB, f).split("\\").join("/");
    if (rel.startsWith("/vendor/")) continue;
    if (f.endsWith(".html")) {
      for (const m of readFileSync(f, "utf8").matchAll(/(?:src|href)="(\/[^"#?]*)"/g)) {
        const p = m[1];
        const page = p === "/" || (!p.includes(".") && existsSync(join(PUB, p.slice(1) + ".html")));
        if (!covered(p) && !page) missing.push(`${rel} -> ${p}`);
      }
    }
    if (f.endsWith(".js") || f.endsWith(".mjs")) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["'](\.{1,2}\/[^"']+|\/[^"']+)["']/g)) {
        const spec = m[1];
        const abs = spec.startsWith("/") ? spec : "/" + relative(PUB, join(dirname(f), spec)).split("\\").join("/");
        if (!covered(abs)) missing.push(`${rel} -> ${spec}`);
      }
    }
  }
  assert.deepEqual(missing, []);
  for (const p of list.files) {
    const file = p === "/" ? "index.html" : existsSync(join(PUB, p.slice(1))) ? p.slice(1) : p.slice(1) + ".html";
    assert.ok(existsSync(join(PUB, file)), `listed but missing: ${p}`);
  }
});

test("the Home Screen app's start page and every manifest icon are kept, so it opens with no signal", () => {
  const m = JSON.parse(readFileSync(join(PUB, "manifest.webmanifest"), "utf8"));
  const kept = new Set(swList().files);
  assert.ok(kept.has(m.start_url), m.start_url);
  for (const i of m.icons) assert.ok(kept.has(i.src), i.src);
  assert.ok(m.start_url.startsWith(m.scope));
});

/* ---------- the encryption a phone decrypts (RFC 8291 / RFC 8188) ---------- */

test("a push decrypts on the phone's side to the exact message (RFC 8291 round trip)", () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const msg = JSON.stringify({ kind: "ice" });
  const body = encrypt(msg, ua.getPublicKey().toString("base64url"), auth.toString("base64url"));
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), idlen = body[20], asPub = body.subarray(21, 21 + idlen);
  assert.equal(rs, 4096);
  assert.equal(idlen, 65);
  const ct = body.subarray(21 + idlen);
  const secret = ua.computeSecret(asPub);
  const hk = (s, i, info, l) => Buffer.from(crypto.hkdfSync("sha256", i, s, info, l));
  const ikm = hk(auth, secret, Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub]), 32);
  const cek = hk(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hk(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2, "the last record's delimiter");
  assert.equal(plain.subarray(0, -1).toString(), msg);
});
