/* An alert for every message, and @ with the skater's real name (the owner, 2026-12-26). The database's half is tried in
   supabase/tests/every_message.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import { flush } from "../api/push.js";
import { newVapidKeys, NEW_MESSAGE, MENTION } from "../server/webpush.js";
import { atNames } from "../server/messages.js";
import { toUsernames, withNames, atPart, hitsFor, tagOf } from "../public/js/messages/atname.js";
import { piecesOf } from "../public/js/messages/model.js";
import { NO_NAMES } from "../public/js/club/names.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const held = { names: new Map([["glide_owl", "Grace Obi"], ["mossy_axel", "Maya Ramos-O'Neil"], ["waltz_wes", "Wes"], ["toe_pixel", "Zoë Lund"], ["edge_eddy", "Sam Park"], ["axel_ina", "Sam Park"], ["spin_gus", "Grace Lin"]]) };
const users = [...held.names.keys(), "no_name_yet", "grace"];
const send = (t) => toUsernames(t, users, held);

test("a name after an @ goes out as the username it stands for", () => {
  assert.equal(send("@Grace Obi can you help?"), "@glide_owl can you help?");
  assert.equal(send("hi @grace obi, and @WES!"), "hi @glide_owl, and @waltz_wes!");
  assert.equal(send("(@Maya Ramos-O\u2019Neil)"), "(@mossy_axel)", "a phone's curly apostrophe");
  assert.equal(send("@Zoe\u0308 Lund's skates"), "@toe_pixel's skates", "two ways to write one letter");
  assert.equal(send("@Maya and @Zoë"), "@mossy_axel and @toe_pixel", "a first name only one person has");
  assert.equal(send("@Sam where"), "@Sam where", "two Sams: nobody is guessed");
  assert.equal(send("@Sam Park (edge_eddy) hi"), "@edge_eddy hi");
  assert.equal(send("@glide_owl @no_name_yet @Glide_Owl"), "@glide_owl @no_name_yet @glide_owl", "a username still works");
  assert.equal(send("@grace and @Grace Lin"), "@grace and @spin_gus", "a username that is someone's first name");
  for (const same of ["me@Grace Obi", "@Graceful", "@Westley", "https://a.example/@Wes", "no at all", "@", "@ Grace Obi", ""]) assert.equal(send(same), same);
  assert.equal(toUsernames("@Wes", [], NO_NAMES), "@Wes", "names that didn't come: sent as typed");
  /* What the reviewers found (2026-12-27). */
  const few = { names: new Map([["g_ann", "Grace Ann Obi"], ["maya", "Maya Ramos-O'Neil"], ["sam_p", "Sam Park"], ["ipek", "\u0130pek Y\u0131lmaz"], ["zoe", "Zo\u00eb Lund"]]) }, to = (t, more = []) => toUsernames(t, [...few.names.keys(), ...more], few);
  assert.equal(to("@Grace Obi hi, @Maya Ramos can you"), "@g_ann hi, @maya can you", "the rest of a name goes with the first");
  assert.equal(to("@Sam Lee are you ok", ["sam_l"]), "@Sam Lee are you ok", "a Sam who gave no name: nobody is guessed");
  assert.equal(to("@Sam I'm late. @Sam can you? @Sam Park!", ["sam_l"]), "@sam_p I'm late. @sam_p can you? @sam_p!");
  assert.equal(to("@Sam Monday works"), "@sam_p Monday works");
  assert.equal(to("@Zo\u00eb Lund can you help \u0130pek, or @\u0130pek Y\u0131lmaz"), "@zoe can you help \u0130pek, or @ipek", "a letter that grows when it's made small");
  /* The second look. */
  const two = { names: new Map([["will_c", "Will Chen"], ["may_l", "May Lee"], ["st_j", "St. John"], ["leo", "Leo A. Fox"], ["glide_owl", "Grace Obi"]]) }, by = (t) => toUsernames(t, [...two.names.keys()], two);
  assert.equal(by("@Will will you be there? @May may I borrow it?"), "@will_c will you be there? @may_l may I borrow it?", "a word of the message is never taken for the name");
  assert.equal(by("@Will. Will you come? @Will Chen will too"), "@will_c. Will you come? @will_c will too");
  assert.equal(by("@Leo Fox and @leo A Fox"), "@leo and @leo");
  assert.equal(toUsernames("@Grace Kim please read. @Grace Obi too, @Grace can you", [], two), "@Grace Kim please read. @glide_owl too, @glide_owl can you", "nobody could say who's there: a Grace who gave no name may be");
  assert.deepEqual(atNames(send("@Grace Obi and @Wes's mum")), ["glide_owl", "waltz_wes"], "the server reads them");
  const t = Date.now();
  send(`${"@Gra ".repeat(400)}`);
  assert.ok(Date.now() - t < 200);
});

