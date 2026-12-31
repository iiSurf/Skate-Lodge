/* The music room (design/music-room.html, approved by the owner 2026-12-11): what it keeps, how it's cleaned, the
   timing it works out, and that the file itself never leaves the phone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../public/js/music/clean.js";
import * as M from "../public/js/music/model.js";
import * as P from "../public/js/program/plan.js";
import * as R from "../public/js/account/records.js";
import { signOutAndClear, clearWords } from "../public/js/account/clear.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
let n = 0;
const id = () => `id-${++n}`;

/* A program of 2:30 with three timed elements and a moment. */
function prog() {
  let p = P.newProgram({ name: "Free skate", kind: "free", lengthSec: 150 }, id);
  p = P.addElement(p, { name: "Toe loop", type: "jump", at: 12, dur: 3 }, id);
  p = P.addElement(p, { name: "Spiral", type: "move", at: 40, dur: 6 }, id);
  p = P.addElement(p, { name: "Scratch spin", type: "spin", at: 100, dur: 8 }, id);
  p = P.addElement(p, { name: "Waltz jump", type: "jump", dur: 2 }, id);
  p = P.addMoment(p, 70, "Big chord", id);
  return P.cleanProgram(p);
}

/* ---------- what a program keeps for the music room ---------- */

test("the music room's choices start plain and keep only what it offers", () => {
  assert.deepEqual(C.cleanMusic(undefined), { countdown: 10, speed: 100, sections: [], file: null });
  assert.deepEqual(C.cleanMusic("x"), { countdown: 10, speed: 100, sections: [], file: null });
  const m = C.cleanMusic({ countdown: 7, speed: 50, volume: 3, url: "https://example.com/a.mp3", file: { name: "a.mp3", sec: 99.6, bytes: "AAAA" } });
  assert.deepEqual(m, { countdown: 10, speed: 100, sections: [], file: { name: "a.mp3", sec: 100 } }, "unknown choices fall back; no link, no bytes");
  assert.equal(C.cleanMusic({ countdown: 15, speed: 75 }).countdown, 15);
  assert.equal(C.cleanMusic({ file: { name: "a.mp3", sec: 601 } }).file, null, "over ten minutes isn't program music");
  assert.equal(C.cleanMusic({ file: { name: "", sec: 100 } }).file, null);
  assert.equal(C.cleanMusic({ file: { name: "   ", sec: 100 } }).file, null);
});

test("a file's name is plain words: no line breaks, no control characters, at most 120 characters", () => {
  assert.equal(C.fileName("Free\nskate cut\u0007.m4a"), "Free skate cut .m4a");
  assert.equal([...C.fileName("é".repeat(200))].length, 120);
  assert.equal(C.fileName(5), "");
});

test("sections: from an element or a moment to another, only the offered choices, ten at most, one each", () => {
  const ok = { id: "s-1", a: "e:e-1", b: "m:m-1", lead: 5, repeat: 0, speed: 75 };
  assert.deepEqual(C.cleanSection(ok), ok);
  assert.equal(C.cleanSection({ ...ok, a: "x:e-1" }), null);
  assert.equal(C.cleanSection({ ...ok, id: "bad id!" }), null);
  assert.deepEqual(C.cleanSection({ ...ok, lead: 4, repeat: 99, speed: 50 }), { ...ok, lead: 3, repeat: 3, speed: 100 });
  const many = Array.from({ length: 14 }, (_, i) => ({ ...ok, id: `s-${i % 12}` }));
  const kept = C.cleanMusic({ sections: many }).sections;
  assert.equal(kept.length, C.LIMITS.sections);
  assert.equal(new Set(kept.map((s) => s.id)).size, kept.length);
});

test("run-throughs: a day only, newest first, one entry a day, never a time or a rink", () => {
  const runs = C.cleanRuns([
    ["2026-12-09", 1, 0, 0], ["2026-12-11", 2, 1, 0], ["2026-12-11", 1, 0, 1],
    ["2026-12-11T06:15", 1, 0, 0], ["2026-02-30", 1, 0, 0], ["1999-12-31", 1, 0, 0],
    ["2026-12-10", 0, 0, 0], ["2026-12-08", 1, 0, 0, "kent"], ["2026-12-07", -1, 1.5, "1"], "x",
  ]);
  assert.deepEqual(runs, [["2026-12-11", 3, 1, 1], ["2026-12-09", 1, 0, 0]]);
  assert.deepEqual(C.cleanRuns([["2026-12-11", 500, 0, 0]]), [["2026-12-11", 100, 0, 0]]);
  const long = Array.from({ length: 450 }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), 1, 0, 0]);
  const kept = C.cleanRuns(long);
  assert.equal(kept.length, C.LIMITS.runDays);
  assert.equal(kept[0][0], long[449][0], "the newest are kept");
});

