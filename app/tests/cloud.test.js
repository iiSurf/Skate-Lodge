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

const D = (o) => C.decide({ user: "u1", lastUser: "u1", at: null, hasLog: true, saidNo: false, othersHere: false, now: T0, ...o });

test("no account here, or sign-in not finished: no cloud, and the line says it's kept on this phone only", () => {
  assert.deepEqual(D({ user: null, at: at(60000) }), { cloud: null, line: "phone", why: null });
  assert.equal(C.lineWords("phone", null, "Download a copy any time.").title, "Kept on this device only");
  assert.equal(C.lineWords("phone", null, "Download a copy any time.").text, "Download a copy any time.", "the page's own words");
  assert.equal(C.lineWords("phone").look, "phone", "plain, with a phone: nothing is on its way");
});

test("signed in, synced, nothing waiting: nothing shows", () => {
  assert.deepEqual(D({}), { cloud: null, line: null, why: null });
  assert.equal(C.lineWords(null), null);
});

test("a save that goes through never shows it: the first 10 seconds are quiet, then it shows", () => {
  const quiet = D({ at: at(2000) });
  assert.equal(quiet.cloud, null);
  assert.equal(quiet.line, null);
  assert.equal(quiet.recheckAt, T0 - 2000 + C.QUIET_MS, "and the page looks again when that's up");
  assert.deepEqual(D({ at: at(C.QUIET_MS) }), { cloud: "waiting", line: "waiting", why: "signal" });
  assert.equal(D({ at: "garbled" }).cloud, "waiting", "can't tell how old: show it");
});

test("a change dated ahead of this phone's clock shows at once, and never sets a long timer", () => {
  const ahead = D({ at: new Date(T0 + 3 * 86400000).toISOString() });
  assert.equal(ahead.cloud, "waiting", "the clock was moved back: don't wait for it to catch up");
  assert.equal(ahead.recheckAt, undefined);
  assert.equal(C.recheckDelay(T0 + 40 * 86400000, T0), C.QUIET_MS + 50, "never longer than the quiet time");
  assert.equal(C.recheckDelay(T0 - 5000, T0), 50, "already due: look again at once");
  assert.equal(C.recheckDelay(T0 + 3000, T0), 3050);
});

