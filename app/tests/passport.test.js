/* Check-in and the passport: which rink you're at (worked out on the phone), that the location never leaves the phone,
   the rink list's places, and the stamps. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { metresBetween, rinkHere, howFar, REACH_M, SLACK_M } from "../public/js/passport/checkin.js";
import { shakeAt, momentWords } from "../public/js/passport/moment.js";
import { styleFor, stampSvg, stampDate, avatarColours } from "../public/js/passport/stamps.js";

const SEED = JSON.parse(readFileSync(new URL("../data/rinks.json", import.meta.url), "utf8"));
const kent = SEED.rinks.find((r) => r.id === "kent");
/* A point d metres north of a place (1 degree of latitude is about 111,195 m). */
const north = (p, d) => ({ latitude: p.lat + d / 111195, longitude: p.lng });

test("distances on the map come out right", () => {
  const d = metresBetween({ lat: 47, lng: -122 }, { lat: 48, lng: -122 });
  assert.ok(Math.abs(d - 111195) < 200, String(d));
  assert.equal(Math.round(metresBetween(kent, kent)), 0);
});

test("you're at a rink within reach of its building, allowing for the phone's own uncertainty", () => {
  assert.deepEqual(rinkHere(SEED.rinks, { ...north(kent, 0), accuracy: 20 }).rink.id, "kent");
  assert.equal(rinkHere(SEED.rinks, { ...north(kent, 200), accuracy: 20 }).ok, true, "in the car park");
  assert.equal(rinkHere(SEED.rinks, { ...north(kent, 330), accuracy: 100 }).ok, true, "a rough reading gets up to 100 m more");
  assert.equal(rinkHere(SEED.rinks, { ...north(kent, REACH_M + SLACK_M + 20), accuracy: 400 }).ok, false, "but never more than 100 m more");
  const far = rinkHere(SEED.rinks, { ...north(kent, 3000), accuracy: 20 });
  assert.equal(far.why, "far");
  assert.equal(far.nearest.id, "kent");
  assert.equal(rinkHere(SEED.rinks, { ...north(kent, 0), accuracy: 900 }).why, "rough", "too rough to say");
  assert.equal(rinkHere(SEED.rinks, { latitude: NaN, longitude: 1, accuracy: 5 }).why, "no-fix");
  assert.equal(rinkHere([], { ...north(kent, 0), accuracy: 5 }).why, "no-rinks");
  assert.equal(rinkHere([{ id: "x", name: "No place" }], { ...north(kent, 0), accuracy: 5 }).why, "no-rinks", "a rink without a place can't be checked in at");
});

test("how far the nearest rink is, in plain words", () => {
  assert.equal(howFar(100), "350 feet");
  assert.equal(howFar(6759), "4.2 miles");
  assert.equal(howFar(40000), "25 miles");
});

