/* A skater's records that used to stay on the phone, kept in their account too (the owner, 2026-12-06): programs,
   starred calendar sessions, Choose my ice, ticked drills and the settings. A lost phone loses none of them; a program
   changed on two phones keeps the later change whole; one deleted anywhere stays deleted; the music's shape and the
   last rink stay on the phone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../public/js/account/records.js";
import { readStamps, stamp, claimStamps, STAMPS_KEY } from "../public/js/account/stamps.js";
import * as P from "../public/js/program/plan.js";
import { PHONE_KEYS } from "../public/js/account/clear.js";
import * as C from "../public/js/music/clean.js";

class Store {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  get length() {
    return this.m.size;
  }
}

/* Enough of Supabase's client: tables of rows for one signed-in user, who sees only their own rows. */
function account(tables = {}, user = "u1", cap = null) {
  const from = (t) => {
    const q = { op: "select", filters: [], range: null, one: false, payload: null, opts: null };
    const rows = () => (tables[t] ||= []);
    const match = (r) => (r.user_id === undefined || r.user_id === user) && q.filters.every((f) => f(r));
    const run = () => {
      if (q.op === "delete") {
        tables[t] = rows().filter((r) => !match(r));
        return { data: null, error: null };
      }
      if (q.op === "update") {
        for (const r of rows()) if (match(r)) Object.assign(r, q.payload);
        return { data: null, error: null };
      }
      if (q.op === "upsert") {
        const keys = (q.opts?.onConflict || "user_id").split(",");
        const row = { ...q.payload };
        /* 0028: never a time more than five minutes ahead of the account's clock. */
        if (cap && Date.parse(row.updated_at) > Date.parse(cap)) row.updated_at = cap;
        const i = rows().findIndex((r) => keys.every((k) => r[k] === row[k]));
        if (i >= 0) rows()[i] = { ...rows()[i], ...row };
        else rows().push(row);
        return { data: [row], error: null };
      }
      let out = rows().filter(match);
      if (q.range) out = out.slice(q.range[0], q.range[1] + 1);
      return { data: q.one ? out[0] ?? null : out, error: null };
    };
    const b = {
      select: () => b,
      order: () => b,
      range: (a, z) => ((q.range = [a, z]), b),
      eq: (c, v) => (q.filters.push((r) => r[c] === v), b),
      in: (c, list) => (q.filters.push((r) => list.includes(r[c])), b),
      maybeSingle: () => ((q.one = true), b),
      delete: () => ((q.op = "delete"), b),
      upsert: (p, o) => ((q.op = "upsert"), (q.payload = p), (q.opts = o), b),
      update: (p) => ((q.op = "update"), (q.payload = p), b),
      then: (res, rej) => Promise.resolve().then(run).then(res, rej),
    };
    return b;
  };
  return { from, tables };
}

const TODAY = "2026-12-06";
const prog = (id, updated, more = {}) =>
  P.cleanProgram({ id, name: `Program ${id}`, kind: "free", lengthSec: 100, path: [[10, 10], [50, 40]], elements: [{ id: "e1", name: "Toe loop", type: "jump", codes: ["1T"], x: 50, y: 40, at: 12 }], moments: [], peaks: [0.2, 0.9], updated, ...more });
const putPrograms = (s, list) => s.setItem(R.PROGRAMS_KEY, JSON.stringify({ schema: 1, programs: list }));
const sync = (sb, s, opts = {}) => R.syncRecords(sb, { user: "u1", storage: s, today: TODAY, ...opts });

/* ---------- what to do with each program ---------- */

test("a program only here goes up; only in the account comes down; the later change wins whole", () => {
  const t = (iso) => Date.parse(iso);
  const local = [prog("new", "2026-12-06T10:00:00Z"), prog("mine-newer", "2026-12-06T12:00:00Z"), prog("theirs-newer", "2026-12-06T09:00:00Z"), prog("same", "2026-12-06T08:00:00Z", { acct: "u1" })];
  const remote = new Map([["mine-newer", t("2026-12-06T11:00:00Z")], ["theirs-newer", t("2026-12-06T10:00:00Z")], ["same", t("2026-12-06T08:00:00Z")], ["other-phone", t("2026-12-05T08:00:00Z")]]);
  const plan = R.programPlan({ local, remote, user: "u1", since: t("2026-12-06T07:00:00Z") });
  assert.deepEqual(plan, { push: ["new", "mine-newer"], pull: ["theirs-newer", "other-phone"], drop: [], same: ["same"] });
});

test("a program sent but never marked as in the account is brought down once, so a deletion elsewhere is recognised later", () => {
  const t = (iso) => Date.parse(iso);
  /* A sync sent it and stopped before writing down that the account has it (the journal's separate review, 2026-12-12). */
  const local = [prog("unmarked", "2026-12-06T08:00:00Z"), prog("marked", "2026-12-06T08:00:00Z", { acct: "u1" })];
  const remote = new Map([["unmarked", t("2026-12-06T08:00:00Z")], ["marked", t("2026-12-06T08:00:00Z")]]);
  assert.deepEqual(R.programPlan({ local, remote, user: "u1", since: t("2026-12-06T09:00:00Z") }), { push: [], pull: ["unmarked"], drop: [], same: ["marked"] });
});

test("a program deleted on another phone is removed here, unless it was changed here since", () => {
  const t = (iso) => Date.parse(iso);
  const since = t("2026-12-06T10:00:00Z");
  const local = [prog("gone-there", "2026-12-06T09:00:00Z", { acct: "u1" }), prog("changed-here", "2026-12-06T11:00:00Z", { acct: "u1" }), prog("never-sent", "2026-12-06T09:00:00Z")];
  assert.deepEqual(R.programPlan({ local, remote: new Map(), user: "u1", since }), { push: ["changed-here", "never-sent"], pull: [], drop: ["gone-there"], same: [] });
  /* Saved to another account before: this one never had it, so it goes up rather than being removed. */
  assert.deepEqual(R.programPlan({ local: [prog("x", "2026-12-06T09:00:00Z", { acct: "u2" })], remote: new Map(), user: "u1", since }).drop, []);
  /* Moving a phone's programs in (the skater said yes), or after the clock moved back: nothing is removed. */
  assert.deepEqual(R.programPlan({ local, remote: new Map(), user: "u1", since, firstTime: true }).drop, []);
  assert.deepEqual(R.programPlan({ local, remote: new Map(), user: "u1", since: 0 }).drop, []);
});

