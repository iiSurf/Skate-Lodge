/* The overnight bug hunt's second round (2026-12-26): each of these failed before its fix. The real page code runs in the made-up
   browser of sweep2-23-harness.mjs, with the account's answers made up here. */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { makeWindow, makeDocument, makeServer, tick, until, buttonNamed, buttons, dialogs, savedJump, FACTS, POINTS } from "./sweep2-23-harness.mjs";

const auto = `export const gameCall = async (n, a) => globalThis.__game(n, a || {}); export const signedInAs = () => "u1";
 export const syncSoon = async () => false; export const accountBlock = async () => null; export const myProfile = async () => ({ username: "me" });`;
const client = `export const getClient = async () => globalThis.__sb || null; export const clientTrouble = () => null; export const siteConfig = async () => (await fetch("/api/config")).json();`;
register("data:text/javascript," + encodeURIComponent(`
 let S; const as = (s) => ({ url: "data:text/javascript," + encodeURIComponent(s), shortCircuit: true });
 export async function initialize(d) { S = d; }
 export async function resolve(sp, c, n) { const r = await n(sp, c), u = r.url.split("?")[0];
  if (u.endsWith("/js/account/auto.js")) return as(S.auto);
  if (u.endsWith("/js/account/client.js")) return as(S.client);
  if (u.endsWith("/js/skill/pictures.js")) return as("export const picturesIn=async()=>{},yourPictures=async()=>{},picturesFor=async()=>{},OUTS=4,yourFace=()=>{},dropOthers=()=>{};");
  return r; }`), import.meta.url, { data: { auto, client } });
let k = 0;
const load = (p) => import(new URL(`../public/js/${p}?night=${++k}`, import.meta.url).href);
const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
const $ = (id) => document.getElementById(id);

before(() => {
  makeWindow();
  makeDocument();
  globalThis.fetch = async () => new Response("{}");
  globalThis.__sb = { auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) } };
});

test("Your coaches: something just turned off is never shared again by a list read before it was saved", async () => {
  makeDocument();
  const row = { username: "rowan_edges", sessions: false, skills: false, landed: false, homework: false, notes: true };
  globalThis.__game = async (n, a) => {
    if (n === "my_coaching") {
      const was = { coaches: [{ ...row }] };
      await tick(40);
      return was;
    }
    await tick(30);
    Object.assign(row, { notes: a.p_notes, sessions: a.p_sessions });
    await tick(10);
    return { ok: true };
  };
  const m = await load("account/coaches.js");
  await m.draw();
  const input = (i) => $("my-coaches-list").findAll((n) => n.type === "checkbox")[i];
  const late = m.draw(); // read before the tap, answered after it
  input(4).checked = false;
  input(4).dispatch("change");
  m.draw();
  await late;
  await tick(160);
  assert.equal(row.notes, false);
  assert.equal(input(4).checked, false, "the switch shows what the account has");
  input(0).checked = true;
  input(0).dispatch("change");
  await tick(80);
  assert.deepEqual([row.sessions, row.notes], [true, false], "and one switch never changes another");
});

