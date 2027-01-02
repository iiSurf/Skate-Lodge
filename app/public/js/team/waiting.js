/* "Run the club" (design/run-the-club.jpg, the owner's yes 2026-12-30): what waits for an answer, everyone's switches, and the
   goals. Three parts on a phone, side by side on a computer. Anyone else on the board sees what their job allows, and nobody
   answers their own: the database checks all of it, each time. */
import { gameCall } from "../account/auto.js";
import { icon } from "../frame/icons.js";
import { isWide } from "../frame/side.js";
import { clubNames } from "../club/names.js";
import { onlyFor } from "../friends/same.js";
import { el, button, sheetOf, titleFirst } from "../messages/el.js";
import { beams } from "./board.js";
import { dayBrief, dayShort, hoursShort, many, no } from "./model.js";
import { note, part, list, row, words, solid, jelly } from "./parts.js";
import { asked } from "./asked.js";
import { hold, tell, forget } from "./bar.js";
import { checks, toAnswer, without } from "./holding.js";
import { openIn } from "./insheet.js";
import { letIn } from "./member.js";
import { peoplePart, forgetPeople } from "./people.js";
import { openMore } from "./more.js";
import { winterPart, paceOf } from "./winter.js";
import { OFF, WHY, spanOfDays, hAndM, isOver, paceWords, seeTerm } from "./practice/words.js";
import { look } from "./practice/board.js";

const $ = (id) => document.getElementById(id);
const PARTS = [["waiting", "Waiting"], ["people", "People"], ["club", "Club"]];
const gone = new Set(); // answered here, and not on the list any more: "time:12", "ask:mossy_axel"
let kept = null; // { t, d, at }: what the page on the screen was drawn from
onlyFor("Club", () => {
  forget();
  forgetPeople();
  gone.clear();
  kept = null;
});

/* Another part of the same page is drawn at once from what this one was told a moment ago. */
const showing = () => Boolean($("view").querySelector("[data-run]"));
const FRESH = 60000;
export async function runTheClub(t) {
  seeTerm(t.club, null); // "This winter" and its links are about the quarter now
  let d = !t.same && kept?.t.club === t.club && showing() && Date.now() - kept.at < FRESH ? kept.d : null;
  const at = d ? kept.at : Date.now();
  if (d) t.held = kept.t.held;
  else {
    const ask = (what, more = {}) => gameCall(what, { p_club: t.club, ...more }).then((r) => (r?.ok ? r : null), () => null);
    const old = t.same && kept?.t.club === t.club && showing() ? kept.d : null;
    const [w, roster, practice, hours, life] = await Promise.all([old ? softly(t) : t.call("club_waiting"), ask("club_roster"), ask("practice_board"), ask("team_hours", { p_term: null }), ask("club_life")]);
    if (!t.here()) return;
    if (!w && !old) return;
    d = { w: w || old.w, roster: roster || old?.roster || null, practice: practice || old?.practice || null, hours: hours || old?.hours || null, life: life || old?.life || null };
  }
  kept = { t, d, at };
  draw();
}
/* Asked again while the page is in use: with no signal it stays as it is. A plain no (off the board now) takes it away. */
async function softly(t) {
  const [r, held] = await Promise.all([gameCall("club_waiting", { p_club: t.club }).catch(() => null), clubNames(t.club)]);
  t.held = held;
  return !r || r.error ? null : r.ok ? r : t.call("club_waiting");
}
/* Drawn again from the account, wherever on this page they are by now. */
const again = () => kept?.t.redraw();
const after = (words) => (tell(words), again());

