/* The kiss and cry and the level: the page's numbers and level arithmetic match the database's rules (supabase/tests/xp.sql
   checks the database itself), and the scoreboard puts nothing on the page as markup. */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { levelFrom, levelCost, sessionNumbers, breakdown } from "../public/js/game/xp.js";
import { cachedInbox, rememberInbox, FRESH_MS } from "../public/js/game/inboxcache.js";

test("levels cost 100 + 50 x (n - 1), the same as the database", () => {
  assert.equal(levelCost(1), 100);
  assert.equal(levelCost(9), 500);
  assert.deepEqual(levelFrom(0), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFrom(99), { level: 1, into: 99, need: 100 });
  assert.deepEqual(levelFrom(100), { level: 2, into: 0, need: 150 });
  assert.deepEqual(levelFrom(360), { level: 3, into: 110, need: 200 }, "the same total as xp.sql's skater");
  assert.deepEqual(levelFrom(-5), { level: 1, into: 0, need: 100 });
});

const tries = (landed, fell = 0) => ({ landed, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell });

test("the scoreboard's lines come from the session itself, with a personal best measured against earlier sessions", () => {
  const before = [{ entries: [{ skillId: "spin", tries: null, stars: 3, target: null, note: "" }] }];
  const session = {
    minutes: 62,
    entries: [
      { skillId: "waltz", tries: tries(3, 2), stars: 0, target: { landed: 3, of: 5 }, note: "" },
      { skillId: "spin", tries: null, stars: 4, target: { stars: 4 }, note: "" },
      { skillId: "edge", tries: null, stars: 0, target: null, note: "just a note" },
    ],
  };
  assert.deepEqual(sessionNumbers(session, before), { minutes: 62, practiced: 2, landed: 3, tries: 5, met: 2, targets: 2, pb: { skillId: "spin", stars: 4 }, empty: false });
  assert.equal(sessionNumbers(session, []).pb, null, "a first rating isn't a personal best");
});

test("the XP breakdown adds up to the database's rule for a session", () => {
  const parts = { minutes: 60, practiced: 2, targets: 2, pbs: 1, solids: 1, firsts: 0, checked_in: false };
  const sum = breakdown(parts).reduce((n, [, xp]) => n + xp, 0);
  assert.equal(sum, 145, "the same session as xp.sql's today1");
  assert.deepEqual(breakdown(null), []);
});