test("counting a run-through adds one to today, and a day at its limit stays as it is", () => {
  let runs = C.addRun([], "2026-12-11", "clean");
  assert.deepEqual(runs, [["2026-12-11", 1, 0, 0]]);
  runs = C.addRun(runs, "2026-12-11", "stopped");
  runs = C.addRun(runs, "2026-12-12", "mostly");
  assert.deepEqual(runs, [["2026-12-12", 0, 1, 0], ["2026-12-11", 1, 0, 1]]);
  assert.deepEqual(C.addRun(runs, "2026-12-12", "great"), runs, "only the three answers count");
  assert.deepEqual(C.addRun(runs, "2026-12-12T08:00", "clean"), runs, "never a time");
  const full = [["2026-12-11", 100, 0, 0]];
  assert.deepEqual(C.addRun(full, "2026-12-11", "clean"), full);
});

test("two copies of run-throughs are put together by the larger count of each kind, each day", () => {
  assert.deepEqual(C.mergeRuns([["2026-12-06", 2, 0, 0]], [["2026-12-06", 1, 1, 0], ["2026-12-05", 0, 0, 1]]), [["2026-12-06", 2, 1, 0], ["2026-12-05", 0, 0, 1]]);
  const x = [["2026-12-06", 3, 1, 0]];
  assert.deepEqual(C.mergeRuns(x, x), x, "the same copy twice adds nothing");
  assert.deepEqual(C.mergeRuns(x, undefined), x);
  assert.deepEqual(C.mergeRuns("junk", null), []);
  assert.ok(C.sameRuns(x, [["2026-12-06", 3, 1, 0]]) && !C.sameRuns(x, []));
  const day = (start, i) => new Date(start + i * 864e5).toISOString().slice(0, 10);
  const many = Array.from({ length: 400 }, (_, i) => [day(Date.UTC(2025, 0, 1), i), 1, 0, 0]);
  const more = Array.from({ length: 10 }, (_, i) => [day(Date.UTC(2026, 1, 10), i), 1, 0, 0]);
  const both = C.mergeRuns(many, more);
  assert.equal(both.length, C.LIMITS.runDays, "never more days than the account takes");
  assert.equal(both[0][0], more[9][0], "the newest days stay");
});

test("a program carries its music room through cleaning and through the account, and never the file", () => {
  const p = P.cleanProgram({ ...prog(), music: { countdown: 5, speed: 90, sections: [], file: { name: "cut.m4a", sec: 151 } }, runs: [["2026-12-11", 1, 0, 0]] });
  assert.equal(p.music.countdown, 5);
  assert.deepEqual(p.runs, [["2026-12-11", 1, 0, 0]]);
  assert.deepEqual(P.cleanProgram({ ...prog(), music: undefined, runs: undefined }).music, C.cleanMusic(null), "an older program gets the plain choices");
  const row = R.programRow({ ...p, acct: "u1" });
  assert.deepEqual(row.music, p.music);
  assert.deepEqual(row.runs, p.runs);
  assert.ok(!JSON.stringify(row).includes("blob"), "no file in the row");
  const back = R.programFromRow({ ...row, music: { speed: 12, file: { name: "x", sec: 9999 } }, runs: [["nope", 1, 0, 0]] }, "u1");
  assert.deepEqual(back.music, { countdown: 10, speed: 100, sections: [], file: null });
  assert.deepEqual(back.runs, []);
});

/* ---------- the timing ---------- */

test("a section runs from a little before its first element to the end of its last", () => {
  const p = prog();
  const [toe, spiral] = p.elements;
  const ends = M.ends(p);
  assert.deepEqual(ends.map((x) => x.name), ["Toe loop", "Spiral", "Big chord", "Scratch spin"], "the untimed waltz jump isn't an end");
  const s = { id: "s", a: `e:${toe.id}`, b: `e:${spiral.id}`, lead: 3, repeat: 3, speed: 80 };
  assert.deepEqual([M.sectionSpan(p, s).from, M.sectionSpan(p, s).to], [9, 46]);
  assert.equal(M.sectionSpan(p, { ...s, lead: 0, a: `e:${toe.id}`, b: `m:${p.moments[0].id}` }).to, 71, "a moment ends a second after it");
  assert.equal(M.sectionSpan(p, { ...s, a: `e:${spiral.id}`, b: `e:${toe.id}` }), null, "backwards is no section");
  assert.equal(M.sectionSpan(P.removeElement(p, spiral.id), s), null, "a removed element ends its sections");
  assert.equal(M.sectionSpan(p, { ...s, lead: 5, b: `e:${toe.id}` }).from, 7);
});

