/* Audit 09: skill cards, the 3-D skater's timing, and the milestone card's counts.
   Tests whose names start with "BUG:" are expected to FAIL against the current code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

// skater.js and poses.js import three.js by its site path ("/vendor/..."): point those paths at public/.
const PUB = new URL("../public", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if (spec.startsWith("/vendor/") || spec.startsWith("/js/")) return next(${JSON.stringify(PUB)} + spec, ctx);
    return next(spec, ctx);
  }`)}`);

const { CARDS, cardFromHash } = await import("../public/js/skill/cards.js");
const { poseOf } = await import("../public/js/skill/poses.js");
const { buildUp } = await import("../public/js/celebrate/stamps.js");

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const dataIds = () => {
  const ids = [];
  for (const f of JSON.parse(read("../public/data/skills/index.json")).lists) {
    for (const l of JSON.parse(read(`../public/data/skills/${f.file}`)).levels) for (const s of l.skills) ids.push(s.id);
  }
  return ids;
};

/* ---------- ids: data <-> cards <-> links ---------- */

test("every skill in the lists has a card, and every card is a skill in the lists (no dead links either way)", () => {
  const ids = dataIds();
  assert.equal(new Set(ids).size, ids.length, "no skill id twice in the lists");
  const missing = ids.filter((id) => !Object.hasOwn(CARDS, id));
  assert.deepEqual(missing, [], "skills with no card");
  const extra = Object.keys(CARDS).filter((id) => !ids.includes(id));
  assert.deepEqual(extra, [], "cards for no skill");
});

test("the homework link's address (from-coach.js) is read back by the card page for every card", () => {
  const src = read("../public/js/from-coach.js");
  assert.match(src, /href = `\/skill#id=\$\{encodeURIComponent\(h\.skill\)\}`/, "homework links with #id=");
  assert.match(read("../public/js/skill.js"), /cardFromHash\(location\.hash\)/, "the card page reads the hash");
  for (const id of Object.keys(CARDS)) assert.equal(cardFromHash(`#id=${encodeURIComponent(id)}`), id, id);
  assert.equal(cardFromHash("?id=basic-1.dip"), null, "a query string is not the card's address");
});

test("each level's skills carry the level's own id prefix, levels in teaching order", () => {
  for (const f of JSON.parse(read("../public/data/skills/index.json")).lists) {
    const d = JSON.parse(read(`../public/data/skills/${f.file}`));
    for (const l of d.levels) for (const s of l.skills) assert.ok(s.id.startsWith(`${l.id}.`), `${s.id} in ${l.id}`);
  }
  const fs = JSON.parse(read("../public/data/skills/lts-freeskate.json")).levels.map((l) => l.id);
  assert.deepEqual(fs, ["pre-free-skate", "free-skate-1", "free-skate-2", "free-skate-3", "free-skate-4", "free-skate-5", "free-skate-6"]);
});

/* ---------- timing: keys and steps cover 0..1 ---------- */

test("every card's keys run from 0 to 1 in order, and a step starts at 0 (so the slider's ends never find no step)", () => {
  for (const [id, c] of Object.entries(CARDS)) {
    const K = c.keys;
    assert.ok(K.length >= 2, `${id}: at least two keys`);
    assert.equal(K[0][0], 0, `${id}: first key at 0`);
    assert.equal(K[K.length - 1][0], 1, `${id}: last key at 1`);
    for (let i = 1; i < K.length; i++) assert.ok(K[i][0] > K[i - 1][0], `${id}: keys in order at ${i}`);
    for (const k of K) for (const j of [2, 3, 4]) assert.ok(Number.isFinite(k[j]), `${id}: key ${JSON.stringify(k)}`);
    assert.ok(c.steps.length && c.steps[0][0] <= 0, `${id}: a step at 0`);
    for (let i = 1; i < c.steps.length; i++) assert.ok(c.steps[i][0] > c.steps[i - 1][0], `${id}: steps in order`);
    for (const [kind] of c.path) assert.ok(["out", "in", "flat", "air", "pick"].includes(kind), `${id}: path ${kind}`);
  }
});

/* skill.js's poseAt, read from the page's own source (skill.js loads WebGL and the DOM, so it can't be imported). */
function pageMath(card) {
  const src = read("../public/js/skill.js");
  const body = src.slice(src.indexOf("const smooth ="), src.indexOf("const stepAt ="));
  const step = src.slice(src.indexOf("const stepAt ="), src.indexOf("let now = 0;"));
  // eslint-disable-next-line no-new-func
  return new Function("card", "poseOf", "lerp", `${body}\n${step}\nreturn { poseAt, stepAt };`)(card, poseOf, (a, b, t) => a + (b - a) * t);
}