test("every rink on the list has its place, in Washington, with OpenStreetMap credited", () => {
  for (const r of SEED.rinks) {
    assert.ok(Number.isFinite(r.lat) && r.lat > 45.5 && r.lat < 49.1, `${r.id} lat`);
    assert.ok(Number.isFinite(r.lng) && r.lng > -124.8 && r.lng < -116.9, `${r.id} lng`);
  }
  assert.match(SEED.places, /OpenStreetMap contributors/);
  assert.match(readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8"), /OpenStreetMap contributors/);
});

test("the location never leaves the phone: only the rink's id is sent, and location is asked only in the tap", () => {
  const checkin = readFileSync(new URL("../public/js/passport/checkin.js", import.meta.url), "utf8");
  assert.equal((checkin.match(/fetch\(/g) || []).length, 1);
  assert.ok(checkin.includes('fetch("/api/week")'), "the one fetch reads the rink list");
  assert.equal((checkin.match(/\.rpc\(/g) || []).length, 1);
  assert.match(checkin, /\.rpc\("check_in", \{ p_rink: String\(rinkId\)\.slice\(0, 40\) \}\)/, "check_in gets the rink and nothing else");
  const page = readFileSync(new URL("../public/js/passport.js", import.meta.url), "utf8");
  assert.ok(!/fetch\(|\.rpc\(/.test(page), "the page sends nothing itself");
  assert.equal((page.match(/whereAmI\(\)/g) || []).length, 1);
  assert.ok(page.indexOf("whereAmI()") > page.indexOf('$("ci-go").addEventListener("click"'), "location is asked inside the Check in tap");
});

test("each rink has its own stamp, and a new rink still gets a steady one", () => {
  const seen = new Set();
  for (const r of SEED.rinks) {
    const s = styleFor(r.id, r.name);
    assert.ok(s.label.length <= 20, r.id);
    assert.ok(["seal", "ticket", "hex", "shield"].includes(s.shape), r.id);
    seen.add(`${s.shape}/${s.ink.c}/${s.art}`);
  }
  assert.equal(seen.size, SEED.rinks.length, "no two rinks share a stamp");
  assert.deepEqual(styleFor("new-rink", "New Rink"), styleFor("new-rink", "New Rink"));
});

test("stamp dates, and words on a stamp can't become markup", () => {
  assert.equal(stampDate("2026-10-03"), "3 OCT 2026");
  assert.equal(stampDate("2026-13-03'"), "");
  const svg = String(stampSvg({ ...styleFor("x"), label: '<img src=x onerror="alert(1)">' }, '"><script>', 't"><b>'));
  assert.ok(!svg.includes("<img") && !svg.includes("<script") && !svg.includes("<b>"), "the words, the date and the id are all made harmless");
  for (const shape of ["seal", "ticket", "hex", "shield"]) assert.match(String(stampSvg({ ...styleFor("kent"), shape }, "3 OCT 2026", shape)), /^<svg viewBox="0 0 200 200"/);
});

test("the avatar's colour comes from the username, and its letter is easy to read", () => {
  assert.deepEqual(avatarColours("frosty_sam"), avatarColours("frosty_sam"));
  const { c, ink } = avatarColours("frosty_sam");
  assert.match(c, /^#[0-9a-f]{6}$/);
  assert.ok(ink === "#fff" || ink === "#0e2347");
});

test("the database's rink places are the same numbers as the rink list", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0005_checkins_passport.sql", import.meta.url), "utf8");
  for (const r of SEED.rinks) {
    assert.ok(sql.includes(`update public.rinks set lat = ${r.lat}, lng = ${r.lng} where id = '${r.id}';`), r.id);
  }
});

test("no style=\"\" attributes on the passport (the security policy refuses them, so they'd silently do nothing)", () => {
  for (const f of ["../public/passport.html", "../public/js/passport.js", "../public/js/passport/stamps.js"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/style="/.test(src), f);
  }
});

test("the passport's and the game's styles don't reuse a class the site's shared styles already define", () => {
  const classes = (f) => {
    const css = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    /* A shared button under one of the passport's own classes (.pp-top .btn), or a celebration's (.pt-acts .btn), is only a shared button in that place. */
    return new Set([...css.replace(/[^{},]*\.(?:pp-|pt\b)[^{},]* \.btn[^{},]*(?=[{,])/g, " ").matchAll(/(?:^|[},\s])\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  };
  const shared = classes("../public/css/app.css");
  for (const f of ["../public/css/passport.css", "../public/css/game.css"]) {
    const clash = [...classes(f)].filter((c) => shared.has(c));
    assert.deepEqual(clash, [], `${f} reuses ${clash.join(", ")} (found on the simulated iPhone: .stage gave the passport page dark corners)`);
  }
});

test("the passport never asks to follow the phone's tilt, and each movement has an off state (the owner, 2026-12-22)", () => {
  const js = readFileSync(new URL("../public/js/passport.js", import.meta.url), "utf8"), page = readFileSync(new URL("../public/passport.html", import.meta.url), "utf8"), css = readFileSync(new URL("../public/css/passport.css", import.meta.url), "utf8");
  assert.ok(!/deviceorientation|DeviceOrientationEvent|requestPermission/.test(js));
  assert.ok(!/id="tilt"|Tilt with/.test(page));
  const off = css.slice(css.indexOf("/* Reduce Motion: no gleam"));
  for (const c of [".gleam", ".closed.opening", ".paper.leaf", ".arrive .stamp", ".page, .closed"]) assert.ok(off.includes(c), c);
  assert.match(js, /if \(still\) return showPage\(n\);/);
});

test("a rink's first stamp gets the full-screen moment, a later visit doesn't, and it can always be left (the owner, 2026-12-22)", () => {
  const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
  const page = read("js/passport.js"), moment = read("js/passport/moment.js"), html = read("passport.html");
  assert.match(page, /if \(!slot \|\| result\.again\) return;\s*const first = Boolean\(result\.new_stamp\);/);
  assert.match(page, /if \(first\) \{\s*slot\.classList\.add\("awaits"\);/);
  assert.match(page, /catch \{[^}]*\$\("moment"\)\.close\(\);\s*\}\s*slot\.classList\.remove\("awaits"\);/, "if the show breaks, the stamp is still on the page");
  assert.ok(!/fetch\(|\.rpc\(|localStorage/.test(moment), "it sends and keeps nothing");
  assert.match(moment, /if \(still\) \{\s*ready = true;[\s\S]{0,80}\} else \{[\s\S]{0,80}requestAnimationFrame/, "Reduce Motion never starts the animation");
  for (const [, part] of moment.matchAll(/\bel\.([a-z]+)\b/g)) assert.ok(html.includes(`data-m="${part}"`), part);
});

test("the moment's words are read out whole, XP only when it's known, and the shake dies away", () => {
  assert.equal(momentWords("Kent", 1, 40), "New rink: Kent. 1 rink in your passport. 40 XP.");
  assert.equal(momentWords("Kent", 3, null), "New rink: Kent. 3 rinks in your passport.");
  assert.equal(momentWords("Kent", 3, 0), "New rink: Kent. 3 rinks in your passport.");
  for (let t = 0; t < 12; t += 0.01) {
    const s = shakeAt(t);
    assert.ok(Math.abs(s.x) < 32 && Math.abs(s.y) < 32, "never past the edge the canvases reach");
  }
  assert.deepEqual(shakeAt(2), { x: 0, y: 0 });
  assert.deepEqual(shakeAt(8), { x: 0, y: 0 });
});
