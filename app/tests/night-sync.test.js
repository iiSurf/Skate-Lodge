/* The overnight bug hunt's third round (2026-12-26): what syncing two devices lost, or brought back. Each of these failed before its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pair, clock, MIN, St, W, R, Device } from "./night-sync-harness.mjs";
import * as K from "../public/js/skates/model.js";
import { LESSONS, LEARNED_KEY } from "../public/js/tour/plan.js";

const next = () => clock.adv(MIN);

for (const [say, wrongA, wrongB] of [["right clocks", 0, 0], ["one clock 10 minutes fast", 10 * MIN, 0], ["one clock 4 minutes fast", 4 * MIN, 0], ["the other 10 minutes slow", 0, -10 * MIN]]) {
  test(`a program and a journal page deleted on one device stay deleted: ${say}`, async () => {
    const { account, a, b } = await pair(wrongA, wrongB);
    a.addProgram("p1"), a.addProgram("p2"), a.write("p2", "2026-12-20", "Mine");
    await a.sync(), next(), await b.sync(), next(), await b.sync(), next();
    assert.deepEqual([b.programs(), b.pages.size], [["p1", "p2"], 1]);
    a.dropProgram("p1"), a.tearOut("p2|2026-12-20");
    clock.adv(2000);
    await a.sync(), next(), await b.sync(), next(), await a.sync();
    assert.deepEqual([a.programs(), b.programs(), account.tables.programs.map((p) => p.id)], [["p2"], ["p2"], ["p2"]]);
    assert.deepEqual([a.pages.size, b.pages.size, account.tables.journal_pages.length], [0, 0, 0]);
  });
}

test("one changed here since it was deleted there goes back, and one kept from before this version still goes by the last sync", async () => {
  const { a, b } = await pair();
  a.addProgram("p1"), a.addProgram("p2");
  await a.sync(), next(), await b.sync(), next();
  b.changeProgram("p1", "New name");
  a.dropProgram("p1"), a.dropProgram("p2");
  /* As a phone from before 2026-12-26 has it: nothing noted. */
  const kept = JSON.parse(b.ls.getItem("skatelodge.programs.v1"));
  kept.programs.forEach((p) => delete p.synced);
  b.ls.setItem("skatelodge.programs.v1", JSON.stringify(kept));
  next();
  await a.sync(), next(), await b.sync(), next(), await a.sync();
  assert.deepEqual([a.programs(), b.programs()], [["p1"], ["p1"]]);
});

test("a deletion elsewhere is known even when the sync that brought the program down was cut short", async () => {
  const { account, a, b } = await pair();
  a.addProgram("p1");
  await a.sync(), next();
  account.fail = (t) => t === "journal_pages";
  await assert.rejects(b.sync());
  account.fail = () => false;
  assert.deepEqual(b.programs(), ["p1"]);
  next(), a.dropProgram("p1"), clock.adv(2000);
  await a.sync(), next(), await b.sync(), await a.sync();
  assert.deepEqual([a.programs(), b.programs(), account.tables.programs], [[], [], []]);
});

for (const at of ["practice_sessions", "programs", "journal_pages"]) {
  test(`an account paused in the middle of a sync, as its ${at} are read, takes nothing off the phone`, async () => {
    const { account, a } = await pair();
    a.setLog({ ...a.log(), sessions: [{ id: "s1", date: "2026-12-19", minutes: 60, savedAt: new Date(clock.t).toISOString(), entries: [], note: "x" }] });
    a.addProgram("p1"), a.write("p1", "2026-12-19", "Sent");
    await a.sync(), next(), await a.sync(), next();
    a.write("p1", "2026-12-20", "Written at the rink, not sent yet");
    account.before = async (t, op) => void (t === at && op === "select" && (account.paused = true));
    await a.sync().catch(() => {});
    assert.deepEqual([a.log().sessions.length, a.programs(), a.pages.size], [1, ["p1"], 2]);
    account.before = async () => {}, account.paused = false, next();
    a.on(() => W.noteChange());
    await a.sync();
    assert.deepEqual([a.programs(), a.pages.size, account.tables.journal_pages.length], [["p1"], 2, 2], "and all of it goes up once it's open");
  });
}

