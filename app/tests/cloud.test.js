/* The cloud beside You (the owner, 2026-12-03: "Snowflake in the cloud", design/save-cloud.html). It shows only while
   something on this phone hasn't reached the skater's account, never flickers after a save that goes through, never
   shows without an account, and stops asking about a log the skater said "No" to. After a save, the page says "Saved to
   your account" once the account has it, and only then. */
import { test, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
}
const storage = () => new Proxy(new Store(), { ownKeys: (t) => [...t.m.keys()], getOwnPropertyDescriptor: (t, k) => (t.m.has(k) ? { enumerable: true, configurable: true, value: t.m.get(k) } : undefined) });
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
beforeEach(() => {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
});

const C = await import("../public/js/frame/cloud.js");
const W = await import("../public/js/account/waiting.js");
const auto = await import("../public/js/account/auto.js");

/* A made-up stored session: the access token's middle part says how far sign-in got. */
const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const signIn = (id, aal = "aal2", s = localStorage) => s.setItem("sb-abcdefghij-auth-token", JSON.stringify({ access_token: `${part({ alg: "none" })}.${part({ sub: id, aal })}.x`, user: { id } }));

/* ---------- who is signed in ---------- */

test("the stored session says who is signed in, and whether two-step sign-in is finished", () => {
  assert.equal(C.storedSession(), null);
  signIn("u1");
  assert.deepEqual(C.storedSession(), { user: "u1", ready: true });
  signIn("u1", "aal1");
  assert.deepEqual(C.storedSession(), { user: "u1", ready: false }, "password given, code not yet");
  localStorage.setItem("sb-abcdefghij-auth-token", JSON.stringify({ access_token: "not-a-token", user: { id: "u1" } }));
  assert.deepEqual(C.storedSession(), { user: "u1", ready: false }, "can't tell: not finished");
  globalThis.localStorage = storage();
  localStorage.setItem("sb-abcdefghij-auth-token-code-verifier", JSON.stringify({ user: { id: "u1" } }));
  localStorage.setItem("sb-abcdefghij-auth-token", "{not json");
  assert.equal(C.storedSession(), null, "only the session itself, and only when it reads");
});

test("a deletion is tied to whoever is signed in, finished or not (auto.js uses the same reading)", () => {
  signIn("u7", "aal1");
  assert.equal(auto.signedInAs(), "u7");
});

/* ---------- when it shows ---------- */

const T0 = Date.parse("2026-12-03T20:00:00.000Z");
const at = (msAgo) => new Date(T0 - msAgo).toISOString();

test("no account here, or sign-in not finished: never", () => {
  assert.deepEqual(C.cloudState({ user: null, lastUser: "u1", at: at(60000), hasLog: true, now: T0 }), { state: null });
});

test("signed in, synced, nothing waiting: nothing shows", () => {
  assert.deepEqual(C.cloudState({ user: "u1", lastUser: "u1", at: null, hasLog: true, now: T0 }), { state: null });
});

test("a save that goes through never shows it: the first 10 seconds are quiet, then it shows", () => {
  const quiet = C.cloudState({ user: "u1", lastUser: "u1", at: at(2000), hasLog: true, now: T0 });
  assert.equal(quiet.state, null);
  assert.equal(quiet.recheckAt, T0 - 2000 + C.QUIET_MS, "and the page looks again when that's up");
  assert.equal(C.cloudState({ user: "u1", lastUser: "u1", at: at(C.QUIET_MS), hasLog: true, now: T0 }).state, "waiting");
  assert.equal(C.cloudState({ user: "u1", lastUser: "u1", at: "garbled", hasLog: true, now: T0 }).state, "waiting", "can't tell how old: show it");
});

test("signed in but this phone's log never moved in: it asks, until that account says No", () => {
  assert.equal(C.cloudState({ user: "u1", lastUser: null, at: null, hasLog: true, now: T0 }).state, "ask");
  assert.equal(C.cloudState({ user: "u1", lastUser: "u2", at: at(60000), hasLog: true, now: T0 }).state, "ask", "last used with another account");
  assert.equal(C.cloudState({ user: "u1", lastUser: null, at: null, hasLog: true, saidNo: "u1", now: T0 }).state, null);
  assert.equal(C.cloudState({ user: "u1", lastUser: null, at: null, hasLog: true, saidNo: "u2", now: T0 }).state, "ask", "another account's No doesn't count");
  assert.equal(C.cloudState({ user: "u1", lastUser: null, at: null, hasLog: false, now: T0 }).state, null, "nothing on the phone to move");
});

