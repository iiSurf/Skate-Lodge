/* The practice log's rules (public/js/practice/log.js), the skill lists (public/data/skills/), and Jump Lab's ghost pick. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { cleanLog, emptyLog, targetMet, targetText, sessionFromPlan, keepFilled, draftDate, nextDraftDate, skillStats, landedPercent, safeCell, toCSV, totalTries, OUTCOMES } from "../public/js/practice/log.js";
import { buildSkills } from "../public/js/practice/skills.js";
import { programsOf, levelShort } from "../public/js/practice/picker.js";
import { bestOfEach } from "../public/js/jump/best.js";

const tries = (o = {}) => Object.fromEntries(OUTCOMES.map((k) => [k, o[k] || 0]));

test("a stored log is cleaned every time: limits, unknown fields and bad values", () => {
  const raw = {
    schema: 1,
    evil: "<script>",
    plan: { bookedMin: 9999, items: [{ skillId: "a", target: { landed: 15, of: 10 } }, { skillId: "a" }, { skillId: "" }, { skillId: "b", target: { stars: 9 } }] },
    sessions: [
      { id: "s1", date: "2026-11-29", minutes: 75, entries: [{ skillId: "a", tries: { landed: "3", fell: -2, extra: 5 }, stars: 7, note: "x".repeat(900) }] },
      { id: "s1", date: "2026-11-30", entries: [] },
      { id: "s2", date: "not a day" },
      { id: "s3", date: "2026-11-28", savedAt: "2026-11-28T20:00:00Z", entries: "nope" },
    ],
  };
  const log = cleanLog(raw);
  assert.equal(log.evil, undefined);
  assert.equal(log.plan.bookedMin, 300);
  assert.deepEqual(log.plan.items, [{ skillId: "a", target: { landed: 10, of: 10 } }, { skillId: "b", target: { stars: 5 } }], "duplicates and empty ids dropped, targets clamped");
  assert.deepEqual(log.sessions.map((s) => s.id), ["s3", "s1"], "a repeated id and a bad date are dropped, oldest first");
  const e = log.sessions[1].entries[0];
  assert.deepEqual(e.tries, tries({ landed: 3 }));
  assert.equal(e.stars, 5);
  assert.equal(e.note.length, 500);
  assert.deepEqual(cleanLog(null), emptyLog());
  assert.deepEqual(cleanLog({ schema: 2, sessions: [{ id: "x" }] }), emptyLog(), "a newer format is not guessed at");
});

test("'land 6 of 10' is met by 6 of 10 or 7 of 10, not by 7 of 12 or 5 of 6", () => {
  const t = { landed: 6, of: 10 };
  assert.equal(targetMet({ target: t, tries: tries({ landed: 6, fell: 4 }) }), true);
  assert.equal(targetMet({ target: t, tries: tries({ landed: 7, popped: 3 }) }), true);
  assert.equal(targetMet({ target: t, tries: tries({ landed: 7, fell: 5 }) }), false);
  assert.equal(targetMet({ target: t, tries: tries({ landed: 5, fell: 1 }) }), false);
  assert.equal(targetMet({ target: t, tries: tries() }), null, "no tries, no verdict");
  assert.equal(targetMet({ target: { stars: 4 }, stars: 4 }), true);
  assert.equal(targetMet({ target: { stars: 4 }, stars: 3 }), false);
  assert.equal(targetMet({ target: null, stars: 5 }), null);
  assert.equal(targetText(t), "land 6 of 10");
});

test("a session starts from tonight's plan and keeps only the lines with something in them", () => {
  const plan = { bookedMin: 60, items: [{ skillId: "jump", target: { landed: 3, of: 5 } }, { skillId: "spin", target: null }, { skillId: "edge", target: null }] };
  const s = sessionFromPlan(plan, (id) => id === "jump", { id: "x", date: "2026-11-29" });
  assert.deepEqual(s.entries[0].tries, tries());
  assert.equal(s.entries[1].tries, null);
  s.entries[0].tries.landed = 2;
  s.entries[1].stars = 3;
  const kept = keepFilled(s);
  assert.deepEqual(kept.entries.map((e) => e.skillId), ["jump", "spin"]);
});

test("stats add up tries, landed rates and targets met across sessions", () => {
  const sessions = [
    { date: "2026-11-27", entries: [{ skillId: "j", tries: tries({ landed: 3, fell: 1 }), stars: 0, target: { landed: 3, of: 4 }, note: "" }] },
    { date: "2026-11-29", entries: [{ skillId: "j", tries: tries({ landed: 1, popped: 3 }), stars: 0, target: { landed: 3, of: 4 }, note: "" }, { skillId: "s", tries: null, stars: 4, target: null, note: "" }] },
  ];
  const st = Object.fromEntries(skillStats(sessions).map((x) => [x.skillId, x]));
  assert.equal(totalTries(st.j.tries), 8);
  assert.equal(landedPercent(st.j.tries), 50);
  assert.equal(st.j.met, 1);
  assert.equal(st.j.targets, 2);
  assert.equal(st.s.lastStars, 4);
  assert.equal(landedPercent(tries()), null);
});

test("spreadsheet cells can't run a formula, even with spaces in front", () => {
  for (const evil of ["=HYPERLINK(\"http://x\",\"y\")", "+1", "-1+2", "@SUM(A1)", "\t=1", "  =1+1", "　=1", "＝1"]) {
    assert.ok(safeCell(evil).replace(/^"/, "").startsWith("'"), JSON.stringify(evil));
  }
  assert.equal(safeCell("plain note"), "plain note");
  assert.equal(safeCell('say "hi", ok'), '"say ""hi"", ok"');
  assert.equal(safeCell(12), "12");
  assert.equal(safeCell("x;=1+1"), '"x;=1+1"', "a semicolon can't start a new cell");
});

test("the spreadsheet has one row per skill per session, with outcomes, target and notes", () => {
  const log = { sessions: [{ date: "2026-11-29", minutes: 60, note: "=cmd", rink: { id: "kent", name: "Kent Valley Ice Centre" }, entries: [{ skillId: "j", tries: tries({ landed: 6, fell: 4 }), stars: 0, target: { landed: 6, of: 10 }, note: "felt good" }] }] };
  const csv = toCSV(log, () => ({ name: "Waltz jump", level: "Pre-Free Skate", list: "Pre-Free Skate and Free Skate", cat: "jumps" }));
  const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^date,rink,minutes_on_ice,list,level,skill,type,landed,two_footed,stepped_out,under_rotated,popped,fell,tries,stars,target,target_met,note,session_note$/);
  assert.equal(lines[1], "2026-11-29,Kent Valley Ice Centre,60,Pre-Free Skate and Free Skate,Pre-Free Skate,Waltz jump,jumps,6,0,0,0,0,4,10,,land 6 of 10,yes,felt good,'=cmd");
});

test("the skill lists are data in two groups, fourteen programs, with unique ids and nobody's name on a list", () => {
  const dir = new URL("../public/data/skills/", import.meta.url);
  const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  const lists = index.lists.map((l) => JSON.parse(readFileSync(new URL(l.file, dir), "utf8")));
  for (const l of lists) {
    assert.ok(["Fundamentals", "Specialty"].includes(l.group), l.id);
    assert.doesNotMatch(`${l.program} ${l.levels.map((v) => `${v.name} ${v.skills.map((s) => s.name)}`)}`, /Learn to Skate|USA|U\.S\./, l.id);
    assert.ok(l.source && l.checked, `${l.id} says where it came from`);
  }
  assert.equal(lists.length, 14);
  const { skills, levels } = buildSkills(lists);
  assert.equal(levels.length, 82);
  assert.equal(skills.size, 477);
  const all = lists.flatMap((l) => l.levels.flatMap((v) => v.skills.map((s) => s.id)));
  assert.equal(new Set(all).size, all.length, "every skill id is unique");
  assert.equal(skills.size, all.length);
  assert.ok(levels.some((l) => l.name === "Pre-Free Skate"), "the owner's level is there");
  for (const s of skills.values()) assert.ok(["skills", "jumps", "spins"].includes(s.cat), s.id);
  /* The picker's buttons: a number, or a few words that no other level of the program has. */
  const programs = programsOf(levels);
  assert.deepEqual(programs.map((p) => p.id), index.lists.map((l) => l.id));
  assert.equal(programs.reduce((n, p) => n + p.levels.length, 0), levels.length);
  for (const p of programs) assert.equal(new Set(p.levels.map((l) => levelShort(l.name))).size, p.levels.length, p.name);
  assert.deepEqual(["Basic 3", "Adaptive 12", "Power Skating", "Pre-Free Skate", "Axel, off the ice"].map(levelShort), ["3", "12", "Power", "Pre-Free Skate", "Off the ice"]);
});

