/* js/fresh.js: a page caught between two versions of the site loads again once the new one has taken over. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

test("a page that got old and new files at once loads again, once, after the new version takes over", () => {
  const dir = new URL("../public/", import.meta.url);
  const pages = readdirSync(dir).filter((f) => f.endsWith(".html") && f !== "probe.html");
  for (const f of pages) {
    const html = readFileSync(new URL(f, dir), "utf8");
    const fresh = html.indexOf('src="/js/fresh.js"'), firstModule = html.indexOf('type="module"');
    assert.ok(fresh > 0 && (firstModule < 0 || fresh < firstModule), `${f}: fresh.js runs before the page's own modules`);
  }
  const src = readFileSync(new URL("js/fresh.js", dir), "utf8");
  assert.match(src, /controllerchange/);
  assert.match(src, /60000/, "at most once a minute");
  assert.ok(!/type="module"|^import /m.test(src), "a plain script, so it still runs when a module fails");
});

/* Runs fresh.js with stand-ins: what it asks for again, and whether it reloads (the iPhone simulator, 2026-12-23: an
   iPhone's tab kept using scripts from before an update, and the page stayed on "Loading"). */
async function run({ lastReload = 0, coming = false, asks = async () => ({ arrayBuffer: async () => {} }) } = {}) {
  const { runInNewContext } = await import("node:vm");
  const src = readFileSync(new URL("../public/js/fresh.js", import.meta.url), "utf8");
  const on = {}, sw = {}, asked = [], out = { asked, reloads: 0 };
  const kept = new Map([["skatelodge.fresh.v1", String(lastReload)]]);
  const o = "https://x.test";
  runInNewContext(src, {
    navigator: { serviceWorker: { addEventListener: (k, f) => (sw[k] = f), getRegistration: async () => ({ installing: coming, waiting: null, update: async () => {} }) } },
    window: { addEventListener: (k, f) => (on[k] = f) },
    performance: { getEntriesByType: () => [`${o}/js/club.js`, `${o}/js/team/doors.js`, `${o}/api/config`, `${o}/img/a.png`, "https://other.test/js/x.js"].map((name) => ({ name })) },
    document: { querySelectorAll: () => [{ href: `${o}/js/parts.js` }, { href: `${o}/css/app.css` }, { src: `${o}/js/club.js` }] },
    location: { origin: o, reload: () => out.reloads++ },
    sessionStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
    fetch: (u, i) => (asked.push([u.replace(o, ""), i.cache]), asks(u)),
    setTimeout: (f, ms) => setTimeout(f, ms / 100), Promise, Date, Number, String, Object,
  });
  const wait = () => new Promise((r) => setTimeout(r, 80));
  return { out, wait, broke: () => on.error({ message: "SyntaxError: Importing binding name 'a' is not found." }), other: () => on.error({ message: "x is not a function" }), took: () => sw.controllerchange() };
}
const OURS = ["/css/app.css", "/js/club.js", "/js/parts.js", "/js/team/doors.js"];

test("a page mixing old and new files asks for each script and style again, then loads again", async () => {
  const p = await run();
  p.broke();
  await p.wait();
  assert.deepEqual(p.out.asked.map(([u]) => u).sort(), OURS, "ours only: no pictures, no api, no other site");
  assert.ok(p.out.asked.every(([, c]) => c === "reload"));
  assert.equal(p.out.reloads, 1);
});

test("while a new version is on its way it waits for it to take over", async () => {
  const p = await run({ coming: true });
  p.broke();
  await p.wait();
  assert.equal(p.out.reloads, 0);
  p.took();
  await p.wait();
  assert.equal(p.out.reloads, 1);
});

test("within a minute of the last time it doesn't load again, but still forgets the old files for the next page", async () => {
  const p = await run({ lastReload: Date.now() - 5000 });
  p.broke();
  await p.wait();
  assert.equal(p.out.reloads, 0);
  assert.equal(p.out.asked.length, OURS.length);
});

test("a new version taking over a working page forgets the old files and leaves the page alone", async () => {
  const p = await run();
  p.took();
  await p.wait();
  assert.equal(p.out.asked.length, OURS.length);
  assert.equal(p.out.reloads, 0);
});

test("any other error does nothing, and files that never answer don't hold the page up", async () => {
  const p = await run();
  p.other();
  await p.wait();
  assert.deepEqual([p.out.asked.length, p.out.reloads], [0, 0]);
  const q = await run({ asks: () => new Promise(() => {}) });
  q.broke();
  await q.wait();
  assert.equal(q.out.reloads, 1);
});