test("what's been tried in Learn the app adds up over two devices, and reaches a new one", async () => {
  const { account, a, b } = await pair(), ids = LESSONS.map((l) => l.id);
  const tried = (d, list) => d.on(() => (d.ls.setItem(LEARNED_KEY, JSON.stringify(list)), St.stamp("settings"), W.noteChange()));
  tried(a, ids.slice(0, 3));
  await a.sync(), next(), tried(b, [ids[5]]), await b.sync(), next();
  for (let i = 0; i < 2; i++) await a.sync(), next(), await b.sync(), next();
  const all = [...ids.slice(0, 3), ids[5]].sort(), read = (d) => JSON.parse(d.ls.getItem(LEARNED_KEY)).sort(), c = new Device(account);
  await c.sync({ firstTime: true });
  assert.deepEqual([[...account.tables.phone_settings[0].learned].sort(), read(a), read(b), read(c)], [all, all, all, all]);
  const at = account.tables.phone_settings[0].updated_at;
  for (const d of [a, b, c]) next(), await d.sync();
  assert.equal(account.tables.phone_settings[0].updated_at, at, "and then it rests: nothing is sent back and forth");
});

test("a session changed here while another device deletes it goes back with its skills", async () => {
  const { account, a, b } = await pair();
  a.setLog({ ...a.log(), sessions: [{ id: "s1", date: "2026-12-19", minutes: 60, savedAt: new Date(clock.t).toISOString(), entries: [{ skillId: "x", stars: 3, note: "n" }], note: "" }] });
  await a.sync(), next(), await b.sync(), next();
  const s = a.log().sessions[0];
  a.setLog({ ...a.log(), sessions: [{ ...s, note: "edited", savedAt: new Date(clock.t).toISOString() }] });
  let once = false;
  account.before = async (t, op) => {
    if (t !== "practice_sessions" || op !== "upsert" || once) return;
    once = true; // the other device's deletion lands between this session's skills and its row
    account.tables.practice_sessions = [], account.tables.practice_entries = [];
  };
  await a.sync(), next(), await b.sync();
  assert.ok(once);
  assert.deepEqual([account.tables.practice_entries.length, a.log().sessions[0].entries.length, b.log().sessions[0]?.entries.length], [1, 1, 1]);
});

/* The separate review of that round (2026-12-26). */
test("a program that goes back after a deletion elsewhere keeps its journal", async () => {
  const { account, a, b } = await pair();
  a.addProgram("p1"), a.write("p1", "2026-12-19", "Old page");
  await a.sync(), next(), await b.sync(), next(), await b.sync(), next();
  a.dropProgram("p1"), a.pages.clear(), next(), await a.sync(), next();
  b.changeProgram("p1", "edited");
  await b.sync(), next(), await b.sync(), next(), await a.sync();
  assert.deepEqual([a.programs(), b.programs(), a.pages.size, b.pages.size, account.tables.journal_pages.length], [["p1"], ["p1"], 1, 1, 1]);
});

test("a device with no room left still sends the rest", async () => {
  const { account, a } = await pair(), key = "skatelodge.programs.v1";
  a.addProgram("p1"), a.write("p1", "2026-12-19", "Sent"), await a.sync(), next();
  const kept = JSON.parse(a.ls.getItem(key));
  kept.programs.forEach((p) => delete p.synced);
  a.ls.setItem(key, JSON.stringify(kept));
  for (const p of a.pages.values()) delete p.synced;
  const real = a.ls.setItem, most = a.ls.getItem(key).length, update = a.journal.update;
  a.ls = new Proxy(a.ls, { get: (t, k) => (k === "setItem" ? (q, v) => {
    if (q === key && v.length > most) throw new Error("full");
    real(q, v);
  } : t[k]) });
  a.journal.update = async (id, fn) => {
    if (id === "p1|2026-12-19") throw new Error("full");
    return update(id, fn);
  };
  a.write("p1", "2026-12-20", "New"), await a.sync(), next(), await a.sync();
  assert.equal(account.tables.journal_pages.length, 2);
  assert.ok(!W.readWaiting(a.ls).at, "nothing still waits");
});

