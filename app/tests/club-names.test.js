/* Names inside a club, and the setup after joining (0064, the owner, 2026-12-23; design/club-names.jpg). Who is told what is the
   database's to decide, and is tried in supabase/tests/club_names.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { called, beside, inFull, calledApart, shortOf, shortWords, firstWord, NO_NAMES } from "../public/js/club/names.js";
import { afterJoining, stepsDone } from "../public/js/firstday/model.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const held = { names: new Map([["mossy_axel", "Maya Ramos"]]), asks: new Map(), mine: null };

test("the name first and the username beside it, or the username alone", () => {
  assert.equal(called(held, "mossy_axel"), "Maya Ramos");
  assert.equal(beside(held, "mossy_axel"), "mossy_axel");
  assert.equal(inFull(held, "mossy_axel"), "Maya Ramos (mossy_axel)");
  assert.equal(called(held, "glide_owl"), "glide_owl");
  assert.equal(beside(held, "glide_owl"), null, "never the same word twice");
  assert.equal(inFull(held, "glide_owl"), "glide_owl");
  assert.equal(called(held, "glide_owl", "Gigi"), "Gigi", "a name typed for a fundraiser before");
  /* Usernames that are also words of the language. */
  for (const n of ["constructor", "tostring", "__proto__"]) assert.equal(called(NO_NAMES, n), n);
});

test("two people who share a first name, an initial or a whole name are never shown alike", () => {
  const club = { names: new Map([["mina_c", "Mina Cruz"], ["mina_k", "Mína Chen"], ["ada_q", "Ada Quill"], ["theo_1", "Theo Park"], ["theo_2", "theo park"], ["juno_1", "Juno"], ["juno_2", "Juno Bell"], ["constructor", "Ivy"]]) };
  const said = [...club.names.keys(), "no_name"].map((u) => shortWords(club, u));
  assert.deepEqual(said, ["Mina Cruz", "Mína Chen", "Ada", "Theo Park (theo_1)", "theo park (theo_2)", "Juno (juno_1)", "Juno Bell", "Ivy", "no_name"]);
  assert.equal(new Set(said.map((s) => s.toLowerCase())).size, said.length);
  assert.deepEqual(shortOf(club, "theo_1"), { name: "Theo Park", user: "theo_1" });
  assert.equal(calledApart(club, "mina_c"), "Mina Cruz", "a whole name nobody shares stands alone");
  assert.equal(calledApart(club, "juno_1"), "Juno (juno_1)", "only a first name is told of someone under 18");
  assert.equal(calledApart(club, "ada_q"), "Ada Quill");
  assert.equal(calledApart(NO_NAMES, "ada_q", "Ada"), "Ada");
  /* A page that shows a first name alone asks the club first. */
  assert.match(read("public/js/team/practice/pieces.js"), /t\.short\(p\.username\)/);
  assert.match(read("public/js/team/board.js"), /t\.short\(p\.username\)/);
  for (const f of ["public/js/team/board.js", "public/js/team/practice/pieces.js"]) assert.doesNotMatch(read(f), /t\.first\(/, f);
});

test("the first word shown to someone under 18 is the one the database gives out", () => {
  /* The same names as in supabase/tests/club_names.sql. */
  const sql = read("supabase/tests/club_names.sql"), pairs = [...sql.slice(sql.indexOf("'the first word of '")).split("v(n, f)")[0].matchAll(/\('((?:[^']|'')*)', '((?:[^']|'')*)'\)/g)].map((m) => [m[1], m[2]].map((x) => x.replaceAll("''", "'")));
  assert.ok(pairs.length >= 10);
  for (const [name, first] of pairs) assert.equal(firstWord(name), first, name);
  for (const none of ["", "  ", null, "-"]) assert.equal(firstWord(none), "");
});

test("names stay inside the club's own pages, and are never kept on the device or put in an alert", () => {
  const users = [];
  const walk = (dir) => {
    for (const e of readdirSync(new URL(`../public/js/${dir}`, import.meta.url), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${dir}${e.name}/`);
      else if (e.name.endsWith(".js") && /(club\/|"\.\/)names\.js"/.test(read(`public/js/${dir}${e.name}`))) users.push(`${dir}${e.name}`);
    }
  };
  walk("");
  assert.deepEqual(users.sort(), ["club.js", "club/faces.js", "messages.js", "messages/atname.js", "messages/channel.js", "messages/mention.js", "messages/person.js", "team.js", "team/people.js", "team/photo.js", "team/waiting.js"], "a new page that shows names: is it only for that club's members?");
  assert.doesNotMatch(read("public/js/club/names.js"), /localStorage|sessionStorage|indexedDB/);
  for (const f of ["public/sw.js", "server/webpush.js", "api/push.js", "server/messages.js"]) assert.doesNotMatch(read(f), /club_names|my_name/, f);
});

test("the setup comes back after joining, for someone whose code led past it, and never after a Not now", () => {
  const none = stepsDone(), seen = { seen: true, notNow: false };
  assert.equal(afterJoining(seen, none), "rinks", "shown for a moment, and nothing chosen");
  assert.equal(afterJoining({ seen: false, notNow: false }, none), "rinks", "straight from a link");
  assert.equal(afterJoining(seen, { ...none, rinks: true }), "skates", "from where it was left");
  assert.equal(afterJoining(seen, { ...none, rinks: true, skills: true }), null, "someone who already uses Skate Lodge");
  assert.equal(afterJoining({ seen: true, notNow: true }, none), null);
  const page = read("public/club.html");
  assert.match(page, /id="joined-setup" href="\/first-day" hidden/);
  assert.match(page, /id="ready-setup" href="\/first-day" hidden/);
});

test("the club page shows its first ten members, then everyone on a tap; finding a name looks through all of them", () => {
  const s = readFileSync(new URL("../public/js/club.js", import.meta.url), "utf8");
  assert.match(s, /const SOME = 10;/);
  assert.match(s, /some = !typed && !allShown && rows\.length > SOME \+ 3;/);
  assert.match(readFileSync(new URL("../public/css/app.css", import.meta.url), "utf8"), /\.sf-person\[hidden\] \{ display: none !important; \}/, "hidden rows are really gone");
});
