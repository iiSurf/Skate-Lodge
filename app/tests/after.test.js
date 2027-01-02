/* Home's After skating sheet (the owner approved the drawing, 2026-12-13, design/layout-before-after.html): one sheet
   after End session that saves what End session, Practice's sore spot and "Used one punch" saved before, once. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const PRACTICE = "skatelodge.practice.v1", DRAFT = "skatelodge.practice.v1.draft";
const OUT = (o = {}) => Object.fromEntries(["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((k) => [k, o[k] || 0]));

function phone(start = {}) {
  const m = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]));
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  return (k) => JSON.parse(m.get(k) ?? "null");
}

test("the sheet's skills are tonight's plan, keeping what was already logged tonight, jumps counted and the rest rated", async () => {
  const { tonightsLines } = await import("../public/js/home/after.js?lines");
  const plan = { bookedMin: 60, items: [{ skillId: "waltz", target: { landed: 3, of: 8 } }, { skillId: "spin", target: null }] };
  const draft = { id: "tonight", date: "2026-12-13", savedAt: "2026-12-13T20:00:00.000Z", minutes: 60, note: "", entries: [{ skillId: "waltz", tries: OUT({ landed: 2, fell: 1 }), stars: 0, target: null, note: "edges" }] };
  phone({ [DRAFT]: draft });
  const log = { schema: 1, plan, sessions: [] };
  const lines = tonightsLines(log, "2026-12-13", (id) => id === "waltz");
  assert.deepEqual(lines.map((l) => l.skillId), ["waltz", "spin"]);
  assert.deepEqual(lines[0].tries, OUT({ landed: 2, fell: 1 }), "tonight's falls are kept, not wiped");
  assert.equal(lines[0].note, "edges");
  assert.deepEqual(lines[0].target, { landed: 3, of: 8 });
  assert.equal(lines[1].tries, null);
  assert.equal(lines[1].stars, 0);
  /* A draft for another day, or one already saved, isn't tonight's. */
  assert.deepEqual(tonightsLines(log, "2026-12-14", (id) => id === "waltz")[0].tries, OUT());
  assert.deepEqual(tonightsLines({ ...log, sessions: [{ ...draft }] }, "2026-12-13", (id) => id === "waltz")[0].tries, OUT());
  delete globalThis.localStorage;
});

test("the clock's start and end, said as the drawing says them", async () => {
  const { fromTo } = await import("../public/js/home/after.js?times");
  const at = (h, m) => new Date(2026, 11, 13, h, m).toISOString();
  assert.equal(fromTo(at(16, 10), at(17, 15)), "4:10 to 5:15 pm");
  assert.equal(fromTo(at(11, 50), at(13, 5)), "11:50 am to 1:05 pm");
});

test("Save keeps one timed session with its start and end and the sheet's skills; a second save adds nothing", async () => {
  const { saveTimed, afterAsked, markAfter } = await import("../public/js/skates/store.js");
  const draft = { id: "tonight", date: "2026-12-13", savedAt: "", minutes: 60, note: "edges", entries: [{ skillId: "waltz", tries: OUT({ fell: 1 }), stars: 0, target: null, note: "" }] };
  const get = phone({ [PRACTICE]: { schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [] }, [DRAFT]: draft });
  const times = { startedAt: "2026-12-14T00:10:00.000Z", endedAt: "2026-12-14T01:15:00.000Z" };
  const entries = [{ skillId: "waltz", tries: OUT({ landed: 5, fell: 1 }), stars: 0, target: null, note: "" }, { skillId: "spin", tries: null, stars: 3, target: null, note: "" }, { skillId: "mazurka", tries: null, stars: 0, target: null, note: "" }];
  const r = saveTimed({ day: "2026-12-13", minutes: 65, pairId: "", rink: { id: "kent", name: "Kent Valley Ice Centre" }, times, entries }, new Date("2026-12-14T01:16:00Z"));
  assert.ok(r.session, JSON.stringify(r));
  const s = get(PRACTICE).sessions;
  assert.equal(s.length, 1);
  assert.equal(s[0].id, "tonight", "tonight's draft became the session");
  assert.equal(s[0].timed, true);
  assert.equal(s[0].minutes, 65);
  assert.equal(s[0].note, "edges");
  assert.deepEqual([s[0].startedAt, s[0].endedAt], [times.startedAt, times.endedAt]);
  assert.deepEqual(s[0].entries.map((e) => e.skillId), ["waltz", "spin"], "only lines with something in them");
  assert.equal(s[0].entries[0].tries.landed, 5);
  assert.equal(get(DRAFT).id, "tonight", "Practice carries on with the same session");
  /* Practice is told the sheet asked about this session, so it doesn't ask the sore spot and the punch again. */
  assert.equal(afterAsked("tonight"), false);
  markAfter("tonight");
  assert.equal(afterAsked("tonight"), true);
  assert.equal(afterAsked("other"), false);
  assert.equal(afterAsked(""), false);
  delete globalThis.localStorage;
});