test("the facts are read from this phone's storage", () => {
  signIn("u1");
  localStorage.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1", from: "2026-12-03T00:00:00.000Z" }));
  localStorage.setItem(C.WAITING_KEY, JSON.stringify({ at: at(30000) }));
  localStorage.setItem(C.PRACTICE_KEY, JSON.stringify({ plan: { items: [{ skillId: "waltz-jump" }] }, sessions: [] }));
  localStorage.setItem(C.SAID_NO_KEY, "u9");
  assert.deepEqual(C.phoneFacts(localStorage, T0), { user: "u1", lastUser: "u1", at: at(30000), hasLog: true, saidNo: "u9", now: T0 });
  signIn("u1", "aal1");
  assert.equal(C.phoneFacts(localStorage, T0).user, null, "not finished signing in: no cloud");
  assert.equal(C.WAITING_KEY, W.WAITING_KEY, "the same list waiting.js keeps");
});

test("the words: what's waiting, counted, or the plain sentence", () => {
  assert.equal(C.waitingSentence(2, 1), "2 sessions and 1 jump haven't reached your account yet.");
  assert.equal(C.waitingSentence(1, 0), "1 session hasn't reached your account yet.");
  assert.equal(C.waitingSentence(0, 3), "3 jumps haven't reached your account yet.");
  assert.equal(C.waitingSentence(0, 0), "Your latest changes haven't reached your account yet.");
});

test("every change to what's waiting is announced on the page, so the cloud looks again at once", () => {
  const heard = [];
  globalThis.dispatchEvent = (e) => heard.push(e.type);
  try {
    W.noteChange();
    W.stopTrying();
  } finally {
    delete globalThis.dispatchEvent;
  }
  assert.deepEqual(heard, [C.CHANGED, C.CHANGED]);
});

/* ---------- "Saved to your account" ---------- */

function stub(results) {
  let n = 0;
  auto.reach.readyClient = async () => ({});
  auto.reach.signedInHere = () => true;
  auto.reach.syncNow = async () => {
    const r = results[Math.min(n++, results.length - 1)];
    await new Promise((res) => setImmediate(res));
    if (r instanceof Error) throw r;
    /* As the real sync does when it succeeds: what was waiting when it began is in the account now. */
    if (!r.ask) W.settle({ sent: { sessions: [], jumps: [], plan: false }, startedAt: new Date(Date.now() + 1).toISOString(), user: W.readWaiting().user });
    return r;
  };
  return () => n;
}

test("after a save: true once the account has it, false when it couldn't be sent or isn't moved in", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  stub([{ up: 1, down: 0 }]);
  let p = auto.syncSoon();
  t.mock.timers.tick(1500);
  assert.equal(await p, true);

  stub([new Error("offline")]);
  p = auto.syncSoon();
  t.mock.timers.tick(1500);
  assert.equal(await p, false);
  assert.equal(W.somethingWaiting(), true, "and it keeps waiting");

  stub([{ ask: true, up: 0, down: 0 }]);
  p = auto.syncSoon();
  t.mock.timers.tick(1500);
  assert.equal(await p, false);
});

test("a save made while the sync ran keeps it from saying \"Saved to your account\"", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  auto.reach.readyClient = async () => ({});
  auto.reach.signedInHere = () => true;
  auto.reach.syncNow = async () => {
    W.settle({ sent: { sessions: [], jumps: [], plan: false }, startedAt: new Date(Date.now() + 1).toISOString(), user: W.readWaiting().user });
    W.noteChange({ now: new Date(Date.now() + 60000).toISOString() }); // another save, after this sync began
    return { up: 1, down: 0 };
  };
  const p = auto.syncSoon();
  t.mock.timers.tick(1500);
  assert.equal(await p, false);
});

