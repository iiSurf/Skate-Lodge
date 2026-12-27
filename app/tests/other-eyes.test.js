/* The outside check of 2026-12-27: what it found that was real, one test each. The pages that need a whole page to run are beside their own kind: Club and
   a friend's page in sweep3-messages.test.js, Profile in hunt-accounts.test.js, Practice in hunt-practice.test.js, the database in supabase/tests/same_moment.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { milesWords } from "../public/js/shops/logic.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const cssOf = (f) => read(`css/${f}.css`);

test("a shop nobody measured to says no distance, never NaN", () => {
  for (const x of [undefined, null, NaN, 0, 0.29]) assert.equal(milesWords(x), "", String(x));
  assert.equal(milesWords(0.3), "0.3 mi");
  assert.equal(milesWords(12.4), "12 mi");
});

test("one tap never throws a running session away: the skate button and Home ask the same question", () => {
  const go = read("js/frame/go.js"), home = read("js/home/skates.js"), ask = go.slice(go.indexOf("export function askCancel"), go.indexOf("export function openGo"));
  assert.equal(go.match(/clearClock\(\)/g).length, 1, "the clock is cleared in one place");
  assert.match(ask, /clearClock\(\)/, "and only after the question");
  assert.ok(ask.indexOf('"Cancel it"') < ask.indexOf('"Keep it running"'), "a quick second tap in the same spot keeps it");
  assert.match(home, /btn\("Cancel it", "btn btn--plain", \(\) => askCancel\(cancel\)\)/);
  assert.doesNotMatch(home, /clearClock/);
});

test("two buttons side by side keep their gap on every page with the skate button", () => {
  assert.match(cssOf("frame"), /\.sk-row2 \{ display: grid;[^}]*gap: 8px/);
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html"))) {
    const s = read(f);
    if (s.includes("/js/frame.js")) assert.match(s, /\/css\/frame\.css/, f);
  }
});

test("a session with no minutes and nothing in it isn't saved; a minute, a skill or a note is enough", async () => {
  const KEY = "skatelodge.practice.v1", held = {};
  globalThis.localStorage = { getItem: (k) => held[k] ?? null, setItem: (k, v) => void (held[k] = String(v)), removeItem: (k) => void delete held[k] };
  const { saveTimed } = await import("../public/js/skates/store.js");
  const now = new Date("2026-12-27T20:00:00Z"), day = "2026-12-27", kept = () => JSON.parse(held[KEY] || '{"sessions":[]}').sessions.length;
  const draft = (note, stars) => (held[`${KEY}.draft`] = JSON.stringify({ id: `d${Math.random()}`, date: day, savedAt: "", minutes: 60, note, entries: [{ skillId: "spin", tries: null, stars, target: null, note: "" }] }));
  const nothing = saveTimed({ day, minutes: 0.4 }, now);
  assert.equal(nothing.empty, true);
  assert.match(nothing.error, /cancel/);
  draft("  ", 0);
  assert.equal(saveTimed({ day, minutes: 0 }, now).empty, true, "a plan nobody filled in is nothing");
  draft("Good edges", 0);
  assert.equal(saveTimed({ day, minutes: 0, entries: [] }, now).session?.note, "Good edges");
  draft("", 3);
  assert.equal(saveTimed({ day, minutes: 0 }, now).session?.entries.length, 1);
  delete held[`${KEY}.draft`];
  assert.equal(saveTimed({ day, minutes: 1 }, now).session?.minutes, 1);
  assert.equal(kept(), 3);
  assert.match(read("js/home/after.js"), /if \(r\.empty\) acts\.after\(drop\)/, "and the sheet offers to cancel it");
  const after = read("js/home/after.js");
  assert.match(after, /"Cancel the session", "btn btn--warn", \(\) => \(readClock\(\)\?\.startedAt === clock\.startedAt \? askCancel\(drop, \(\) => d\.close\(\)\) : d\.close\(\)\)\)/, "asked first: it comes up under a second tap on Save");
  assert.match(after, /in_\.addEventListener\("click", [\s\S]{0,220}drop\.remove\(\);/, "and gone once minutes or a skill go in");
});

test("what was cut off or misshapen: the friend box, the age circles, the privacy line, the challenge's long words, the Wardrobe's button", () => {
  assert.match(cssOf("friends"), /\.fr-ask \{ display: none; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(cssOf("you"), /\.ac-page \.field :is\(input:not\(\[type="radio"\], \[type="checkbox"\]\), select\)/);
  for (const f of ["account.html", "start.html"]) assert.match(read(f), /-agree" required><span>I've read the <a href="\/privacy">privacy page<\/a>\.<\/span><\/label>/, f);
  assert.match(cssOf("challenge"), /@media \(max-width: 340px\) \{ \.ch-card \.ch-l \.ch-big:not\(\[data-long="true"\]\)/);
  assert.match(cssOf("wardrobe"), /\.wd-notoy:has\(img\) \{ grid-template-columns: auto minmax\(0, 1fr\);/);
});

test("the owner's page asks for the rest only once the first has answered", () => {
  assert.match(read("js/review.js"), /\nif \(await load\(\)\) loadFaces\(\), loadClubs\(\), loadPresidents\(\), loadShows\(\);\s*$/);
});

test("bigger text: rows wrap only when the browser's text is made bigger, never at the usual size on a 320 px phone", () => {
  for (const f of ["frame", "practice", "trophies", "wardrobe", "skates", "sessions", "warmup"]) assert.match(cssOf(f), /@media \(max-width: 19\.9em\) \{/, f);
  assert.ok(19.9 * 16 < 320);
});

test("the scoreboard gives an empty session's own reason, never that it came too late", async () => {
  const { sessionNumbers } = await import("../public/js/game/xp.js");
  const base = { id: "a", date: "2026-12-27", minutes: 0, note: " ", entries: [] }, spin = { skillId: "spin", tries: null, stars: 0, target: null, note: "wobbly" };
  assert.equal(sessionNumbers(base).empty, true);
  for (const x of [{ minutes: 1 }, { note: "Edges" }, { entries: [spin] }]) assert.equal(sessionNumbers({ ...base, ...x }).empty, false);
  assert.match(read("js/game/kisscry.js"), /nothing = !s\.eligible && numbers\.empty, lines = nothing \? \[\] : breakdown\(s\.parts\)/);
});