test("a program deleted here and waiting is neither sent nor brought back", () => {
  const plan = R.programPlan({ local: [prog("a", "2026-12-06T09:00:00Z")], remote: new Map([["b", 1]]), user: "u1", gone: new Set(["a", "b"]) });
  assert.deepEqual(plan, { push: [], pull: [], drop: [], same: [] });
});

test("merging keeps a change made while the sync ran, and the music's shape on this phone", () => {
  const t = (iso) => Date.parse(iso);
  const seen = new Map([["a", t("2026-12-06T09:00:00Z")], ["b", t("2026-12-06T09:00:00Z")], ["c", t("2026-12-06T09:00:00Z")]]);
  const fresh = [prog("a", "2026-12-06T09:00:00Z", { peaks: [0.5] }), prog("b", "2026-12-06T12:30:00Z"), prog("c", "2026-12-06T09:00:00Z")];
  const pulled = [prog("a", "2026-12-06T10:00:00Z", { name: "From the other phone", peaks: [], acct: "u1" }), prog("b", "2026-12-06T10:00:00Z", { name: "Older" }), prog("d", "2026-12-06T10:00:00Z"), prog("e", "2026-12-06T10:00:00Z")];
  const { list, down } = R.mergePrograms({ fresh, seen, pulled, pushed: ["c"], deletedNow: new Set(["e"]), user: "u1" });
  const by = Object.fromEntries(list.map((p) => [p.id, p]));
  assert.equal(by.a.name, "From the other phone");
  assert.deepEqual(by.a.peaks, [0.5], "the music shape stays this phone's own");
  assert.equal(by.b.name, "Program b", "changed here during the sync: kept");
  assert.equal(by.c.acct, "u1", "sent and unchanged: marked as in the account");
  assert.ok(by.d, "new from the account: added");
  assert.ok(!by.e, "deleted here meanwhile: not brought back");
  assert.equal(down, 2);
});

test("a program's row holds the plan and never the music's shape or the phone's bookkeeping", () => {
  const row = R.programRow(prog("a", "2026-12-06T09:00:00Z", { acct: "u1", eventDate: "2027-03-14", event: "Spring show" }));
  /* "music" is the music room's choices and the file's name and length, never the file (0032); "runs" counts by day. */
  assert.deepEqual(Object.keys(row).sort(), ["elements", "event", "event_date", "id", "kind", "length_sec", "moments", "music", "name", "path", "runs", "updated_at"]);
  assert.equal(row.event_date, "2027-03-14");
  assert.equal(R.programRow(prog("b", "")).updated_at, "2000-01-02T00:00:00.000Z", "no time: the oldest the account takes, so any real copy wins");
  assert.equal(R.programRow(prog("c", "2026-12-06T09:00:00Z", { eventDate: "1899-01-01" })).event_date, null);
  /* Elements carry only the keys the database allows (0028, program_elements_ok). */
  for (const e of row.elements) for (const k of Object.keys(e)) assert.ok(["id", "name", "type", "codes", "skillId", "x", "y", "at", "dur"].includes(k), k);
  /* A row from the account is cleaned as the phone cleans every program. */
  const back = R.programFromRow({ ...row, name: "x".repeat(500), elements: [{ id: "bad id!", name: "<b>" }], path: [[999, 999], [1, 1]] }, "u1");
  assert.equal(back.name.length, P.LIMITS.name);
  assert.deepEqual(back.elements, []);
  assert.equal(back.acct, "u1");
});

/* ---------- the small records ---------- */

test("each small record: the later one wins whole, and an empty phone takes the account's", () => {
  assert.equal(R.docAction(0, null, false), "none");
  assert.equal(R.docAction(0, null, true), "push", "the account has none: this phone's goes up");
  assert.equal(R.docAction(0, 5, false), "pull", "nothing here: the account's comes down (a new phone)");
  assert.equal(R.docAction(0, 5, true), "merge", "no time here and something on both sides: put together, nothing lost");
  assert.equal(R.docAction(9, 5, false), "push", "emptied here, later: the empty one goes up");
  assert.equal(R.docAction(5, 9, true), "pull");
  assert.equal(R.docAction(5, 5, true), "none");
});

test("only what the account takes is sent: calendar picks of today on, known kinds of ice, drill numbers, our themes", () => {
  assert.deepEqual(R.cleanPickKeys(["kent|2026-12-08|06:00|07:00|freestyle", "kent|2026-12-01|06:00|07:00|freestyle", "kent|2026-12-08|25:00|07:00|freestyle", "<script>", 5], TODAY), ["kent|2026-12-08|06:00|07:00|freestyle"]);
  assert.deepEqual(R.cleanChoiceKeys(["kent|freestyle", "kent|hockey", "kent|freestyle", "Kent|public"]), ["kent|freestyle"]);
  assert.deepEqual(R.cleanDrills([3, 1, 1, 40, -1, 2.5, "2"]), [1, 3]);
  assert.deepEqual(R.cleanSettings({ look: "hotpink", iceView: "all" }), { look: null, iceView: "all", seasonMonth: null, homeTop: null, learned: [] });
  assert.deepEqual(R.cleanSettings({ homeTop: "forest", learned: ["here", "my address is", "landed", "here", 5] }), { look: null, iceView: null, seasonMonth: null, homeTop: null, learned: ["landed", "here"] });
  assert.equal(R.cleanSettings({ homeTop: "pond" }).homeTop, "pond");
  assert.deepEqual(R.cleanSettings({ seasonMonth: "13" }).seasonMonth, null);
  assert.deepEqual(R.cleanSettings({ seasonMonth: "9" }).seasonMonth, 9);
});

/* ---------- a lost phone loses nothing ---------- */