test("the same jump or hop in two programs is a first once", () => {
  const landed = (skillId) => ({ skillId, tries: tries({ landed: 1 }), stars: 0 });
  const before = [{ date: "2026-12-01", entries: [landed("free-skate-1.toe-loop"), landed("basic-1.two-foot-hop")] }];
  assert.deepEqual(firstsIn({ entries: [landed("pairs-4.toe-loops"), landed("speed-1.two-foot-hop"), landed("sam-4.two-foot-hop")] }, before), []);
  assert.deepEqual(firstsIn({ entries: [landed("pairs-3.salchows")] }, before).map((f) => f.kind), ["landed"]);
  assert.equal(firstsIn({ entries: [landed("axel-on.standstill")] }, [], [{ jump: "axel", level: 1, outcome: "landed" }]).length, 0, "Jump Lab celebrated the Axel already");
  assert.equal(jumpForSkill("badge-12.waltz-jump"), "waltz");
  assert.equal(jumpForSkill("sam-2.two-foot-hop"), null, "Jump Lab doesn't measure hops");
  const built = buildUp({ skillId: "pairs-4.toe-loops", sessions: before, when: "2026-12-03" });
  assert.deepEqual([built.sessions, built.tries, built.days], [1, 1, 2]);
});

test("plus is a switch: pressed again it takes the skill off the plan, and put back it keeps its target", () => {
  const p = readFileSync(new URL("../public/js/practice.js", import.meta.url), "utf8"), from = p.indexOf("function renderAdder()"), src = p.slice(from, p.indexOf('$("plan-clear")', from));
  const log = { sessions: [], plan: { items: [{ skillId: "a", target: { stars: 4 }, coach: "mossy_axel" }] } }, lines = new Map(), said = [], forgot = [];
  const run = new Function("env", `const { skills, adding, $, skillStats, log, skill, skillLine, statWords, takeOthers, changed, planChanged, say, forgetPlan, besideClick, pictures, tookOff } = env; let focusNext = null, view = "tonight"; ${src}; return renderAdder;`)({
    skills: {}, adding: { level: () => ({ skillIds: ["a", "b"] }) }, $: () => ({ replaceChildren() {} }), skillStats: () => [], log, skill: (id) => ({ id, name: id }), statWords: () => "",
    skillLine: (s, i, o) => (lines.set(s.id, o), { row: { children: [{ addEventListener() {} }] } }), takeOthers() {}, changed: () => run(), planChanged: () => run(), say: (t) => said.push(t), forgetPlan: () => forgot.push(1), besideClick() {}, pictures() {}, tookOff: new Map(),
  });
  run();
  assert.deepEqual([lines.get("a").planned, lines.get("b").planned], [true, false]);
  lines.get("a").onAdd();
  assert.deepEqual(log.plan.items, []);
  assert.equal(forgot.length, 1, "an empty plan is cleared in the account too");
  lines.get("a").onAdd();
  lines.get("b").onAdd();
  assert.deepEqual(log.plan.items, [{ skillId: "a", target: { stars: 4 }, coach: "mossy_axel" }, { skillId: "b", target: null }]);
  lines.get("b").onAdd();
  assert.deepEqual(log.plan.items.map((x) => x.skillId), ["a"]);
  assert.deepEqual(said, ["Took a off tonight's plan.", "Added a to tonight's plan.", "Added b to tonight's plan.", "Took b off tonight's plan."]);
  /* The button showed "in the plan", and another tab took it off meanwhile: the press adds nothing back. */
  const stale = lines.get("a").onAdd;
  log.plan.items = [];
  stale();
  assert.deepEqual(log.plan.items, []);
});