test("a program kept after a fresh start, for what was done since, isn't taken for one deleted elsewhere", async () => {
  const { account, a, b } = await pair(0, 4 * MIN);
  next(), b.addProgram("p1"), await b.sync(), clock.adv(30000), await a.sync(), clock.adv(30000);
  account.tables = { profiles: account.tables.profiles, fresh_starts: [{ user_id: "u1", at: new Date(clock.t).toISOString() }] };
  clock.adv(30000), a.write("p1", "2026-12-20", "Written since"), clock.adv(5000), await a.sync();
  assert.deepEqual([a.programs(), a.pages.size, account.tables.journal_pages?.length], [["p1"], 1, 1]);
});

test("another device's shorter list of skills, on its way, isn't written over", () => {
  assert.match(readFileSync(new URL("../public/js/account/sync.js", import.meta.url), "utf8"), /\.eq\("session_id", s\.id\)\)\.length === 0\) return sendLines/);
});

test("a session made shorter here doesn't wipe out a sharpening added on another device since", async () => {
  const SK = "skatelodge.skates.v1", { a, b } = await pair(), get = (d) => K.cleanSkates(JSON.parse(d.ls.getItem(SK)));
  const put = (d, s) => d.on(() => (d.ls.setItem(SK, JSON.stringify(s)), St.stamp("skates"), W.noteChange()));
  const { settleSkates } = await import("../public/js/skates/store.js");
  put(a, a.on(() => K.addPair(K.emptySkates(), { id: "pair-one", bootId: "boot-one", kind: K.KINDS?.[0] || "classic", bladeMin: 24 * 60, limitHours: 25 }, clock.t)));
  clock.adv(60 * MIN);
  const ses = { id: "11111111-1111-4111-8111-111111111111", date: new Date(clock.t).toISOString().slice(0, 10), savedAt: new Date(clock.t).toISOString(), minutes: 120, entries: [], note: "", rink: null, skates: "pair-one", timed: true };
  a.setLog({ schema: 1, sessions: [ses] }), next();
  put(a, a.on(() => K.alertSeen(get(a), "pair-one", {})));
  await a.sync(), await b.sync(), next(), await a.sync(), next();
  put(b, b.on(() => K.sharpen(get(b), "pair-one", { id: "sharp-one", min: 1560, shop: "Made up shop" }, clock.t)));
  await b.sync(), next();
  assert.ok(get(a).pairs[0].alerted);
  a.setLog({ schema: 1, sessions: [{ ...ses, minutes: 10, savedAt: new Date(clock.t).toISOString() }] });
  a.on(() => settleSkates());
  assert.equal(get(a).pairs[0].alerted, "", "the alert may ring again");
  next(), await a.sync(), next(), await b.sync();
  assert.deepEqual([get(a).sharpenings.length, get(b).sharpenings.length], [1, 1]);
});

test("an edit sent again because its answer was lost doesn't beat a newer edit from the other device", async () => {
  const { account, a, b } = await pair(), edit = (d, minutes) => d.on(() => {
    const l = d.log(), s = l.sessions[0];
    d.setLog({ ...l, sessions: [{ ...s, minutes, savedAt: St.later(s.savedAt) }] });
  });
  a.setLog({ ...a.log(), sessions: [{ id: "s1", date: "2026-12-19", minutes: 30, savedAt: new Date(clock.t).toISOString(), entries: [], note: "" }] });
  await a.sync(), next(), await b.sync(), next();
  edit(a, 45);
  account.lost = (t, op) => t === "practice_sessions" && op === "upsert";
  await a.sync().catch(() => {});
  account.lost = () => false;
  next(), edit(b, 60), next();
  await a.sync(), next(), await b.sync(), next(), await a.sync();
  assert.deepEqual([a, b].map((d) => d.log().sessions[0].minutes).concat(account.tables.practice_sessions[0].minutes), [60, 60, 60]);
});