test("everything saved on one phone comes back on a new one", async () => {
  const sb = account();
  const a = new Store();
  putPrograms(a, [prog("p1", "2026-12-06T09:00:00Z")]);
  a.setItem(R.PICKS_KEY, JSON.stringify(["kent|2026-12-08|06:00|07:00|freestyle", "shared:11111111-2222-3333-4444-555555555555"]));
  a.setItem(R.MY_ICE_KEY, JSON.stringify(["kent|freestyle"]));
  a.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, JSON.stringify([0, 2]));
  a.setItem(R.LOOK_KEY, "cabin");
  a.setItem(R.VIEW_KEY, "all");
  stamp("picks", "2026-12-06T09:00:00.000Z", a);
  const up = await sync(sb, a, { firstTime: true });
  assert.equal(up.up, 5, "a program, picks, choices, settings and a skill's drills");
  assert.deepEqual(sb.tables.ice_picks[0].keys, ["kent|2026-12-08|06:00|07:00|freestyle"], "only calendar picks: stars on shared sessions are the account's already");
  assert.equal(sb.tables.programs[0].peaks, undefined, "the music's shape stays on the phone");

  const b = new Store();
  b.setItem(R.PICKS_KEY, JSON.stringify(["shared:99999999-2222-3333-4444-555555555555"]));
  const down = await sync(sb, b, { firstTime: true });
  assert.equal(down.down, 5);
  assert.equal(R.readPrograms(b)[0].name, "Program p1");
  assert.deepEqual(R.readPrograms(b)[0].peaks, [], "the shape comes back when the music is loaded again");
  assert.deepEqual(JSON.parse(b.getItem(R.PICKS_KEY)).sort(), ["kent|2026-12-08|06:00|07:00|freestyle", "shared:99999999-2222-3333-4444-555555555555"], "this phone's stars on shared sessions stay");
  assert.deepEqual(JSON.parse(b.getItem(R.MY_ICE_KEY)), ["kent|freestyle"]);
  assert.deepEqual(JSON.parse(b.getItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`)), [0, 2]);
  assert.equal(b.getItem(R.LOOK_KEY), "cabin");
  assert.equal(b.getItem(R.VIEW_KEY), "all");
  const again = await sync(sb, b);
  assert.deepEqual([again.up, again.down], [0, 0], "a second sync changes nothing");
});

test("a change on one phone reaches the other, and an emptied list stays empty", async () => {
  const sb = account();
  const a = new Store(), b = new Store();
  a.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, JSON.stringify([0, 2]));
  stamp("drills:free-skate-1.toe-loop", "2026-12-06T09:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  await sync(sb, b);
  b.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, "[]");
  stamp("drills:free-skate-1.toe-loop", new Date(Date.now() + 1000).toISOString(), b);
  await sync(sb, b);
  await sync(sb, a);
  assert.deepEqual(JSON.parse(a.getItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`)), [], "unticked on the other phone");
});

test("a program deleted on one phone is deleted on the other, and never comes back", async () => {
  const sb = account();
  const a = new Store(), b = new Store();
  putPrograms(a, [prog("p1", "2026-12-06T09:00:00Z")]);
  await sync(sb, a, { firstTime: true });
  await sync(sb, b);
  assert.equal(R.readPrograms(b).length, 1);
  /* Deleted on b: it waits as a deletion and goes first. */
  putPrograms(b, []);
  const r = await sync(sb, b, { gone: new Set(["p1"]), since: "2026-12-06T10:00:00Z" });
  assert.deepEqual(r.sentPrograms, ["p1"]);
  assert.equal(sb.tables.programs.length, 0);
  /* a had it from before the last sync, and didn't change it: it goes there too, and isn't sent back. */
  await sync(sb, a, { since: "2026-12-06T10:00:00Z" });
  assert.equal(R.readPrograms(a).length, 0);
  assert.equal(sb.tables.programs.length, 0);
});

test("a program changed on two phones keeps the later change whole", async () => {
  const sb = account();
  const a = new Store(), b = new Store();
  putPrograms(a, [prog("p1", "2026-12-06T09:00:00Z")]);
  await sync(sb, a, { firstTime: true });
  await sync(sb, b);
  putPrograms(a, [prog("p1", "2026-12-06T11:00:00Z", { name: "From a", acct: "u1" })]);
  putPrograms(b, [prog("p1", "2026-12-06T12:00:00Z", { name: "From b", acct: "u1" })]);
  await sync(sb, a);
  await sync(sb, b);
  await sync(sb, a);
  assert.equal(R.readPrograms(a)[0].name, "From b");
  assert.equal(R.readPrograms(b)[0].name, "From b");
});

/* ---------- run-throughs (the separate review, 2026-12-12) ---------- */

const twoPhones = async () => {
  const sb = account();
  const a = new Store(), b = new Store();
  putPrograms(a, [prog("p1", "2026-12-06T09:00:00Z")]);
  await sync(sb, a, { firstTime: true });
  await sync(sb, b);
  return { sb, a, b };
};
const only = (s) => R.readPrograms(s)[0];

test("run-throughs counted on two phones are put together, and counting never changes the program's time", async () => {
  const { sb, a, b } = await twoPhones();
  putPrograms(a, [{ ...only(a), runs: [["2026-12-06", 2, 0, 0]] }]);
  putPrograms(b, [{ ...only(b), runs: [["2026-12-06", 1, 1, 0], ["2026-12-05", 0, 0, 1]] }]);
  await sync(sb, a);
  await sync(sb, b);
  await sync(sb, a);
  const want = [["2026-12-06", 2, 1, 0], ["2026-12-05", 0, 0, 1]];
  assert.deepEqual(only(a).runs, want);
  assert.deepEqual(only(b).runs, want);
  assert.deepEqual(sb.tables.programs[0].runs, want);
  assert.equal(Date.parse(sb.tables.programs[0].updated_at), Date.parse("2026-12-06T09:00:00Z"), "the program's time is still the plan's");
  assert.equal(Date.parse(only(a).updated), Date.parse("2026-12-06T09:00:00Z"));
});

test("a newer plan from elsewhere keeps the run-throughs counted here with no signal, and they never make this phone's older plan win", async () => {
  const { sb, a, b } = await twoPhones();
  /* At the rink with no signal, a counts one; then the planner on b changes the plan. */
  putPrograms(a, [{ ...only(a), runs: [["2026-12-06", 1, 0, 0]] }]);
  putPrograms(b, [{ ...only(b), name: "New plan", updated: "2026-12-06T11:00:00Z" }]);
  await sync(sb, b);
  await sync(sb, a);
  await sync(sb, b);
  for (const s of [a, b]) {
    assert.equal(only(s).name, "New plan");
    assert.deepEqual(only(s).runs, [["2026-12-06", 1, 0, 0]]);
  }
});

test("a plan sent from here keeps the run-throughs another phone already sent", async () => {
  const { sb, a, b } = await twoPhones();
  putPrograms(b, [{ ...only(b), runs: [["2026-12-05", 1, 0, 0]] }]);
  await sync(sb, b);
  putPrograms(a, [{ ...only(a), name: "Changed here", updated: "2026-12-06T11:00:00Z", runs: [["2026-12-06", 0, 1, 0]] }]);
  await sync(sb, a);
  const want = [["2026-12-06", 0, 1, 0], ["2026-12-05", 1, 0, 0]];
  assert.equal(sb.tables.programs[0].name, "Changed here");
  assert.deepEqual(sb.tables.programs[0].runs, want);
  assert.deepEqual(only(a).runs, want);
});

