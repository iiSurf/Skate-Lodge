/* The tour and Explore (design/first-tour.jpg, the owner's yes 2026-12-24). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as T from "../public/js/tour/plan.js";
import { OPENED, openedName } from "../public/js/frame/opened.js";
import { PHONE_KEYS, TAB_KEYS } from "../public/js/account/clear.js";
import { FACES } from "../public/js/skill/lookbook.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test("eight stops on real pages, each with a face the skater can make, ending at Explore", () => {
  assert.equal(T.STOPS.length, 8);
  const pages = new Set(OPENED.map(([, , path]) => path)), faces = JSON.stringify(FACES);
  for (const s of T.STOPS) {
    assert.ok(pages.has(s.path), s.path);
    assert.ok(faces.includes(`"${s.face}"`), s.face);
    assert.ok(s.title.length <= 20 && s.words.length <= 40, `${s.title}: few words`);
  }
  assert.ok(existsSync(new URL("../public/explore.html", import.meta.url)) && T.END === "/explore");
  assert.equal(openedName("/explore"), null, "Explore itself isn't one of the pages to find");
});

test("the tour goes on at the next page, follows Back, and ends when the skater goes elsewhere", () => {
  assert.equal(T.stopHere("0", "/home"), 0);
  assert.equal(T.stopHere("2", "/index.html"), 2);
  assert.equal(T.stopHere("3", "/practice.html"), 3);
  assert.equal(T.stopHere("3", "/"), 2, "Back from Practice to Ice");
  assert.equal(T.stopHere("5", "/friends"), null);
  for (const bad of [null, "", "x", "-1", "8", "1.5"]) assert.equal(T.stopHere(bad, "/home"), null, String(bad));
  const tab = box();
  T.keepAt(4, tab);
  assert.equal(T.readAt(tab), "4");
  T.keepAt(null, tab);
  assert.equal(T.readAt(tab), null);
});

test("it's offered by itself once, and only to a new account", () => {
  const s = box();
  assert.equal(T.tourOffered(s), false);
  T.keepTour(s);
  assert.equal(T.tourOffered(s), true);
  assert.equal(T.tourOffered({ getItem() { throw new Error("private"); } }), true, "a browser that keeps nothing is never asked again and again");
  assert.equal(T.isNewHere(["home"]), true);
  assert.equal(T.isNewHere(["home", "ice", "practice", "club"]), false);
  assert.equal(T.isNewHere(undefined), false);
  assert.ok(PHONE_KEYS.includes(T.TOUR_KEY) && TAB_KEYS.includes(T.AT_KEY), "forgotten at sign-out");
});

test("nothing behind the tour can be pressed or saved, Skip is on every stop, and it's still for Reduce Motion", () => {
  const js = read("js/tour.js"), css = read("css/tour.css");
  assert.equal(js.match(/showModal\(\)/g).length, 2, "everything behind it is out of reach");
  assert.equal(js.match(/button\("Skip", "tr-skip", \(\) => d\.close\(\)\)/g).length, 2);
  assert.doesNotMatch(js + read("js/explore.js"), /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.doesNotMatch(js, /gameCall|supabase|practice\/log|savePlan|saveLog/, "the skill to try is the tour's own");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.tour-hole \{ transition: none !important; \} \.tr-you img\.is-in \{ animation: none; \} \}/);
});

test("Explore has every page that counts, in its icon and its group", () => {
  const js = read("js/explore.js"), look = js.slice(js.indexOf("const LOOK"), js.indexOf("const WIDE_GROUPS")), groups = js.slice(js.indexOf("const WIDE_GROUPS"), js.indexOf("const BY")), icons = read("js/frame/icons.js");
  for (const [id] of OPENED) {
    const ic = look.match(new RegExp(`\\b${id}: \\["(\\w+)"`))?.[1];
    assert.ok(ic && new RegExp(`\\n  ${ic}: \\[`).test(icons), `${id}: its icon`);
    assert.equal(groups.split(`"${id}"`).length, 2, `${id}: in one group`);
  }
});