function draw() {
  const { t, d } = kept, wide = isWide(), view = t.at.view, left = without(d.w, gone), n = toAnswer(left), clear = !wide && view === "waiting" && !any(left);
  const box = (name, ...kids) => {
    const s = el("section", "rc-part");
    s.dataset.run = name;
    s.append(...kids.filter(Boolean));
    return s;
  };
  const make = { waiting: () => box("waiting", ...waits(t, left)), people: () => box("people", ...peoplePart(t, d, { again, after, wide })), club: () => box("club", ...winterPart(t, d, { wide })) };
  const over = isOver(d.practice?.quarter, t.today()), pace = paceOf(d.practice, over), hero = [beams()], say = paceWords(over);
  if (wide) {
    const p = el("p", "rc-counts"), count = (n, text, s) => {
      const c = el("span", null);
      c.dataset.s = s;
      c.append(el("b", null, String(n)), ` ${text}`);
      return c;
    };
    p.append(count(n, "waiting for you", "wait"), ...(pace ? [count(pace.on, say.on, "good"), count(pace.behind.length, say.behind, "bad")] : []));
    hero.push(p, skater("night-stand"));
  } else if (clear) {
    const h = el("div", "rc-clear"), big = el("p", "rc-clear-h");
    big.append("All ", el("br"), "caught up");
    h.append(big, el("p", null, "Nothing is waiting for you"));
    hero.push(tabs(t, 0), h, skater("night-cheer"));
  }
  const three = el("div", "rc-three");
  if (wide) three.append(...PARTS.map(([v]) => make[v]()));
  t.draw({ title: "Run the club", scene: wide ? "run" : clear ? "clear" : "", hero: wide || clear ? hero : [], left: wide ? [three] : clear ? [box("waiting", own(left))] : [tabs(t, n), make[view]()] });
}
/* Your own skater, on the night rink. */
function skater(id) {
  const s = el("span", "rc-you"), img = el("img");
  s.setAttribute("aria-hidden", "true");
  img.alt = "";
  img.decoding = "async";
  s.append(img);
  import("../skill/pictures.js").then((m) => m.yourPictures([{ img, id }])).catch(() => {});
  return s;
}
function tabs(t, n) {
  const nav = el("nav", "seg rc-tabs");
  nav.setAttribute("aria-label", "Run the club");
  nav.dataset.stay = ""; // an answer that waits to be sent stays through these
  nav.append(...PARTS.map(([v, text]) => {
    const a = el("a", "seg-a", text);
    a.href = t.href(v);
    if (v === t.at.view) a.setAttribute("aria-current", "page");
    if (v === "waiting" && n) {
      const c = el("span", "rc-n", String(n));
      a.append(" ", c);
    }
    return a;
  }));
  return nav;
}

/* ---------- what waits ---------- */

const any = (w) => Boolean(w.asks?.length || w.times.length || w.off.length || w.hours.sent.length || w.hours.fundraisers?.length);
const own = (w) => [...w.times, ...w.off, ...w.hours.sent].some((x) => x.me) && note("Someone else on the board, or the president, answers your own.");
const yours = () => el("span", "tm-pill", "Yours");

/* An answer: off the list now, and sent in a moment unless it's taken back. send() gives null, or why it didn't go through. */
function answer(from, keys, words, send) {
  const at = from.closest(".rc-row") ? rows().indexOf(from.closest(".rc-row")) : 0;
  for (const k of keys) gone.add(k);
  hold({
    words,
    async send() {
      const wrong = await send().catch(() => no());
      for (const k of keys) gone.delete(k);
      if (wrong) tell(`Not done: ${words}. ${wrong}`);
      await again();
    },
    back() {
      for (const k of keys) gone.delete(k);
      if (!showing()) return;
      draw();
      focusRow(at);
    },
  });
  draw();
  focusRow(at);
}
const rows = () => [...$("view").querySelectorAll("[data-run=waiting] .rc-row")];
/* The keyboard goes on to the next one, or to the title when that was the last. */
const focusRow = (i) => (rows()[Math.min(i, rows().length - 1)]?.querySelector(".rc-yes, .rc-look, a") || $("team-h")).focus({ preventScroll: true });

const why = (r, who) => (r?.ok ? null : r?.why === "twice" ? `${who} already has practice counted for part of that time.` : no(r?.why));
const send = (t, what, args) => gameCall(what, { p_club: t.club, ...args }).catch(() => null);

/* One line with its two buttons, or whatever stands in their place. Tapping who it's from opens a closer look, which has Block
   and Report in it; where a line has none, it opens those two. */
function line(t, p, { name, sub, check = null, open = null, end = [] }) {
  const r = el("div", "lk-ln rc-row"), who = open ? button(null, "rc-who", () => open(who), `${name}. ${sub}. Look`) : p.me ? el("span", "rc-who") : button(null, "rc-who", () => openMore(t, p, who, { done: () => after(null) }), `${name}. ${sub}. Block or report`), w = words(name, sub);
  if (check) {
    const c = el("small", "rc-check", check[1]);
    c.dataset.s = check[0];
    if (check[0] !== "goal") c.prepend(icon({ good: "check", look: "find", bad: "close" }[check[0]]));
    w.append(c);
  }
  who.append(t.head(p), w);
  r.append(who, ...end.filter(Boolean));
  return r;
}
const yesNo = (sayNo, onNo, sayYes, onYes) => {
  const a = button(null, "rc-no", () => onNo(a), sayNo), b = button(null, "rc-yes", () => onYes(b), sayYes);
  a.append(icon("close"));
  b.append(icon("check"));
  return [a, b];
};

