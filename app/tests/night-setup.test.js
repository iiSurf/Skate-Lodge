/* The night of 2026-12-26: setting up, the report card, sharpening hours and Find, found wrong by running the pages' own
   code on a small made-up page. Each fails without its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setup, tick, El } from "./sweep2-24-harness.mjs";

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
El.prototype.before = function before(...n) {
  const c = this.parent.children;
  c.splice(c.indexOf(this), 0, ...n);
  for (const x of n) x.parent = this.parent;
};
El.prototype.removeAttribute = function removeAttribute(k) {
  delete this.attrs[k];
};

test("a double tap on Next or Skip answers one step of the setup, not two", async () => {
  for (const id of ["fd-next", "fd-skip"]) {
    const p = setup({ hash: "" });
    await import(`../public/js/firstday.js?twice-${id}`);
    await tick(60);
    p.get(id).click();
    p.get(id).click();
    await tick(60);
    assert.equal(location.hash || p.hash, "#skates", id);
    assert.equal(p.items["skatelodge.skates.v1"], undefined, "no skates nobody chose");
  }
});

test("setting up on a Sunday follows the rink's freestyle too, from next week's list", async () => {
  const on = (date, kind) => ({ id: date + kind, rinkId: "kent", date, start: "10:00", end: "11:00", kind });
  const week = { start: "2026-12-21", rinks: [{ id: "kent", name: "Kent" }], sources: [{ rinkId: "kent" }], sessions: [on("2026-12-27", "public")] };
  const p = setup({ hash: "", week }), was = globalThis.fetch, asked = [];
  globalThis.fetch = async (u, o) => {
    asked.push(String(u));
    return String(u) === "/api/week?start=2026-12-28" ? { ok: true, json: async () => ({ ...week, start: "2026-12-28", sessions: [on("2026-12-29", "freestyle")] }) } : was(u, o);
  };
  await import("../public/js/firstday.js?sunday");
  await tick(60);
  p.get("fd-body").find("fd-rink")[0].click();
  assert.ok(asked.includes("/api/week?start=2026-12-28"));
  assert.deepEqual(JSON.parse(p.items["skatelodge.myice.v1"]).sort(), ["kent|freestyle", "kent|public"]);
  globalThis.fetch = was;
});

test("the report card's picks can be cleared after a save, and a picked skill has one chip", async () => {
  const p = setup({});
  globalThis.requestAnimationFrame = (f) => f();
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  const { drawReport } = await import("../public/js/report/view.js"), { weekFrom } = await import("../public/js/season/week.js"), { cleanLog } = await import("../public/js/practice/log.js");
  const log = cleanLog({ schema: 1, sessions: [{ id: "t1", date: "2026-12-22", savedAt: "2026-12-22T20:00:00Z", minutes: 60, entries: [{ skillId: "a.spin", stars: 1 }] }] });
  const skills = { skills: new Map(["a.spin", "b.new"].map((id) => [id, { id, name: id, cat: "spins" }])), levels: [{ key: "pre-free-skate", name: "X", label: "X", program: "p", skillIds: ["a.spin", "b.new"] }], groups: [] };
  const root = new El();
  root.append(...drawReport(weekFrom("2026-12-22", "2026-12-26"), { log, colors: new Map(), skills, skillName: (i) => i, today: "2026-12-26", syncSoon() {}, hero() {} }));
  const by = (t) => root.all((n) => n.tagName === "BUTTON" && n.textContent.includes(t)), save = by("Put these")[0], chip = by("a.spin")[0];
  chip.click();
  save.click();
  assert.match(p.items["skatelodge.weekpicks.v1"], /a\.spin/);
  chip.click();
  assert.equal(Boolean(save.disabled), false, "what was saved can be cleared");
  save.click();
  assert.doesNotMatch(p.items["skatelodge.weekpicks.v1"] || "", /a\.spin/);

  const add = by("Pick a skill")[0], pick = async (n) => {
    document.body.children.length = 0;
    add.click();
    await tick(20);
    document.body.all((x) => String(x.className).includes("rc-pick"))[n].click();
  };
  await pick(0);
  assert.equal(chip.attrs["aria-pressed"], "true", "the chip already there is ticked");
  await pick(1);
  by("b.new")[0].click();
  await pick(1);
  assert.deepEqual(by("b.new").map((b) => b.attrs["aria-pressed"]), ["true"]);
});

test("Sharpen every: a number outside 10 to 60 isn't swapped for one on the way", async () => {
  setup({});
  const { el, choices } = await import("../public/js/skates/ui.js"), S = await import("../public/js/skates/model.js");
  const s = src("skates.js"), a = s.indexOf("function limitChips"), fn = s.slice(a, s.indexOf("\n}\n", a) + 2);
  const limitChips = new Function("el", "choices", "S", `return ${fn}`)(el, choices, S);
  const typed = (t) => {
    let lim = 25;
    const host = new El(), box = new El("div", "x");
    host.append(box);
    const o = limitChips(box, 25, (h) => (lim = h), "l").g.all((n) => n.tagName === "INPUT")[0];
    for (let i = 1; i <= t.length; i += 1) {
      o.value = t.slice(0, i);
      for (const f of o.listeners.input) f();
    }
    return lim;
  };
  assert.deepEqual([typed("100"), typed("5"), typed("45")], [NaN, NaN, 45]);
  assert.equal((s.match(/textContent = LIMIT_SAYS/g) || []).length, 2, "both Saves say so");
});

test("one jump from two programs in one session is one session of trying it", async () => {
  const { seasonTotals } = await import("../public/js/season/model.js"), { cleanLog } = await import("../public/js/practice/log.js");
  const e = (skillId, landed) => ({ skillId, tries: { landed, fell: 2 }, stars: 0 });
  const t = seasonTotals({ start: "2026-07-01", end: "2027-06-30" }, { today: "2026-12-26", sessions: cleanLog({ schema: 1, sessions: [{ id: "s1", date: "2026-12-20", savedAt: "2026-12-20T20:00:00Z", minutes: 60, entries: [e("badge-9.bunny-hop", 0), e("basic-6.bunny-hop", 1)] }] }).sessions });
  assert.deepEqual(t.firsts.map((f) => f.after), [1]);
});

test("Find asks again for what it couldn't load, and a warm up ended in another tab isn't counted twice", () => {
  assert.match(src("frame/find.js"), /if \(!got\.whole\)[^\n]*all = null/);
  const w = src("warmup.js");
  assert.match(w, /function finish\(\) \{\n {2}if \(endedElsewhere\(\)\) return;/);
  assert.match(w, /e\.key === RUN_KEY && endedElsewhere\(\)/);
});