/* Lists put together (records.js), and what a separate review of that found the same morning (2026-12-26). */
const SPOTS = "skatelodge.aches.v1", spotsOf = (d) => (JSON.parse(d.ls.getItem(SPOTS))?.aches || []).map((x) => x.spot).join();
const change = (d, key, name, value) => d.on(() => (d.ls.setItem(key, JSON.stringify(value)), St.stamp(name), W.noteChange()));
const spot = (d, ...l) => change(d, SPOTS, "aches", { schema: 1, aches: l.map((x, i) => ({ date: `2026-12-0${i + 1}`, spot: x, side: "left" })), rest: [] });
const settle = async (...ds) => { for (let i = 0; i < 3; i++) for (const d of ds) next(), d.on(() => W.noteChange()), await d.sync(); };

test("a sore spot taken off while it was going up, or after its answer was lost, stays off", async () => {
  for (const how of ["on its way", "answer lost"]) {
    const { account, a, b } = await pair();
    spot(a, "ankle"), await settle(a, b), spot(a, "ankle", "knee");
    let once = true;
    if (how === "on its way") account.before = async (t, op) => void (once && t === "aches" && op === "upsert" && ((once = false), clock.adv(1000), spot(a, "ankle")));
    else account.lost = (t, op) => t === "aches" && op === "upsert";
    clock.adv(1000), await a.sync().catch(() => {});
    account.before = async () => {}, account.lost = () => false;
    next(), spot(a, "ankle"), await settle(a, b);
    assert.deepEqual([spotsOf(a), spotsOf(b)], ["ankle", "ankle"], how);
  }
});

test("a sore spot added during the first sync after an update reaches the account", async () => {
  const { account, a, b } = await pair();
  spot(a, "ankle"), await settle(a, b);
  const o = JSON.parse(a.ls.getItem(St.STAMPS_KEY));
  delete o.same;
  a.ls.setItem(St.STAMPS_KEY, JSON.stringify(o));
  a.on(() => ["picks", "myice", "settings"].forEach((n) => St.stamp(n)));
  change(a, K.SKATES_KEY, "skates", K.addPair(K.emptySkates(), { id: "p1", bootId: "b1", kind: "classic" }, clock.t));
  /* The lists before it have something to send too, so this one waits its turn. */
  a.ls.setItem(R.PICKS_KEY, JSON.stringify(["kent|2026-12-28|23:15|23:59|freestyle"]));
  a.ls.setItem(R.MY_ICE_KEY, JSON.stringify(["kent|freestyle"]));
  a.ls.setItem(R.VIEW_KEY, "all");
  let once = true;
  account.before = async (t, op) => void (once && t === "skates" && op === "upsert" && ((once = false), clock.adv(1000), spot(a, "ankle", "knee")));
  next(), await a.sync();
  account.before = async () => {};
  assert.equal(once, false);
  await settle(a, b);
  assert.deepEqual([spotsOf(a), spotsOf(b)], ["ankle,knee", "ankle,knee"]);
});

test("the first sync after an update keeps the later list also when a new plan came down with it", async () => {
  const { account, a, b } = await pair();
  spot(a, "ankle", "knee"), await settle(a, b);
  const o = JSON.parse(b.ls.getItem(St.STAMPS_KEY));
  delete o.same;
  b.ls.setItem(St.STAMPS_KEY, JSON.stringify(o));
  next(), spot(a, "ankle");
  account.tables.practice_plans = [{ user_id: "u1", booked_min: 60, items: [{ skillId: "waltz-jump", target: "" }], updated_at: new Date(clock.t).toISOString() }];
  await settle(a), await b.sync(), await settle(b, a);
  assert.deepEqual([b.log().plan.items.length, spotsOf(a), spotsOf(b)], [1, "ankle", "ankle"]);
});

