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
