/* 10 XP the first time each page is opened: which page counts, what is asked of the server, and what this device notes
   (frame/opened.js, 0070). */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { OPENED, OPENED_KEY, openedName, cleanOpened, sayOpened } from "../public/js/frame/opened.js";
import { thanksWords } from "../public/js/frame/thanks.js";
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

test("the +10 XP says how far around you are, once, and only for a page that's new", () => {
  assert.deepEqual(thanksWords(7, 23), { seen: 7, title: "Thanks for looking", count: "7 of 23 pages", say: "Thanks for looking. 7 of 23 pages. 10 XP earned." });
  assert.deepEqual(thanksWords(23, 23), { seen: 23, title: "You've seen it all!", count: "23 of 23 pages", say: "You've seen it all! 23 of 23 pages. 10 XP earned." });
  assert.equal(thanksWords(99, 23).seen, 23);
  assert.equal(thanksWords("x", 23).seen, 1);
  assert.match(file("../public/js/frame/opened.js"), /r\?\.isNew && import\("\.\/thanks\.js"\)/);
  const css = file("../public/css/frame.css"), calm = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  for (const part of [".xp10-card", ".xp10-card.is-going", ".xp10-face img", ".xp10-pill", ".xp10-bar::after"]) assert.ok(calm.includes(part), part);
});