test("the kiss and cry puts no markup and no style attributes on the page", () => {
  const src = readFileSync(new URL("../public/js/game/kisscry.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), "text only, through textContent and elements");
  assert.ok(!/setAttribute\("style"/.test(src));
  const page = readFileSync(new URL("../public/practice.html", import.meta.url), "utf8");
  assert.ok(!/style="/.test(page), "the security policy refuses style attributes");
});

import { JUMP_SKILL, SAME_JUMP, SAME_HOP } from "../public/js/celebrate/stamps.js";

test("the database's jump list matches the page's, so a first landed jump pays once across Jump Lab and the log", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0077_every_level.sql", import.meta.url), "utf8");
  const pairs = [...sql.matchAll(/when '([a-z0-9.-]+)' then '([a-z-]+)'/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(Object.fromEntries(pairs), { ...Object.fromEntries(Object.entries(JUMP_SKILL).map(([j, id]) => [id, j])), ...SAME_JUMP, ...SAME_HOP });
});

import { REWARDS, xpTo, inkFor } from "../public/js/game/rewards.js";
import { TROPHIES, trophyPic, progressText } from "../public/js/game/badges.js";

const SQL80 = readFileSync(new URL("../supabase/migrations/0080_level_road.sql", import.meta.url), "utf8");

test("the level road's rewards are the database's, in its order", () => {
  const rows = [...SQL80.matchAll(/^  \((\d+), '([a-z]+)', '([^']+)', '([^']+)'\)[,;]$/gm)].map((m) => ({ level: +m[1], kind: m[2], name: m[3], value: m[4] }));
  assert.deepEqual(REWARDS, rows);
  for (const r of REWARDS.filter((x) => x.kind === "colour")) assert.match(r.value, /^#[0-9a-f]{6}$/);
});

test("XP to go on the level road follows the level costs", () => {
  const here = { level: 6, into: 150 };
  assert.equal(xpTo(7, here), 200);
  assert.equal(xpTo(8, here), 600);
  assert.equal(xpTo(10, here), 1550);
  assert.equal(xpTo(6, here), 0);
  assert.equal(inkFor("#f4c04e"), "#0e2347");
  assert.equal(inkFor("#a33b72"), "#fff");
});

test("every trophy the database has has its picture, and nothing else does", () => {
  const SQL102 = readFileSync(new URL("../supabase/migrations/0102_practice_hours.sql", import.meta.url), "utf8"); // the nine practice medals
  const ids = [...(SQL80 + SQL102).matchAll(/^    \(\d+, '([a-z0-9-]+)', '[^']+', '/gm)].map((m) => m[1]);
  assert.equal(ids.length, 51);
  assert.deepEqual([...ids].sort(), [...TROPHIES].sort());
  for (const id of ids) assert.ok(existsSync(new URL(`../public/img/trophies/${id}.webp`, import.meta.url)), id);
  assert.equal(trophyPic("../../evil"), "/img/trophies/challenge-5.webp", "an address is only ever one of ours");
  assert.equal(progressText("hours-10", 372, 600), "6h 12m of 10h");
  assert.equal(progressText("rinks-5", 3, 5), "3 of 5");
});

test("the bell builds its inbox from elements and text, never markup", () => {
  const src = readFileSync(new URL("../public/js/game/bell.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src));
  for (const f of ["../public/trophies.html", "../public/practice.html"]) {
    assert.ok(!/style="/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  }
  for (const f of ["index", "jumplab", "practice", "passport", "trophies", "account", "privacy"]) {
    const page = readFileSync(new URL(`../public/${f}.html`, import.meta.url), "utf8");
    /* The redesign (2026-12-03): Trophies is reached from the frame's "All" sheet, which lists it (tests/frame.test.js). */
    assert.ok(page.includes("/js/game/bell.js") && page.includes('src="/js/frame.js"'), `${f} has the bell and the frame, whose sheet links Trophies`);
  }
});

import { PICTURES, CHARMS } from "../public/js/profile/art.js";

test("profiles: the charms and pictures are the database's, and the drawings hold nothing but drawing", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0014_profiles.sql", import.meta.url), "utf8");
  const rows = [...sql.matchAll(/\('([a-z]+)', '([^']+)', (\d+|null), (null|'[a-z0-9-]+')\)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows.map(([id]) => id).sort(), Object.keys(CHARMS).sort());
  for (const [id, name] of rows) assert.equal(CHARMS[id].name, name, id);
  const pics = /picture in \(([^)]+)\)/.exec(sql)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(pics.sort(), Object.keys(PICTURES).sort());
  for (const art of [...Object.values(PICTURES), ...Object.values(CHARMS)]) {
    assert.match(art.svg, /^<svg [^>]*>[\s\S]*<\/svg>$/);
    assert.ok(!/<script|<foreignObject|\son[a-z]+=|href|javascript:|url\((?!#)/i.test(art.svg), "only shapes and colours");
  }
  for (const f of ["../public/js/profile.js", "../public/js/profile/art.js"]) {
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  }
  assert.ok(!/style="/.test(readFileSync(new URL("../public/profile.html", import.meta.url), "utf8")));
});

import { clubLink, joinFromHash } from "../public/js/friends/code.js";

test("clubs: invite links are our own site with an exact code, and the club pages put names and cues on the page as text only", () => {
  assert.equal(clubLink("ABCDEFGH23", "https://skate-lodge.vercel.app"), "https://skate-lodge.vercel.app/club#join=ABCDEFGH23");
  for (const bad of ["", "abcdefgh23", "ABCD<EF>23"]) assert.throws(() => clubLink(bad, "https://skate-lodge.vercel.app"), bad);
  assert.throws(() => clubLink("ABCDEFGH23", "https://evil.example/x"));
  assert.equal(joinFromHash("#join=ABCDEFGH23"), "ABCDEFGH23");
  for (const bad of ["#join=ABCDEFGH23&x", "#add=ABCDEFGH23", "#join=<b>"]) assert.equal(joinFromHash(bad), null, bad);
  for (const f of ["club.js", "coach.js", "from-coach.js", "account/coaches.js", "review.js"]) {
    const src = readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|setAttribute\("style"/.test(src), f);
  }
  for (const f of ["club", "coach", "practice", "account", "review"]) assert.ok(!/style="/.test(readFileSync(new URL(`../public/${f}.html`, import.meta.url), "utf8")), f);
  const sql = readFileSync(new URL("../supabase/migrations/0015_clubs.sql", import.meta.url), "utf8");
  assert.ok(/s\.date < today/.test(sql) && !/'rink_id'|rink_name/.test(sql.slice(sql.indexOf("function public.coach_view"), sql.indexOf("function public.give_homework"))), "the coach view never carries a rink and starts before today");
});

import { CARDS, cardFromHash } from "../public/js/skill/cards.js";

test("skill cards: each is a real skill, only an exact id is taken from the address, and text goes on the page as text", () => {
  const ids = new Set();
  for (const { file } of JSON.parse(readFileSync(new URL("../public/data/skills/index.json", import.meta.url), "utf8")).lists) {
    for (const l of JSON.parse(readFileSync(new URL(`../public/data/skills/${file}`, import.meta.url), "utf8")).levels) for (const s of l.skills) ids.add(s.id);
  }
  // Pose names, read from the files (they load three.js, which needs a browser): `name: {` at the start of a line.
  const names = new Set(["skater", "poses"].flatMap((f) => [...readFileSync(new URL(`../public/js/skill/${f}.js`, import.meta.url), "utf8").matchAll(/^\s+([a-zA-Z]+): \{/gm)].map((m) => m[1])));
  const hasPose = (p) => typeof p !== "string" || names.has(p.replace(/~$/, ""));
  for (const [id, c] of Object.entries(CARDS)) {
    assert.ok(ids.has(id), id);
    assert.ok(c.steps.every((s) => [null, "out", "in"].includes(s[2])), id);
    assert.ok(c.checked === null || (c.checked.by && c.checked.on), `${id}: who checked it, and when`);
    for (const k of c.keys) assert.ok(hasPose(k[1]) && hasPose((k[1] || {}).from || "stand"), `${id}: pose ${JSON.stringify(k[1])}`);
    for (const s of c.steps) {
      // What the step names at the top matches the edge and foot it lights.
      const named = s[4].toLowerCase().split(",")[0];
      const edge = /outside edge/.test(named) ? "out" : /inside edge/.test(named) ? "in" : null;
      if (edge) assert.equal(s[2], edge, `${id}: ${s[1]} names ${s[4]}`);
      const foot = /^left/.test(named) ? "l" : /^right/.test(named) ? "r" : null;
      if (foot && s[3] && s[3] !== "lr") assert.equal(s[3], foot, `${id}: ${s[1]} foot`);
    }
    for (const m of c.mistakes || []) for (const pic of [m[2], m[3]]) assert.ok(hasPose(pic[1].from || "stand"), `${id}: picture pose`);
  }
  assert.equal(cardFromHash("#id=pre-free-skate.waltz-jump"), "pre-free-skate.waltz-jump");
  for (const bad of ["#id=nope", "#id=<b>", "#id=pre-free-skate.waltz-jump&x", "", "#id=__proto__", "#id=constructor"]) assert.equal(cardFromHash(bad), null, bad);
  const src = readFileSync(new URL("../public/js/skill.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src));
  assert.ok(/prefers-reduced-motion/.test(src), "Reduce Motion is honoured");
  assert.ok(!/style="/.test(readFileSync(new URL("../public/skill.html", import.meta.url), "utf8")));
});

/* A sessionStorage stand-in. */
const tab = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test("the bell's kept inbox is given back only to the account it was kept for (never after signing out)", () => {
  const storage = tab();
  const box = { unread: 2, items: [{ key: "badge:first-session", new: true }] };
  rememberInbox("u1", box, { storage, now: 1000 });
  assert.deepEqual(cachedInbox("u1", { storage, now: 2000 }), box);
  assert.equal(cachedInbox(null, { storage, now: 2000 }), null, "signed out: nothing of the last account's");
  assert.equal(cachedInbox("u2", { storage, now: 2000 }), null, "another account signed in: not the last one's inbox");
  assert.equal(cachedInbox("u1", { storage, now: 1000 + FRESH_MS }), null, "kept for 2 minutes only");
  assert.equal(cachedInbox("u1", { storage, now: 500 }), null, "a clock moved back doesn't keep it longer");
  storage.setItem("skatelodge.bell.cache.v1", JSON.stringify({ at: 1000, data: box }));
  assert.equal(cachedInbox("u1", { storage, now: 2000 }), null, "one kept before this fix (no account) is never used");
  rememberInbox(null, null, { storage });
  assert.equal(storage.m.size, 0);
});

test("the bell uses the kept inbox only through the account check, and goes when no one is signed in", () => {
  const src = readFileSync(new URL("../public/js/game/bell.js", import.meta.url), "utf8");
  /* Only once the sign-in is finished, code and all (the separate review, 2026-12-04). */
  assert.match(src, /const readyAs = \(\) => \{\s*const s = storedSession\(\);\s*return s\?\.ready \? s\.user : null;\s*\};/);
  assert.match(src, /const cached = \(\) => cachedInbox\(readyAs\(\)\);/);
  assert.match(src, /const remember = \(data\) => rememberInbox\(readyAs\(\), data\);/);
  /* Another account's failed fetch doesn't open the sheet with the last account's inbox. */
  assert.match(src, /shownFor = readyAs\(\);[\s\S]*?else if \(readyAs\(\) !== shownFor\) \{[\s\S]{0,200}?return;\s*\}\s*open\(show, btn\);/);
  assert.ok(!/sessionStorage/.test(src), "no other way into the tab's storage");
  assert.match(src, /else if \(!signedInAs\(\)\) \{[\s\S]{0,200}?return btn\.remove\(\);/);
});

import { whenWhere } from "../public/js/game/xp.js";

test("the scoreboard names the weekday for the last seven days, and the date before that", () => {
  assert.equal(whenWhere("2026-12-26", "Cedar Ice Arena", "2026-12-26"), "Saturday at Cedar Ice Arena");
  assert.equal(whenWhere("2026-12-20", null, "2026-12-26"), "Sunday");
  assert.equal(whenWhere("2026-12-19", "Cedar Ice Arena", "2026-12-26"), "December 19 at Cedar Ice Arena", "a week ago today would say today's own name");
  assert.equal(whenWhere("2026-12-30", "", "2027-01-08"), "December 30, 2026");
});

test("a new buddy's egg is said to be where it is, in Trophies, and a first's card has your skater on it", () => {
  const k = readFileSync(new URL("../public/js/game/kisscry.js", import.meta.url), "utf8"), p = readFileSync(new URL("../public/js/practice.js", import.meta.url), "utf8");
  assert.match(k, /buddy: "Its egg is waiting in Trophies"/);
  assert.match(p, /skillId: entry\.skillId,\s*stamps: builtUp\(kind, built\)/, "a first in the log is drawn with your own skater doing it");
});