test("the slider's ends: t=0 is exactly the first key and t=1 exactly the last, with a step at both", () => {
  for (const [id, c] of Object.entries(CARDS)) {
    const { poseAt, stepAt } = pageMath(c);
    for (const [t, k] of [[0, c.keys[0]], [1, c.keys[c.keys.length - 1]]]) {
      const at = poseAt(t);
      assert.ok(Math.abs(at.x - k[2]) < 1e-9 && Math.abs(at.z - k[3]) < 1e-9, `${id}: place at ${t}`);
      assert.ok(Math.abs(at.q.root.ry - k[4]) < 1e-9, `${id}: facing at ${t}`);
      assert.ok(stepAt(t), `${id}: a step at ${t}`);
      for (const v of Object.values(at.q)) if (Array.isArray(v)) assert.ok(v.every(Number.isFinite), `${id}: joints at ${t}`);
    }
    // Past the ends (a slider never gives these, but play clamps to them) stays at the ends.
    assert.deepEqual(pageMath(c).poseAt(1.2).x, pageMath(c).poseAt(1).x, `${id}: past 1`);
  }
});

/* ---------- the waltz jump's height ---------- */

// The skater's height above the ice at a key: the pose's own lift plus the key's height (as poseAt adds them).
const lift = (k) => ((poseOf(k[1]).root || {}).y || 0) + (k[5] || 0);
const peak = (c) => Math.max(...c.keys.map(lift));

test("BUG: the waltz jump card lifts the skater about as high as the waltz jump in the combination cards, not twice as high", () => {
  // The "air" pose already lifts the skater 0.46 m (skater.js POSES.air root.y). The combination cards' waltz recipe
  // (cards-free.js J.waltz) knows this and adds only h: 0.05; the waltz jump's own card (cards.js) adds 0.45 on top.
  const own = peak(CARDS["pre-free-skate.waltz-jump"]);
  const combo = peak(CARDS["free-skate-1.bonus-jump-options"]);
  const toe = peak(CARDS["free-skate-1.toe-loop"]);
  assert.ok(own <= combo + 0.1, `the waltz jump card's skater peaks at ${own.toFixed(2)} m, the same jump in a combination at ${combo.toFixed(2)} m, a toe loop at ${toe.toFixed(2)} m`);
});

/* ---------- the milestone card's counts ---------- */

const tries = (o) => ({ landed: 0, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 0, ...o });

test("what built up to a first stops at the day of the first, whatever is saved later", () => {
  const sessions = [{ date: "2026-12-01", entries: [{ skillId: "free-skate-1.toe-loop", tries: tries({ fell: 3 }) }] }];
  const later = [...sessions, { date: "2026-12-05", entries: [{ skillId: "free-skate-1.toe-loop", tries: tries({ landed: 4 }) }] }];
  const a = buildUp({ skillId: "free-skate-1.toe-loop", jump: "toe-loop", level: 1, sessions, jumps: [], when: "2026-12-03T10:00" });
  const b = buildUp({ skillId: "free-skate-1.toe-loop", jump: "toe-loop", level: 1, sessions: later, jumps: [], when: "2026-12-03T10:00" });
  assert.deepEqual(a, b);
  assert.deepEqual(a, { sessions: 1, tries: 3, first: "2026-12-01", days: 2 });
});

test("BUG: a Jump Lab milestone card opened again later counts only the jumps up to the first, not ones saved later that day", () => {
  // Jump Lab keeps a time on each jump ("YYYY-MM-DDTHH:MM"), but buildUp compares days only, so the history's
  // "Milestone card" button (jumplab.js celebrateJump) shows more tries after more jumps are saved on the same day.
  const first = { jump: "toe-loop", level: 1, when: "2026-12-04T10:00", outcome: "landed" };
  const before = [{ jump: "toe-loop", level: 1, when: "2026-12-04T09:30", outcome: "fell" }, first];
  const args = { skillId: "free-skate-1.toe-loop", jump: "toe-loop", level: 1, sessions: [], when: first.when };
  const atTheTime = buildUp({ ...args, jumps: before });
  const evening = buildUp({ ...args, jumps: [...before,
    { jump: "toe-loop", level: 1, when: "2026-12-04T18:00", outcome: "landed" },
    { jump: "toe-loop", level: 1, when: "2026-12-04T18:05", outcome: "fell" }] });
  assert.equal(atTheTime.tries, 2);
  assert.equal(evening.tries, atTheTime.tries, `the same first: ${atTheTime.tries} tries when it happened, ${evening.tries} when opened again that evening`);
});

test("BUG: a practice-log waltz first counts the Jump Lab waltz jumps whatever level they were saved under", () => {
  // stamps.js treats a waltz at any level as the waltz skill (skillForJump, firstsIn), and Jump Lab lets a waltz be saved
  // as "Double"; but practice.js asks buildUp for level 1 only, so those tries vanish from the card.
  const jumps = [{ jump: "waltz", level: 2, when: "2026-12-02T10:00", outcome: "fell" }];
  const sessions = [{ date: "2026-12-04", entries: [{ skillId: "pre-free-skate.waltz-jump", tries: tries({ landed: 1 }) }] }];
  const b = buildUp({ skillId: "pre-free-skate.waltz-jump", jump: "waltz", level: 1, sessions, jumps, when: "2026-12-04" });
  assert.deepEqual(b, { sessions: 2, tries: 2, first: "2026-12-02", days: 2 }, `got ${JSON.stringify(b)}`);
});
