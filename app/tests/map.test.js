/* The rink map (design/rink-map-night.jpg, the owner's yes 2026-12-24; the rules in SECURITY.md section 1;
   0036_rink_map.sql): the page's own sums, what the page may and may not do, the database's rules as written, and the
   contrast of the words over the picture. The rules are tried for real by supabase/tests/map.sql in CI. Made-up rinks only. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as L from "../public/js/map/layout.js";
import * as G from "../public/js/map/ground.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0036_rink_map.sql");
const PAGE = read("public/map.html");
const JS = read("public/js/map.js");
const VIEW = read("public/js/map/view.js");
const CSS = read("public/css/map.css");
const SOUND = read("public/js/map/sound.js");
const ICE = read("public/js/map/ice.js");

/* Made-up rinks around a made-up middle (about 47.5 N). 0.009 degrees of latitude is about 1 km. */
const RINKS = [
  { id: "harbor", name: "Harbor Point", lat: 47.5, lng: -122.3 },
  { id: "north", name: "North Shore", lat: 47.5 + 0.009 * 5, lng: -122.3 },
  { id: "east", name: "Cedar Hollow", lat: 47.5, lng: -122.3 + 0.0133 * 12 },
  { id: "south", name: "Fern Lake", lat: 47.5 - 0.009 * 20, lng: -122.3 },
  { id: "near2", name: "Tidewater", lat: 47.5 + 0.009 * 5.2, lng: -122.3 + 0.001 },
  { id: "far1", name: "Juniper Ice", lat: 47.5 + 0.009 * 60, lng: -122.3 },
  { id: "far2", name: "Bayview", lat: 47.5 - 0.009 * 40, lng: -122.3 },
  { id: "noplace", name: "No location" },
];

/* ---------- where the rinks go ---------- */

test("every rink stands on the small land where it really is, and none covers another", () => {
  const real = JSON.parse(read("data/rinks.json")), all = (real.rinks || real).filter((r) => Number.isFinite(r.lat)), at = G.standing(all);
  assert.equal(at.size, all.length);
  const ids = [...at.keys()];
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
    const [p, q] = [at.get(a), at.get(b)];
    assert.ok(Math.abs(p[0] - q[0]) > 9 || Math.abs(p[1] - q[1]) > 5, `${a} and ${b} have room`);
  }));
  const by = Object.fromEntries(all.map((r) => [r.id, r]));
  /* North is up the picture and east to the right, for rinks well apart. */
  assert.ok(at.get("everett")[1] < at.get("kent")[1] && at.get("bremerton")[0] < at.get("snoking-snoqualmie")[0], "north is far, east is right");
  assert.ok(by.everett.lat > by.kent.lat);
});

test("the land's file opens: heights, trees and lights, all on the map", () => {
  const z = gunzipSync(readFileSync(new URL("../public/models/sound.bin", import.meta.url))), d = G.unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.length));
  assert.equal(d.heights.length, (G.GRID.NX + 1) * (G.GRID.NZ + 1));
  assert.ok(d.heights.every(Number.isFinite) && d.trees.length > 1000 && d.lights.length > 100);
});

test("the list goes nearest first from your rink, and leaves out a rink with no location", () => {
  assert.deepEqual(L.nearFirst(RINKS, RINKS[0]).map((r) => r.id), ["harbor", "north", "near2", "east", "south", "far2", "far1"]);
  assert.equal(L.nearFirst(RINKS, null).length, 7);
  assert.deepEqual(L.nearFirst(null, null), []);
});

test("names go under their rinks, and move to a side when another name or a friend's face is in the way", () => {
  const spot = (id, x, y, more) => ({ id, x, y, low: y + 20, half: 45, w: 80, h: 36, pin: null, ...more });
  const one = L.sides([spot("a", 200, 200)]);
  assert.equal(one.get("a"), "below");
  /* b sits right under a: a's name can't go below. */
  const two = L.sides([spot("a", 200, 200), spot("b", 200, 245)]);
  assert.equal(two.get("b"), "below");
  assert.notEqual(two.get("a"), "below");
  assert.notEqual(L.sides([spot("a", 200, 200, { pin: { w: 60, h: 60 } }), spot("b", 200, 245)]).get("a"), "above", "never over its own friends' faces");
});