test("the sheet saves once, through the existing steps, and asks nothing new", () => {
  const js = src("js/home/after.js");
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.style\./, "built with DOM calls; no style written in (style-src 'self')");
  assert.match(js, /function save\(\) \{\s*if \(saved\) return saved;/, "a second tap (Save, the journal, More detail) saves nothing more");
  assert.match(js, /saveTimed\(\{ day: end\.day, minutes: min, pairId: [^}]*rink: placeIn\(place, other\), times: end\.times, entries: lines \}\)/, "the timed session, with its start and end");
  assert.match(js, /keepAche\(\{ date: saved\.date, spot, side, session: saved\.id \}\)/, "the sore spot with the session's id");
  assert.match(js, /function keepAche[\s\S]*?addAche\([\s\S]*?stamp\("aches"\)[\s\S]*?syncSoon/, "kept as Practice keeps it");
  assert.match(js, /usePunch\(\);\s*markAfter\(saved\.id\);/);
  assert.match(js, /const goAfterSave = \(a\) => a\.addEventListener\("click", \(e\) => \{\s*e\.preventDefault\(\);\s*if \(save\(\)\) location\.href = a\.href;/, "leaving for the journal or Practice saves first");
  assert.match(js, /"\/practice#log"/);
  assert.match(js, /end\.day === today \? "\/journal" : `\/journal#d=\$\{end\.day\}`/, "the journal ties its page to the session just saved, as now");
  const home = src("js/home/skates.js");
  assert.match(home, /openAfter\(clock, \{\s*rink: rinkFor\(clock\),/);
  assert.match(home, /if \(!saved\) return opener\?\.isConnected && opener\.focus\(\);/, "Back gives the focus back to End session");
  assert.match(home, /\$\("hm-ice"\)\.querySelector\("\.sk-saved"\)\?\.focus\(\);/, "after Save, to the line saying it's saved");
  assert.doesNotMatch(home, /Add what you practiced/, "the sheet took that step");
  assert.match(home, /\["warm", "Warm up", "\/warmup"\]/);
  assert.match(src("js/skates/ui.js"), /h\.autofocus = true;/, "the focus moves into the sheet, to its heading");
  assert.match(src("css/frame.css"), /@media \(prefers-reduced-motion: reduce\) \{ dialog:is\([^)]*\.sg-dlg[^)]*\)\[open\],[^{]*\{ animation: none !important; \}/, "the sheet doesn't rise for Reduce Motion");
  assert.match(src("css/skates.css"), /@media \(prefers-reduced-motion: reduce\) \{\s*\.sk-round \{ transition: none; \}/);
  /* Practice skips its own offers for a session the sheet asked about. */
  assert.match(src("js/practice.js"), /const asked = again && afterAsked\(session\.id\);\s*if \(storageOk && !asked\) askSore[\s\S]{0,80}if \(storageOk && !asked\) offerPunch/);
});

test("Save in the sheet ends with Practice's kiss and cry, once, with the same numbers; Back shows none", () => {
  const js = src("js/home/after.js"), home = src("js/home/skates.js"), practice = src("js/practice.js");
  /* The same scoreboard code and the same numbers as Practice's Save. */
  assert.match(js, /import\("\.\.\/game\/kisscry\.js"\)/);
  assert.match(js, /const numbers = sessionNumbers\(session, readLog\(\)\.sessions\.filter\(\(x\) => x\.id !== session\.id\)\);/);
  assert.match(practice, /const numbers = sessionNumbers\(session, log\.sessions\.filter\(\(x\) => x\.id !== session\.id\)\);/);
  assert.match(js, /await showKissAndCry\(\{ numbers, when: whenWhere\(session\.date, session\.rink\?\.name, todayISO\(\)\), pbName, progress: auto\.myProgress\(session\.id\) \}\);/);
  /* Once: only on the saved path of the sheet's close, which runs once per sheet; Back (nothing saved) returns first. */
  assert.equal((home.match(/showScoreboard\(/g) || []).length, 1);
  assert.match(home, /done: \(saved\) => \{\s*if \(!saved\) return opener\?\.isConnected && opener\.focus\(\);[\s\S]{0,420}showScoreboard\(saved\)/);
  assert.match(js, /d\.addEventListener\("close", \(\) => done\(saved\)\);/);
  /* Its styles are on Home now, and the full-blade alert waits for it to close. */
  assert.match(src("home.html"), /<link rel="stylesheet" href="\/css\/game\.css">/);
  assert.match(home, /if \(v\?\.alert && !saved && typeof HTMLDialogElement/);
});

test("the sheet's minutes and Home's saved line use the one helper, so the number keeps one shape (simulator check, 2026-12-13)", async () => {
  const js = src("js/home/after.js"), home = src("js/home/skates.js");
  assert.match(js, /const show = \(\) => \(out\.textContent = S\.hm\(min\)\);/);
  assert.match(home, /`Saved: \$\{S\.hm\(saved\.minutes\)\} on the ice/);
  const S = await import("../public/js/skates/model.js?shape");
  assert.deepEqual([0, 10, 65].map(S.hm), ["0 h 00 m", "0 h 10 m", "1 h 05 m"]);
});

test("the scoreboards' level line doesn't take the page top's class, which put its picture behind it", () => {
  const read = (f) => readFileSync(new URL(`../public/js/game/${f}.js`, import.meta.url), "utf8");
  for (const f of ["kisscry", "seasonsheet"]) assert.doesNotMatch(read(f), /el\("div", "top"\)/, f);
  assert.match(read("seasonsheet"), /keptFace\(\)/, "the season sheet shows the skater's own face");
  assert.match(read("kisscry"), /you\("party-cheer", pics\)/, "and the scoreboard the whole skater");
});
