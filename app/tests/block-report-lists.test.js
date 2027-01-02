/* Block and Report on the club lists that lacked them (the owner, 2027-01-01; SECURITY.md section 1): who's in a channel, who
   asked to join, who came, hours, orders and practice. The real page code on the made-up browser. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { HOOKS, STUBS, PUBLIC, tick, El, makeDocument, makeWindow, buttons, buttonNamed } from "./sweep2-23-harness.mjs";

register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: {
  ...STUBS, auto: STUBS.auto.replace("async () => ({ ok: true })", "async (what, args) => (globalThis.__called.push([what, args]), globalThis.__answers[what]?.(args) ?? null)"),
} });
El.prototype.querySelectorAll ||= () => [];
Object.defineProperty(El.prototype, "childNodes", { configurable: true, get() { return this.children; } });
const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), "utf8");
const load = (path) => import(new URL(path, PUBLIC).href);

function club(answers, at = {}) {
  makeWindow({ pathname: "/team" });
  const doc = makeDocument();
  globalThis.__called = [];
  globalThis.__answers = { block_user: () => ({ ok: true }), ...answers };
  const t = {
    at: { club: 1, view: "x", id: 7, month: null, who: null, ...at }, club: 1, held: { mine: null, names: new Map(), asks: new Map(), photos: null }, drawn: null, went: null, again: 0, doc,
    who: (u) => u, full: (u) => u, first: (u) => u, small: (u, ...more) => more.filter(Boolean).join(" · "), head: () => new El("span"), today: () => "2027-01-01", href: () => "#", link: () => new El("a"),
    call: async (what, args) => answers[what]?.(args) ?? null, save: async (from, msg, what, args) => (globalThis.__called.push([what, args]), { ok: true, n: 1 }),
    go: (...a) => (t.went = a), leave: (h) => (t.went = [h]), away: () => (t.went = ["away"]), redraw: async () => void t.again++, draw: (o) => (t.drawn = o),
  };
  return t;
}
const page = (t) => { const d = new El("div"); d.append(...[t.drawn.left, t.drawn.right].flat().filter(Boolean)); return d; };
const named = (x) => x.getAttribute("aria-label") || "";
const dots = (t) => buttons(page(t)).filter((b) => /: block or report$/.test(named(b))).map((b) => named(b).replace(/^More for |: block or report$/g, ""));
const sheet = () => globalThis.document.body.children.at(-1);
/* Opens someone's menu, taps Block and closes it. */
async function block(t, who) {
  buttons(page(t)).find((b) => named(b) === `More for ${who}: block or report`).click();
  const d = sheet();
  assert.ok(buttonNamed(d, /^Report/), "Report is there too");
  buttonNamed(d, /^Block/).click();
  await tick(20);
  d.close();
  await tick(5);
  assert.deepEqual(globalThis.__called.find(([w]) => w === "block_user"), ["block_user", { p_username: who }]);
}

test("who came: everyone but you has the menu, and a block keeps what's ticked and not saved", async () => {
  const { attended } = await load("js/team/came.js"), P = (username, more) => ({ username, came: false, ...more });
  const t = club({ club_date: () => ({ ok: true, id: 7, title: "Skate", day: "2026-12-30" }), event_came: () => ({ ok: true, can_tick: true, until: "2027-01-13", people: [P("me_ex", { me: true }), P("al_ex"), P("bo_ex")] }) });
  await attended(t);
  assert.deepEqual(dots(t), ["al_ex", "bo_ex"]);
  const boxes = [], walk = (n) => (n.children || []).forEach((c) => (c.type === "checkbox" && boxes.push(c), walk(c)));
  walk(page(t));
  for (const b of boxes) (b.checked = true), b.dispatch("change");
  await block(t, "bo_ex");
  assert.equal(t.again, 0, "the page isn't read again, which would lose the ticks");
  buttonNamed(page(t), /^Save · 1 came/).click();
  await tick(5);
  assert.deepEqual(globalThis.__called.find(([w]) => w === "save_came")[1].p_changes, { al_ex: true }, "nothing is sent for someone blocked");
});

test("orders and team hours: everyone but you has the menu, also where the list doesn't say which is you", async () => {
  const { bought } = await load("js/team/orders.js"), { quarters } = await load("js/team/quarters.js");
  const who = (username) => ({ username, total: 4000, paid: null });
  const o = club({ club_order: () => ({ ok: true, id: 7, name: "Jackets", can_run: true, people: 2, members: 4, counts: {}, items: [{ id: 1, name: "Jacket", side: "women", sizes: ["S"], cents: 4000 }] }),
    order_list: () => ({ ok: true, people: [who("al_ex"), who("me_ex")], list: [{ item: 1, username: "al_ex", size: "S", side: "women", cents: 4000 }] }) });
  await bought(o);
  assert.deepEqual(dots(o), ["al_ex"]);
  await block(o, "al_ex");
  assert.equal(o.again, 1);
  const h = club({ team_hours: () => ({ ok: true, term: "winter", year: 2026, quarter: { starts: "2026-12-07", ends: "2027-02-26", needed: 0 }, team: [{ username: "me_ex", served: 0 }, { username: "al_ex", served: 60 }] }) });
  await quarters(h);
  assert.deepEqual(dots(h), ["al_ex"]);
});

test("hours to approve: the menu is beside anyone else's time, and what was corrected stays", async () => {
  const { approveList } = await load("js/team/approve.js");
  const t = club({}), x = (username, me = false) => ({ id: 1, username, me, title: "Bake sale", sub: username, asked: 60, state: "waiting", key: { id: 1 } });
  t.drawn = { left: approveList(t, [x("al_ex"), x("me_ex", true)], "No") };
  assert.deepEqual(dots(t), ["al_ex"]);
  await block(t, "al_ex");
  assert.equal(t.again, 0);
});

test("letting someone in: Report or block is on the screen, and after a block it goes back to the list", async () => {
  const { letIn } = await load("js/team/member.js");
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  const t = club({ club_roster: () => ({ ok: true, role: "admin", members: [], asks: [{ username: "al_ex", at: "2026-12-30T10:00:00Z" }] }) }, { view: "letin", who: "al_ex" });
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  await letIn(t);
  buttonNamed(page(t), /^Report or block$/).click();
  const d = sheet();
  buttonNamed(d, /^Block/).click();
  await tick(20);
  d.close();
  await tick(5);
  assert.deepEqual(t.went, ["waiting"]);
});

test("the channel's sheet, Asked to join, and practice have it too, never for yourself", () => {
  assert.match(read("messages/channel.js"), /if \(!p\.me\) l\.append\(personDots\(p\.username, /);
  assert.match(read("messages/channel.js"), /r\.runs && p\.role !== "admin" \? "[^"]*Blocking also takes them out of the invite only channels you look after\." : null/, "said only where it happens (0106)");
  assert.match(read("club.js"), /return withDots\(a, personDots\(p\.username, name \|\| p\.username, \(\) => \[\[\], \{ onDone: \(\) => open\(current\) \}\]\)\);/);
  const js = read("team/practice/board.js");
  assert.equal([...js.matchAll(/moreFor\(t, |reportOrBlock\(t, /g)].length, 3, "a skater, a closer look, and time off");
  assert.match(read("team/more.js"), /p\.me \? null : personDots/);
  assert.match(read("team/more.js"), /if \(p\.me\) return null;/);
  assert.match(read("team/waiting.js"), /p\.me \? el\("span", "rc-who"\) : button\(null, "rc-who", \(\) => openMore\(t, p, who, /);
});