test("what everyone reads is the name they may know, never a username put there by hand", () => {
  assert.deepEqual(piecesOf("@glide_owl hi", ["glide_owl"], "glide_owl"), [{ at: "glide_owl", you: true }, { text: " hi" }]);
  assert.equal(tagOf(held, "glide_owl"), "Grace Obi");
  assert.equal(tagOf(held, "edge_eddy"), "Sam Park (edge_eddy)", "two people called the same are told apart");
  assert.equal(tagOf(held, "no_name_yet"), "no_name_yet");
  assert.equal(withNames("ask @glide_owl, not me@glide_owl or @nobody_x", held), "ask @Grace Obi, not me@glide_owl or @nobody_x");
  /* Every name that goes in comes back the same, for every pair of people. */
  for (const a of held.names.keys()) for (const b of held.names.keys()) assert.equal(send(`@${tagOf(held, a)} @${tagOf(held, b)}, ok`), `@${a} @${b}, ok`);
});

test("the list opens for a name with a space, and closes after it", () => {
  const people = users.map((username) => ({ username, me: username === "waltz_wes" })), at = (t) => atPart(t, t.length);
  const who = (t) => (at(t) === null ? null : hitsFor(people, at(t), held).map((p) => p.username));
  assert.deepEqual(who("hi @grace"), ["grace", "spin_gus", "glide_owl"]);
  assert.deepEqual(who("@Grace O"), ["glide_owl"]);
  assert.deepEqual(who("@obi"), ["glide_owl"], "a last name");
  assert.deepEqual(who("@neil"), []);
  assert.deepEqual(who("@glide"), ["glide_owl"], "a username");
  assert.deepEqual(who("@Grace Obi "), [], "picked, with a space after it: nothing left to choose, so Enter sends");
  const wes = { names: new Map([["wes", "Wes"], ["wes_p", "Wes Park"]]) }, pick = (t) => hitsFor([{ username: "wes" }, { username: "wes_p" }], at(t), wes).map((p) => p.username);
  assert.deepEqual([pick("@Wes"), pick("@Wes "), pick("@Wes P")], [["wes", "wes_p"], [], ["wes_p"]], "Wes was picked: the next Enter sends, and isn't Wes Park");
  assert.equal(who("@").length, users.length - 1, "everyone but you");
  for (const none of ["a@gr", "hi", "@grace, ", "https://a.example/@gr"]) assert.equal(at(none), null, none);
});

/* ---------- the server: every message alert is tried until it's through ---------- */
const pair = newVapidKeys(), env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey };
const phone = (i, more) => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  return { endpoint: `https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds/${i}`, p256dh: ua.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url"), ...more };
};
async function run(words, status, opts) {
  const calls = [], sent = [], real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const name = String(url).split("/").pop();
    calls.push([name, JSON.parse(o.body)]);
    return new Response(name === "push_due_messages" ? JSON.stringify(words) : name === "push_due" ? JSON.stringify([phone("ice")]) : name === "push_sent" ? "" : "[]", { status: 200 });
  };
  try {
    await flush(env, { transport: async (url, o) => (sent.push([url.split("/").pop(), o.headers]), { status: status(url) }), ...opts });
  } finally {
    globalThis.fetch = real;
  }
  return { sent, done: calls.filter(([n]) => n === "push_sent").map(([, b]) => b), forgot: calls.filter(([n]) => n === "forget_dead_phone").map(([, b]) => b) };
}
test("only the alerts that got through are crossed off", async () => {
  const words = [phone("a", { id: 1, turn: 3, at: false }), phone("b", { id: 2, turn: 1, at: true }), phone("c", { id: 3, turn: 1 }), phone("d", { id: 4, turn: 9 })];
  const { sent, done, forgot } = await run(words, (u) => (u.endsWith("/b") ? 503 : u.endsWith("/c") ? 410 : 201));
  assert.deepEqual(done, [{ p_done: [{ id: 1, turn: 3 }, { id: 4, turn: 9 }] }]);
  assert.equal(forgot.length, 1);
  assert.equal(sent[0][0], "a", "messages go first");
  for (const [who, h] of sent) assert.deepEqual([h.urgency, h.ttl], who === "ice" ? ["normal", "86400"] : ["high", "259200"], who);
  assert.deepEqual((await run([phone("a", { at: false })], () => 201)).done, [], "a database from before 0096");
  assert.deepEqual((await run(words, () => 500)).done, []);
  assert.deepEqual([NEW_MESSAGE, MENTION], ['{"kind":"message"}', '{"kind":"message","at":true}'], "never a word, a name or a chat");
});

