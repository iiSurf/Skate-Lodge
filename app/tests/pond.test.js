/* Friends online, the friend card and ponds (the owner, 2026-12-22): the words, the stickers, and what must stay true. The
   database's own checks are in supabase/tests/friends_online.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onWords, onRank } from "../public/js/account/online.js";
import { STICKERS } from "../public/js/pond/stickers.js";
import { onLine } from "../public/js/home/pond.js";
import { pageForPath } from "../public/js/frame/pages.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0052_friends_online.sql");

test("the rough steps in words, and nothing for someone who isn't shown", () => {
  const w = (step, n) => onWords({ step, n });
  assert.deepEqual([w("now"), w("hour"), w("hours", 1), w("hours", 2), w("days", 1), w("days", 6), w("week")],
    ["Online now", "In the last hour", "About an hour ago", "2 hours ago", "Yesterday", "6 days ago", "Over a week ago"]);
  for (const bad of [null, undefined, {}, { step: "x" }, { step: "hours", n: "<b>" }, { step: "days", n: 0 }]) assert.equal(onWords(bad), null);
});

test("who's on comes first, then the latest, then those who aren't shown", () => {
  const steps = [null, { step: "week" }, { step: "days", n: 2 }, { step: "hours", n: 23 }, { step: "hours", n: 2 }, { step: "hour" }, { step: "now" }];
  const ranks = steps.map(onRank);
  assert.deepEqual([...ranks].sort((a, b) => b - a), ranks);
});

test("the line under Friends online", () => {
  assert.equal(onLine([]), "No one's on right now.");
  assert.equal(onLine(["a"]), "a is on now");
  assert.equal(onLine(["a", "b"]), "a and b are on now");
  assert.equal(onLine(["a", "b", "c", "d", "e"]), "a, b and 3 more are on now");
});

test("the page and the database have the same six stickers", () => {
  const ids = STICKERS.map(([id]) => `'${id}'`).join(", ");
  assert.equal(SQL.split(`(${ids})`).length - 1, 2, "the table's rule and leave_sticker's");
  assert.equal(new Set(STICKERS.map(([id]) => id)).size, 6);
});

test("a visitor isn't told who left a sticker, and nothing is kept before the note", () => {
  const visit = SQL.match(/create function public\.visit_pond[\s\S]*?\n\$\$;/)[0];
  assert.doesNotMatch(visit, /'from'|f\.username/);
  const on = SQL.match(/create function public\.i_am_on[\s\S]*?\n\$\$;/)[0];
  assert.ok(on.indexOf("online_told_at is null then") < on.indexOf("insert into public.last_on"));
});

test("the pond is in Friends' part of the menu, and every movement has a still state", () => {
  assert.equal(pageForPath("/pond#u=glide_owl"), "friends");
  assert.match(read("public/css/pond.css"), /prefers-reduced-motion: reduce\) \{ \.pd-new \.pd-st1 \{ animation: none/);
  assert.match(read("public/js/pond/figures.js"), /reduce\.matches/);
  assert.doesNotMatch(read("public/pond.html") + read("public/home.html"), /style="|v-skater/);
});