test("now and next come from times the skater set, never from suggestions", () => {
  const p = prog();
  assert.equal(M.nowNext(p, 0).now, null);
  assert.equal(M.nowNext(p, 0).next.e.name, "Toe loop");
  assert.equal(M.nowNext(p, 13).now.e.name, "Toe loop");
  assert.equal(M.nowNext(p, 13).next.e.name, "Spiral");
  assert.equal(M.nowNext(p, 120).next, null);
});

test("marking puts each tap's second on the element, inside the music", () => {
  const p = prog();
  const waltz = p.elements[3];
  const next = M.applyMarks(p, [[waltz.id, 61.6], [p.elements[0].id, -4], [p.elements[1].id, 999]]);
  assert.equal(next.elements[3].at, 62);
  assert.equal(next.elements[0].at, 0);
  assert.equal(next.elements[1].at, 149);
  assert.deepEqual(M.markOrder(p).map((e) => e.name).slice(0, 3), ["Toe loop", "Spiral", "Scratch spin"]);
});

test("the week's tally: Monday to Sunday, clean of all, and clean ever since the first day", () => {
  const runs = C.cleanRuns([["2026-12-07", 1, 1, 0], ["2026-12-11", 2, 0, 1], ["2026-12-06", 4, 0, 0], ["2026-10-02", 1, 0, 0]]);
  const t = M.tally(runs, "2026-12-11");
  assert.equal(t.week.length, 7);
  assert.equal(t.week[0].day, "2026-12-07");
  assert.deepEqual([t.clean, t.all, t.ever, t.first], [3, 5, 8, "2026-10-02"]);
  assert.deepEqual(t.today, { day: "2026-12-11", clean: 2, all: 3 });
  assert.equal(M.sinceWords("2026-10-02", "2026-12-11"), "October");
  assert.equal(M.sinceWords("2025-10-02", "2026-12-11"), "October 2025");
  assert.equal(M.tally([], "2026-12-11").first, "");
  assert.equal(M.counts(4.9), false, "a stop in the first seconds was a false start");
  assert.equal(M.counts(5), true);
});

test("a chosen file: music only, under 50 MB, and a warning when its length differs from the marks'", () => {
  assert.equal(M.fileProblem({ name: "cut.m4a", type: "", size: 4e6 }), "");
  assert.equal(M.fileProblem({ name: "x", type: "audio/mpeg", size: 4e6 }), "");
  assert.match(M.fileProblem({ name: "photo.jpg", type: "image/jpeg", size: 4e6 }), /isn't a music file/);
  assert.match(M.fileProblem({ name: "cut.mp3", type: "audio/mpeg", size: 0 }), /empty/);
  assert.match(M.fileProblem({ name: "cut.wav", type: "audio/wav", size: M.MAX_FILE + 1 }), /over 50 MB/);
  assert.match(M.fileProblem(null), /No file/);
  assert.equal(M.lengthNote(150, 151), "");
  assert.match(M.lengthNote(150, 160), /2:40.*2:30/);
  assert.equal(M.lengthNote(undefined, 160), "");
});

/* ---------- leaving the phone ---------- */

test("signing out and clearing removes the music too, and says so when it couldn't", async () => {
  const deps = (musicFails) => {
    let signed = true;
    const done = [];
    return {
      done,
      d: {
        signOut: async () => (signed = false),
        signedIn: async () => signed,
        storage: { removeItem: () => {}, getItem: () => null },
        deleteJumps: async () => {},
        deleteMusic: async () => {
          if (musicFails) throw new Error("no");
          done.push("music");
        },
      },
    };
  };
  const ok = deps(false);
  const r = await signOutAndClear(ok.d);
  assert.deepEqual(ok.done, ["music"]);
  assert.equal(clearWords(r), "Signed out, and this device is cleared.");
  const bad = await signOutAndClear(deps(true).d);
  assert.deepEqual(bad.left, ["music"]);
  assert.match(clearWords(bad), /^Signed out\. Your program music may also still be on this device/);
  assert.doesNotMatch(clearWords(bad), /is cleared/);
  /* The words name the button that removes it, and the music room has that button. */
  assert.match(clearWords(bad), /open the Music room and tap "Remove all music from this device"/);
  assert.match(read("public/js/music.js"), /data-act="drop-all">Remove all music from this device</);
  /* Asking first says the music goes too. */
  const ask = read("public/js/account.js").match(/const what = told[\s\S]*?\)\)\) return;/)[0];
  assert.equal((ask.match(/program music/g) || []).length, 3);
  assert.match(read("public/js/account.js"), /deleteMusic: async \(\) => \(await import\("\.\/music\/store\.js"\)\)\.dropAllMusic\(\)/);
});

test("deleting a program also removes its music from this phone", () => {
  assert.match(read("public/js/programs.js"), /forgetProgram\(p\.id\);\s*dropMusic\(p\.id\)/);
});

/* ---------- the page ---------- */