test("the lock screen: a message, a mention, and where a tap goes", async () => {
  const on = {}, shown = [];
  const self = { location: new URL("https://skate-lodge.vercel.app/sw.js"), addEventListener: (t, f) => (on[t] = f), clients: { matchAll: async () => [], openWindow: async (u) => (self.opened = u) }, registration: { showNotification: async (t, o) => shown.push([t, o.body, o.tag, o.renotify]) } };
  vm.runInNewContext(read("public/sw.js"), { self, caches: {}, fetch: async () => {}, URL, Set, Map, Promise, Error, Boolean, JSON, Array });
  for (const m of [NEW_MESSAGE, MENTION, '{"kind":"message","at":"Grace Obi","words":"secret"}']) on.push({ data: { json: () => JSON.parse(m), text: () => m }, waitUntil: () => {} });
  assert.deepEqual(shown, [["Skate Lodge", "New message in Skate Lodge", "message", true], ["Skate Lodge", "Someone mentioned you in Skate Lodge", "mention", true], ["Skate Lodge", "New message in Skate Lodge", "message", true]]);
  for (const tag of ["message", "mention"]) {
    let p;
    on.notificationclick({ notification: { tag, close() {} }, waitUntil: (x) => (p = x) });
    await p;
    assert.equal(self.opened, "/messages");
  }
});

