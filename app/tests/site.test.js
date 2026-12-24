/* The whole site, checked for the kind of mistake no single page's test sees: a link or a redirect to a page that
   doesn't exist, a script looking for an element its page doesn't have, an import of a name a module doesn't export,
   a label pointing at nothing, an id used twice on a page. Reads the files only (the owner, 2026-12-03: "create tests
   to catch any bugs or errors but also any logical errors such as click to and go to and should go to"). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const PUB = process.env.SITE_PUBLIC || fileURLToPath(new URL("../public/", import.meta.url));
const read = (f) => readFileSync(join(PUB, f), "utf8");
const PAGES = readdirSync(PUB).filter((f) => f.endsWith(".html")).sort();
const HTML = Object.fromEntries(PAGES.map((f) => [f, read(f)]));

function walk(dir) {
  const out = [];
  for (const name of readdirSync(join(PUB, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(PUB, rel)).isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}
const SCRIPTS = walk("js").filter((f) => f.endsWith(".js"));
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, read(f)]));

/* What Vercel serves for a path on this site ("cleanUrls": /practice is practice.html, / is index.html). */
function served(path) {
  const p = path.split(/[?#]/)[0];
  if (p === "/") return "index.html";
  const rel = p.replace(/^\//, "");
  if (!rel || rel.includes("..")) return null;
  if (existsSync(join(PUB, rel)) && statSync(join(PUB, rel)).isFile()) return rel;
  if (!rel.includes(".") && existsSync(join(PUB, `${rel}.html`))) return `${rel}.html`;
  return null;
}

const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/* ---------- links ---------- */

test("every link and file a page names is one the site serves", () => {
  const bad = [];
  for (const [page, html] of Object.entries(HTML)) {
    for (const m of html.matchAll(/\s(?:href|src)="(\/[^"/][^"]*|\/)"/g)) {
      if (!served(m[1])) bad.push(`${page}:${lineOf(html, m.index)} ${m[1]}`);
    }
    const here = new Set(ids(html));
    /* "#v=x" opens the part of the page marked data-view="x" (js/account/home.js), and "#x" the one marked data-part="x" (js/skates.js). */
    const opens = (at) => (at.startsWith("v=") && html.includes(`data-view="${at.slice(2)}"`)) || html.includes(`data-part="${at}"`);
    for (const m of html.matchAll(/\shref="#([^"]+)"/g)) if (!here.has(m[1]) && !opens(m[1])) bad.push(`${page}:${lineOf(html, m.index)} #${m[1]} (no such id on the page)`);
  }
  assert.deepEqual(bad, []);
});

/* A path a script sends you to: a string that starts with "/" given to href, location, openWindow or a link helper. */
function scriptTargets(src) {
  const out = [];
  const re = /(?:\.href\s*=|href:|location\.(?:replace|assign)\(|location\s*=|location\.href\s*=|openWindow\(|navigate\()\s*[`"'](\/[^`"'$?#\s]*)/g;
  for (const m of src.matchAll(re)) out.push({ path: m[1], index: m.index });
  return out;
}

test("every page a script sends you to exists", () => {
  const bad = [];
  for (const [file, src] of Object.entries(SRC)) {
    for (const t of scriptTargets(src)) if (!served(t.path)) bad.push(`${file}:${lineOf(src, t.index)} ${t.path}`);
  }
  const sw = read("sw.js");
  for (const t of scriptTargets(sw)) if (!served(t.path)) bad.push(`sw.js:${lineOf(sw, t.index)} ${t.path}`);
  assert.deepEqual(bad, []);
});

test("the checker itself sees links, redirects and a missing page", () => {
  assert.deepEqual(scriptTargets('a.href = "/friends"; location.replace("/nowhere"); x = { href: `/skill#id=${s}` };').map((t) => t.path), ["/friends", "/nowhere", "/skill"]);
  assert.equal(served("/nowhere"), null);
  assert.equal(served("/"), "index.html");
  assert.equal(served("/practice?x=1#y"), "practice.html");
  assert.equal(served("/js/frame.js"), "js/frame.js");
});

/* ---------- ids ---------- */

test("no page uses an id twice", () => {
  const bad = [];
  for (const [page, html] of Object.entries(HTML)) {
    const seen = new Set();
    for (const id of ids(html)) {
      if (seen.has(id)) bad.push(`${page}: ${id}`);
      seen.add(id);
    }
  }
  assert.deepEqual(bad, []);
});

test("every label and screen-reader reference points at an element on the same page", () => {
  const bad = [];
  for (const [page, html] of Object.entries(HTML)) {
    const here = idsOnPage(page);
    for (const m of html.matchAll(/\s(for|aria-labelledby|aria-describedby|aria-controls|list|form)="([^"]+)"/g)) {
      for (const id of m[2].split(/\s+/)) if (!here.has(id)) bad.push(`${page}:${lineOf(html, m.index)} ${m[1]}="${id}"`);
    }
  }
  assert.deepEqual(bad, []);
});

/* The scripts a page runs: the ones it loads, and everything they import, before any page has a chance to differ. */
function importsOf(file) {
  const src = SRC[file];
  if (src == null) return [];
  const out = [];
  for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith(".") || spec.startsWith("/")) out.push(spec);
  }
  return out.map((spec) => relative(PUB, spec.startsWith("/") ? join(PUB, spec) : resolve(dirname(join(PUB, file)), spec))).filter((f) => f.startsWith("js/"));
}
function scriptsOfPage(page) {
  const loaded = [...HTML[page].matchAll(/<script[^>]*\ssrc="\/(js\/[^"]+)"/g)].map((m) => m[1]);
  const all = new Set();
  const visit = (f) => {
    if (all.has(f)) return;
    all.add(f);
    importsOf(f).forEach(visit);
  };
  loaded.forEach(visit);
  return all;
}
const USERS = new Map(); // script -> pages that run it
for (const page of PAGES) for (const f of scriptsOfPage(page)) USERS.set(f, [...(USERS.get(f) || []), page]);

/* Ids a script looks up by name, and ids it makes itself (an element made in the script can be looked up later). */
const lookedUp = (src) => [...src.matchAll(/(?:\$|getElementById)\(\s*["']([A-Za-z][\w-]*)["']\s*\)|querySelector(?:All)?\(\s*["']#([A-Za-z][\w-]*)["']\s*\)/g)].map((m) => ({ id: m[1] || m[2], index: m.index }));
const madeHere = (src) => new Set([...src.matchAll(/\.id\s*=\s*["']([\w-]+)["']|\bid:\s*["']([\w-]+)["']|setAttribute\(\s*["']id["']\s*,\s*["']([\w-]+)["']|\sid="([\w-]+)"/g)].map((m) => m[1] || m[2] || m[3] || m[4]));
/* Every id that can be on a page: in its HTML, or made by one of its scripts. */
const idsOnPage = (page) => new Set([...ids(HTML[page]), ...[...scriptsOfPage(page)].flatMap((f) => [...madeHere(SRC[f] || "")])]);

test("every element a page's own scripts look up by id is on that page", () => {
  const bad = [];
  for (const [file, pages] of USERS) {
    if (pages.length !== 1) continue; // shared scripts (the frame, the bell) check before they touch
    const page = pages[0];
    const here = new Set(ids(HTML[page]));
    const src = SRC[file];
    const made = madeHere(src);
    for (const { id, index } of lookedUp(src)) if (!here.has(id) && !made.has(id)) bad.push(`${file}:${lineOf(src, index)} #${id} (not on ${page})`);
  }
  assert.deepEqual(bad, []);
});

/* ---------- imports ---------- */

function exportsOf(src) {
  const names = new Set();
  let star = false;
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) names.add(name);
    }
  }
  if (/export\s+default\b/.test(src)) names.add("default");
  if (/export\s*\*\s*from/.test(src)) star = true;
  return { names, star };
}

test("every import names a file that exists and a name that file exports", () => {
  const bad = [];
  const check = (file, src) => {
    for (const m of src.matchAll(/(?:^|\n)\s*import\s*(?:([\w$]+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g)) {
      const [, def, named, spec] = m;
      if (!spec.startsWith(".") && !spec.startsWith("/")) continue;
      const target = spec.startsWith("/") ? join(PUB, spec) : resolve(dirname(join(PUB, file)), spec);
      if (!existsSync(target)) {
        bad.push(`${file}:${lineOf(src, m.index)} ${spec} (no such file)`);
        continue;
      }
      const { names, star } = exportsOf(readFileSync(target, "utf8"));
      if (star) continue;
      if (def && !names.has("default")) bad.push(`${file}:${lineOf(src, m.index)} default from ${spec}`);
      for (const part of (named || "").split(",")) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (name && !names.has(name)) bad.push(`${file}:${lineOf(src, m.index)} { ${name} } from ${spec}`);
      }
    }
    for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1];
      if (!spec.startsWith(".") && !spec.startsWith("/")) continue;
      const target = spec.startsWith("/") ? join(PUB, spec) : resolve(dirname(join(PUB, file)), spec);
      if (!existsSync(target)) bad.push(`${file}:${lineOf(src, m.index)} import("${spec}") (no such file)`);
    }
  };
  for (const [file, src] of Object.entries(SRC)) check(file, src);
  check("sw.js", read("sw.js"));
  assert.deepEqual(bad, []);
});

test("the import checker sees a missing name", () => {
  const { names } = exportsOf('export function a() {}\nexport const b = 1;\nconst c = 2;\nexport { c as d, WAITING_KEY };\nexport async function e() {}');
  assert.deepEqual([...names].sort(), ["WAITING_KEY", "a", "b", "d", "e"]);
});

/* ---------- the menu ---------- */

test("every page in the menu exists, and every page a skater can open has a place in it", async () => {
  const { PAGES: MENU, pageForPath } = await import(join(PUB, "js/frame/pages.js"));
  for (const p of MENU) assert.ok(served(p.path), `${p.name}: ${p.path}`);
  const framed = PAGES.filter((f) => /<header class="top"/.test(HTML[f]));
  for (const f of framed) {
    const path = f === "index.html" ? "/" : `/${f.replace(/\.html$/, "")}`;
    assert.ok(pageForPath(path), `${path} lights no tab and belongs to no page`);
  }
});
