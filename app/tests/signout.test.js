/* "Sign out and clear this device" never says the phone is cleared when something was left (the separate review,
   2026-12-03), and removes nothing while the phone is still signed in, or a sync would bring it all back. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { signOutAndClear, clearWords, PHONE_KEYS, TAB_KEYS } from "../public/js/account/clear.js";

const CLEARED = "Signed out, and this device is cleared.";

/* A pretend phone: its storage, whether it's signed in, and Jump Lab's store. */
function phone({ signOutWorks = true, storageThrows = false, storageIgnores = false, jumpsFail = false } = {}) {
  const kept = new Map([...PHONE_KEYS, "skatelodge.look.v1"].map((k) => [k, "x"]));
  const p = { signedIn: true, jumps: 3, calls: [] };
  p.deps = {
    signOut: async () => {
      p.calls.push("signOut");
      if (signOutWorks) p.signedIn = false;
      else throw new Error("no network");
    },
    signedIn: async () => p.signedIn,
    storage: {
      removeItem: (k) => {
        if (storageThrows) throw new Error("storage refused");
        if (!storageIgnores) kept.delete(k);
      },
      getItem: (k) => (kept.has(k) ? kept.get(k) : null),
    },
    deleteJumps: async () => {
      p.calls.push("deleteJumps");
      if (jumpsFail) throw new Error("no IndexedDB");
      p.jumps = 0;
    },
  };
  p.kept = kept;
  return p;
}

test("everything removed: signed out, the log and the jumps gone, and only then it says the phone is cleared", async () => {
  const p = phone();
  const r = await signOutAndClear(p.deps);
  assert.deepEqual(r, { signedOut: true, left: [] });
  assert.equal(p.jumps, 0);
  for (const k of PHONE_KEYS) assert.ok(!p.kept.has(k), k);
  assert.ok(p.kept.has("skatelodge.look.v1"), "the colour theme isn't the skater's data, so it stays");
  assert.deepEqual(p.calls, ["signOut", "deleteJumps"], "signed out before anything is removed");
  assert.equal(clearWords(r), CLEARED);
});