test("a sync asked for while one runs gets the next one's answer, never the older one's", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  let n = 0;
  auto.reach.readyClient = async () => ({});
  auto.reach.syncNow = async () => {
    n++;
    if (n === 1) await gate;
    return { up: n, down: 0 };
  };
  const first = auto.autoSync();
  await new Promise((r) => setImmediate(r));
  const second = auto.autoSync();
  const third = auto.autoSync();
  assert.equal(second, third, "one more sync for everyone who asked meanwhile");
  release();
  assert.equal((await first).up, 1);
  assert.equal((await second).up, 2, "the sync that began after they asked");
  assert.equal(n, 2);
});

/* ---------- the pages ---------- */

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("the frame puts the cloud beside You, hidden until needed, and looks again whenever something changes", () => {
  const frame = src("js/frame.js");
  assert.match(frame, /import \{[^}]*cloudState[^}]*\} from "\.\/frame\/cloud\.js";/);
  assert.match(frame, /cloudBtn = el\("button", "top-btn wait-btn"\);[\s\S]{0,80}cloudBtn\.hidden = true;[\s\S]{0,300}acts\.append\(cloudBtn\);\s*const you = /, "before You");
  assert.match(frame, /window\.addEventListener\(CHANGED, refreshCloud\)/);
  assert.match(frame, /addEventListener\("storage"/, "another tab's changes too");
  assert.match(frame, /snowcloud: \[[\s\S]{0,200}\{ p: "M12\.4 14\.2V11\.1[^"]*", fine: true \}/, "one snowflake, drawn thin, inside the cloud");
  assert.match(frame, /if \(state === "ask" && pageForPath\(location\.pathname\) === "account"\) state = null;/, "the You page asks the question itself");
  assert.ok(!/^import .*account\//m.test(frame), "the sync code still loads only when needed");
  const css = src("css/frame.css");
  assert.match(css, /\.top-btn\[hidden\] \{ display: none; \}/, "hidden means hidden, though the button is a grid");
  assert.match(css, /\.save-line\[hidden\] \{ display: none; \}/);
  assert.ok(!/@keyframes[^{]*(cloud|wait|snow)/i.test(css) && !/\.(wait-btn|save-line|cloud-[a-z]+)[^{]*\{[^}]*animation/.test(css), "it stays still");
});

test("the same words go above Your sessions and Your jumps", () => {
  assert.match(src("practice.html"), /<h2 id="h-sessions">Your sessions<\/h2>\s*<div class="save-line" data-save-line hidden><\/div>/);
  assert.match(src("jumplab.html"), /<h2 id="h-history">Your jumps<\/h2>\s*<div class="save-line" data-save-line hidden><\/div>/);
  assert.ok(!src("practice.html").includes("Everything stays on this phone"), "not true for a signed-in skater");
  assert.ok(!src("practice.html").includes("on this phone only"));
  assert.ok(!src("jumplab.html").includes("your history stay in this browser and are never sent anywhere"), "the history goes to the account when signed in");
  assert.match(src("jumplab.html"), /Your clips stay in this browser and are never sent anywhere\./, "the clip never does");
});

test("after a save, Practice and Jump Lab say \"Saved to your account\" once it is, and the clip never goes", () => {
  const practice = src("js/practice.js");
  assert.match(practice, /const sent = syncSoon\(\{ onChanged: reloadFromStore \}\);/);
  assert.match(practice, /sent\.then\(\(ok\) => \{\s*if \(ok && storageOk && \$\("log-msg"\)\.textContent === said\) \$\("log-msg"\)\.textContent = said\.replace\(\/\^Saved\\\.\/, "Saved to your account\."\);/);
  const jumplab = src("js/jumplab.js");
  assert.match(jumplab, /const sent = syncSoon\(\{ onChanged: renderHistory \}\);/);
  assert.match(jumplab, /if \(ok && \$\("save-msg"\)\.textContent === said\)[^\n]*kept \? "Saved to your account\. The clip stays on this phone\." : "Saved to your account\."/);
});

test("a No on the You page is remembered for that account, and signing out and clearing removes it", async () => {
  const page = src("js/account.js");
  assert.match(page, /\$\("movein-no"\)[\s\S]{0,200}localStorage\.setItem\(SAID_NO_KEY, me\.user\.id\);[\s\S]{0,60}dispatchEvent\(new Event\(CHANGED\)\);/);
  const { PHONE_KEYS } = await import("../public/js/account/clear.js");
  assert.ok(PHONE_KEYS.includes(C.SAID_NO_KEY));
});