test("the ghost is your best of each jump: landed first, then the clearest count closest to what you tried", () => {
  const pts = { frames: [[[0, 0, 1]]] };
  const j = (id, jump, outcome, turns, clear, savedAt) => ({ id, jump, level: 1, tried: 1, outcome, savedAt, points: pts, measured: { turns, clear } });
  const best = bestOfEach([
    j(1, "salchow", "fell", 1.0, true, "2026-11-20"),
    j(2, "salchow", "landed", 1.6, true, "2026-11-21"),
    j(3, "salchow", "landed", 1.1, true, "2026-11-22"),
    j(4, "salchow", "landed", 1.0, false, "2026-11-23"),
    j(5, "loop", "popped", 0.5, true, "2026-11-24"),
    { ...j(6, "flip", "landed", 1, true, "2026-11-25"), points: { frames: [null] } },
  ]);
  assert.deepEqual(best.map((x) => x.id).sort(), [3, 5], "salchow: the landed, clear one nearest 1 turn; loop: the only one; flip: no points, left out");
});

import { buildUp, stampsFor, builtUp, firstsIn, localDay, skillForJump, jumpForSkill } from "../public/js/celebrate/stamps.js";
import { cleanPlace } from "../public/js/place.js";

test("what built up to a first: days practised, tries, and since when, from the log and Jump Lab together", () => {
  const sessions = [
    { date: "2026-10-06", entries: [{ skillId: "free-skate-2.salchow", tries: tries({ fell: 4, popped: 2 }) }] },
    { date: "2026-10-20", entries: [{ skillId: "free-skate-2.salchow", tries: tries({ fell: 3, "two-footed": 2 }) }, { skillId: "other", tries: tries({ landed: 9 }) }] },
    { date: "2026-12-01", entries: [{ skillId: "free-skate-2.salchow", tries: tries({ landed: 1 }) }] },
  ];
  const jumps = [
    { jump: "salchow", level: 1, when: "2026-10-20T19:05", outcome: "fell" },
    { jump: "salchow", level: 1, when: "2026-11-02T18:40", outcome: "landed" },
    { jump: "salchow", level: 2, when: "2026-11-02T18:50", outcome: "fell" },
  ];
  const b = buildUp({ skillId: "free-skate-2.salchow", jump: "salchow", level: 1, sessions, jumps, when: "2026-11-02T18:40" });
  assert.deepEqual(b, { sessions: 3, tries: 13, first: "2026-10-06", days: 27 }, "the later session and the double are left out");
  assert.deepEqual(stampsFor("landed", b), [{ big: "1st", small: "landed" }, { big: "27", small: "days in the making" }, { big: "3", small: "sessions" }, { big: "13", small: "tries" }]);
  assert.deepEqual(builtUp("landed", b), [{ big: "3", small: "sessions" }, { big: "13", small: "tries" }], "the two on the card");
  assert.deepEqual(builtUp("landed", { days: 27, sessions: 3, tries: 1 }), [{ big: "27", small: "days" }, { big: "3", small: "sessions" }], "and days, in one word, when there are no tries");
  const quick = buildUp({ skillId: "x", sessions: [{ date: "2026-11-29", entries: [{ skillId: "x", tries: null, stars: 4 }] }], when: "2026-11-29" });
  assert.deepEqual(stampsFor("solid", quick), [{ big: "★", small: "solid" }], "a first on day one has just its own stamp");
  assert.deepEqual(builtUp("solid", quick), [], "and no numbers");
});