test("the map uses short names: the words every rink has are taken out", () => {
  assert.equal(L.mapName("Kent Valley Ice Centre"), "Kent Valley");
  assert.equal(L.mapName("Kraken Community Iceplex"), "Kraken");
  assert.equal(L.mapName("Sno-King Ice Arena Snoqualmie"), "Snoqualmie");
  assert.equal(L.mapName("Ice Arena"), "Ice Arena", "never empty");
  assert.equal(L.mapName("A very long rink name that goes on"), "A very long name th…");
});

test("the middle is the rink you share at, else the last one this phone checked in at, else the middle one; never the phone's location", () => {
  assert.equal(L.centreRink(RINKS, { sharingAt: "east", lastId: "north" }).id, "east");
  assert.equal(L.centreRink(RINKS, { lastId: "north" }).id, "north");
  assert.equal(L.centreRink(RINKS, { lastId: "nowhere" }).id, "harbor");
  assert.equal(L.centreRink([], {}), null);
  assert.doesNotMatch(read("public/js/map/layout.js"), /geolocation|whereAmI/);
});

/* ---------- session tags, and how long "I am here" lasts ---------- */

const S = [
  { rinkId: "harbor", date: "2026-12-12", start: "18:00", end: "20:45", kind: "freestyle" },
  { rinkId: "harbor", date: "2026-12-12", start: "21:00", end: "22:30", kind: "public" },
  { rinkId: "harbor", date: "2026-12-13", start: "06:00", end: "07:00", kind: "public" },
  { rinkId: "east", date: "2026-12-12", start: "19:30", end: "21:00", kind: "<b>odd</b>" },
];

test("a rink's session: the one on now, else the next one today, else nothing", () => {
  assert.deepEqual(L.sessionNow(S, "harbor", { date: "2026-12-12", time: "19:10" }), { kind: "Freestyle", when: "Until 8:45" });
  assert.deepEqual(L.sessionNow(S, "harbor", { date: "2026-12-12", time: "20:50" }), { kind: "Public", when: "At 9" });
  assert.equal(L.sessionNow(S, "harbor", { date: "2026-12-12", time: "23:00" }), null);
  assert.deepEqual(L.sessionNow(S, "east", { date: "2026-12-12", time: "19:40" }), { kind: "Session", when: "Until 9" }, "a kind not on the list is never shown as written");
  assert.equal(L.sessionNow(null, "harbor", { date: "2026-12-12", time: "19:00" }), null);
});

test("\"I am here\" lasts to 15 minutes after the session on now, else 2 hours, from 15 minutes to 3 hours", () => {
  assert.equal(L.minutesToStay(S, "harbor", { date: "2026-12-12", time: "19:45" }), 75);
  assert.equal(L.minutesToStay(S, "harbor", { date: "2026-12-12", time: "18:00" }), 180);
  assert.equal(L.minutesToStay(S, "harbor", { date: "2026-12-12", time: "23:00" }), 120);
  assert.equal(L.minutesToStay(S, "harbor", { date: "2026-12-12", time: "20:44" }), 16);
});

/* ---------- what the page shows from the database's answer ---------- */

test("not sharing shows rinks only; friends shows faces; everyone (18 and over) shows counts too", () => {
  assert.equal(L.mapMode(null), "off");
  assert.equal(L.mapMode({ on: false }), "off");
  assert.equal(L.mapMode({ on: true, me: null, adult: true }), "none");
  assert.equal(L.mapMode({ on: true, me: { rink: "harbor", audience: "friends" }, adult: true }), "friends");
  assert.equal(L.mapMode({ on: true, me: { rink: "harbor", audience: "everyone" }, adult: true, everyone: true }), "everyone");
  assert.equal(L.mapMode({ on: true, me: { rink: "harbor", audience: "everyone" }, adult: false, everyone: true }), "friends", "never counts for under 18");
  /* "Friends only for now" (the owner, 2026-12-12): with "everyone" switched off, no counts and no strangers' faces. */
  assert.equal(L.mapMode({ on: true, me: { rink: "harbor", audience: "everyone" }, adult: true, everyone: false }), "friends");
  assert.equal(L.mapMode({ on: true, me: { rink: "harbor", audience: "everyone" }, adult: true }), "friends", "missing means off");
  assert.equal(L.offersEveryone({ on: true, adult: true, everyone: false }), false);
  assert.equal(L.offersEveryone({ on: true, adult: true }), false);
  assert.equal(L.offersEveryone({ on: true, adult: false, everyone: true }), false);
  assert.equal(L.offersEveryone({ on: true, adult: true, everyone: true }), true);
});