test("Your coaches: a save that fails draws the switches again from the account", async () => {
  makeDocument();
  globalThis.__game = async (n) => (n === "my_coaching" ? { coaches: [{ username: "rowan_edges", sessions: true }] } : { ok: false });
  const m = await load("account/coaches.js");
  await m.draw();
  const input = () => $("my-coaches-list").findAll((n) => n.type === "checkbox")[0];
  input().checked = false;
  input().dispatch("change");
  await tick(30);
  assert.equal(input().checked, true);
  assert.match($("my-coaches-msg").textContent, /didn't save/);
});

test("Block, then close the sheet before the answer: the page still hears, once", async () => {
  makeDocument();
  const { openPersonMenu } = await load("safety/menu.js");
  globalThis.__game = async () => (await tick(20), { ok: true });
  for (const early of [true, false]) {
    const told = [], d = openPersonMenu("kim_edges", null, [], { onDone: (w) => told.push(w) });
    buttonNamed(d, /^Block/).click();
    if (!early) await tick(50);
    d.close();
    await tick(60);
    assert.deepEqual(told, ["block"], early ? "closed early" : "closed after");
  }
});

test("a double tap on Decline asks once, and doesn't say it failed", async () => {
  makeDocument();
  const { openPersonMenu } = await load("safety/menu.js");
  let asked = 0;
  const run = async () => (await tick(20), ++asked === 1 ? "You declined kim_edges." : null);
  const d = openPersonMenu("kim_edges", null, [{ label: "Decline", sub: "They aren't told.", run }]), b = buttonNamed(d, /Decline/);
  b.click();
  await tick(5);
  b.click();
  await tick(60);
  assert.equal(asked, 1);
  assert.match(d.allText, /You declined kim_edges\./);
  d.close();
});

test("Passport: Stop showing me stays when the question after sharing gets no answer", async () => {
  makeDocument();
  const kept = new Map();
  globalThis.sessionStorage = { getItem: (x) => kept.get(x) ?? null, setItem: (x, v) => kept.set(x, String(v)), removeItem: (x) => kept.delete(x) };
  let down = false;
  globalThis.__game = async (n) => {
    if (n === "who_checked_in") return down ? { error: true } : { on: true, adult: true, me: null, people: [] };
    down = true;
    return { ok: true, until: new Date(Date.now() + 3 * 36e5).toISOString() };
  };
  const m = await load("passport/here.js"), box = document.createElement("div");
  await m.showHere(box, () => "Kent", { id: "kent", name: "Kent" });
  buttonNamed(box, /^Let friends see$/).click();
  await tick(20);
  assert.ok(buttonNamed(box, /Stop showing me/) && !box.hidden);
  buttonNamed(box, /Stop showing me/).click();
  await tick(20);
  assert.ok(!buttonNamed(box, /Stop showing me/) && buttonNamed(box, /^Let friends see$/), "and once stopped, it can be shared again");
});

test("a jump sent twice shows both copies, and one sent from another device is said before it's sent again", async () => {
  makeWindow();
  makeDocument();
  globalThis.__game = async () => null;
  globalThis.__sb = null; // the made-up accounts of the server on this computer
  const server = makeServer(), send = (ref) => server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS(ref), points: POINTS });
  try {
    const s = await load("coachclip/send.js"), j = savedJump(1, { syncId: "sj1" });
    await s.loadSent();
    const old = buttonNamed({ findAll: (p) => s.historyBits(j).filter(p) }, /Send to your coach/);
    await send("sj1"); // from the iPad, meanwhile
    old.click();
    await until(() => /already sent this jump/.test(dialogs()[0]?.allText || ""), "the sheet says so");
    assert.equal(buttonNamed(dialogs()[0], /^Send to/), undefined);
    dialogs()[0].close();
    await send("sj1");
    await s.loadSent();
    const watch = s.historyBits(j).filter((b) => b.tagName === "BUTTON").map((b) => b.textContent);
    assert.deepEqual(watch, ["Watch or delete, rowan_edges", "Watch or delete, rowan_edges"]);
  } finally {
    server.done();
  }
});

test("pages that keep what's there with no signal, or let it go when it's gone", () => {
  assert.match(src("coachclip/coach.js"), /\$\("cc-watch"\)\.hidden = true;\s*list\(\{ again: true \}\);/, "the coach's jumps, after closing one");
  assert.match(src("coachclip/show.js"), /gameCall\("shows_by_me"\);\s*if \(r\?\.error\) \{[^\n]*\s*if \(listed\) return;/);
  assert.match(src("coach.js"), /else if \(student && document\.body\.dataset\.view !== "watch"\) \{[\s\S]{0,260}show\("home"\);/, "a student who unlinked overnight");
  assert.match(src("from-coach.js"), /!videos\.length\) return \(\$\("from-coach"\)\.hidden = true\)/, "homework that left the account");
  assert.match(src("account/home.js"), /"v-coach", "blocked-msg", "my-coaches-msg"\]/, "who the last person unblocked");
});