test("why it waits: signal, or the account didn't take it", () => {
  assert.equal(D({ at: at(60000), why: "account" }).why, "account");
  assert.equal(D({ at: at(60000), why: "nonsense" }).why, "signal");
  assert.match(C.lineWords("waiting", "signal").text, /when you have signal/);
  assert.match(C.lineWords("waiting", "account").text, /couldn't take it/);
  assert.ok(!/signal/.test(C.lineWords("waiting", "account").text), "a refusal is never blamed on signal");
});

test("signed in but this phone's own log never moved in: it asks, until that account says No", () => {
  assert.deepEqual(D({ lastUser: null }), { cloud: "ask", line: "ask", why: null });
  assert.deepEqual(D({ lastUser: null, onYouPage: true }), { cloud: null, line: "ask", why: null }, "the You page asks the question itself (only /account: second look, 2026-12-05)");
  assert.deepEqual(D({ lastUser: null, saidNo: true }), { cloud: null, line: "off", why: null }, "\"Not now\": kept on this device, and it says how to change that");
  assert.match(C.lineWords("off").text, /^Sync is off for your account on this device\. Tap Sync now on the Profile page/);
  assert.equal(D({ lastUser: null, saidNo: true, hasLog: false }).line, null, "nothing on the phone: nothing to say");
  assert.deepEqual(D({ lastUser: null, hasLog: false }), { cloud: null, line: null, why: null }, "nothing on the phone to move");
});

test("a log last synced with another account is never offered to this one by the cloud", () => {
  assert.deepEqual(D({ lastUser: "u2", at: at(60000) }), { cloud: null, line: "other", why: null }, "on a shared phone it's someone else's");
  assert.match(C.lineWords("other").text, /another account/);
  assert.equal(D({ lastUser: "u2", hasLog: false }).line, null);
  assert.equal(D({ lastUser: "u2", saidNo: true }).line, "other", "an old \"Not now\" never hides that the log may be someone else's");
  assert.deepEqual(D({ lastUser: null, othersHere: true }), { cloud: null, line: "other", why: null }, "another account said \"Not now\" to it and kept logging");
});

test("the facts are read from this phone's storage", () => {
  signIn("u1");
  localStorage.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1", from: "2026-12-03T00:00:00.000Z" }));
  localStorage.setItem(C.WAITING_KEY, JSON.stringify({ at: at(30000), why: "account" }));
  localStorage.setItem(C.SAID_NO_KEY, JSON.stringify(["u9"]));
  assert.deepEqual(C.phoneFacts(localStorage, T0), { user: "u1", lastUser: "u1", at: at(30000), why: "account", hasLog: false, saidNo: false, othersHere: true, now: T0 });
  localStorage.setItem(C.SAID_NO_KEY, JSON.stringify(["u9", "u1"]));
  assert.deepEqual([C.phoneFacts(localStorage, T0).saidNo, C.phoneFacts(localStorage, T0).othersHere], [true, true]);
  signIn("u1", "aal1");
  assert.equal(C.phoneFacts(localStorage, T0).user, null, "not finished signing in: no cloud");
  assert.equal(C.WAITING_KEY, W.WAITING_KEY, "the same list waiting.js keeps");
});

test("the practice log is read only when it matters: someone signed in whose account it isn't in yet", () => {
  let reads = 0;
  const s = storage();
  const get = s.getItem.bind(s);
  const counted = new Proxy(s, { get: (t, k) => (k === "getItem" ? (key) => (key === C.PRACTICE_KEY && reads++, get(key)) : Reflect.get(t, k)) });
  s.setItem(C.PRACTICE_KEY, JSON.stringify({ plan: { items: [{ skillId: "waltz-jump" }] }, sessions: [] }));
  s.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1" }));
  assert.equal(C.phoneFacts(counted, T0).hasLog, false);
  signIn("u1", "aal2", s);
  assert.equal(C.phoneFacts(counted, T0).hasLog, false, "already in this account");
  assert.equal(reads, 0, "a big log isn't parsed on every page");
  s.removeItem(C.SYNC_KEY);
  assert.equal(C.phoneFacts(counted, T0).hasLog, true, "a plan counts");
  assert.equal(reads, 1);
  s.setItem(C.PRACTICE_KEY, JSON.stringify({ sessions: [], plan: { items: [] } }));
  assert.equal(C.phoneFacts(counted, T0).hasLog, false, "an empty log isn't one");
});

test("the words: what's waiting, counted, or the plain sentence", () => {
  assert.equal(C.waitingSentence(2, 1), "2 sessions and 1 jump haven't reached your account yet.");
  assert.equal(C.waitingSentence(1, 0), "1 session hasn't reached your account yet.");
  assert.equal(C.waitingSentence(0, 3), "3 jumps haven't reached your account yet.");
  assert.equal(C.waitingSentence(0, 0), "Your latest changes haven't reached your account yet.");
});

test("the sheet: one thing or several, signal or the account, and which buttons it has", () => {
  const one = C.sheetWords("waiting", "signal", 1, 0);
  assert.equal(one.text, "1 session hasn't reached your account yet. It goes by itself when you have signal. Closing the app doesn't lose it.");
  assert.equal(one.tryNow, true);
  assert.equal(one.goYou, false);
  assert.equal(C.sheetWords("waiting", "signal", 2, 1).text, "2 sessions and 1 jump haven't reached your account yet. They go by themselves when you have signal. Closing the app doesn't lose them.");
  assert.equal(C.sheetWords("waiting", "account", 0, 2).text, "2 jumps haven't reached your account yet. Your account couldn't take them just now, and Skate Lodge tries again by itself. Closing the app doesn't lose them.");
  const ask = C.sheetWords("ask");
  assert.equal(ask.tryNow, false, "only the You page can move it in");
  assert.equal(ask.goYou, true);
  assert.deepEqual(C.sheetWords(null), { mark: false, title: "In your account", text: "", tryNow: false, goYou: false }, "the status line says it, once");
});

test("after Try now: done, still no signal, or the account still couldn't take it", () => {
  assert.equal(C.triedWords(null), "Everything is in your account now.");
  assert.match(C.triedWords("waiting", "signal"), /^Still no signal\./);
  assert.match(C.triedWords("waiting", "account"), /^Your account still couldn't take it\./);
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

test("each try that doesn't send it says why: no signal, or the account didn't take it", async () => {
  W.noteChange({ now: at(60000) });
  auto.reach.signedInHere = () => true;
  auto.reach.readyClient = async () => null;
  await auto.autoSync();
  assert.equal(W.readWaiting().why, "signal");
  auto.reach.readyClient = async () => ({});
  auto.reach.syncNow = async () => {
    throw new Error("permission denied");
  };
  await auto.autoSync();
  assert.equal(W.readWaiting().why, "account");
  assert.equal(W.somethingWaiting(), true, "and it keeps waiting");
  auto.reach.readyClient = async () => {
    throw new Error("offline");
  };
  await auto.autoSync();
  assert.equal(W.readWaiting().why, "signal", "couldn't make the client: that's signal");
  auto.reach.signedInHere = () => false;
  auto.reach.readyClient = async () => null;
  await auto.autoSync();
  assert.deepEqual([W.somethingWaiting(), W.readWaiting().why], [false, null], "no account here: nothing to try, nothing to say");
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
  assert.match(frame, /import \{[^}]*\bdecide\b[^}]*\} from "\.\/frame\/cloud\.js";/);
  assert.match(frame, /cloudBtn = el\("button", "top-btn wait-btn"\);[\s\S]{0,80}cloudBtn\.hidden = true;[\s\S]{0,300}acts\.append\(cloudBtn\);\s*const you = /, "before You");
  assert.match(frame, /addEventListener\("storage"/, "another tab's changes too");
  assert.match(src("js/frame/icons.js"), /snowcloud: \[[\s\S]{0,200}\{ p: "M12\.4 14\.2V11\.1[^"]*", fine: true \}/, "one snowflake, drawn thin, inside the cloud (the frame's icons, frame/icons.js)");
  assert.match(frame, /const onYouPage = isYouPage\(location\.pathname\);.*\s*let now = decide\(\{ \.\.\.facts, onYouPage \}\);/, "the You page asks the question itself");
  assert.match(frame, /recheck = setTimeout\(refreshCloud, recheckDelay\(now\.recheckAt\)\)/, "never a long timer");
  assert.match(frame, /if \(facts\.user && facts\.lastUser !== facts\.user && !facts\.hasLog && document\.readyState === "complete"\) \{\s*if \(jumpsHere === null\)/, "Jump Lab's store is opened only once the page has loaded, and only when it's the one thing left to know (after \"Not now\" too: jumps alone still say the log may be someone else's)");
  assert.match(frame, /window\.addEventListener\(CHANGED, \(\) => \{\s*jumpsHere = null;\s*refreshCloud\(\);/, "a sync or a deletion counts the jumps again");
  assert.match(frame, /lineWords\(now\.line, now\.why, spot\.dataset\.phoneNote \|\| ""\)/);
  assert.match(frame, /const onTryNow = document\.activeElement === s\.tryNow;[\s\S]{0,200}s\.tryNow\.hidden = !w\.tryNow;[\s\S]{0,250}if \(!shown\.cloud\) \{\s*s\.said\.textContent = triedWords\(null\);\s*if \(s\.dialog\.open && onTryNow\) s\.done\.focus\(\);/, "everything went: it says so, and the focus moves to a button that's there (asked before Try now is hidden)");
  assert.match(frame, /s\.text\.hidden = !w\.text;/);
  assert.match(frame, /s\.said\.textContent = triedWords\(shown\.cloud, shown\.why\);/);
  assert.match(frame, /said\.setAttribute\("role", "status"\)/, "heard by screen readers");
  assert.ok(!/^import .*account\//m.test(frame), "the sync code still loads only when needed");
  const css = src("css/frame.css");
  assert.match(css, /\.top-btn\[hidden\] \{ display: none; \}/, "hidden means hidden, though the button is a grid");
  assert.match(css, /\.save-line\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.save-line--phone \{ background: var\(--chip\); color: var\(--navy-2\); \}/, "kept on this device only: plain, not amber");
  assert.ok(!/@keyframes[^{]*(cloud|wait|snow)/i.test(css) && !/\.(wait-btn|save-line|cloud-[a-z]+)[^{]*\{[^}]*animation/.test(css), "it stays still");
});

test("the same words go above Your skills (Practice's list of sessions moved to Sessions, 2026-12-13) and Your jumps", () => {
  assert.match(src("practice.html"), /<h2 id="h-skills">Your skills<\/h2><a href="\/skill">Every card<\/a><\/div>\s*<div class="save-line" data-save-line data-phone-note="Download a copy any time, under Your practice log\." hidden><\/div>/);
  assert.ok(src("practice.html").indexOf('id="h-skills"') < src("practice.html").indexOf('id="h-data"'), "Your practice log is still under it");
  assert.match(src("practice.html"), /On this device, and in your account once you're signed in\./);
  assert.match(src("jumplab.html"), /<h2 id="h-history">Your jumps<\/h2>.*?<\/div>\s*<div class="save-line" data-save-line hidden><\/div>/);
  assert.ok(!src("practice.html").includes("Everything stays on this device"), "not true for a signed-in skater");
  assert.ok(!src("practice.html").includes("on this device only"));
  assert.ok(!src("jumplab.html").includes("your history stay in this browser and are never sent anywhere"), "the history goes to the account when signed in");
  assert.match(src("jumplab.html"), /Your clips stay in this browser and are never sent anywhere, unless you choose to send one to your own coach\./, "the clip never does, unless the skater sends it to their coach (0044)");
  assert.match(src("jumplab.html"), /Once you're signed in and your history is moved into your account, it's kept there too/);
});

test("after a save, Practice and Jump Lab say \"Saved to your account\" once it is, and the clip never goes", () => {
  const practice = src("js/practice.js");
  assert.match(practice, /const sent = syncSoon\(\{ onChanged: reloadFromStore \}\);/);
  assert.match(practice, /sent\.then\(\(ok\) => \{\s*if \(ok && storageOk && \$\("log-msg"\)\.textContent === said\) \$\("log-msg"\)\.textContent = said\.replace\(\/\^Saved\\\.\/, "Saved to your account\."\);/);
  const jumplab = src("js/jumplab.js");
  assert.match(jumplab, /const sent = syncSoon\(\{ onChanged: renderHistory \}\);/);
  assert.match(jumplab, /if \(ok && \$\("save-msg"\)\.textContent === said\)[^\n]*kept \? "Saved to your account\. The clip stays on this device\." : "Saved to your account\."/);
});

test("a No on the You page is remembered for that account, and signing out and clearing removes it", async () => {
  const page = src("js/account.js");
  assert.match(page, /\$\("movein-no"\)[\s\S]{0,250}rememberNotNow\(me\.user\.id\);/);
  assert.match(page, /onAuthStateChange\([\s\S]{0,700}if \(event === "SIGNED_IN" \|\| event === "SIGNED_OUT" \|\| event === "MFA_CHALLENGE_VERIFIED"\) setTimeout\(\(\) => dispatchEvent\(new Event\(CHANGED\)\), 0\);/, "signing in or out in this tab: the cloud looks again");
  const { PHONE_KEYS } = await import("../public/js/account/clear.js");
  assert.ok(PHONE_KEYS.includes(C.SAID_NO_KEY));
});
