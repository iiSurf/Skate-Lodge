/* Every page names all the modules its scripts import, however deep, as modulepreload lines (tools/preload.mjs, the
   owner's iPhone simulator check, 2026-12-13), so the browser asks for them at once instead of one level at a time. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pages, withPreloads, preloadsOf, PUBLIC } from "../tools/preload.mjs";

test("every page's modulepreload lines are up to date (run `npm run sw` if not)", () => {
  for (const f of pages()) {
    const html = readFileSync(join(PUBLIC, f), "utf8");
    assert.equal(withPreloads(html), html, f);
  }
});

test("Home preloads its whole module graph: the frame, the After skating sheet and the account code", () => {
  const html = readFileSync(join(PUBLIC, "home.html"), "utf8");
  for (const p of ["/js/frame/pages.js", "/js/home/skates.js", "/js/home/after.js", "/js/account/auto.js", "/js/skates/model.js"]) {
    assert.ok(html.includes(`<link rel="modulepreload" href="${p}">`), p);
  }
  assert.ok(!html.includes('<link rel="modulepreload" href="/js/home.js">'), "the page's own scripts aren't repeated");
  assert.ok(!html.includes('href="/js/season/open.js"'), "a module loaded later with import() stays out");
});

test("deep imports are found, comments and import() are not, and a missing file is an error", () => {
  const dir = mkdtempSync(join(tmpdir(), "pre-"));
  try {
    mkdirSync(join(dir, "js/a"), { recursive: true });
    writeFileSync(join(dir, "js/p.js"), '/* import x from "./nope.js" */\nimport {\n  b,\n} from "./a/b.js";\nimport("./late.js");\n');
    writeFileSync(join(dir, "js/a/b.js"), 'export { c } from "../c.js";\n// import y from "./nope.js"\n');
    writeFileSync(join(dir, "js/c.js"), 'import "/js/a/b.js";\nconst u = "https://example.com/x.js";\n');
    const page = '<head>\n  <script type="module" src="/js/p.js"></script>\n</head>\n';
    assert.deepEqual(preloadsOf(page, dir), ["/js/a/b.js", "/js/c.js"]);
    const once = withPreloads(page, dir);
    assert.equal(once, '<head>\n  <script type="module" src="/js/p.js"></script>\n  <link rel="modulepreload" href="/js/a/b.js">\n  <link rel="modulepreload" href="/js/c.js">\n</head>\n');
    assert.equal(withPreloads(once, dir), once, "running it again changes nothing");
    writeFileSync(join(dir, "js/c.js"), 'import "./gone.js";\n');
    assert.throws(() => preloadsOf(page, dir), /gone\.js/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