test("Your picture: after taps that didn't save, the page shows what the account has; a full phone isn't a failed save", () => {
  const w = src("wardrobe.js"), f = w.slice(w.indexOf("function wearPicture"), w.indexOf("/* ---------- the page ---------- */"));
  assert.match(f, /r\?\.ok && \(saveLocal\(want\.outfit\) \|\| signedIn\)/);
  assert.match(f, /look: kept \} = saved\.outfit/);
  assert.doesNotMatch(f, /now = before/);
  assert.match(src("pond.js"), /r\?\.ok && \(saveLocal\(want\) \|\| next\.canStand\)/);
});

test("signed in, your skater goes by the account's name, never one typed on this phone", () => {
  assert.doesNotMatch(src("buddy/room.js"), /localName/);
  const p = src("pond.js");
  assert.equal(p.split("localName()").length, 2, "once");
  assert.match(p, /if \(!storedSession\(\)\?\.ready\) skating\(localName\(\)\);/);
});

test("two animals waiting: closing the second doesn't open it again", async () => {
  const kept = new Map(), had = globalThis.localStorage;
  globalThis.sessionStorage = { getItem: (x) => kept.get(x) ?? null, setItem: (x, v) => kept.set(x, String(v)) };
  globalThis.localStorage = { getItem: () => null };
  document.visibilityState = "visible";
  document.querySelector = () => null;
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  try {
    const m = await load("challenge/ends.js"), one = { kind: "toss", week: "2026-12-28" }, two = { kind: "toss", week: "2027-01-04" }, three = { kind: "toss", week: "2027-01-11" };
    assert.equal(m.mayShow([one, two]), true);
    m.wasShown([one, two]);
    assert.equal(m.mayShow([two]), false);
    assert.equal(m.mayShow([three]), true, "a new one still shows");
  } finally {
    globalThis.localStorage = had;
  }
});

test("on the smallest phones: Music's two settings fit side by side, and Journal shows each program's own picture", () => {
  const css = (f) => readFileSync(new URL(`../public/css/${f}`, import.meta.url), "utf8");
  assert.match(css("music.css"), /@media \(max-width: 350px\) \{ \.mr-steps \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); \}/);
  assert.match(src("journal.js"), /\$\{thumb\(i\)\}/);
  assert.match(css("frame.css"), /\.mr-thumb \{/, "in the shared styles, so both pages have it");
});

test("volunteer hours can be sent in for 200 days back, but never for a school year already tidied away, as the account does (0089)", async () => {
  const { firstHoursDay } = await import("../public/js/team/model.js");
  assert.equal(firstHoursDay("2026-12-26"), "2026-07-01");
  assert.equal(firstHoursDay("2027-06-30"), "2026-12-12");
  assert.equal(firstHoursDay("2027-07-01"), "2026-12-13", "late June's still count in July and August");
  assert.equal(firstHoursDay("2027-08-29"), "2027-02-10");
  assert.equal(firstHoursDay("2027-08-30"), "2027-07-01", "the night the last school year is tidied away");
  assert.match(src("team/hours.js"), /min: firstHoursDay\(t\.today\(\)\)/);
  assert.match(readFileSync(new URL("../supabase/migrations/0089_club_life_hunt.sql", import.meta.url), "utf8"), /not between greatest\(public\.la_today\(\) - 200, make_date\(public\.school_year\(public\.la_today\(\) - 60\), 7, 1\)\)/);
});

test("approving two times of one skater counts times, not people", () => {
  assert.match(src("team/approve.js"), /"1 time counts" : `\$\{n\} times count`/);
});

test("a skill page's drill ticked in another tab stays ticked", () => {
  assert.match(src("skill.js"), /if \(kept\) read\(\);[^\n]*\n\s+done = box\.checked/);
});