for (const [what, opts, left, words] of [
  ["Jump Lab's store fails", { jumpsFail: true }, ["jumps"], /Jump Lab results may still be on this device.*"Delete everything Jump Lab keeps on this device"/],
  ["the phone refuses to remove the log", { storageThrows: true }, ["log"], /practice log may still be on this device.*All skills, and tap "Delete it all"/],
  ["the log is still there after removing it", { storageIgnores: true }, ["log"], /practice log may still be on this device/],
  ["both fail", { storageThrows: true, jumpsFail: true }, ["log", "jumps"], /practice log and Jump Lab results may still be on this device.*"Delete it all".*Jump Lab keeps on this device"/],
]) {
  test(`${what}: it says what may be left and how to remove it, never "cleared"`, async () => {
    const r = await signOutAndClear(phone(opts).deps);
    assert.deepEqual(r, { signedOut: true, left });
    const said = clearWords(r);
    assert.match(said, words);
    assert.ok(!/cleared/.test(said), said);
  });
}

test("still signed in after signing out: nothing is removed, and it says so", async () => {
  const p = phone({ signOutWorks: false });
  const r = await signOutAndClear(p.deps);
  assert.deepEqual(r, { signedOut: false, left: [] });
  assert.equal(p.jumps, 3);
  for (const k of PHONE_KEYS) assert.ok(p.kept.has(k), k);
  assert.deepEqual(p.calls, ["signOut"]);
  assert.match(clearWords(r), /didn't sign you out, so nothing was removed/);
});

test("if it can't tell whether the phone is still signed in, it removes nothing", async () => {
  const p = phone();
  p.deps.signedIn = async () => {
    throw new Error("can't tell");
  };
  const r = await signOutAndClear(p.deps);
  assert.equal(r.signedOut, false);
  assert.equal(p.jumps, 3);
});

test("the You page uses it, and has no fixed \"cleared\" message of its own", () => {
  const page = readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8");
  assert.match(page, /import \{ signOutAndClear, clearWords, forgetClub \} from "\.\/account\/clear\.js";/);
  assert.match(page, /\$\("signout-clear"\)[\s\S]*?signOutAndClear\(\{[\s\S]*?clearWords\(result\)/);
  assert.ok(!page.includes(CLEARED), "the words come from clear.js, which checks first");
});

test("the buttons the words name are the ones on the Practice and Jump Lab pages", () => {
  const practice = readFileSync(new URL("../public/practice.html", import.meta.url), "utf8");
  const jumplab = readFileSync(new URL("../public/jumplab.html", import.meta.url), "utf8");
  assert.match(practice, /data-view="skills"[^>]*>All skills<[\s\S]*id="wipe"[^>]*>Delete it all</);
  assert.match(jumplab, />Delete everything Jump Lab keeps on this device</);
});

test("saves not yet in the account are sent first; if they can't be, nothing is removed and it says so", async () => {
  const p = phone();
  const r = await signOutAndClear({ ...p.deps, sendFirst: async () => false });
  assert.deepEqual(r, { signedOut: false, left: [], waiting: true });
  assert.deepEqual(p.calls, [], "not even signed out");
  assert.equal(p.jumps, 3);
  assert.equal(p.kept.size, PHONE_KEYS.length + 1);
  assert.match(clearWords(r), /haven't reached your account yet, so you're still signed in and nothing was removed/);

  const q = phone();
  const r2 = await signOutAndClear({ ...q.deps, sendFirst: async () => { throw new Error("offline"); } });
  assert.equal(r2.waiting, true, "a failed send counts as not sent");

  const s = phone();
  assert.equal(clearWords(await signOutAndClear({ ...s.deps, sendFirst: async () => true })), CLEARED);
});

test("the You page sends what's waiting first, and only promises \"they stay in your account\" when they were moved in", () => {
  const page = readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8");
  assert.match(page, /sendFirst: async \(\) => \{\s*if \(!movedIn \|\| !somethingWaiting\(\)\) return true;\s*await autoSync\(\);\s*return !somethingWaiting\(\);/);
  assert.match(page, /const movedIn = pushAllowed\(lastSync\(\), me\?\.user\?\.id\);/);
  assert.match(page, /movedIn\s*\?\s*"[^"]*They stay in your account\.[^"]*"\s*:\s*"[^"]*gone for good[^"]*"/);
});

/* A real-shaped storage (length and key(i), as a browser's has). */
function shelf(entries) {
  const m = new Map(entries.map((k) => [k, "x"]));
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  };
}

test("\"cleared\" means the skater's starred sessions, outfit, drills and bell are gone too; the theme, menu and age marker stay", async () => {
  const storage = shelf([
    "skatelodge.practice.v1", "skatelodge.picks.v1", "skatelodge.outfit.v1", "skatelodge.bell.v1",
    "skatelodge.drills.v1.waltz-jump", "skatelodge.drills.v1.salchow",
    "skatelodge.look.v1", "skatelodge.menu.v1", "skatelodge.young.v1", "skatelodge.rinks.v1",
  ]);
  const tab = shelf([...TAB_KEYS, "skatelodge.passportOpen"]);
  let signedIn = true;
  const r = await signOutAndClear({ signOut: async () => (signedIn = false), signedIn: async () => signedIn, storage, tab, deleteJumps: async () => {} });
  assert.equal(clearWords(r), CLEARED);
  assert.deepEqual([...storage.m.keys()].sort(), ["skatelodge.look.v1", "skatelodge.menu.v1", "skatelodge.rinks.v1", "skatelodge.young.v1"]);
  assert.deepEqual([...tab.m.keys()], ["skatelodge.passportOpen"], "a friend's code waiting in this tab isn't handed to the next person");
});

test("every key the app keeps about a skater is either cleared or kept on purpose", () => {
  const kept = ["skatelodge.look.v1", "skatelodge.icon.v1", "skatelodge.iceview.v1", "skatelodge.menu.v1", "skatelodge.young.v1", "skatelodge.rinks.v1", "skatelodge.rinkPlaces.v1", "skatelodge.passportOpen", "skatelodge.waiting.tried",
    /* The day this device was last counted (js/frame/visits.js): the pages opened that day are cleared from it. */
    "skatelodge.visits.v1",
    /* An app icon was just chosen on a computer (js/account/icon.js): gone again as the page opens. */
    "skatelodge.icon.picked",
    /* When this tab last reloaded a page after a new version took over (js/fresh.js): a time, nothing about the skater. */
    "skatelodge.fresh.v1",
    /* Whether this device's Safari has shown the Home Screen guide (js/home/hsguide.js): about the phone, not the skater. */
    "skatelodge.hsguide.v1",
    /* Whether the rink map shows as the map or the plain list, in this tab only (js/map.js): a choice of view, nothing
       about the skater. */
    "skatelodge.mapView.v1",
    /* The month a season starts (js/season/model.js): a setting like the look, kept in the account too. */
    "skatelodge.season.v1",
    /* Which top Home shows, the rink or the pond (js/home/hero.js): a setting like the look, kept in the account too. */
    "skatelodge.hometop.v1"];
  const all = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const f = join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (f.endsWith(".js")) for (const m of readFileSync(f, "utf8").matchAll(/["'`](skatelodge\.[A-Za-z0-9_.]+?)(?:\$\{|["'`])/g)) all.add(m[1]);
    }
  };
  walk(fileURLToPath(new URL("../public/js/", import.meta.url)));
  const known = new Set([...PHONE_KEYS, ...TAB_KEYS, ...kept, "skatelodge.drills.v1."]);
  assert.deepEqual([...all].filter((k) => !known.has(k)), [], "a new key: add it to clear.js, or here if it isn't the skater's");
});