test("the music room's page: its own script, the clearance note, nothing written into the markup's style", () => {
  const html = read("public/music.html");
  assert.match(html, /<script type="module" src="\/js\/music\.js"><\/script>/);
  assert.match(html, /never uploaded/);
  assert.match(html, /responsible for having permission to use your music/);
  assert.doesNotMatch(html, /style=/);
  const js = read("public/js/music.js");
  assert.doesNotMatch(js, /style="/, "heights and places are set from data attributes, as the page's rules ask");
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/, "the page never sends the music anywhere");
  assert.match(js, /preservesPitch/);
  assert.match(js, /wakeLock/);
  assert.match(read("public/css/music.css"), /prefers-reduced-motion: reduce[\s\S]*mr-sweep[\s\S]*transition: none/);
});

test("Practice, the All sheet and the planner all lead to the music room", async () => {
  assert.match(read("public/practice.html"), /href="\/music"/);
  const F = await import("../public/js/frame/pages.js");
  assert.equal(F.pageForPath("/music"), "music");
  assert.equal(F.page("music").group, "training");
  assert.match(read("public/js/frame/icons.js"), /note: \[/, "its icon is drawn");
  const prog = read("public/js/programs.js");
  assert.match(prog, /\/music#p=/);
  assert.doesNotMatch(prog, /coming next/, "the music room is here now");
});

test("the database checks the same choices the page offers (0032)", () => {
  const sql = read("supabase/migrations/0032_music_room.sql");
  const list = (vals) => `(${vals.map((v) => `'${v}'`).join(", ")})`;
  assert.ok(sql.includes(`(m ->> 'countdown') not in ${list(C.COUNTDOWNS)}`));
  assert.ok(sql.includes(`(m ->> 'speed') not in ${list(C.SPEEDS)}`));
  assert.ok(sql.includes(`(s ->> 'lead') not in ${list(C.LEADS)}`));
  assert.ok(sql.includes(`(s ->> 'repeat') not in ${list([...C.REPEATS].sort((a, b) => a - b))}`));
  assert.ok(sql.includes(`jsonb_array_length(m -> 'sections') > ${C.LIMITS.sections}`));
  assert.ok(sql.includes(`json_words(f -> 'name', ${C.LIMITS.fileName})`));
  assert.ok(sql.includes(`between 1 and ${C.LIMITS.fileSec}`));
  assert.ok(sql.includes(`jsonb_array_length(r) > ${C.LIMITS.runDays}`));
  assert.ok(sql.includes(`::integer > ${C.LIMITS.perDay}`));
});

/* ---------- the new look (design/new-look-rest-play.jpg and -desk.jpg, 2026-12-23) ---------- */

test("the program on one line: bars from the music's shape, pins that never cover each other, and an off end that does nothing", async () => {
  const D = await import("../public/js/music/parts.js");
  assert.equal(D.shape([], 62).length, 62);
  const peaks = Array.from({ length: 200 }, (_, i) => (i === 150 ? 1 : 0.2));
  const s = D.shape(peaks, 62);
  assert.equal(s.length, 62);
  assert.equal(Math.max(...s), 1, "the loudest moment is never lost between two bars");
  const pins = D.spread([10, 10.5, 11, 99, 99.5], 7.6);
  for (let i = 1; i < pins.length; i++) assert.ok(pins[i] - pins[i - 1] >= 7.59, `${pins[i - 1]} and ${pins[i]} cover each other`);
  assert.ok(pins.every((v) => v >= 0 && v <= 100));
  const many = D.spread(Array(30).fill(50), 7.6);
  assert.ok(many.every((v) => v >= 0 && v <= 100), "thirty at once stay on the line");
  assert.match(String(D.stepper("speed", "Speed", 100, "%", { low: false, high: true })), /data-key="1" aria-label="More" aria-disabled="true"/);
});

test("the week over every program adds up, day by day", async () => {
  const M = await import("../public/js/music/model.js");
  const t = M.tallyAll([{ runs: [["2026-12-21", 1, 1, 0]] }, { runs: [["2026-12-21", 2, 0, 1], ["2026-12-23", 0, 1, 0]] }], "2026-12-24");
  assert.deepEqual([t.clean, t.all, t.week[0].clean, t.week[0].all, t.week[2].all], [3, 6, 3, 5, 1]);
});

test("a hostile program name stays text on its cover, its line and its pins", async () => {
  const D = await import("../public/js/music/parts.js");
  const p = { id: "x", name: "<img src=x onerror=alert(1)>", kind: "free", lengthSec: 90, peaks: [], music: { file: { name: "<b>" } } };
  assert.doesNotMatch(String(D.line(p, 90, { marks: [{ n: 1, type: '"><img src=x>', at: 5 }] })), /<img/);
  assert.doesNotMatch(String(D.fileInput(p.id, "Add music", "btn", `Add music to ${p.name}`)), /<img/);
});