test("new boots and new blades on one device stay on when the other logs a sharpening later", async () => {
  const { a, b } = await pair(), skates = (d) => K.cleanSkates(JSON.parse(d.ls.getItem(K.SKATES_KEY))), put = (d, v) => change(d, K.SKATES_KEY, "skates", v);
  put(a, K.addPair(K.emptySkates(), { id: "p1", bootId: "b1", kind: "classic", blades: "Old", bladeMin: 900, boots: "Old" }, clock.t)), await settle(a, b);
  put(a, K.newBlades(K.newBoots(skates(a), "p1", { id: "b2", name: "New" }, clock.t), "p1", { kind: "frame", blades: "New" }, clock.t)), next();
  put(b, K.sharpen(skates(b), "p1", { id: "s1", min: 10 }, clock.t)), await settle(a, b);
  for (const s of [skates(a), skates(b)]) assert.deepEqual([K.bootsOn(s, "p1").name, s.pairs[0].blades, s.pairs[0].startMin, s.sharpenings.length], ["New", "New", 0, 1]);
});

const goesUp = (t, op) => t === "aches" && op === "upsert";
test("a sore spot taken off stays off when one answer is lost and the next try has no signal", async () => {
  const { account, a, b } = await pair();
  spot(a, "ankle"), await settle(a, b), spot(a, "ankle", "knee");
  account.lost = goesUp, await a.sync().catch(() => {}), (account.lost = () => false);
  next(), spot(a, "ankle");
  account.fail = goesUp, await a.sync().catch(() => {}), (account.fail = () => false);
  await settle(a, b);
  assert.deepEqual([spotsOf(a), spotsOf(b)], ["ankle", "ankle"]);
});

test("after a fresh start, a phone with a slow clock keeps a sore spot added while the first was going up", async () => {
  const { account, a, b } = await pair(-8 * MIN, 0);
  account.tables.fresh_starts = [{ user_id: "u1", at: new Date(clock.t).toISOString() }];
  /* Days after the fresh start: what's from before it is cleared, as it should be. */
  const later = (...l) => change(a, SPOTS, "aches", { schema: 1, aches: l.map((x, i) => ({ date: `2026-12-2${i + 1}`, spot: x, side: "left" })), rest: [] });
  clock.adv(1000), later("ankle");
  let once = true;
  account.before = async (t, op) => void (once && goesUp(t, op) && ((once = false), clock.adv(1000), later("ankle", "knee")));
  await a.sync(), (account.before = async () => {});
  assert.equal(once, false);
  await settle(a, b);
  assert.deepEqual([spotsOf(a), spotsOf(b)], ["ankle,knee", "ankle,knee"]);
});

test("two devices that changed a list in the very same millisecond end with the same list", async () => {
  const { account, a, b } = await pair();
  spot(a, "ankle"), await settle(a, b), spot(a, "ankle", "knee");
  account.fail = goesUp, await a.sync().catch(() => {}), (account.fail = () => false);
  spot(b, "ankle", "hip");
  const at = JSON.parse(a.ls.getItem(St.STAMPS_KEY)).at.aches, o = JSON.parse(b.ls.getItem(St.STAMPS_KEY));
  b.ls.setItem(St.STAMPS_KEY, JSON.stringify({ ...o, at: { ...o.at, aches: at } }));
  await b.sync(), await settle(a, b);
  assert.equal(spotsOf(a), spotsOf(b));
  for (const s of ["ankle", "knee", "hip"]) assert.ok(spotsOf(a).includes(s), s);
});
