/* The rink map (design/rink-map-final.html, approved 2026-12-12; the rules in SECURITY.md section 1; 0036_rink_map.sql):
   the page's own sums, what the page may and may not do, the database's rules as written, and the contrast of every text
   colour on the ice. The rules are tried for real by supabase/tests/map.sql in CI. Made-up rinks only. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as L from "../public/js/map/layout.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0036_rink_map.sql");
const PAGE = read("public/map.html");
const JS = read("public/js/map.js");
const VIEW = read("public/js/map/view.js");
const CSS = read("public/css/map.css");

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

test("your rink in the middle, nearby rinks on the rings (north up), farther ones as chips, nearest first", () => {
  const p = L.placeRinks(RINKS, RINKS[0]);
  assert.deepEqual(p.centre, { id: "harbor", name: "Harbor Point" });
  assert.deepEqual(p.near.map((r) => r.id), ["north", "east", "south"]);
  assert.deepEqual(p.far.map((r) => r.id), ["near2", "far2", "far1"], "a rink with no clear place on the rings is a chip, nearest first");
  const north = p.near.find((r) => r.id === "north");
  assert.ok(north.y < L.C.y && Math.abs(north.x - L.C.x) <= 1 && north.up, "due north is straight up");
  const east = p.near.find((r) => r.id === "east");
  assert.ok(east.x > L.C.x + 50, "due east is to the right (turned a little at most, to keep names apart)");
  const alone = L.placeRinks([RINKS[0], RINKS[2]], RINKS[0]).near[0];
  assert.ok(alone.x > L.C.x + 60 && Math.abs(alone.y - L.C.y) <= 15, "with only the middle in the way, due east is nearly straight right");
  for (const r of p.near) {
    const d = Math.hypot(r.x - L.C.x, r.y - L.C.y);
    assert.ok(d >= 40 && d <= L.OUTER, `${r.id} sits on the rings (${d.toFixed(0)})`);
    assert.ok(r.x >= 0 && r.x <= L.BOX.w && r.y >= 0 && r.y <= L.BOX.h);
  }
  /* No name sits on another rink or another name. */
  const boxes = p.near.map((r) => L.rinkBoxes(r.name, r.x, r.y, r.up));
  const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  boxes.forEach((a, i) => boxes.forEach((b, j) => {
    if (i < j) for (const x of a) for (const y of b) assert.ok(!hit(x, y), `${p.near[i].id} and ${p.near[j].id} overlap`);
  }));
  assert.ok(!JSON.stringify(p).includes("noplace"), "a rink with no location isn't drawn");
});

test("the rings use short names: the words every rink has are taken out", () => {
  assert.equal(L.mapName("Kent Valley Ice Centre"), "Kent Valley");
  assert.equal(L.mapName("Kraken Community Iceplex"), "Kraken");
  assert.equal(L.mapName("Sno-King Ice Arena Snoqualmie"), "Sno-King Snoqualmie");
  assert.equal(L.mapName("Ice Arena"), "Ice Arena", "never empty");
  assert.equal(L.mapName("A very long rink name that goes on"), "A very long name th…");
});