test("firsts in a logged session: a jump's first landed try, and a skill's first Solid, once each", () => {
  const before = [{ date: "2026-11-20", entries: [{ skillId: "free-skate-1.toe-loop", tries: tries({ landed: 2 }) }, { skillId: "spin", tries: null, stars: 3 }] }];
  const now = { date: "2026-11-29", entries: [
    { skillId: "free-skate-1.toe-loop", tries: tries({ landed: 5 }) },
    { skillId: "free-skate-2.salchow", tries: tries({ landed: 1, fell: 3 }) },
    { skillId: "free-skate-4.flip", tries: tries({ fell: 6 }) },
    { skillId: "spin", tries: null, stars: 4 },
  ] };
  assert.deepEqual(firstsIn(now, before).map((f) => `${f.kind} ${f.entry.skillId}`), ["landed free-skate-2.salchow", "solid spin"]);
  const lab = [{ jump: "salchow", level: 1, outcome: "landed" }];
  assert.deepEqual(firstsIn(now, before, lab).map((f) => f.entry.skillId), ["spin"], "Jump Lab already celebrated the salchow");
});

test("Jump Lab's single jumps match the Learn to Skate USA list, both ways", () => {
  assert.equal(skillForJump("salchow", 1), "free-skate-2.salchow");
  assert.equal(skillForJump("salchow", 2), null, "no double in the lists yet");
  assert.equal(skillForJump("waltz", 1), "pre-free-skate.waltz-jump");
  assert.equal(jumpForSkill("free-skate-6.beginning-axel"), "axel");
  assert.equal(jumpForSkill("basic-1.march"), null);
  const lists = ["lts-freeskate"].map((f) => JSON.parse(readFileSync(new URL(`../public/data/skills/${f}.json`, import.meta.url), "utf8")));
  const ids = new Set(lists.flatMap((l) => l.levels.flatMap((v) => v.skills.map((x) => x.id))));
  for (const j of ["waltz", "toe-loop", "salchow", "loop", "flip", "lutz", "axel"]) assert.ok(ids.has(skillForJump(j, 1)), j);
});