test("once, every program comes down again, so one whose music room choices an older page dropped gets them back", async () => {
  const sb = account();
  const a = new Store(), b = new Store();
  putPrograms(a, [prog("p1", "2026-12-06T09:00:00Z", { music: { countdown: 15, speed: 80 } })]);
  await sync(sb, a, { firstTime: true });
  assert.equal(a.getItem(R.REFRESH_KEY), "1");
  /* b brought it down on the page from before the music room: same time as the account's, the choices gone. */
  putPrograms(b, [{ ...only(a), music: undefined }]);
  assert.equal(only(b).music.countdown, C.DEFAULT_MUSIC.countdown);
  await sync(sb, b);
  assert.equal(only(b).music.countdown, 15);
  assert.equal(only(b).music.speed, 80);
  assert.equal(b.getItem(R.REFRESH_KEY), "1");
  /* Only once: after that, a program with the account's time stays as it is. */
  putPrograms(b, [{ ...only(b), name: "Same time" }]);
  await sync(sb, b);
  assert.equal(only(b).name, "Same time");
});

test("a row without the music room's columns keeps this phone's choices and run-throughs", () => {
  const here = prog("a", "2026-12-06T09:00:00Z", { music: { countdown: 5 }, runs: [["2026-12-06", 1, 0, 0]] });
  const { music, runs, ...old } = R.programRow(here);
  const back = R.programFromRow(old, "u1", [], here);
  assert.equal(back.music.countdown, 5);
  assert.deepEqual(back.runs, [["2026-12-06", 1, 0, 0]]);
  assert.ok(music && runs);
});