function waits(t, w) {
  const out = [], asks = w.asks || [], good = w.times.filter((x) => x.adds && !x.me), sales = w.hours.fundraisers || [];
  if (asks.length) {
    const name = (p) => t.who(p.username, p.name || t.held.asks?.get(p.username) || p.username), key = (p) => `ask:${p.username}`;
    const decide = (yes, no) => async () => {
      const r = await send(t, "decide_asks", { p_yes: yes, p_no: no });
      if (yes.length && r?.ok) await t.fresh();
      return why(r);
    };
    const all = asks.length > 1 && button(`Let all ${asks.length} in`, null, () => answer(all, asks.map(key), `${asks.length} people are in`, decide(asks.map((p) => p.username), [])));
    out.push(part("Asked to join", all, list(...asks.map((p) => line(t, p, { name: name(p), sub: asked(p.at, t.today()), open: (from) => openIn(t, from, "Let in", { view: "letin", who: p.username }, letIn, after),
      end: yesNo(`Say no to ${name(p)}`, (b) => answer(b, [key(p)], `${name(p)} isn't let in`, decide([], [p.username])), `Let ${name(p)} in`, (b) => answer(b, [key(p)], `${name(p)} is in`, decide([p.username], []))) }))),
    note("Only let in people you know. They aren't told if you say no.")));
  }
  if (w.times.length) {
    const count = (x) => send(t, "decide_practice", { p_id: x.id, p_minutes: x.asked, p_why: null, p_was: null }), key = (x) => `time:${x.id}`;
    const all = good.length > 1 && button(`Approve ${good.length} that add up`, null, () => answer(all, good.map(key), `${good.length} practices count`, async () => {
      const bad = [];
      for (const x of good) if (!(await count(x))?.ok) bad.push(x);
      return bad.length ? `${bad.length} of ${good.length} didn't go through, and ${bad.length === 1 ? "is" : "are"} back on the list.` : null;
    }));
    out.push(part("Practice", all, list(...w.times.map((x) => {
      const name = t.who(x.username), open = (from) => openIn(t, from, name, { view: "look", id: x.id, who: x.username }, look, after);
      let end;
      if (x.me) end = [yours()];
      else if (x.adds) end = yesNo(`Say no to ${name}'s ${hAndM(x.minutes)}`, (b) => whyNot(t, b, x, name), `Count ${name}'s ${hAndM(x.minutes)}`, (b) => answer(b, [key(x)], `${name}'s ${hAndM(x.minutes)} counts`, async () => why(await count(x), name)));
      else {
        const b = button("Look", "lk-pill lk-pill--soft rc-look", () => open(b), `Look at ${name}'s ${hAndM(x.minutes)}`);
        end = [b];
      }
      return line(t, x, { name, sub: `${dayBrief(x.day)}, ${hAndM(x.minutes)}`, check: checks(x), open: x.adds && !x.me ? open : null, end });
    }))));
  }
  if (w.off.length) out.push(part("Time off", null, list(...w.off.map((x) => {
    const name = t.who(x.username), days = x.from === x.to ? dayShort(x.from) : spanOfDays(x.from, x.to), say = (yes, text) => (b) => answer(b, [`off:${x.id}`], text, async () => why(await send(t, "decide_time_off", { p_id: x.id, p_yes: yes })));
    return line(t, x, { name, sub: `${OFF[x.kind] || "Time off"}, ${days}`, check: x.then != null && ["goal", `Goal becomes ${hAndM(x.then)}`], end: x.me ? [yours()] : yesNo(`Say no to ${name}'s time off`, say(false, `${name}'s time off is a no`), `Approve ${name}'s time off`, say(true, `${name} has ${days} off`)) });
  }))));
  if (w.hours.sent.length || sales.length) out.push(part("Volunteer hours", null, list(...w.hours.sent.map((x) => {
    const name = t.who(x.username), say = (min, text) => (b) => answer(b, [`hour:${x.id}`], text, async () => why(await send(t, "decide_hours", { p_items: [{ id: x.id, minutes: min, was: null }] })));
    return line(t, x, { name, sub: `${x.what}, ${hoursShort(x.asked)}`, end: x.me ? [yours()] : yesNo(`Say no to ${name}'s ${hoursShort(x.asked)}`, say(0, `${name}'s ${hoursShort(x.asked)} won't count`), `Approve ${name}'s ${hoursShort(x.asked)}`, say(x.asked, `${name}'s ${hoursShort(x.asked)} counts`)) });
  }), ...sales.map((f) => row(jelly("heart", "jumplab"), words(f.name, many(f.n, "to look at", "to look at")), solid("Look"), { href: t.href("came", f.id) })))));
  if (!any(w)) out.push(part("Waiting", null, el("p", "card", "All caught up. Nothing is waiting for you.")));
  out.push(own(w));
  return out;
}
/* A no to a practice always says why: they're shown it. */
function whyNot(t, from, x, name) {
  const s = sheetOf(from, "Why not?"), box = el("div", "stack");
  box.append(...["away", "noice", "mistake"].map((k) => button(WHY[k][0], "btn btn--plain sf-wide", () => {
    s.close();
    setTimeout(() => answer(from, [`time:${x.id}`], `${name}'s ${hAndM(x.asked)} won't count`, async () => why(await send(t, "decide_practice", { p_id: x.id, p_minutes: 0, p_why: k, p_was: null }), name)), 0); // once the sheet has given the focus back
  })));
  s.fill(titleFirst("Why not?"), note(`${name} sees this.`), box);
}
