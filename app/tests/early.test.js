/* js/early.js: a tap on a button before the page's scripts have run is held, then done once they have (the owner's
   iPhone simulator check, 2026-12-13). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const dir = new URL("../public/", import.meta.url);
const SRC = readFileSync(new URL("js/early.js", dir), "utf8");

function page() {
  const on = {};
  const timers = [];
  const document = { addEventListener: (type, fn, capture) => (on[type] = { fn, capture }) };
  vm.runInNewContext(SRC, { document, setTimeout: (fn) => timers.push(fn) });
  const button = (extra = {}) => {
    const b = { tagName: "BUTTON", isConnected: true, disabled: false, clicks: 0, click() { this.clicks++; }, ...extra };
    b.closest = (sel) => (sel === "button" ? b : null);
    return b;
  };
  const tap = (target, isTrusted = true) => {
    const e = { target, isTrusted, stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
    on.click.fn(e);
    return e;
  };
  const ready = () => {
    on.DOMContentLoaded.fn();
    timers.splice(0).forEach((t) => t());
  };
  return { on, button, tap, ready };
}

test("every page loads it before its own modules", () => {
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".html") && f !== "probe.html")) {
    const html = readFileSync(new URL(f, dir), "utf8");
    const early = html.indexOf('<script src="/js/early.js"></script>'), firstModule = html.indexOf('type="module"');
    assert.ok(early > 0 && (firstModule < 0 || early < firstModule), f);
  }
  assert.ok(!/^import |type="module"/m.test(SRC), "a plain script");
});

test("a tap before the page is ready is held and done once, after it is; then taps pass straight through", () => {
  const p = page();
  assert.equal(p.on.click.capture, true, "it hears the tap before the button's own handlers");
  const b = p.button();
  const e = p.tap(b);
  assert.ok(e.prevented && e.stopped, "held, so a form isn't sent the browser's own way");
  assert.equal(b.clicks, 0);
  p.ready();
  assert.equal(b.clicks, 1, "pressed again once the scripts have run");
  const later = p.tap(b);
  assert.ok(!later.prevented && !later.stopped);
  p.ready();
  assert.equal(b.clicks, 1, "only once");
});

test("only the last real tap on a button that's still there and not disabled; links and script clicks are left alone", () => {
  const p = page();
  const link = { closest: () => null };
  assert.equal(p.tap(link).prevented, false, "a link works on its own");
  const fake = p.button();
  assert.equal(p.tap(fake, false).prevented, false, "a click made by a script");
  const first = p.button(), second = p.button(), gone = p.button(), off = p.button({ disabled: true });
  p.tap(first);
  p.tap(second);
  assert.equal(p.tap(off).prevented, false, "a disabled button");
  p.ready();
  assert.deepEqual([first.clicks, second.clicks], [0, 1]);
  const q = page();
  q.tap(gone);
  gone.isConnected = false;
  q.ready();
  assert.equal(gone.clicks, 0, "a button the page took away");
});