/* ---------- the phone: alerts that stop by themselves come back ---------- */
test("a phone that lost its address mends itself, and one turned off stays off", async () => {
  const kept = new Map(), user = "00000000-0000-0000-0000-000000000001", was = {};
  const token = `x.${btoa(JSON.stringify({ aal: "aal2" }))}.x`;
  const storage = new Proxy({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }), get: (t, k) => t[k] ?? kept.get(k) });
  const put = { localStorage: storage, navigator: { serviceWorker: {}, userAgent: "iPhone" }, window: { PushManager: 1, Notification: 1, matchMedia: () => ({ matches: false }) }, Notification: { permission: "granted" } };
  for (const [k, v] of Object.entries(put)) (was[k] = Object.getOwnPropertyDescriptor(globalThis, k)), Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  try {
    const p = await import("../public/js/push.js");
    const saved = async () => ({ on: true, saved: true, key: true }), gone = async () => ({ on: true, saved: false, key: true }), never = async () => assert.fail("not asked");
    let mended = 0;
    const mend = async () => (mended++, { ok: true }), known = async () => true;
    assert.equal(await p.keepAlertsOn({ state: saved }), null, "signed out");
    kept.set("sb-abc-auth-token", JSON.stringify({ user: { id: user }, access_token: token }));
    assert.equal(await p.keepAlertsOn({ state: gone, mend: never, now: 1e12 }), "off", "never turned on here: nothing is turned on");
    assert.equal(await p.keepAlertsOn({ state: saved, now: 1e12 + p.HOUR }), "fine");
    assert.equal(await p.keepAlertsOn({ state: never, now: 1e12 + 2 * p.HOUR - 1 }), "fine", "asked once an hour");
    assert.equal(await p.keepAlertsOn({ state: async () => { throw new Error("no signal"); }, mend: never, now: 1e12 + 3 * p.HOUR }), null);
    assert.equal(await p.keepAlertsOn({ state: async () => ({ on: false, saved: false, key: true }), mend: never, now: 1e12 + 3 * p.HOUR }), null, "switched off by Skate Lodge");
    assert.equal(await p.keepAlertsOn({ state: gone, known: async () => false, mend: never, now: 1e12 + 3 * p.HOUR }), "lost", "signed out everywhere, and this device hasn't noticed yet");
    assert.equal(await p.keepAlertsOn({ state: gone, known, mend, now: 1e12 + 3 * p.HOUR }), "mended");
    assert.equal(mended, 1);
    assert.equal(await p.keepAlertsOn({ state: gone, known, mend: async () => ({ ok: false }), now: 1e12 + 5 * p.HOUR }), "lost");
    assert.equal(await p.alertsAsk({ state: gone, now: 1e12 }), "ask");
    assert.equal(await p.alertsAsk({ state: saved, now: 1e12 }), null);
    p.askLater(1e12);
    assert.equal(await p.alertsAsk({ state: gone, now: 1e12 + 71 * p.HOUR }), null, "Not now");
    assert.equal(await p.alertsAsk({ state: gone, now: 1e12 + 72 * p.HOUR }), "ask");
    /* Turned off while a check was on its way: it stays off. */
    const slow = (answer) => async () => (await p.turnOff({ client: async () => null, current: async () => null }), answer);
    let undone = 0;
    const undo = async () => undone++;
    assert.equal(await p.keepAlertsOn({ state: slow({ on: true, saved: true, key: true }), mend: never, now: 1e12 + 200 * p.HOUR }), "off");
    assert.equal(kept.has(p.ALERTS_KEY), false);
    kept.set(p.ALERTS_KEY, JSON.stringify({ user, on: true, at: 0 }));
    assert.equal(await p.keepAlertsOn({ state: gone, known, mend: slow({ ok: true }), undo, now: 1e12 + 200 * p.HOUR }), "off");
    kept.set(p.ALERTS_KEY, JSON.stringify({ user, on: true, at: 0 }));
    assert.equal(await p.keepAlertsOn({ state: gone, known: slow(true), mend: never, now: 1e12 + 200 * p.HOUR }), "off");
    assert.equal(undone, 1, "what the check had just turned on is turned off again");
    kept.set(p.ALERTS_KEY, JSON.stringify({ user, on: true, at: 0 }));
    globalThis.Notification.permission = "denied";
    assert.equal(await p.alertsAsk({ state: gone, now: 2e12 }), "blocked");
    assert.equal(await p.keepAlertsOn({ state: never, now: 2e12 }), "lost");
    globalThis.Notification.permission = "granted";
    await p.turnOff({ client: async () => null, current: async () => null });
    assert.equal(kept.has(p.ALERTS_KEY), false, "turned off: nothing to look after");
    assert.equal(await p.keepAlertsOn({ state: gone, mend: never, now: 3e12 }), "off");
    kept.set(p.ALERTS_KEY, JSON.stringify({ user: "someone-else", on: true, at: 0 }));
    assert.equal(await p.keepAlertsOn({ state: gone, mend: never, now: 4e12 }), "off", "another account's on this phone doesn't count");
  } finally {
    for (const [k, d] of Object.entries(was)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  }
});

test("a chat left open on a computer isn't read by nobody", () => {
  const js = read("public/js/messages.js"), side = read("public/js/messages/thread.js");
  assert.match(js, /if \(!chat \|\| !awake\(\) \|\| last <= read/);
  assert.match(js, /Date\.now\(\) - touched < 120000/);
  /* The page scrolls itself to each new message: that is nobody's hand. */
  const heard = JSON.parse(/for \(const t of (\[[^\]]+\])\) window\.addEventListener\(t, \(\) => \(touched = /.exec(js)[1]);
  assert.deepEqual(heard, ["pointerdown", "keydown", "wheel", "touchmove"]);
  assert.match(side, /!page\.awake\(\) \|\| last <= read/);
  /* And read once somebody is there again, in the thread beside the chat too. */
  assert.match(js, /markRead\(\);\s+side\.seen\(\);\s+here\(\);/);
  assert.match(side, /seen: \(\) => markRead\(\)/);
});
