/* The Home Screen guide (js/home/hsguide.js): on an iPhone in Safari only, once on first use and once more after the first
   sign-in, never inside the Home Screen copy, and never again after that. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUIDE_KEY, guideState, inBrowserOnIphone, shouldShow, afterShown, afterSignIn, maybeGuide } from "../public/js/home/hsguide.js";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
const memory = (v) => {
  const kept = v === undefined ? {} : { [GUIDE_KEY]: v };
  return { kept, getItem: (k) => kept[k] ?? null, setItem: (k, x) => (kept[k] = x) };
};
const mm = (standalone) => () => ({ matches: standalone });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

test("only on an iPhone in its browser, never from the Home Screen, never elsewhere", () => {
  assert.equal(inBrowserOnIphone({ userAgent: IPHONE }, mm(false)), true);
  assert.equal(inBrowserOnIphone({ userAgent: IPHONE, standalone: true }, mm(false)), false, "opened from the Home Screen");
  assert.equal(inBrowserOnIphone({ userAgent: IPHONE }, mm(true)), false, "standalone by display mode");
  assert.equal(inBrowserOnIphone({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_2) Safari/605.1.15" }, mm(false)), false);
  assert.equal(inBrowserOnIphone({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/131" }, mm(false)), false);
});

test("first use, then once after the first sign-in, then never", () => {
  const store = memory();
  assert.equal(guideState(store), null);
  assert.equal(shouldShow(guideState(store), true), true, "first use");
  store.setItem(GUIDE_KEY, afterShown(guideState(store)));
  assert.equal(guideState(store), "seen");
  assert.equal(shouldShow("seen", true), false, "not on every Home");
  afterSignIn(store);
  assert.equal(guideState(store), "again");
  assert.equal(shouldShow("again", true), true, "after the first sign-in");
  store.setItem(GUIDE_KEY, afterShown("again"));
  assert.equal(guideState(store), "done");
  afterSignIn(store);
  assert.equal(guideState(store), "done", "a later sign-in doesn't bring it back");
  assert.equal(shouldShow(null, false), false, "never from the Home Screen, even new");
});

test("a sign-in before the guide was ever shown doesn't make it show twice", () => {
  const store = memory();
  afterSignIn(store);
  assert.equal(guideState(store), null, "still shown once, as a first use");
});

test("an unknown kept value counts as never shown; a phone that can't keep anything never sees it", () => {
  assert.equal(guideState(memory("nonsense")), null);
  assert.equal(guideState({ getItem() { throw new Error("blocked"); } }), "done");
  const cannotKeep = { getItem: () => null, setItem() { throw new Error("full"); } };
  assert.equal(maybeGuide({ doc: null, store: cannotKeep, inBrowser: true }), false, "not shown, rather than shown on every visit");
  assert.equal(maybeGuide({ doc: null, store: memory(), inBrowser: false }), false);
});

test("Home opens it; both ways of finishing a sign-in mark it; it's built with text, not HTML", () => {
  assert.match(read("js/home.js"), /maybeGuide\(\);/);
  assert.equal(read("js/account.js").match(/afterSignIn\(\);/g)?.length, 2);
  const src = read("js/home/hsguide.js");
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML/);
  assert.match(src, /Get alerts on your lock screen/);
  assert.match(src, /View More/, "the steps for newer Safari, as on You");
  assert.match(read("css/home.css"), /\.hsg-step \{/);
});