test("on a shared phone, one skater's recent change never overwrites another's records", async () => {
  const ana = account({}, "u1"), ben = account({}, "u2");
  const s = new Store();
  /* Ana syncs, then changes her drills: the time is hers. */
  s.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, JSON.stringify([0]));
  await sync(ana, s, { firstTime: true });
  s.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, "[]");
  stamp("drills:free-skate-1.toe-loop", new Date(Date.now() + 1000).toISOString(), s);
  /* Ben signs in on the same phone; his account has drills ticked. */
  ben.tables.skill_drills = [{ user_id: "u2", skill_id: "free-skate-1.toe-loop", done: [1, 2], updated_at: "2026-12-01T09:00:00.000Z" }];
  await R.syncRecords(ben, { user: "u2", storage: s, today: TODAY });
  assert.deepEqual(ben.tables.skill_drills[0].done, [1, 2], "Ana's emptied list did not empty Ben's");
  assert.deepEqual(JSON.parse(s.getItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`)), [1, 2]);
});

test("records kept on the phone before this sync existed are put together with the account's, not thrown away", async () => {
  const sb = account({
    ice_picks: [{ user_id: "u1", keys: ["kent|2026-12-08|06:00|07:00|freestyle"], updated_at: "2026-12-05T09:00:00.000Z" }],
    my_ice_choices: [{ user_id: "u1", choices: ["kent|freestyle"], updated_at: "2026-12-05T09:00:00.000Z" }],
    phone_settings: [{ user_id: "u1", look: "cabin", ice_view: null, updated_at: "2026-12-05T09:00:00.000Z" }],
  });
  const s = new Store();
  s.setItem(R.PICKS_KEY, JSON.stringify(["kent|2026-12-09|06:00|07:00|public"]));
  s.setItem(R.MY_ICE_KEY, JSON.stringify(["kent|freestyle"]));
  s.setItem(R.LOOK_KEY, "aurora");
  s.setItem(R.VIEW_KEY, "all");
  await sync(sb, s);
  assert.deepEqual(sb.tables.ice_picks[0].keys.sort(), ["kent|2026-12-08|06:00|07:00|freestyle", "kent|2026-12-09|06:00|07:00|public"]);
  assert.deepEqual(JSON.parse(s.getItem(R.PICKS_KEY)).sort(), ["kent|2026-12-08|06:00|07:00|freestyle", "kent|2026-12-09|06:00|07:00|public"]);
  assert.equal(sb.tables.my_ice_choices[0].updated_at, "2026-12-05T09:00:00.000Z", "nothing new here: the account's copy isn't sent again");
  assert.equal(s.getItem(R.LOOK_KEY), "cabin", "settings: the account's wins where it has one");
  assert.equal(sb.tables.phone_settings[0].ice_view, "all", "and this phone's fills what the account lacks");
  const again = await sync(sb, s);
  assert.deepEqual([again.up, again.down], [0, 0], "a second sync changes nothing");
});

test("a phone with a fast clock keeps the time the account stored, and doesn't send the same again", async () => {
  const cap = "2026-12-06T12:05:00.000Z";
  const sb = account({}, "u1", cap);
  const s = new Store();
  putPrograms(s, [prog("p1", "2027-06-01T00:00:00.000Z")]);
  s.setItem(R.MY_ICE_KEY, JSON.stringify(["kent|freestyle"]));
  stamp("myice", "2027-06-01T00:00:00.000Z", s);
  await sync(sb, s, { firstTime: true });
  assert.equal(sb.tables.programs[0].updated_at, cap);
  assert.equal(R.readPrograms(s)[0].updated, cap);
  const again = await sync(sb, s);
  assert.deepEqual([again.up, again.down], [0, 0]);
});

test("signed out during a sync: nothing more is written to the phone", async () => {
  const sb = account({ programs: [{ user_id: "u1", ...R.programRow(prog("p1", "2026-12-06T09:00:00Z")) }] });
  const s = new Store();
  await assert.rejects(sync(sb, s, { stillHere: () => { throw new Error("Signed out while syncing."); } }));
  assert.equal(s.getItem(R.PROGRAMS_KEY), null);
});

test("the move-in question counts programs and the small records that hold something", () => {
  const s = new Store();
  assert.deepEqual(R.recordCounts(s, TODAY), { programs: 0, choices: 0 });
  putPrograms(s, [prog("p1", "2026-12-06T09:00:00Z"), prog("p2", "2026-12-06T09:00:00Z")]);
  s.setItem(R.MY_ICE_KEY, JSON.stringify(["kent|freestyle"]));
  s.setItem(`${R.DRILLS_PREFIX}free-skate-1.toe-loop`, "[]");
  assert.deepEqual(R.recordCounts(s, TODAY), { programs: 2, choices: 1 });
});

/* ---------- the phone's bookkeeping ---------- */

test("stamps keep only known names and real times, and clearing the phone removes them", () => {
  const s = new Store();
  stamp("picks", "2026-12-06T09:00:00.000Z", s);
  stamp("drills:free-skate-1.toe-loop", undefined, s);
  stamp("evil", "2026-12-06T09:00:00.000Z", s);
  assert.deepEqual(Object.keys(readStamps(s)).sort(), ["drills:free-skate-1.toe-loop", "picks"]);
  s.setItem(STAMPS_KEY, JSON.stringify({ user: "u1", at: { picks: "not a time", myice: "2026-12-06T09:00:00.000Z" } }));
  assert.deepEqual(readStamps(s), { myice: "2026-12-06T09:00:00.000Z" });
  assert.deepEqual(readStamps(s, "u1"), { myice: "2026-12-06T09:00:00.000Z" });
  assert.deepEqual(readStamps(s, "u2"), {}, "another account's times mean nothing");
  claimStamps("u2", s);
  assert.deepEqual(readStamps(s), {});
  stamp("picks", "2026-12-06T09:00:00.000Z", s);
  assert.deepEqual(readStamps(s, "u2"), { picks: "2026-12-06T09:00:00.000Z" }, "a change here belongs to the account that claimed the times");
  assert.ok(PHONE_KEYS.includes(STAMPS_KEY));
});

test("the pages note each change and bring down the account's when opened", () => {
  const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
  assert.match(src("programs.js"), /forgetProgram\(p\.id\)/, "deleting a program deletes it from the account");
  assert.match(src("programs.js"), /function save\(\)[\s\S]*?syncSoon\(\)/);
  for (const name of ['stamp("picks")', 'saveChoices(state.chosen)', 'stamp("settings")']) assert.ok(src("week.js").includes(name), name);
  /* Choose my ice and the first-day setup keep My ice's choices the same way (myice.js). */
  assert.match(src("myice.js"), /function saveChoices[\s\S]*?stamp\("myice"[\s\S]*?syncSoon\(\)/);
  assert.match(src("skill.js"), /stamp\(`drills:\$\{id\}`\)/);
  assert.match(src("account/look.js"), /stamp\("settings"/);
  for (const f of ["programs.js", "week.js", "skill.js", "home.js"]) assert.match(src(f), /autoSync\(\{\s*onChanged/, f);
  /* Your skates (0029): every change on the phone is noted for the account. */
  assert.match(src("skates/store.js"), /function writeSkates[\s\S]*?stamp\("skates"\)[\s\S]*?syncSoon\(\)/);
  /* The last rink picked stays on the phone (the owner, 2026-12-06). */
  assert.ok(!src("account/records.js").includes("lastRink"));
});

/* Your skates (0029, the owner, 2026-12-09): kept in the account like the settings, the later change winning whole. */
test("your skates go to the account, come back on a new phone, and two phones' first copies are put together", async () => {
  const S = await import("../public/js/skates/model.js");
  const sb = account();
  const a = new Store();
  let mine = S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "frame", blades: "Mine", bladeMin: 390, limitHours: 30, boots: "Boots" }, Date.parse("2026-12-06T12:00:00Z"));
  mine = S.sharpen(mine, "p1", { id: "s1", min: 1700, shop: "A shop", hollow: "5/8" }, Date.parse("2026-12-06T13:00:00Z"));
  a.setItem(S.SKATES_KEY, JSON.stringify(mine));
  stamp("skates", "2026-12-06T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.skates[0];
  assert.deepEqual(Object.keys(row).filter((k) => k !== "user_id").sort(), ["boot_work", "boots", "current_pair", "fit_notes", "pairs", "sharpenings", "updated_at"], "only the record, nothing about the phone");
  assert.equal(row.current_pair, "p1");

  const b = new Store();
  await sync(sb, b, { firstTime: true });
  const back = S.cleanSkates(JSON.parse(b.getItem(S.SKATES_KEY)));
  assert.deepEqual(back, mine, "the same skates on the new phone");

  /* A third phone set up its own pair before it knew the account: both pairs are kept. */
  const c = new Store();
  c.setItem(S.SKATES_KEY, JSON.stringify(S.addPair(S.emptySkates(), { id: "p9", bootId: "b9", kind: "classic" }, Date.parse("2026-12-07T12:00:00Z"))));
  await sync(sb, c, { firstTime: true });
  const both = S.cleanSkates(JSON.parse(c.getItem(S.SKATES_KEY)));
  assert.deepEqual(both.pairs.map((p) => p.id).sort(), ["p1", "p9"]);
  assert.equal(both.sharpenings.length, 1);
  assert.deepEqual(R.skatesFromRow(sb.tables.skates[0]).pairs.map((p) => p.id).sort(), ["p1", "p9"], "and the account has both");
});

test("skates from the account are cleaned like the phone's: odd kinds and extra fields don't come down", () => {
  const s = R.skatesFromRow({ current_pair: "x", pairs: [{ id: "p1", kind: "laser", since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" } }], boots: "junk", sharpenings: null });
  assert.deepEqual(s, { schema: 1, current: "", pairs: [], boots: [], sharpenings: [], work: [], notes: [] });
});

/* The skate bench's boot work and notes on fit (0037): in the same row, and back on a new phone. */
test("boot work and notes on fit go to the account with your skates and come back on a new phone", async () => {
  const S = await import("../public/js/skates/model.js");
  const sb = account();
  const a = new Store();
  const t = Date.parse("2026-12-06T12:00:00Z");
  let mine = S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "classic" }, t);
  mine = S.addWork(mine, "p1", { id: "w1", kind: "punch", side: "right", day: "2026-12-05", who: "A shop" }, t);
  mine = S.addNote(mine, "p1", { id: "n1", text: "Snug at the ankle." }, t);
  a.setItem(S.SKATES_KEY, JSON.stringify(mine));
  stamp("skates", "2026-12-06T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.skates[0];
  assert.deepEqual(row.boot_work, mine.work);
  assert.deepEqual(row.fit_notes, mine.notes);
  const b = new Store();
  await sync(sb, b, { firstTime: true });
  assert.deepEqual(S.cleanSkates(JSON.parse(b.getItem(S.SKATES_KEY))), mine, "the same work and notes on the new phone");
  /* A phone with only a note on it still counts as having skates to move in. */
  const only = { ...S.emptySkates(), notes: mine.notes };
  assert.equal(R.mergeSkates(only, S.emptySkates()).notes.length, 1);
});

/* Aches and rest (0038, the owner, 2026-12-12): saved to the account, back on a new phone, a removal reaches the other
   phone, and two phones' first copies are put together. Only the record goes, nothing about the phone. */
test("aches and rest go to the account, come back on a new phone, and a removal reaches the other phone", async () => {
  const A = await import("../public/js/practice/aches.js");
  const sb = account();
  const a = new Store();
  let mine = A.addAche(A.emptyAches(), { date: "2026-12-05", spot: "ankle", side: "left" });
  mine = A.toggleRest(mine, "2026-12-07");
  a.setItem(A.ACHES_KEY, JSON.stringify(mine));
  stamp("aches", "2026-12-06T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.aches[0];
  assert.deepEqual(Object.keys(row).filter((k) => k !== "user_id").sort(), ["aches", "rest", "updated_at"], "only the record");
  assert.deepEqual(row.aches, mine.aches);

  const b = new Store();
  await sync(sb, b, { firstTime: true });
  assert.deepEqual(A.cleanAches(JSON.parse(b.getItem(A.ACHES_KEY))), mine, "the same notes and rest days on the new phone");

  /* Removed on the new phone (Delete, or ×): the later change wins whole, and the first phone empties too. */
  b.setItem(A.ACHES_KEY, JSON.stringify(A.emptyAches()));
  stamp("aches", new Date(Date.parse(sb.tables.aches[0].updated_at) + 1000).toISOString(), b);
  await sync(sb, b);
  assert.deepEqual(R.achesFromRow(sb.tables.aches[0]), A.emptyAches(), "the account's copy is emptied");
  await sync(sb, a);
  assert.deepEqual(A.cleanAches(JSON.parse(a.getItem(A.ACHES_KEY))), A.emptyAches(), "and the first phone's");

  /* A phone that noted a spot before it knew the account, while the account has another: both are kept. */
  sb.tables.aches[0] = { ...sb.tables.aches[0], aches: [{ date: "2026-12-04", spot: "hip", side: "right" }], rest: ["2026-12-08"], updated_at: new Date(Date.parse(sb.tables.aches[0].updated_at) + 1000).toISOString() };
  const c = new Store();
  c.setItem(A.ACHES_KEY, JSON.stringify(A.addAche(A.emptyAches(), { date: "2026-12-05", spot: "knee", side: "both" })));
  await sync(sb, c, { firstTime: true });
  const both = A.cleanAches(JSON.parse(c.getItem(A.ACHES_KEY)));
  assert.deepEqual(both.aches.map((x) => x.spot), ["hip", "knee"]);
  assert.deepEqual(both.rest, ["2026-12-08"]);
  assert.deepEqual(R.achesFromRow(sb.tables.aches[0]).aches.length, 2, "and the account has both");
});

test("aches from the account are cleaned like the phone's, and sign-out clears the phone's copy", () => {
  assert.deepEqual(R.achesFromRow({ aches: [{ date: "2026-12-05", spot: "elbow", side: "left" }, { date: "x", spot: "hip", side: "both" }], rest: "junk" }), { schema: 1, aches: [], rest: [] });
  assert.ok(PHONE_KEYS.includes("skatelodge.aches.v1"));
  assert.ok(PHONE_KEYS.includes(STAMPS_KEY));
});

/* Punch cards and warm-ups (0040): saved to the account, back on a new phone, a removal reaches the other phone, and two
   phones' first copies are put together without taking back a punch. */
test("punch cards go to the account, come back on a new phone, a removal reaches the other phone, and a punch is never taken back", async () => {
  const K = await import("../public/js/practice/punch.js");
  const sb = account();
  const a = new Store();
  const card = { id: "card-1", rink: "kent", kind: "punch", punches: 10, used: 3, until: "", bought: "2026-12-01", price: 12000 };
  const mine = K.addCard(K.emptyPunch(), card);
  a.setItem(K.PUNCH_KEY, JSON.stringify(mine));
  stamp("punch", "2026-12-06T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.punch_cards[0];
  assert.deepEqual(Object.keys(row).filter((k) => k !== "user_id").sort(), ["cards", "updated_at"], "only the record");
  assert.deepEqual(row.cards, mine.cards);

  const b = new Store();
  await sync(sb, b, { firstTime: true });
  assert.deepEqual(K.cleanPunch(JSON.parse(b.getItem(K.PUNCH_KEY))), mine, "the same cards on the new phone");

  b.setItem(K.PUNCH_KEY, JSON.stringify(K.removeCard(mine, "card-1")));
  stamp("punch", new Date(Date.parse(sb.tables.punch_cards[0].updated_at) + 1000).toISOString(), b);
  await sync(sb, b);
  assert.deepEqual(R.punchFromRow(sb.tables.punch_cards[0]), K.emptyPunch(), "the account's copy is emptied");
  await sync(sb, a);
  assert.deepEqual(K.cleanPunch(JSON.parse(a.getItem(K.PUNCH_KEY))), K.emptyPunch(), "and the first phone's");

  /* Two first copies: every card from both, and the one with more punches used wins for a card on both. */
  const theirs = { schema: 1, cards: [{ ...card, used: 5 }, { ...card, id: "card-2", kind: "pass", punches: 0, used: 0, until: "2026-12-31" }] };
  assert.deepEqual(R.mergePunch(K.addCard(K.emptyPunch(), { ...card, used: 4 }), theirs).cards.map((c) => [c.id, c.used]), [["card-1", 5], ["card-2", 0]]);
  assert.equal(R.mergePunch(K.addCard(K.emptyPunch(), { ...card, used: 6 }), theirs).cards[0].used, 6);
  assert.deepEqual(R.punchFromRow({ cards: [{ ...card, used: 11 }, { ...card, id: "x", rink: "<b>" }] }), K.emptyPunch(), "rows from the account are cleaned");
});

test("warm-up routines and finished ones go to the account and back, and two first copies keep both", async () => {
  const W = await import("../public/js/warmup/model.js");
  const sb = account();
  const a = new Store();
  let mine = W.saveRoutine(W.emptyWarmup(), { id: "r-1", name: "Before freestyle", kind: "warm", steps: [{ move: "jog", sec: 60 }] });
  mine = W.markDone(mine, { date: "2026-12-12", kind: "warm", routine: "r-1", sec: 60 });
  a.setItem(W.WARMUP_KEY, JSON.stringify(mine));
  stamp("warmup", "2026-12-12T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.warmups[0];
  assert.deepEqual(Object.keys(row).filter((k) => k !== "user_id").sort(), ["done", "routines", "updated_at"], "only the record");
  const b = new Store();
  await sync(sb, b, { firstTime: true });
  assert.deepEqual(W.cleanWarmup(JSON.parse(b.getItem(W.WARMUP_KEY))), mine);
  const other = W.markDone(W.saveRoutine(W.emptyWarmup(), { id: "r-2", name: "", kind: "cool", steps: [{ move: "calf", sec: 30 }] }), { date: "2026-12-11", kind: "cool", routine: "r-2", sec: 30 });
  const both = R.mergeWarmup(mine, other);
  assert.deepEqual(both.routines.map((r) => r.id), ["r-1", "r-2"]);
  assert.deepEqual(both.done.map((d) => d.date), ["2026-12-11", "2026-12-12"]);
  assert.deepEqual(R.warmupFromRow({ routines: [{ id: "b-warm-quick", name: "", kind: "warm", steps: [{ move: "jog", sec: 60 }] }], done: "junk" }), W.emptyWarmup(), "a built-in id from the account is refused");
  for (const k of ["skatelodge.punch.v1", "skatelodge.warmup.v1", "skatelodge.warmup.run.v1"]) assert.ok(PHONE_KEYS.includes(k), k);
});

test("the month a season starts goes to the account like the look, and only once it's picked (0041)", async () => {
  const sb = account({});
  const s = new Store();
  s.setItem(R.LOOK_KEY, "cabin");
  await sync(sb, s, { firstTime: true });
  assert.equal("season_month" in sb.tables.phone_settings[0], false, "none picked: the row doesn't name it, so a database without 0041 still takes it");
  s.setItem("skatelodge.season.v1", "9");
  stamp("settings", new Date(Date.now() + 1000).toISOString(), s);
  await sync(sb, s);
  assert.equal(sb.tables.phone_settings[0].season_month, 9);
  /* A new phone gets it back. */
  const fresh = new Store();
  await sync(sb, fresh, { firstTime: true });
  assert.equal(fresh.getItem("skatelodge.season.v1"), "9");
  /* Anything but 1 to 12 from the account is never kept. */
  sb.tables.phone_settings[0].season_month = 40;
  sb.tables.phone_settings[0].updated_at = new Date(Date.now() + 60000).toISOString();
  const other = new Store();
  await sync(sb, other, { firstTime: true });
  assert.equal(other.getItem("skatelodge.season.v1"), null);
});

/* The first-day setup's own record (0045): shown, Not now, the level last picked. Signed out it stays on the phone; at
   the first sync with an account it moves in and is put together with the account's (shown on either is shown); a new
   phone gets it, so the setup isn't offered again; it never asks "move it in?" by itself; and a database without 0045
   doesn't stop the rest syncing. */
test("the first-day record moves in at the first sync, comes back on a new phone, and never blocks the rest", async () => {
  const F = await import("../public/js/firstday/model.js");
  const sb = account();
  const a = new Store();
  /* Signed out: kept on this phone, with no account to send it to. */
  assert.equal(F.writeFirstDay({ seen: true, level: "lts-basic/basic-6" }, { storage: a, sync: false }), true);
  assert.deepEqual(F.readFirstDay(a), { seen: true, notNow: false, level: "lts-basic/basic-6" });
  assert.deepEqual(R.recordCounts(a, TODAY), { programs: 0, choices: 0 }, "it alone never asks to move this phone's things in");

  /* The account already has one from another phone (Not now there): the first sync puts the two together. */
  sb.tables.first_day = [{ user_id: "u1", seen: true, not_now: true, level: "lts-adult/adult-2", updated_at: "2026-12-13T09:00:00.000Z" }];
  await sync(sb, a, { firstTime: true });
  const row = sb.tables.first_day[0];
  assert.deepEqual({ seen: row.seen, not_now: row.not_now, level: row.level }, { seen: true, not_now: true, level: "lts-adult/adult-2" }, "the account's level wins, and its Not now stands");
  assert.deepEqual(Object.keys(row).filter((k) => k !== "user_id").sort(), ["level", "not_now", "seen", "updated_at"], "only the record");
  assert.deepEqual(F.readFirstDay(a), { seen: true, notNow: true, level: "lts-adult/adult-2" }, "and this phone has the same");

  /* A new phone signed in to the same account: shown already, so the setup isn't offered again. */
  const b = new Store();
  await sync(sb, b, { firstTime: true });
  assert.equal(F.shouldStart(F.readFirstDay(b), F.stepsDone({})), false);

  /* A change here, later than the account's, wins whole. */
  F.writeFirstDay({ level: "lts-freeskate/free-skate-1" }, { storage: b, sync: false });
  stamp("firstday", new Date(Date.parse(sb.tables.first_day[0].updated_at) + 1000).toISOString(), b);
  await sync(sb, b);
  assert.equal(sb.tables.first_day[0].level, "lts-freeskate/free-skate-1");

  /* What comes from the account is cleaned: a level that isn't a key is dropped. */
  assert.deepEqual(F.firstDayFromRow({ seen: "yes", not_now: true, level: "<b>x</b>/y" }), { seen: false, notNow: true, level: null });

  /* A database without 0045: the first-day record is skipped and the settings still go. */
  const old = account();
  const from = old.from;
  old.from = (t) => (t === "first_day" ? { select: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: { code: "PGRST205", message: "no table" } }) }) } : from(t));
  const c = new Store();
  c.setItem(R.LOOK_KEY, "cabin");
  F.writeFirstDay({ seen: true }, { storage: c, sync: false });
  await sync(old, c, { firstTime: true });
  assert.equal(old.tables.phone_settings[0].look, "cabin");
  /* Any other error still stops the sync, as before. */
  old.from = (t) => (t === "first_day" ? { select: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: { code: "42501", message: "refused" } }) }) } : from(t));
  await assert.rejects(sync(old, c));
  assert.ok(PHONE_KEYS.includes(F.FIRST_DAY_KEY), "Sign out and clear this phone removes it");
});

/* The separate review (2026-12-13): on a shared phone, one skater's first-day record must not move into the next
   skater's account, now or at a later sync. */
test("a first-day record left by another account is never sent to the next one", async () => {
  const F = await import("../public/js/firstday/model.js");
  const sb = account({}, "u2");
  const s = new Store();
  /* u1 synced here, did the setup, and signed out without clearing. */
  claimStamps("u1", s);
  F.writeFirstDay({ seen: true, notNow: true, level: "lts-basic/basic-6" }, { storage: s, sync: false });
  await R.syncRecords(sb, { user: "u2", storage: s, today: TODAY, firstTime: true });
  assert.equal((sb.tables.first_day || []).length, 0, "nothing sent");
  assert.deepEqual(F.readFirstDay(s), F.emptyFirstDay(), "and u1's copy is gone from u2's phone");
  await R.syncRecords(sb, { user: "u2", storage: s, today: TODAY });
  assert.equal((sb.tables.first_day || []).length, 0, "nor at the next sync");
  /* u2's own record from another phone comes down instead. */
  const sb2 = account({ first_day: [{ user_id: "u3", seen: true, not_now: false, level: "lts-adult/adult-1", updated_at: "2026-12-13T09:00:00.000Z" }] }, "u3");
  F.writeFirstDay({ seen: true, notNow: true }, { storage: s, sync: false });
  await R.syncRecords(sb2, { user: "u3", storage: s, today: TODAY, firstTime: true });
  assert.deepEqual(F.readFirstDay(s), { seen: true, notNow: false, level: "lts-adult/adult-1" });
  assert.equal(sb2.tables.first_day[0].not_now, false, "the account's own stays as it was");
});

test("starred shops go to the account and to another device, and a database without them yet stops nothing (0087)", async () => {
  const { STARS_KEY } = await import("../public/js/shops/stars.js");
  const sb = account(), a = new Store(), b = new Store();
  a.setItem(STARS_KEY, JSON.stringify(["l-kent"]));
  stamp("shopstars", "2026-12-05T13:00:00.000Z", a);
  await sync(sb, a, { firstTime: true });
  assert.deepEqual(sb.tables.shop_stars[0].shops, ["l-kent"]);
  await sync(sb, b, { firstTime: true });
  assert.deepEqual(JSON.parse(b.getItem(STARS_KEY)), ["l-kent"]);
  b.setItem(STARS_KEY, "[]");
  stamp("shopstars", undefined, b);
  await sync(sb, b);
  await sync(sb, a);
  assert.deepEqual(JSON.parse(a.getItem(STARS_KEY)), [], "and a star taken off goes everywhere");
  const src = readFileSync(new URL("../public/js/account/records.js", import.meta.url), "utf8");
  assert.match(src, /one\("shopstars", "shop_stars",[\s\S]{0,400}optional: true/);
});

test("two devices' lists put together stay together when the joining device's clock is behind the account's last change", async () => {
  const A = await import("../public/js/practice/aches.js");
  const ache = (s, spot) => s.setItem(A.ACHES_KEY, JSON.stringify(A.addAche(A.cleanAches(JSON.parse(s.getItem(A.ACHES_KEY) || "null")), { date: TODAY, spot, side: "left", session: null })));
  const spots = (s) => JSON.parse(s.getItem(A.ACHES_KEY)).aches.map((x) => x.spot).sort().join();
  const sb = account(), a = new Store(), b = new Store();
  ache(a, "ankle");
  stamp("aches", new Date(Date.now() + 5 * 60000).toISOString(), a); // five minutes ahead of b's clock
  await sync(sb, a, { firstTime: true });
  ache(b, "knee");
  await sync(sb, b, { firstTime: true });
  assert.equal(spots(b), "ankle,knee");
  await sync(sb, a);
  await sync(sb, b);
  assert.deepEqual([spots(a), spots(b), sb.tables.aches[0].aches.length], ["ankle,knee", "ankle,knee", 2], "the first device's older list took the joined one's place");
});

/* Sore spots on two devices. at: minutes from the start, so every change has its own time. */
async function spotsOn() {
  const A = await import("../public/js/practice/aches.js"), sb = account(), a = new Store(), b = new Store(), began = Date.now();
  const has = (s) => (JSON.parse(s.getItem(A.ACHES_KEY) || "null")?.aches || []).map((x) => x.spot).sort().join();
  const set = (s, spots, at) => {
    s.setItem(A.ACHES_KEY, JSON.stringify(A.cleanAches({ aches: spots.map((spot, i) => ({ date: `2026-12-0${i + 1}`, spot, side: "left", session: null })), rest: [] })));
    const o = JSON.parse(s.getItem(STAMPS_KEY) || '{"user":null,"at":{}}');
    s.setItem(STAMPS_KEY, JSON.stringify({ ...o, at: { ...o.at, aches: new Date(began + at * 60000).toISOString() } })); // as stamp() leaves it
  };
  set(a, ["ankle"], 0);
  await sync(sb, a, { firstTime: true });
  await sync(sb, b, { firstTime: true });
  return { sb, a, b, has, set };
}

test("sore spots added on two devices since they last agreed are all kept, whichever syncs first", async () => {
  for (const first of ["a", "b"]) {
    const { sb, a, b, has, set } = await spotsOn();
    set(a, ["ankle", "knee"], 10), set(b, ["ankle", "hip"], 20); // both at the rink with no signal
    for (const s of first === "a" ? [a, b, a] : [b, a, b]) await sync(sb, s);
    assert.deepEqual([has(a), has(b), sb.tables.aches[0].aches.length], ["ankle,hip,knee", "ankle,hip,knee", 3], `${first} first`);
  }
});

test("a sore spot taken off stays off when nothing else changed, on both devices and after an answer that never came", async () => {
  const { sb, a, b, has, set } = await spotsOn();
  set(a, [], 10);
  await sync(sb, a), await sync(sb, b), await sync(sb, a);
  assert.deepEqual([has(a), has(b)], ["", ""]);
  /* It reached the account, but this phone never heard: the next sync notes that the two are the same. */
  set(a, ["shin", "back"], 20);
  sb.tables.aches[0] = { ...sb.tables.aches[0], aches: JSON.parse(a.getItem("skatelodge.aches.v1")).aches, updated_at: readStamps(a, "u1").aches };
  await sync(sb, a);
  set(a, ["shin"], 30);
  await sync(sb, a), await sync(sb, b);
  assert.deepEqual([has(a), has(b)], ["shin", "shin"]);
});

test("a phone updated from the version before this keeps the later list at its first sync, and joins from then on", async () => {
  const { sb, a, b, has, set } = await spotsOn();
  const old = JSON.parse(b.getItem(STAMPS_KEY));
  delete old.same;
  b.setItem(STAMPS_KEY, JSON.stringify(old));
  set(a, [], 10);
  await sync(sb, a), await sync(sb, b);
  assert.equal(has(b), "", "what was taken off elsewhere doesn't come back with the update");
  set(a, ["foot"], 20), set(b, ["hip"], 30);
  await sync(sb, a), await sync(sb, b), await sync(sb, a);
  assert.deepEqual([has(a), has(b)], ["foot,hip", "foot,hip"]);
});
