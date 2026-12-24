/* 10 XP the first time each page is opened: which page counts, what is asked of the server, and what this device notes
   (frame/opened.js, 0070). */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { OPENED, OPENED_KEY, openedName, cleanOpened, sayOpened } from "../public/js/frame/opened.js";
import { PHONE_KEYS } from "../public/js/account/clear.js";

const file = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const store = (had = {}) => {
  const m = new Map(Object.entries(had));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
};
const me = { user: "u1", ready: true }, day = "2026-12-24";

test("the 23 pages are the database's own, and each has a page behind it", () => {
  const sql = file("../supabase/migrations/0070_pages_opened.sql");
  const inSql = [...sql.match(/check \(page in \(([\s\S]*?)\)\)/)[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
  assert.equal(OPENED.length, 23);
  assert.deepEqual(OPENED.map(([id]) => id).sort(), [...inSql].sort());
  for (const [id, , path] of OPENED) {
    assert.ok(existsSync(new URL(`../public/${path === "/" ? "index" : path.slice(1)}.html`, import.meta.url)), path);
    assert.equal(openedName(path), id);
  }
});

test("which page an address is", () => {
  for (const [path, id] of [["/", "ice"], ["/index.html", "ice"], ["/skill#adult-1.x", "skill"], ["/team#c=1&v=hours", "club"], ["/profile", "account"], ["/profile#u=ada", "friends"], ["/messages/", "messages"],
    ["/start", null], ["/first-day", null], ["/review", null], ["/probe", null], ["/nowhere", null], ["/constructor", null]]) assert.equal(openedName(path), id, path);
});

test("asked once a page and day, only when signed in, and noted only when it got through", async () => {
  const s = store(), asked = [];
  let had = {};
  const ask = async (name, args) => {
    asked.push([name, args]);
    const isNew = !had[args.p_page];
    had = { ...had, [args.p_page]: day };
    return { ok: true, new: isNew, pages: had };
  };
  const go = (path, over = {}) => sayOpened(path, { storage: s, session: me, day, ask, ...over });
  assert.equal(await go("/home", { session: null }), null);
  assert.equal(await go("/home", { session: { user: "u1", ready: false } }), null);
  assert.equal(await go("/start"), null);
  assert.equal(asked.length, 0);
  assert.equal(await go("/home", { ask: async () => null }), null);
  assert.equal(await go("/home", { ask: async () => ({ error: true }) }), null);
  assert.equal(await go("/home", { ask: async () => { throw new Error("no signal"); } }), null);
  assert.equal(s.getItem(OPENED_KEY), null, "tried again next time");
  assert.deepEqual(await go("/home"), { page: "home", isNew: true, pages: ["home"] });
  assert.equal(await go("/home"), null);
  assert.deepEqual(asked, [["page_opened", { p_page: "home" }]], "only a page's name is sent");
  assert.deepEqual((await go("/skill#a.b")).pages, ["home", "skill"]);
  assert.equal((await go("/home", { day: "2026-12-25" })).isNew, false, "a new day looks again, and pays nothing more");
  assert.equal((await go("/home", { session: { user: "u2", ready: true } }))?.page, "home", "another skater here is asked for themselves");
});

test("a storage that keeps nothing still asks, and a damaged note is ignored", async () => {
  const no = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
  assert.equal((await sayOpened("/", { storage: no, session: me, day, ask: async () => ({ ok: true, new: true, pages: { ice: day, made: day } }) })).pages.join(), "ice");
  for (const bad of [null, 5, [], { user: "u1", day }, { user: "u2", day, pages: [] }, { user: "u1", day: "x", pages: [] }]) assert.equal(cleanOpened(bad, { user: "u1", day }), null);
  assert.deepEqual(cleanOpened({ user: "u1", day, pages: ["ice", "<b>", 4] }, { user: "u1", day }), ["ice"]);
});

test("it's cleared with the device, told on the Privacy page, and in Download everything", () => {
  assert.ok(PHONE_KEYS.includes(OPENED_KEY));
  assert.match(file("../public/privacy.html"), /which of Skate Lodge's pages you've opened and the day you first opened each/);
  assert.match(file("../public/js/account.js"), /\["pages_opened", "my_pages_opened"\]/);
});

test("the +10 XP is only that, once, for a page that's new, and keeps still for Reduce Motion", () => {
  assert.match(file("../public/js/frame/opened.js"), /if \(r\?\.isNew\) import\("\.\/plusxp\.js"\)/);
  const js = file("../public/js/frame/plusxp.js"), css = file("../public/css/frame.css"), calm = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(!/innerHTML/.test(js));
  assert.ok(js.includes('setAttribute("role", "status")'), "said to a screen reader");
  for (const part of [".xp10-pop {", ".xp10-pop.is-going {"]) assert.ok(calm.includes(part), part);
});

test("a page the tour brings you to earns nothing: your own opening of it does (the owner, 2026-12-24)", () => {
  const js = readFileSync(new URL("../public/js/frame/opened.js", import.meta.url), "utf8"), f = js.slice(js.indexOf("export function thankForOpening"));
  assert.match(f, /^export function thankForOpening\(\) \{\n  let at = null;\n  try \{\n    at = sessionStorage\.getItem\(TOUR_AT\);/, "read as the page opens, before Skip can clear it");
  assert.match(f, /byTour\(at, location\.pathname\)\s*\.then\(\(led\) => \(led \? null : sayOpened\(/);
  assert.match(js, /const TOUR_AT = "skatelodge\.tour\.at";/);
  assert.match(js, /\.stopHere\(at, path\) != null/, "a tour left on another page takes nothing from this one");
});