test("days and places are read safely", () => {
  assert.equal(localDay("2026-11-02T18:40"), "2026-11-02", "a local time keeps its own day");
  assert.equal(localDay("nonsense"), "");
  assert.deepEqual(cleanPlace({ id: "kent", name: "  Kent Valley Ice Centre\u0007 " }), { id: "kent", name: "Kent Valley Ice Centre" });
  assert.equal(cleanPlace({ name: "" }), null);
  assert.equal(cleanPlace({ name: "x".repeat(200) }).name.length, 80);
  assert.equal(cleanPlace("<b>"), null, "a place must be an object with a name");
});

test("an empty draft left from an earlier day takes today's date; one with something logged keeps its own", () => {
  const plan = { bookedMin: 60, items: [{ skillId: "jump", target: null }] };
  const empty = sessionFromPlan(plan, () => true, { id: "x", date: "2026-11-29" });
  assert.equal(draftDate(empty, "2026-11-30"), "2026-11-30");
  const started = sessionFromPlan(plan, () => true, { id: "x", date: "2026-11-29" });
  started.entries[0].tries.landed = 1;
  assert.equal(draftDate(started, "2026-11-30"), "2026-11-29");
  assert.equal(draftDate({ ...empty, note: "tired legs" }, "2026-11-30"), "2026-11-29");
  assert.equal(draftDate({ ...empty, minutes: 45, minutesHere: true }, "2026-11-30"), "2026-11-29", "minutes changed by hand are last night's too");
  assert.equal(draftDate({ ...empty, minutes: 0, minutesHere: true }, "2026-11-30"), "2026-11-30", "a box set to 0 is nothing");
  assert.equal(draftDate({ ...empty, date: "2026-12-05" }, "2026-11-30"), "2026-11-30", "never a future day");
  assert.equal(draftDate(undefined, "2026-11-30"), "2026-11-30");
});

test("a log on screen keeps the date the skater picked when the plan changes, even with nothing logged yet", () => {
  const plan = { bookedMin: 60, items: [{ skillId: "jump", target: null }] };
  const onScreen = sessionFromPlan(plan, () => true, { id: "x", date: "2026-11-29" }); // picked yesterday, nothing logged
  assert.equal(nextDraftDate(onScreen, onScreen, "2026-11-30"), "2026-11-29");
  assert.equal(nextDraftDate({ ...onScreen, date: "2026-12-05" }, onScreen, "2026-11-30"), "2026-11-30", "never a future day");
  /* Nothing on screen yet (the page just opened, or a session was just saved): the stored draft decides, as before. */
  assert.equal(nextDraftDate(null, onScreen, "2026-11-30"), "2026-11-30");
  assert.equal(nextDraftDate(null, null, "2026-11-30"), "2026-11-30");
});

