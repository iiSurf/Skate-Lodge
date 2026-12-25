/* "Make it your app" (js/addhome.js, js/addhome/model.js; design/add-to-home.jpg): on a phone's browser only, before any setup,
   once; then a card on Home until it's on the phone. The arrow points where that phone's own button is. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { GUIDE_KEY, STEPS, guideState, keepState, placeOf, opensHere, isDue, cardShows } from "../public/js/addhome/model.js";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
const memory = (v) => { const kept = v === undefined ? {} : { [GUIDE_KEY]: v }; return { kept, getItem: (k) => kept[k] ?? null, setItem: (k, x) => (kept[k] = x) }; };
const mm = (on) => () => ({ matches: on });
const at = (userAgent, more = {}, standalone = false) => placeOf({ userAgent, maxTouchPoints: 5, ...more }, mm(standalone));
const iphone = (v, tail = "Safari/604.1") => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 ${tail}`;

test("each phone's own button: three lines, three dots, or Share", () => {
  assert.equal(at(iphone("27.3")), "lines");
  assert.equal(at(iphone("26.1")), "dots");
  assert.equal(at(iphone("18.2")), "share");
  assert.equal(at("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1"), "ipad");
  assert.equal(at("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/27.0 Safari/605.1.15"), "ipad", "an iPad that calls itself a Mac");
  assert.equal(at("Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/141.0 Mobile Safari/537.36"), "android");
  assert.equal(at("Mozilla/5.0 (Linux; Android 15; SM-S931U) SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36"), "samsung");
  assert.equal(at("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) CriOS/141.0 Mobile/15E148 Safari/604.1"), "other");
});

test("an app's own browser can't add it: it says to open the page in Safari", () => {
  assert.equal(at("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 400.0"), "inapp");
  assert.equal(at("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"), "inapp");
  assert.equal(at("Mozilla/5.0 (Linux; Android 16; Pixel 10; wv) Version/4.0 Chrome/141.0 Mobile Safari/537.36"), "inapp");
});

test("never on a computer, and never in the copy that's already on the phone", () => {
  assert.equal(at("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/27.0 Safari/605.1.15", { maxTouchPoints: 0 }), null);
  assert.equal(at("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0 Safari/537.36", { maxTouchPoints: 10 }), null);
  assert.equal(at(iphone("27.3"), { standalone: true }), null);
  assert.equal(at(iphone("27.3"), {}, true), null);
});

test("the first screen opens once, on the way in, and never over a link that carries something", () => {
  const loc = (pathname, hash = "", search = "") => ({ origin: "https://x.test", pathname, hash, search });
  for (const p of ["/", "/home", "/home.html", "/account"]) assert.equal(opensHere(loc(p), ""), true, p);
  assert.equal(opensHere(loc("/club", "#join=ABC"), ""), false, "a club's invitation");
  assert.equal(opensHere(loc("/account", "#code"), ""), false);
  assert.equal(opensHere(loc("/account", "", "?code=1"), ""), false);
  assert.equal(opensHere(loc("/account"), "https://x.test/start"), false, "halfway through starting a club");
  assert.equal(opensHere(loc("/home"), "https://elsewhere.test/"), true);
  assert.equal(isDue({ place: "lines", state: null, here: true }), true);
  for (const no of [{ place: null }, { state: "seen" }, { state: "added" }, { here: false }]) assert.equal(isDue({ place: "lines", state: null, here: true, ...no }), false);
});

test("the card stays until it's added; people who saw the old guide get it too", () => {
  const store = memory();
  assert.equal(guideState(store), null);
  keepState("seen", store);
  assert.equal(cardShows({ place: "lines", state: guideState(store) }), true);
  for (const old of ["seen", "again", "done"]) assert.equal(cardShows({ place: "lines", state: guideState(memory(old)) }), true, old);
  keepState("added", store);
  assert.equal(cardShows({ place: "lines", state: guideState(store) }), false);
  assert.equal(cardShows({ place: null, state: null }), false);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } };
  assert.equal(guideState(broken), "added", "a phone that keeps nothing isn't asked on every page");
  assert.equal(keepState("seen", broken), false);
});

test("every kind of phone has steps, and each step a picture that's drawn", () => {
  const src = read("js/addhome.js");
  for (const [k, { list }] of Object.entries(STEPS)) {
    assert.ok(list.length >= 2 && list.length <= 4, k);
    for (const [title, , sign] of list) assert.ok(title && new RegExp(`\\b${sign}: \\[`).test(src), `${k}: ${sign}`);
  }
  for (const k of ["bl", "br", "bc", "tr"]) assert.match(read("css/addhome.css"), new RegExp(`\\.is-${k}\\b`));
  assert.match(read("css/addhome.css"), /prefers-reduced-motion: reduce\) \{ \.ah-arrow svg \{ animation: none/);
});

test("Safari on iOS 27 hides Add to Home Screen behind View More, so that's a step of its own", () => {
  assert.deepEqual(STEPS.lines.list.map((s) => s[0]), ["Three lines", "Share", "View More", "Add to Home Screen"]);
});

test("Home asks before its setup, the tour waits for it, and the old guide is gone", () => {
  const home = read("js/home.js");
  assert.ok(home.indexOf("firstTime()") > 0 && home.indexOf("firstTime()") < home.indexOf("setupIfNew(then("));
  assert.match(home, /drawCard\(\);/);
  assert.match(read("js/tour.js"), /over\?\.id === "add-home"/);
  assert.match(read("js/frame.js"), new RegExp(GUIDE_KEY.replaceAll(".", "\\.")), "the frame reads the same name");
  assert.ok(!existsSync(new URL("../public/js/home/hsguide.js", import.meta.url)));
  assert.doesNotMatch(read("js/addhome.js"), /innerHTML|insertAdjacentHTML|fetch\(|rpc\(/);
});

test("Android's offer is kept for the button, and only on Android", () => {
  const run = (userAgent) => {
    const on = {}, window = { addEventListener: (t, f) => (on[t] = f) };
    vm.runInNewContext(read("js/early.js"), { document: { addEventListener() {} }, setTimeout() {}, window, navigator: { userAgent } });
    return { on, window };
  };
  const { on, window } = run("Mozilla/5.0 (Linux; Android 16) Chrome/141.0"), e = { stopped: false, preventDefault() { this.stopped = true; } };
  on.beforeinstallprompt(e);
  assert.equal(e.stopped, true);
  assert.equal(window.skateLodgeInstall, e);
  assert.equal(run("Mozilla/5.0 (Macintosh)").on.beforeinstallprompt, undefined, "a computer keeps its own button");
});
