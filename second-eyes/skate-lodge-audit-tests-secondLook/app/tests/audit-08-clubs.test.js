/* Audit 08: the links the club, coach and "From your coach" pages build go to the right place. All expected to pass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSkills } from "../public/js/practice/skills.js";
import { CARDS, cardFromHash } from "../public/js/skill/cards.js";
import { clubLink, joinFromHash, CODE } from "../public/js/friends/code.js";

const DATA = new URL("../public/data/skills/", import.meta.url);
const lists = JSON.parse(readFileSync(new URL("index.json", DATA))).lists.map((l) => JSON.parse(readFileSync(new URL(l.file, DATA))));
const { skills, levels } = buildSkills(lists);

test("every skill a coach can pick as homework has a card, so homework always links", () => {
  const picker = new Set(levels.flatMap((l) => l.skillIds));
  assert.equal(picker.size, skills.size, "a skill missing from every level's picker");
  for (const id of picker) assert.ok(Object.hasOwn(CARDS, id), `no card for ${id}`);
});

test("homework's link (/skill#id=<skill>) opens that same skill's card", () => {
  for (const id of skills.keys()) {
    const href = `/skill#id=${encodeURIComponent(id)}`;
    const hash = new URL(href, "https://skate-lodge.vercel.app").hash;
    assert.equal(cardFromHash(hash), id, `homework for ${id} opened ${cardFromHash(hash)}`);
    assert.equal(CARDS[id].name.length > 0, true);
  }
});

test("a club invite's QR link carries the code back to the Club page exactly", () => {
  const code = "ABCDEFGH23";
  assert.ok(CODE.test(code));
  const url = new URL(clubLink(code, "https://skate-lodge.vercel.app"));
  assert.equal(url.pathname, "/club");
  assert.equal(joinFromHash(url.hash), code);
  assert.equal(joinFromHash("#add=ABCDEFGH23"), null, "a friend code is not taken as a club invite");
  assert.equal(joinFromHash("#join=ABCDEFGH2I"), null, "letters the database never makes");
});

test("a member's name on the roster opens /profile#u=<username>, which the profile page reads", () => {
  const re = /^#u=([a-z0-9_]{3,20})$/; // profile.js
  for (const u of ["aud", "a_b_c", "skater_123456789012"]) {
    const hash = new URL(`/profile#u=${encodeURIComponent(u)}`, "https://x.example").hash;
    assert.equal(re.exec(hash)?.[1], u);
  }
});