test("people are kept only when shaped right: a username, a colour, a status from the menu", () => {
  const m = L.peopleByRink([
    { rink: "harbor", username: "pine_spin", colour: "#b49cff", status: "jumps", friend: true },
    { rink: "harbor", username: "<img src=x>", colour: "#ffffff", status: "jumps" },
    { rink: "east", username: "lutz_lane", colour: "red; background:url(x)", status: "typed words" },
    { username: "no_rink" },
    null,
  ]);
  assert.deepEqual(m.get("harbor"), [{ username: "pine_spin", colour: "#b49cff", status: "jumps", friend: true }]);
  assert.deepEqual(m.get("east"), [{ username: "lutz_lane", colour: "#8fd0ff", status: "skating", friend: false }]);
  assert.equal(m.size, 2);
});

test("the status menu is the database's list, in words", () => {
  const db = SQL.match(/check \(status in \(([^)]*)\)\)/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  const fn = SQL.match(/coalesce\(p_status, ''\) in \(([^)]*)\)/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual([...L.STATUSES.map(([v]) => v)].sort(), [...db].sort());
  assert.deepEqual([...fn].sort(), [...db].sort());
  for (const [, words] of L.STATUSES) assert.match(words, /^[A-Z][a-z ]+$/);
});

/* ---------- the page ---------- */

test("the page builds everything with text, never markup, and has no style attributes or lookbehind", () => {
  for (const [f, src] of [["map.js", JS], ["map/view.js", VIEW], ["map/layout.js", read("public/js/map/layout.js")], ["map/sound.js", SOUND], ["map/ice.js", ICE]]) {
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/, f);
    assert.doesNotMatch(src, /\(\?<[=!]/, `${f}: no lookbehind (older Safari)`);
    assert.doesNotMatch(src.replaceAll('.style.setProperty("--', "").replaceAll(".style.setProperty(k, ", ""), /setAttribute\("style"|\.style\b/, `${f}: only a place on the picture (--x, --y) is set from code`);
  }
  assert.doesNotMatch(PAGE, /style="|<style|<script>/);
});

test("location is read only when Check in is tapped, and the one reading is sent only to start sharing", () => {
  assert.equal(JS.match(/whereAmI\(\)/g).length, 1);
  const tap = JS.slice(JS.indexOf('$("rm-check").addEventListener("click"'), JS.indexOf("function checkInSheet"));
  assert.match(tap, /reading = await whereAmI\(\);/);
  assert.match(tap, /reading = null;/);
  assert.match(JS, /gameCall\("check_in", \{ p_rink: String\(rink\.id\)\.slice\(0, 40\) \}\)/);
  /* The reading's three numbers go once, to start_presence only, and are dropped after. */
  assert.equal(JS.match(/reading\.latitude/g).length, 1);
  assert.equal(JS.match(/p_lat:/g).length, 1);
  assert.match(JS, /p_lat: fix\?\.lat, p_lng: fix\?\.lng, p_accuracy: fix\?\.accuracy \}\);/);
  assert.match(JS, /fix = null;\s+dialog\.remove\(\);/);
  assert.doesNotMatch(JS, /watchPosition|localStorage\.setItem\([^)]*fix|sessionStorage\.setItem\([^)]*fix/);
});

