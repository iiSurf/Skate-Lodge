/* Jump Lab in more places (design/new-look-more-jump.jpg, the owner's yes 2026-12-24): your last jump on Home, the shelf in
   the trophy room, and on a friend's page the names of the jumps they've landed, once they turned that on. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shelfOf, dayWord, SHELF, JUMPS, cardFor } from "../public/js/jump/tiles.js";
import { CARDS } from "../public/js/skill/cards.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const jump = (id, jump, outcome, savedAt, more = {}) => ({ id, jump, outcome, savedAt, level: 1, ...more });

test("the shelf: the first time each jump was landed on film, oldest first, then the ones still to come", () => {
  const s = shelfOf([
    jump(5, "salchow", "landed", "2026-12-20T03:00:00Z"), jump(4, "salchow", "landed", "2026-12-12T03:00:00Z"), jump(3, "loop", "fell", "2026-12-11T03:00:00Z"),
    jump(2, "waltz", "landed", "2026-12-15T03:00:00Z", { when: "2026-10-18T20:00:00Z" }), jump(1, "other", "landed", "2026-12-01T03:00:00Z"), jump(9, "axel", "landed", "not a day"),
  ]);
  assert.deepEqual(s.map((x) => [x.jump, x.id]), [["waltz", 2], ["salchow", 4], ["toe-loop", undefined], ["loop", undefined], ["flip", undefined], ["lutz", undefined], ["axel", undefined]]);
  assert.deepEqual(shelfOf([]).map((x) => x.jump), SHELF, "nothing landed yet: every one is still to come");
  for (const k of SHELF) assert.ok(JUMPS[k] && CARDS[cardFor(k)], `${k} has a name and a card to open`);
});

test("a jump's day in words, by this device's own days", () => {
  const now = new Date(2026, 11, 24, 0, 20), at = (...d) => new Date(...d).toISOString();
  assert.equal(dayWord(at(2026, 11, 24, 0, 5), now), "Today");
  assert.equal(dayWord(at(2026, 11, 23, 23, 55), now), "Yesterday", "ten minutes ago, but the day before");
  assert.equal(dayWord(at(2026, 11, 18, 12), now), new Date(2026, 11, 18).toLocaleDateString(undefined, { weekday: "long" }));
  assert.match(dayWord(at(2026, 11, 17, 12), now), /17/, "a week ago is a date: the same weekday would mislead");
  assert.match(dayWord(at(2025, 11, 23, 12), now), /2025/);
  assert.equal(dayWord("nonsense", now), "");
});

test("Home and the shelf read what Jump Lab keeps on this device, and ask nobody", () => {
  for (const f of ["js/home/jump.js", "js/game/jumpshelf.js"]) {
    const s = read(f);
    assert.match(s, /listJumpHeads\(\)/, "never a jump's body points, which are slow to read");
    assert.doesNotMatch(s, /gameCall|fetch\(|innerHTML|localStorage|sessionStorage/, f);
  }
  assert.match(read("home.html"), /<section class="hm-jump" id="hm-jump" aria-labelledby="hm-jump-h" hidden>/, "no jump, no card");
});

test("a friend's jumps: names from the database's answer only, and never one it didn't send", () => {
  const m = read("js/friends/mate.js"), j = read("js/friends/jumps.js");
  assert.match(m, /SHELF\.filter\(\(k\) => Array\.isArray\(p\.jumps\) && p\.jumps\.includes\(k\)\)/, "only a jump we know the name of");
  assert.match(m, /drawJumps\(\[\]\);/, "the friend looked at before never shows through");
  assert.match(m, /if \(friend\) drawShowMine/);
  assert.match(j, /typeof r\?\.on === "boolean" \? r\.on : null/, "no switch without script 0073");
  assert.match(j, /if \(kept === null\) s\.checked = !s\.checked;/, "a switch that didn't save goes back");
  assert.doesNotMatch(j, /localStorage|sessionStorage|innerHTML/);
});

test("the switch is on Profile too, off until it's turned on, and Privacy says what it shows", () => {
  assert.match(read("account.html"), /<label class="lk-ln" id="landed" hidden>.*<input type="checkbox" role="switch" class="lk-switch" id="show-landed"><\/label>/);
  assert.match(read("js/account.js"), /const KEEP = \[[^\]]*"landed"/);
  const p = read("privacy.html");
  assert.match(p, /<strong>Jumps you've landed:<\/strong> off until you turn it on/);
  assert.match(p, /never a video, a skeleton of you, a number of turns, a day, or how many tries it took\. Clubmates who aren't your friends don't see them\./);
  const sql = readFileSync(new URL("../supabase/migrations/0073_shared_jumps.sql", import.meta.url), "utf8");
  assert.match(sql, /jumps_shown boolean not null default false/);
});

test("only one friend's drawn jumps are kept on the device, by the clothes and never the name", () => {
  const s = read("js/skill/moving.js");
  assert.match(s, /if \(shelf\) await dropOthers\(store, at, `\$\{at\}\$\{wornName\(outfit\)\}\/`\)/);
  assert.match(s, /was\.startsWith\(at\) && !was\.startsWith\(mine\)/);
});

test("your skater wears your clothes at once, on a device that hasn't heard what they are", () => {
  assert.match(read("js/skill/pictures.js"), /export const wornNow = async \(\) => \(knowsWorn\(\) \? localWorn\(\) : \(await askWorn\(\)\)\?\.worn \|\| localWorn\(\)\);/);
  for (const f of ["js/jumplab.js", "js/game/jumpshelf.js"]) assert.match(read(f), /await wornNow\(\)/, f);
});

test("Skate shops opens on every shop when none is near, never on a big nought", () => {
  assert.match(read("js/shops.js"), /if \(filter === "near" && \$\("sh-n"\)\.textContent === "0"\) f\.g\.querySelector\('\[data-v="all"\]'\)\.click\(\);/);
});