test("the Practice page uses the log on screen when it rebuilds tonight's log", () => {
  const src = readFileSync(new URL("../public/js/practice.js", import.meta.url), "utf8");
  /* A session New ice session saved keeps its own day (the owner, 2026-12-09). */
  assert.match(src, /function syncDraft\(\) \{[\s\S]{0,420}?date: stored\?\.timed \? stored\.date : nextDraftDate\(draft, stored, today\(\)\)/);
});

/* Where things sit (the owner approved the drawing, 2026-12-13, design/layout-before-after.html). */
test("Practice is three views (the owner, 2026-12-23, the new look): tonight and the tools, the log, all skills; no sessions list", async () => {
  const html = readFileSync(new URL("../public/practice.html", import.meta.url), "utf8");
  assert.deepEqual([...html.matchAll(/data-view="([^"]+)" aria-pressed="(true|false)">([^<]+)</g)].map((m) => m.slice(1)), [["tonight", "true", "Tonight"], ["log", "false", "Log"], ["skills", "false", "All skills"]]);
  const at = (id) => html.indexOf(`id="${id}"`), views = [...html.matchAll(/data-in="([^"]+)"/g)].map((m) => [m.index, m[1]]);
  const viewOf = (id) => views.filter(([i]) => i < at(id)).at(-1)[1];
  assert.deepEqual(["h-plan", "h-from-coach", "h-progress"].map(viewOf), ["tonight", "tonight", "tonight"]);
  assert.deepEqual(["h-log", "h-office", "h-aches", "h-punch"].map(viewOf), ["log", "log", "log", "log"]);
  assert.deepEqual(["add-list", "h-skills", "h-data"].map(viewOf), ["skills", "skills", "skills"]);
  /* Each tile shows its own page's object (css/frame.css). */
  const row = [...html.matchAll(/<li><a href="\/([^"]+)"><span class="jelly" data-c="([^"]+)" data-pic="([^"]+)" aria-hidden="true"><\/span>([^<]+)<\/a><\/li>/g)];
  assert.deepEqual(row.map((m) => m[1]), ["sessions", "journal", "music", "jumplab", "warmup", "programs", "coach", "skates"]);
  for (const m of row) assert.deepEqual([m[2], m[3]], [m[1], m[1]], m[4]);
  assert.ok(!html.includes('id="sessions"') && !html.includes("pg-link"), "the long list and the big link cards are gone");
  assert.doesNotMatch(html, /\sstyle="/, "no style written into the page (style-src 'self')");
});

test("a program's elements: what you practice, then the free skate levels', and a move in two lists once", async () => {
  const { elementsFirst } = await import("../public/js/program/plan.js");
  const dir = new URL("../public/data/skills/", import.meta.url), index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  const { skills } = buildSkills(index.lists.map((l) => JSON.parse(readFileSync(new URL(l.file, dir), "utf8")))), jumps = [...skills.values()].filter((s) => s.cat === "jumps");
  const first = elementsFirst(jumps, new Set(["pairs-3.salchows"])).map((s) => s.id);
  assert.deepEqual(first.slice(0, 4), ["pairs-3.salchows", "pre-free-skate.waltz-jump", "free-skate-1.half-flip", "free-skate-1.toe-loop"]);
  assert.ok(!first.includes("badge-12.waltz-jump") && first.indexOf("sam-2.two-foot-hop") > 12);
  assert.deepEqual(elementsFirst(jumps, null).length, first.length);
});

/* The night of 2026-12-26: Practice's Log tab and level card in the new look. */
const page = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
test("no arrow on a page is a letter: every one is the same drawing", () => {
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html"))) {
    const s = page(f).replace(/<button[^>]*id="replay-(?:back|fwd)"[^>]*>.<\/button>/g, "");
    assert.doesNotMatch(s, /[‹›]/, f);
  }
});
test("the last eight weeks name a month once, where it starts, so the names can't run into each other", async () => {
  const src = page("js/practice/weekcard.js");
  assert.match(src, /label: i === 7 \? "Now" : i && month\(all\[i - 1\]\.from\) === month\(w\.from\) \? "" : month\(w\.from\)/);
});
test("the bell comes after the page's own button, whichever is there first", () => {
  assert.match(page("js/game/bell.js"), /querySelector\("\.top-go, \.iw-choose, \.ss-stats-btn"\);\s*if \(own\) own\.after\(btn\);\s*else band\.prepend\(btn\);/);
});