test("the map is looked at no more than once a minute while it's open, coming back to the tab included", () => {
  assert.match(JS, /const EVERY = 60000;/);
  assert.match(JS, /const due = \(every = EVERY\) => document\.visibilityState === "visible" && !over && Date\.now\(\) - lastLoad >= every;/);
  assert.match(JS, /addEventListener\("visibilitychange", back\);/);
  assert.match(JS, /const back = \(\) => \{[^}]*if \(due\(\)\) load\(\);\s+\};/);
  assert.match(JS, /async function load\(\) \{\s+const look = \+\+turn;\s+looks\+\+;[^\n]*\s+lastLoad = Date\.now\(\);/);
  assert.equal(JS.match(/gameCall\("rink_map"\)/g).length, 1, "one place looks at the map");
});

test("the check-in sheet starts on approved friends, has Just me one tap away, and offers everyone only to 18 and over", () => {
  const sheet = JS.slice(JS.indexOf("function checkInSheet"), JS.indexOf("/* ---------- tap a rink"));
  assert.ok(sheet.indexOf('["friends", "Friends I share with"') < sheet.indexOf('["me", "Just me"'), "approved friends first");
  assert.match(sheet, /r\.checked = value === "friends";/);
  assert.match(sheet, /if \(offersEveryone\(map\)\) options\.push\(\["everyone", "Everyone sharing"/, "hidden, not greyed, while switched off");
  assert.doesNotMatch(sheet, /disabled[^;]*everyone|everyone[^;]*disabled/);
  assert.match(sheet, /const ended = map\?\.me \? await gameCall\("end_presence"\) : \{ ok: true \};\s+if \(ended\?\.ok\) notSharing\(\);\s+if \(who === "me"\)/, "an older \"I am here\" ends first, never stretched");
  assert.match(sheet, /gameCall\("start_presence", \{ p_rink: rink\.id, p_audience: who, p_status: stSel\.value, p_minutes: mins, p_lat/);
});

test("tap a rink asks the database who is there, and every person has Block and Report from the existing sheet", () => {
  assert.match(JS, /gameCall\("who_is_here", \{ p_rink: id \}\)/);
  assert.match(JS, /const safety = \(p, opener\) => openPersonMenu\(p\.username, opener, \[\], \{ onDone: \(what\) => \{/);
  assert.match(JS, /personRow\(p, \{ since: p\.since, onPerson: safety \}\)/, "every row");
  assert.match(VIEW, /b\.addEventListener\("click", \(\) => onPerson\(p, b\)\);/);
  assert.match(VIEW, /Block or report`\);/, "and says so to a screen reader");
  const menu = read("public/js/safety/menu.js");
  assert.match(menu, /if \(open === "report"\) report\(\);\s+else start\(\);/);
  assert.match(menu, /if \(open === "block"\) blockIt\(\);/);
  assert.match(JS, /\$\("rm-end"\)\.addEventListener\("click", async \(\) => \{\s+\$\("rm-end"\)\.disabled = true;\s+const r = await gameCall\("end_presence"\)/, "Stop");
});

test("people only while sharing: none are looked for, drawn or dressed otherwise", () => {
  assert.match(JS, /mapMode\(map\) === "none" \? new Map\(\) : peopleByRink\(map\.people\)/);
  assert.match(JS, /if \(mapMode\(map\) === "none" \|\| names\.every/, "clothes");
  assert.match(JS, /if \(mode !== "none"\) lookAgain\(id\);/);
  assert.match(JS, /\(p\.friend \? \{ \.\.\.p, \.\.\.worn\.get\(p\.username\) \} : p\)/, "only a friend's skater is drawn");
  assert.match(VIEW, /if \(p\.friend\) \{\s+say\.href = `\/messages#u=/, "a message only to a friend");
  /* Since when: only what who_checked_in sends, which is only the skaters who chose to show it (0050). */
  assert.equal(JS.match(/who_checked_in/g).length, 1);
  assert.doesNotMatch(JS + VIEW, /arrived|last seen|visits\b/i);
});

test("the pictures know rinks and clothes, never who may be seen: they ask nobody for anything but our own files", () => {
  for (const [f, src] of [["sound.js", SOUND], ["ice.js", ICE]]) assert.doesNotMatch(src, /gameCall|supabase|geolocation|localStorage|sessionStorage|https?:/, f);
  assert.deepEqual([...SOUND.matchAll(/fetch\("([^"]+)"/g)].map((m) => m[1]), ["/models/sound.bin"]);
  assert.doesNotMatch(SOUND, /username|friend/);
  assert.match(JS, /\.catch\(\(\) => \{\s+noPicture = true;\s+if \(map\) draw\(\);/, "without a picture, the list does the job");
});

test("Reduce Motion: no flying, no swaying, no fades", () => {
  assert.match(SOUND, /if \(reduce\(\) \|\| document\.hidden\) \{\s+move = null;\s+Object\.assign\(eye, to\);/);
  assert.match(SOUND, /slide = reduce\(\) \? null : by;/);
  assert.match(SOUND, /if \(!reduce\(\)\) \{\s+eye\.k = 1\.22;/);
  assert.match(ICE, /const go = !reduce\.matches && on\.length > 0;/);
  assert.match(CSS, /@media \(prefers-reduced-motion: reduce\) \{\s+body\.rm-page \*, body\.rm-page \*::before, body\.rm-page \*::after \{ transition: none !important; animation: none !important; \}/);
});

/* Contrast by the usual formula. */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => {
  const [r, g, b] = hex(h).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a, b, t) => `#${hex(a).map((c, i) => Math.round(c + (hex(b)[i] - c) * t).toString(16).padStart(2, "0")).join("")}`;

test("the words over the picture are at least 4.5 to 1 on what they sit on", () => {
  const land = "#8792ea", /* the lightest the land gets */ over = (rgb, a) => mix(land, `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`, a);
  const glass = CSS.match(/\.rm-here \{[^}]*background: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/), card = over(glass.slice(1, 4).map(Number), Number(glass[4]));
  const note = CSS.match(/\.rm-msg \{[^}]*background: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/), said = over(note.slice(1, 4).map(Number), Number(note[4]));
  const quiet = CSS.match(/\.rm-here \.rm-g small \{ color: (#[0-9a-f]{6}); \}/)[1];
  for (const [what, fg, bg] of [["where you are", "#ffffff", card], ["until when", quiet, card], ["Stop", "#ffffff", mix(card, "#ffffff", 0.2)], ["a note", "#ffffff", said], ["a name in its shadow", "#ffffff", mix(land, "#060930", 0.75)], ["a name tag", "#12162b", "#ffffff"]]) {
    assert.ok(ratio(fg, bg) >= 4.5, `${what}: ${fg} on ${bg} is ${ratio(fg, bg).toFixed(2)} to 1`);
  }
  assert.match(CSS, /\.rm-words \{[^}]*text-shadow: 0 1px 2px rgba\(6, 9, 48, 0\.95\), 0 0 7px rgba\(6, 9, 48, 0\.9\)/);
});

test("the map is in the menu, the page is reachable, and Friends asks, approves and ends sharing", async () => {
  const { PAGES, pageForPath } = await import("../public/js/frame/pages.js");
  assert.ok(PAGES.some((p) => p.id === "map" && p.path === "/map"));
  assert.equal(pageForPath("/map"), "map");
  const fr = read("public/js/friends/mate.js") + read("public/js/friends.js");
  for (const fn of ["ask_rink_share", "answer_rink_share", "end_rink_share", "my_rink_sharing"]) assert.match(fr, new RegExp(`"${fn}"`), fn);
  assert.match(read("public/js/friends/mate.js"), /sh\.on !== true/, "hidden while the map is switched off");
});

/* ---------- the database's rules, as written (tried for real in supabase/tests/map.sql) ---------- */

test("0036: the tables are closed to the API; every function checks the caller and runs with a fixed search path", () => {
  assert.match(SQL, /revoke all on public\.rink_share_asks, public\.rink_shares, public\.rink_presence, public\.rink_map_limits from public, anon, authenticated;/);
  assert.doesNotMatch(SQL, /create policy|grant (select|insert|update|delete)/);
  const fns = [...SQL.matchAll(/create function public\.(\w+)\(/g)].map((m) => m[1]);
  assert.ok(fns.length >= 14);
  for (const m of SQL.matchAll(/create function public\.(\w+)\([\s\S]*?\n\$\$;/g)) {
    if (/security definer/.test(m[0])) assert.match(m[0], /security definer\s+set search_path = ''/, m[1]);
  }
  for (const fn of ["ask_rink_share", "answer_rink_share", "end_rink_share", "my_rink_sharing", "start_presence", "end_presence", "set_map_status", "rink_map", "who_is_here"]) {
    const body = SQL.slice(SQL.indexOf(`create function public.${fn}(`), SQL.indexOf("$$;", SQL.indexOf(`create function public.${fn}(`)));
    assert.match(body, /perform public\.ready_or_stop\(\);/, `${fn} stops before two-step sign-in, without a profile, or when paused`);
    assert.match(SQL, new RegExp(`grant execute on function [^;]*public\\.${fn}\\(`), `${fn} is for signed-in skaters`);
  }
  for (const fn of ["map_visible", "rink_sharing", "forget_old_presence", "rink_map_on"]) {
    assert.match(SQL, new RegExp(`revoke execute on function [^;]*public\\.${fn}\\([^;]*from public, anon, authenticated;`), `${fn} is for the functions only`);
  }
});

test("0036: who may be seen is decided in one place, by SECURITY.md section 1", () => {
  const vis = SQL.slice(SQL.indexOf("create function public.map_visible("), SQL.indexOf("$$;", SQL.indexOf("create function public.map_visible(")));
  assert.match(vis, /cross join mine m/, "nobody at all unless the caller is sharing");
  assert.match(vis, /m\.audience = 'everyone' and m\.adult and o\.audience = 'everyone' and op\.age_band = '18\+'\s+and public\.rink_map_everyone_on\(\)\) as everyone/, "everyone: 18 and over on both sides, and only while switched on");
  assert.match(vis, /public\.rink_sharing\(me, o\.user_id\) as friend/, "or an approved friend");
  assert.match(vis, /not public\.is_blocked_between\(me, o\.user_id\)/, "never blocked either way");
  assert.match(vis, /op\.closed_at is null/, "never a paused account");
  assert.match(vis, /o\.until > now\(\)/, "never anything that has ended");
  assert.match(SQL, /select exists \(select 1 from public\.rink_shares s where s\.a = least\(x, y\) and s\.b = greatest\(x, y\)\) and public\.are_friends\(x, y\);/);
  /* The map and the tap both use it, and return no ids and no times of anyone else. */
  for (const fn of ["rink_map", "who_is_here"]) {
    const body = SQL.slice(SQL.indexOf(`create function public.${fn}(`), SQL.indexOf("$$;", SQL.indexOf(`create function public.${fn}(`)));
    assert.match(body, /from public\.map_visible\(me\) v/);
    assert.doesNotMatch(body, /'user_id'|'id'|'at'|'since'/);
  }
});

test("0036: \"I am here\" needs a check-in at that rink in 45 minutes, everyone is 18 and over, at most 3 hours, and it is forgotten", () => {
  const start = SQL.slice(SQL.indexOf("create function public.start_presence("), SQL.indexOf("$$;", SQL.indexOf("create function public.start_presence(")));
  assert.match(start, /c\.user_id = me and c\.rink_id = v_rink and c\.at > now\(\) - interval '45 minutes'/);
  /* The server answers yes or no from the phone's one reading, and keeps nothing of it. */
  assert.match(start, /not \(p_accuracy between 0 and 500\)/);
  assert.match(start, /public\.km_between\(p_lat, p_lng, r\.lat, r\.lng\) > 0\.5 \+ least\(p_accuracy \/ 1000\.0, 0\.5\)/);
  assert.match(start, /if p_audience = 'everyone' then\s+return jsonb_build_object\('ok', false, 'why', 'place'\);/, "no location, no everyone");
  const startCode = start.split("\n").filter((l) => !/^\s*--/.test(l)).join("\n");
  assert.equal(startCode.match(/p_lat/g).length, 4, "p_lat only declared, range-checked and compared");
  assert.doesNotMatch(startCode, /raise[^;]*p_l(at|ng)|insert[^;]*p_l(at|ng)|update[^;]*p_l(at|ng)|'lat'|'lng'/, "never stored, raised or returned");
  for (const t of ["rink_presence", "rink_map_limits"]) {
    const body = SQL.match(new RegExp(`create table public\\.${t} \\(([\\s\\S]*?)\\n\\);`))[1];
    assert.doesNotMatch(body, /lat|lng|accuracy/, `${t} keeps no coordinates`);
  }
  /* Limits: one at a time, 3 starts and 4 hours of everyone a day, never extended. */
  assert.match(start, /'why', 'already'/);
  assert.match(start, /if lim\.starts >= 3 then/);
  assert.match(start, /if 240 - lim\.everyone_minutes < 15 then/);
  assert.match(start, /mins := least\(mins, 240 - lim\.everyone_minutes\);/);
  assert.match(start, /pg_advisory_xact_lock\(hashtextextended\('presence:'/);
  /* Looking is limited: 60 looks in 10 minutes, in one statement. */
  const look = SQL.slice(SQL.indexOf("create function public.map_look_ok("), SQL.indexOf("$$;", SQL.indexOf("create function public.map_look_ok(")));
  assert.match(look, /or l\.looks < 60\)/);
  assert.match(look, /interval '10 minutes'/);
  for (const fn of ["rink_map", "who_is_here"]) {
    const body = SQL.slice(SQL.indexOf(`create function public.${fn}(`), SQL.indexOf("$$;", SQL.indexOf(`create function public.${fn}(`)));
    assert.match(body, /if not public\.map_look_ok\(me\) then/, `${fn} counts looks`);
    assert.ok(body.indexOf("map_look_ok") < body.indexOf("map_visible"), `${fn} checks before it looks`);
  }
  assert.match(start, /p_audience = 'everyone' and not exists \(select 1 from public\.profiles p where p\.id = me and p\.age_band = '18\+'\)/);
  assert.match(start, /mins integer := least\(greatest\(coalesce\(p_minutes, 180\), 15\), 180\);/);
  assert.match(start, /v_until := least\(now\(\) \+ make_interval\(mins => mins\), checked \+ interval '3 hours'\);/);
  assert.match(SQL, /user_id uuid primary key references auth\.users on delete cascade,/, "one row per skater, gone with the account");
  assert.match(SQL, /delete from public\.rink_presence p\s+where p\.ctid in \(select o\.ctid from public\.rink_presence o where o\.until <= now\(\) for update skip locked\);/);
  assert.match(SQL, /cron\.schedule\('forget-old-presence', '\*\/5 \* \* \* \*'/);
  const code = SQL.split("\n").filter((l) => !/^\s*--/.test(l)).join("\n");
  assert.doesNotMatch(code, /started|arrived|visits|history/i, "nothing that would make a list of visits");
});

test("0036: sharing is friends only, ends silently, and goes with the friendship (a block ends that too)", () => {
  assert.match(SQL, /create trigger on_friends_gone after delete on public\.friends for each row execute function public\.on_friends_gone\(\);/);
  assert.match(SQL, /foreign key \(a, b\) references public\.friends \(a, b\) on delete cascade/, "sharing hangs on the friendship row itself (no race)");
  assert.match(SQL, /create trigger on_friends_new after insert on public\.friends/, "a new friendship starts with no old asks");
  assert.equal(SQL.match(/exception when foreign_key_violation then/g).length, 2, "a friendship removed mid-ask is no error to the skater");
  assert.match(SQL, /public\.are_friends\(me, target\) and not public\.is_blocked_between\(me, target\)/);
  const end = SQL.slice(SQL.indexOf("create function public.end_rink_share("), SQL.indexOf("$$;", SQL.indexOf("create function public.end_rink_share(")));
  assert.doesNotMatch(end, /insert|inbox|notify/i, "the other isn't told");
  for (const t of ["rink_share_asks", "rink_shares", "rink_presence", "rink_map_limits"]) {
    const body = SQL.match(new RegExp(`create table public\\.${t} \\(([\\s\\S]*?)\\n\\);`))[1];
    for (const line of body.split("\n").filter((l) => / uuid /.test(l))) assert.match(line, /references auth\.users on delete cascade/, `${t}: ${line.trim()}`);
  }
});

test("0036: \"everyone\" has its own switch, off: friends only for now", () => {
  assert.match(SQL, /values \('rink_map_everyone', false,/);
  assert.doesNotMatch(SQL, /update public\.kill_switches/, "the migration never turns a switch on");
  assert.match(SQL, /select coalesce\(\(select k\.enabled from public\.kill_switches k where k\.name = 'rink_map_everyone'\), false\)/);
  assert.match(SQL, /if p_audience = 'everyone' and not public\.rink_map_everyone_on\(\) then\s+return jsonb_build_object\('ok', false, 'why', 'everyone_off'\);/);
  assert.match(SQL, /if new\.name = 'rink_map_everyone' and not new\.enabled then\s+delete from public\.rink_presence p where p\.audience = 'everyone';/);
  assert.match(SQL, /'everyone', public\.rink_map_everyone_on\(\),/);
  assert.match(read("supabase/checks/ready.sql"), /k\.name = 'rink_map_everyone' and not k\.enabled/);
  assert.match(read("public/js/map.js"), /everyone_off: "/);
});

test("0036: the switch is off unless the owner turns it on; ending works with it off", () => {
  assert.match(SQL, /values \('rink_map', false,/);
  assert.match(SQL, /if new\.name = 'rink_map' and not new\.enabled then\s+delete from public\.rink_presence;/, "switching off ends every \"I am here\"");
  assert.match(SQL, /create trigger on_rink_map_switch after update of enabled on public\.kill_switches/);
  assert.match(SQL.slice(SQL.indexOf("create function public.map_visible(")), /and public\.rink_map_on\(\)/, "and the map shows nobody while it's off");
  assert.match(SQL, /coalesce\(\(select k\.enabled from public\.kill_switches k where k\.name = 'rink_map'\), false\)/);
  for (const fn of ["end_rink_share", "end_presence"]) {
    const body = SQL.slice(SQL.indexOf(`create function public.${fn}(`), SQL.indexOf("$$;", SQL.indexOf(`create function public.${fn}(`)));
    assert.doesNotMatch(body, /rink_map_on/, `${fn} works with the switch off`);
  }
  assert.match(read("supabase/checks/ready.sql"), /\(37, 'The rink map: sharing, "I am here" and its daily limits closed to the API/);
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/map\.sql/);
  const tests = readdirSync(new URL("../supabase/tests/", import.meta.url));
  assert.ok(tests.includes("map.sql"));
});

/* ---------- the safety review of the new map (2026-12-24) ---------- */

test("Stop, a block and the end time clear the page by themselves, before the next look", () => {
  const m = read("public/js/map.js"), stop = m.slice(m.indexOf('$("rm-end").addEventListener'), m.indexOf("/* A word over the button"));
  assert.ok(stop.indexOf("if (r?.ok) notSharing();") > 0 && stop.indexOf("notSharing()") < stop.indexOf("await load()"));
  assert.match(m, /function notSharing\(\) \{[^}]*Object\.assign\(map, \{ me: null, people: \[\] \}\);\s*times = null;\s*draw\(\);/);
  assert.match(m, /what === "block"\) map\.people = \(map\.people \|\| \[\]\)\.filter\(\(x\) => x\?\.username !== p\.username\)/);
  assert.match(m, /const back = \(\) => \{\s*if \(timeUp\(\)\) notSharing\(\);/);
});

test("only the newest look at the map may draw, and it keeps trying after a miss", () => {
  const m = read("public/js/map.js"), load = m.slice(m.indexOf("async function load()"), m.indexOf("const sinces"));
  assert.ok(load.indexOf("const look = ++turn;") > 0 && load.indexOf("looks++;") > 0);
  assert.ok(load.indexOf("if (look !== turn) return;") < load.indexOf("map = m;"));
  assert.match(m, /const due = [^\n]*!over && Date\.now\(\) - lastLoad >= every/);
  assert.match(m, /addEventListener\("pageshow", \(e\) => e\.persisted && location\.reload\(\)\)/);
});

test("a full rink draws at most the friends it has spots for, and gives back the ones it takes away", () => {
  const i = read("public/js/map/ice.js");
  assert.match(i, /filter\(\(p\) => p\.you \|\| left-- > 0\)/);
  assert.match(i, /s\.remove\(x\), drop\(x\)/);
});