test("at most five rinks on the rings; the inner ring is 8 km", () => {
  /* Nine rinks 6 to 22 km away, all the way round. */
  const many = [RINKS[0], ...Array.from({ length: 9 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 9, km = 6 + i * 2;
    return { id: `r${i}`, name: `Rink ${i}`, lat: 47.5 + 0.009 * km * Math.cos(a), lng: -122.3 + 0.0133 * km * Math.sin(a) };
  })];
  const p = L.placeRinks(many, many[0]);
  assert.equal(p.near.length, L.MAX_NEAR);
  assert.equal(p.far.length, 4);
  assert.equal(Math.round(L.ringRadius(L.INNER_KM)), L.INNER);
  assert.ok(L.ringRadius(L.NEAR_KM) < L.OUTER);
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

test("the tag under a rink: the session on now, else the next one today, else nothing", () => {
  assert.equal(L.sessionTag(S, "harbor", { date: "2026-12-12", time: "19:10" }), "Freestyle till 8:45");
  assert.equal(L.sessionTag(S, "harbor", { date: "2026-12-12", time: "20:50" }), "Public at 9");
  assert.equal(L.sessionTag(S, "harbor", { date: "2026-12-12", time: "23:00" }), "");
  assert.equal(L.sessionTag(S, "east", { date: "2026-12-12", time: "19:40" }), "Session till 9", "a kind not on the list is never shown as written");
  assert.equal(L.sessionTag(null, "harbor", { date: "2026-12-12", time: "19:00" }), "");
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
  for (const [f, src] of [["map.js", JS], ["map/view.js", VIEW], ["map/layout.js", read("public/js/map/layout.js")]]) {
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/, f);
    assert.doesNotMatch(src, /\(\?<[=!]/, `${f}: no lookbehind (older Safari)`);
    assert.doesNotMatch(src, /setAttribute\("style"|\.style\./, `${f}: no inline styles (the security policy)`);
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
  assert.match(JS, /const due = \(\) => document\.visibilityState === "visible" && map && Date\.now\(\) - lastLoad >= EVERY;/);
  assert.match(JS, /addEventListener\("visibilitychange", \(\) => \{\s+if \(due\(\)\) load\(\);/);
  assert.match(JS, /async function load\(\) \{\s+lastLoad = Date\.now\(\);/);
  assert.equal(JS.match(/gameCall\("rink_map"\)/g).length, 1, "one place looks at the map");
});

test("the check-in sheet starts on approved friends, has Just me one tap away, and offers everyone only to 18 and over", () => {
  const sheet = JS.slice(JS.indexOf("function checkInSheet"), JS.indexOf("/* ---------- tap a rink"));
  assert.ok(sheet.indexOf('["friends", "Friends I share with"') < sheet.indexOf('["me", "Just me"'), "approved friends first");
  assert.match(sheet, /r\.checked = value === "friends";/);
  assert.match(sheet, /if \(offersEveryone\(map\)\) options\.push\(\["everyone", "Everyone sharing"/, "hidden, not greyed, while switched off");
  assert.doesNotMatch(sheet, /disabled[^;]*everyone|everyone[^;]*disabled/);
  assert.match(sheet, /if \(map\?\.me\) await gameCall\("end_presence"\);\s+if \(who === "me"\)/, "an older \"I am here\" ends first, never stretched");
  assert.match(sheet, /gameCall\("start_presence", \{ p_rink: rink\.id, p_audience: who, p_status: stSel\.value, p_minutes: mins, p_lat/);
});

test("tap a rink asks the database who is there, and every person has Block and Report from the existing sheet", () => {
  assert.match(JS, /gameCall\("who_is_here", \{ p_rink: id \}\)/);
  assert.match(JS, /openPersonMenu\(p\.username, opener, \[\], \{ open, onDone: \(\) => load\(\) \}\)/);
  assert.match(JS, /block\.addEventListener\("click", safety\("block"\)\)/);
  assert.match(JS, /report\.addEventListener\("click", safety\("report"\)\)/);
  const menu = read("public/js/safety/menu.js");
  assert.match(menu, /if \(open === "report"\) report\(\);\s+else start\(\);/);
  assert.match(menu, /if \(open === "block"\) blockIt\(\);/);
  assert.match(JS, /gameCall\("end_presence"\)/, "End now");
});

test("counts only while sharing with everyone; faces only while sharing", () => {
  assert.match(VIEW, /const faces = sharing \? people\.slice\(0, 3\) : \[\];/);
  assert.match(VIEW, /if \(mode === "everyone"\) g\.push\(count\(/);
  assert.match(VIEW, /const tag = sharing \? tags\.get\(r\.id\) : "";/);
});

test("nothing moves, and Reduce Motion turns off even the buttons' press", () => {
  assert.doesNotMatch(CSS, /@keyframes|animation:\s*(?!none)[a-z]|transition:\s*(?!none)[a-z]/);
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

test("every text colour is at least 4.5 to 1 on what it sits on, the ice included", () => {
  const v = Object.fromEntries([...CSS.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  /* The lightest the ice gets: its light middle, with the frost ring's glow over it at a quarter. */
  const ice = v["rm-ice-a"], frost = mix(v["rm-ice-a"], v["rm-frost"], 0.25);
  const pairs = [
    ["names on the ice", v["rm-ink"], ice], ["names on the frost ring", v["rm-ink"], frost],
    ["names in their halo", v["rm-ink"], v["rm-halo"]], ["tags in their halo", v["rm-mute"], v["rm-halo"]],
    ["tags on the ice", v["rm-mute"], ice], ["tags on the night", v["rm-mute"], v["rm-ice-b"]],
    ["words on cards", v["rm-ink"], v.card], ["quiet words on cards", v["rm-mute"], v.card], ["quiet words on chips", v["rm-mute"], v.chip],
    ["counts", v["rm-acc-text"], v["rm-soft"]], ["the big card's words", v["rm-soft-ink"], v["rm-hero-b"]],
    ["the big card's small words", v["rm-soft-mute"], v["rm-hero-a"]], ["the big card's small words, other end", v["rm-soft-mute"], v["rm-hero-b"]],
    ["the big card's number", v["rm-acc-text"], v["rm-hero-a"]], ["Check in", v["rm-on-accent"], v["rm-accent"]],
    ["End now and Report", v["rm-red"], v["rm-red-soft"]], ["Block", v["rm-ink"], v.chip],
  ];
  for (const [what, fg, bg] of pairs) {
    assert.ok(fg && bg, `${what}: both colours are in map.css`);
    assert.ok(ratio(fg, bg) >= 4.5, `${what}: ${fg} on ${bg} is ${ratio(fg, bg).toFixed(2)} to 1`);
  }
  assert.match(CSS, /\.rm-name, \.rm-tag, \.rm-km \{ paint-order: stroke; stroke: var\(--rm-halo\);/);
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
