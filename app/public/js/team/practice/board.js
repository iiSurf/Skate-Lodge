/* Practice hours, for the executive board: who is keeping up, one skater's skates, a closer look at one, and those times beside
   the rink's ice (0102; design/practice-leaderboard.jpg, the owner's yes 2026-12-30). Only the board is ever sent any of this,
   nobody decides their own, and for a skater under 18 there is never a rink or a time of day. The database checks it all. */
import { gameCall } from "../../account/auto.js";
import { icon } from "../../frame/icons.js";
import { meter } from "../../frame/meter.js";
import { el, button, hidden, sheetOf } from "../../messages/el.js";
import { beams } from "../board.js";
import { TERMS, termWord, dayShort, dayBrief, many, minutesIn, placeInTime, csvOf } from "../model.js";
import { note, said, part, list, row, words, ends, dayRow, seg, select, field, jelly, go, solid } from "../parts.js";
import { isOver, lateBy, paceWords, seenTerm, seeTerm, WHY, OFF, MEDALS, markOf, hAndM, between, spanOfDays, timeOf, iceWords, joined, weeksOf } from "./words.js";
import { moreFor, reportOrBlock } from "../more.js";
import { bigTime, fact, facts, nth, stepper, medalLine } from "./pieces.js";

let order = "done";
const leftOf = (s) => (s ? Math.max(0, s.goal - s.done) : 0);
const ORDERS = [["done", "Most practiced"], ["left", "Most to go"], ["name", "Name"]];
/* The order of the leaderboard. Skaters who haven't started come last, whichever it is. */
export function ranked(team, by, name = (u) => u) {
  const abc = (a, b) => name(a.username).localeCompare(name(b.username), undefined, { sensitivity: "base" }), of = (p) => (p.state ? { done: -p.state.done, left: -leftOf(p.state), name: 0 }[by] : 0);
  return [...team].sort((a, b) => Number(b.started) - Number(a.started) || of(a) - of(b) || abc(a, b));
}
export async function leaders(t) {
  const r = await t.call("practice_board", { p_term: seenTerm(t.club) });
  if (!r) return;
  const q = r.quarter, goal = q?.practice, seen = seg(TERMS, r.term, (v) => (seeTerm(t.club, v), t.redraw()), "Quarter"), box = el("div", "lk-card pr-board"), behind = r.team.filter((p) => p.started && lateBy(p.state, isOver(q, t.today()))).length, start = r.team.filter((p) => !p.started).length, on = r.team.length - behind - start, say = paceWords(isOver(q, t.today()));
  const draw = () => box.replaceChildren(...ranked(r.team, order, t.who).map((p, i) => lead(t, p, i + 1, goal, isOver(q, t.today()))));
  draw();
  const by = select(ORDERS, order), counts = el("div", "pr-counts"), count = (n, text, s) => {
    const c = el("p", "pr-count");
    c.dataset.s = s;
    c.append(el("b", null, String(n)), el("span", null, text));
    return c;
  };
  by.className = "pr-sort";
  by.setAttribute("aria-label", "Order");
  by.addEventListener("change", () => ((order = by.value), draw()));
  if (goal) counts.append(count(on, say.on, "good"), count(behind, say.behind, "bad"), ...(start ? [count(start, "not started", "wait")] : []));
  const none = !goal && el("section", "card stack"), waits = r.waiting > 0 && row(jelly("clock", "ice"), words("Run the club", many(r.waiting, "thing to look at", "things to look at")), solid("Look"), { href: t.href("waiting") });
  if (none) none.append(el("h2", null, `No ${termWord(r.term).toLowerCase()} goal yet`), note("Set how much everyone should practice, and who it's for."), t.link("Set a goal", "practice-goal"));
  t.draw({ title: "Practice leaderboard", scene: "show", hero: [beams(), goal ? counts : null], left: [seen, none, goal && !r.team.length && el("p", "card", "Nobody has practice hours yet. Choose who needs them in Goal and skaters."), goal && r.team.length > 0 && part(termWord(r.term), by, box)],
    right: [list(waits, goal && row(jelly("flag", "practice"), words("The goal", `${dayShort(q.starts)} to ${dayShort(q.ends)}`), ends(`${hAndM(goal)} each`)), row(jelly("people", "coach"), words("Goal and skaters", "Change it any time"), go(), { href: t.href("practice-goal") }),
      row(jelly("trophy", "skill"), words("Competition ready", "What the whole club sees"), go(), { href: t.href("ready") }), row(jelly("down", "journal"), words("Quarter summary", "A spreadsheet to keep"), go(), { run: (e) => summary(t, e.currentTarget) })), note("Only the board sees this page.")] });
}
/* Their place, last skate, how far along with where an even pace would be, and what's left. */
function lead(t, p, n, goal, over) {
  const s = p.state, left = leftOf(s), late = p.started && lateBy(s, over) > 0, who = t.who(p.username), last = !p.started ? "Hasn't started sharing yet" : p.last ? [dayBrief(p.last.day), p.last.rink].filter(Boolean).join(", ") : "No skates yet", w = el("span", "lk-words pr-lead-in"), r = row([hidden(p.started ? String(n) : "", "pr-rank"), t.head(p)], w, null, { href: t.href("skater", null, null, p.username) });
  r.classList.add("pr-lead");
  if (late) r.classList.add("is-behind");
  const top = el("span", "pr-lead-top");
  top.append(el("b", null, who));
  w.append(top, el("small", null, last));
  if (!goal || !s || !p.started) return r;
  const m = meter(s.goal ? (s.done / s.goal) * 100 : 100, left ? (late ? "due" : "gold") : "done", `${hAndM(s.done)} of ${hAndM(s.goal)}`);
  if (left && s.goal && s.pace && !over) {
    const at = hidden("", "pr-pace");
    at.style.setProperty("--at", `${Math.min(100, (s.pace / s.goal) * 100)}%`);
    m.append(at);
  }
  top.append(el("b", "pr-end", hAndM(s.done)));
  top.after(m);
  const say = el("small", late ? "pr-late" : "pr-togo", over ? [left ? `${hAndM(left)} short` : "Done"] : [left ? `${hAndM(left)} to go` : "Done", late ? `${hAndM(s.behind)} behind` : s.off_now && "time off right now"].filter(Boolean).join(", "));
  if (late) say.prepend(icon("bell"));
  m.after(say);
  return r;
}

/* ---------- one skater ---------- */

export async function skater(t) {
  const r = await t.call("practice_person", { p_username: t.at.who, p_term: seenTerm(t.club) });
  if (!r) return;
  const q = r.quarter, s = r.state, over = isOver(q, t.today()), who = t.who(r.username), left = leftOf(s), msg = said(), h = el("p", "pr-hero is-mid"), weeks = q ? weeksOf(r.times, q.starts, q.ends) : [], bars = el("section", "lk-card pr-weeks-card"), top = Math.max(60, ...weeks), row1 = el("div", "pr-weeks");
  if (s) h.append(bigTime(over ? s.done : left || s.done), el("span", null, left && !over ? "to go" : "practiced"));
  row1.append(...weeks.map((min) => {
    const i = el("i");
    i.style.setProperty("--h", `${(min / top) * 100}%`);
    if (!min) i.classList.add("is-none");
    return i;
  }));
  row1.setAttribute("role", "img");
  row1.setAttribute("aria-label", `Practice each week: ${weeks.map((m, i) => `week ${i + 1}, ${hAndM(m)}`).join("; ")}`);
  bars.append(el("b", "pr-h", "Week by week"), row1);
  const waits = r.off.filter((x) => x.state === "waiting"), rest = r.off.filter((x) => x.state !== "waiting");
  t.draw({ title: who, back: "leaders", scene: "show", hero: [beams(), s && h], left: [!r.started && el("p", "card", "They haven't tapped Start yet, so nothing is shared with the board."), (over ? left : s?.behind) > 0 && list(row(jelly("bell", "coral"), words(over ? `${hAndM(left)} short of the goal` : `${hAndM(s.behind)} behind an even pace`, `${hAndM(s.done)} of ${hAndM(s.goal)} practiced`))),
    s && medalLine({ term: r.term, goal: s.goal, done: s.done, won: MEDALS.filter((m) => s.goal && s.done >= markOf(s.goal, m)), over }), part("Skates", null, r.times.length ? list(...r.times.map((x) => timeOfTheirs(t, r, x))) : note("Nothing counted this quarter yet."))],
    right: [weeks.length > 0 && bars, msg, ...waits.map((x) => timeOff(t, { ...r, ...x }, msg)), rest.length > 0 && part("Time off", null, list(...rest.map((x) => row(jelly("heart", "jumplab"), words(spanOfDays(x.from, x.to), OFF[x.kind] || "Time off"), ends(x.state === "yes" ? "Yes" : "No"))))),
      r.adult || r.me ? part("More options", null, list(row(jelly("find", "ice"), words("Check against ice times", "Their skates beside the rink's schedule"), go(), { href: t.href("ice-check", null, null, r.username) }))) : note("Under 18, so you see the day and how long. Never the rink or the time of day."),
      reportOrBlock(t, r, { done: (what) => (what === "block" ? t.go("leaders") : null) })] });
}
/* One person's days off, with what a yes does to their goal (Run the club answers it in one tap: ../waiting.js). */
function timeOff(t, x, msg) {
  const c = el("section", "lk-card pr-off"), acts = el("div", "mb-sure");
  c.append(row(t.head(x), words(t.who(x.username), `${OFF[x.kind] || "Time off"}, ${spanOfDays(x.from, x.to)}`), x.me ? el("span", "tm-pill", "Yours") : moreFor(t, x)));
  if (x.goal != null && x.then != null) c.append(el("p", "note", `Saying yes makes the goal ${hAndM(x.then)}, down from ${hAndM(x.goal)}.`));
  if (x.me) return c;
  const say = async (yes, from) => {
    if (await t.save(from, msg, "decide_time_off", { p_club: t.club, p_id: x.id, p_yes: yes })) t.redraw(yes ? `Approved. ${t.who(x.username)} has ${dayShort(x.from)}${x.to === x.from ? "" : ` to ${dayShort(x.to)}`} off.` : "Done. They're told it was a no.");
  };
  const n = button("Say no", "btn btn--plain", () => say(false, n)), y = button("Approve", "btn", () => say(true, y));
  acts.append(n, y);
  c.append(acts);
  return c;
}
const stateWords = (x) => (x.state === "waiting" ? (x.how === "asked" ? "Asked to add it" : "No ice then") : x.state === "no" ? "Not counted" : x.why ? `Changed from ${hAndM(x.asked)}` : x.late ? "Finished later" : x.how === "asked" ? "Added by the board" : x.how === "team" ? "Marked there" : x.ice === "unknown" ? "Ice times not known" : null);
function timeOfTheirs(t, r, x) {
  const open = !x.bare && x.how !== "team" && !r.me;
  const d = dayRow({ day: x.day, by: "month", kind: x.state, title: x.title || x.rink || "Practice", sub: [x.came && x.went ? between(x.came, x.went) : null, stateWords(x)].filter(Boolean).join(" · "), end: [ends(x.state === "no" ? "0 m" : hAndM(x.state === "waiting" ? x.asked : x.minutes), x.state === "waiting" ? "is-wait" : ""), open && go()].filter(Boolean), href: open ? t.href("look", x.id, null, r.username) : null });
  return d;
}

/* ---------- a closer look at one time ---------- */

/* It may be in the quarter before this one: a request can be a week old. */
async function find(t) {
  let r = await t.call("practice_person", { p_username: t.at.who });
  if (!r) return null;
  let x = r.times.find((y) => y.id === t.at.id);
  for (const [k] of TERMS) {
    if (x || k === r.term) continue;
    const o = await gameCall("practice_person", { p_club: t.club, p_username: t.at.who, p_term: k }).catch(() => null);
    if (o?.ok && (x = o.times.find((y) => y.id === t.at.id))) r = o;
  }
  return x ? { r, x } : (t.away(), null);
}
export async function look(t) {
  const got = await find(t);
  if (!got) return;
  const { r, x } = got, who = t.who(r.username), msg = said(), top = el("section", "lk-card pr-look"), known = el("section", "lk-card pr-facts"), names = (l) => l.map((u) => t.who(u)).join(", ");
  /* Under 18 the board isn't told whether two skates overlap, so what else counts that day is shown instead. */
  const also = r.adult ? 0 : r.times.filter((y) => y !== x && y.id !== x.id && y.day === x.day && y.state === "yes").reduce((n, y) => n + y.minutes, 0);
  const now = x.state === "yes" ? x.minutes : x.state === "no" ? 0 : null, minutes = now || x.asked;
  top.append(row(t.head(r), words(who, x.how === "asked" ? "Asked to add this" : "Counted this skate"), moreFor(t, r, { done: (what) => (what !== "block" ? null : t.go(t.sheet ? "waiting" : "leaders")), down: () => top.querySelector(".pd-photo")?.remove() })), bigTime(minutes, "pr-mid"), el("p", "note", [dayBrief(x.day), x.rink, x.came && x.went && between(x.came, x.went)].filter(Boolean).join(" · ")));
  known.append(el("b", "pr-h", "What the app knows"), ...(x.how === "here" ? [fact("good", "Checked in at the rink", x.came ? timeOf(x.came) : "Their phone was at the rink"), x.late ? fact("look", "Finished later", x.filled_at ? `Filled in at ${timeOf(x.filled_at)}` : "They filled in the time they stopped") : fact("good", "Checked out at the rink", x.went ? timeOf(x.went) : null)] : []),
    ...facts(x.how === "here" ? { ice: x.ice, slots: x.slots } : x, { who, rink: x.rink, names, requests: r.requests ? nth(r.requests) : null }).slice(x.how === "here" ? 1 : 0), ...(x.by ? [fact("look", `${t.who(x.by)} decided this`, x.at ? dayBrief(placeInTime(x.at).day) : null)] : []));
  if (also) known.append(fact("look", `${hAndM(also)} already counted that day`, "Make sure this isn't the same skate"));
  const p = { p_club: t.club, p_id: x.id, p_was: now }, why = select([["", "Pick why"], ...Object.entries(WHY).map(([k, [say]]) => [k, say])], x.why || ""), whyLine = field("Why it's changing. They see this.", why);
  why.addEventListener("change", () => (msg.textContent = ""));
  let say = null; // once the buttons are here
  const s = stepper(minutes, { step: 5, min: () => 5, max: () => Math.max(720, x.asked), say: (v) => bigTime(v, "pr-mid"), label: "How long", change: () => say?.() });
  const send = async (from, min) => {
    if (min !== x.asked && !why.value) return void ((whyLine.hidden = false), (msg.textContent = "Pick why first."), why.focus());
    if (await t.save(from, msg, "decide_practice", { ...p, p_minutes: min, p_why: min === x.asked ? null : why.value })) t.go(x.state === "waiting" ? "waiting" : "skater", null, min ? `${hAndM(min)} counted for ${who}.` : `Not counted. ${who} sees why.`, null, x.state === "waiting" ? null : r.username);
    else if (t.why === "twice") msg.textContent = `${who} already has practice counted for part of that time.`;
  };
  const no = button(x.state === "yes" ? "Remove it" : "Say no", "btn btn--plain", () => send(no, 0)), yes = button("", "btn", () => send(yes, s.get())), acts = el("div", "mb-sure");
  say = () => {
    yes.textContent = x.state === "yes" ? "Save" : `Add ${hAndM(s.get())}`;
    yes.disabled = x.state === "yes" && s.get() === x.minutes;
    whyLine.hidden = s.get() === x.asked && !why.value;
  };
  say();
  if (x.state !== "no") acts.append(no);
  acts.append(yes);
  const change = el("section", "lk-card pr-change");
  change.append(el("b", "pr-h", "How long to count"), s.box, whyLine);
  t.draw({ title: x.how === "asked" ? "Asked to add time" : "A closer look", back: x.state === "waiting" ? "waiting" : ["skater", null, null, r.username], left: [top, known], right: r.me ? [note("This one is yours, so someone else on the board, or the president, looks at it.")] : [change, msg, acts, note(r.adult ? "You can change the time before adding it. Check ins are kept for 14 days." : "Under 18, so there's no rink or time of day here. Check ins are kept for 14 days."),
    (r.adult && x.came) && t.link("Check against ice times", "ice-check", null, "btn btn--plain sf-wide")].map((n) => (n?.tagName === "A" ? ((n.href = t.href("ice-check", null, null, r.username)), n) : n)) });
}

/* ---------- their skates beside the rink's ice ---------- */

/* One day's line: where the ice and the skater were, as shares of the hours shown. Past midnight runs on. */
export function laneOf(x) {
  const at = (m) => minutesIn(placeInTime(m).time), a = at(x.came), b = a + (Date.parse(x.went) - Date.parse(x.came)) / 60000;
  return { a, b, slots: joined(x.slots).map((s) => ({ ...s, a: minutesIn(s.from), b: minutesIn(s.to) + (minutesIn(s.to) <= minutesIn(s.from) ? 1440 : 0) })) };
}
export async function iceCheck(t) {
  const r = await t.call("practice_person", { p_username: t.at.who, p_term: seenTerm(t.club) });
  if (!r) return;
  const who = t.who(r.username), days = r.times.filter((x) => x.came && x.went).slice(0, 20).map((x) => ({ x, l: laneOf(x) })), back = ["skater", null, null, r.username];
  if (!days.length) return t.draw({ title: "Ice check", back, left: [el("p", "card", "There are no skates with a rink and a time to check.")] });
  const from = Math.floor(Math.min(...days.map((d) => Math.min(d.l.a, ...d.l.slots.map((s) => s.a)))) / 60) * 60, to = Math.ceil(Math.max(...days.map((d) => Math.max(d.l.b, ...d.l.slots.map((s) => s.b)))) / 60) * 60, of = (m) => `${((m - from) / (to - from)) * 100}%`;
  const c = el("section", "lk-card pr-lanes"), axis = el("div", "pr-lane is-axis"), scale = el("div", "pr-scale"), every = Math.max(60, Math.ceil((to - from) / 240) * 60);
  const place = (n, a, b) => (n.style.setProperty("--a", of(a)), b != null && n.style.setProperty("--w", `${((b - a) / (to - from)) * 100}%`), n);
  for (let m = from; m <= to; m += every) scale.append(place(el("span", null, `${Math.floor(m / 60) % 12 || 12} ${Math.floor(m / 60) % 24 < 12 ? "am" : "pm"}`), m));
  axis.append(el("span"), scale, el("span"));
  axis.setAttribute("aria-hidden", "true");
  c.append(axis, ...days.map(({ x, l }) => {
    const d = el(r.me || x.bare || x.how === "team" ? "div" : "a", "pr-lane"), track = hidden("", "pr-lane-track"), w = words(dayBrief(x.day), x.rink), bad = x.ice === "none";
    if (d.tagName === "A") d.href = t.href("look", x.id, null, r.username);
    if (x.ice === "unknown") track.classList.add("is-unknown");
    track.append(...l.slots.map((s) => place(el("i", "is-ice"), s.a, s.b)), place(el("i", bad ? "is-me is-bad" : "is-me"), l.a, l.b));
    d.append(w, track, fact(bad ? "bad" : x.ice === "yes" && !x.late ? "good" : "look", bad ? "No ice then" : x.ice === "yes" ? (x.late ? "On the ice, finished later" : "On the ice") : "Ice times not known", [between(x.came, x.went), x.ice === "yes" && iceWords(x.slots)].filter(Boolean).join(". ")));
    return d;
  }));
  const key = el("p", "pr-key");
  for (const [k, text] of [["is-ice", "Ice time"], ["is-me", `${t.first(who) || who} at the rink`]]) key.append(el("i", k), el("span", null, text));
  t.draw({ title: "Ice check", over: who, back, left: [key, c, note("Rinks sometimes let skaters on a little early, so 15 minutes either side is fine. Not every rink's past times can be kept, and those say so.")] });
}

/* ---------- the quarter, to keep ---------- */

export const summaryRows = (people, names = new Map()) => {
  const h = (m) => (m == null ? "" : (m / 60).toFixed(2));
  return [["Name", "Skater", "Practice goal (hours)", "Practiced (hours)", "Reached the goal", "Days off", "Volunteer hours", "Volunteer hours needed"],
    ...people.map((p) => [names.get(p.username) || "", p.username, h(p.goal), h(p.practiced), p.goal == null ? "" : p.practiced >= p.goal ? "Yes" : "No", p.days_off ?? "", h(p.volunteer), h(p.needed)])];
};
async function summary(t, opener) {
  opener.disabled = true;
  const r = await gameCall("practice_summary", { p_club: t.club }).catch(() => null);
  opener.disabled = false;
  if (!r?.ok) return t.say("That didn't go through. Try again in a minute.");
  if (!r.quarters.length) return t.say("There's no quarter to sum up yet.");
  const s = sheetOf(opener, "Quarter summary"), key = (q) => `${q.year}-${q.term}`, pick = select(r.quarters.map((q) => [key(q), `${termWord(q.term)} ${q.term === "autumn" ? q.year : q.year + 1}`]), key(r)), msg = said();
  const save = button("Download the spreadsheet", "btn sf-wide", async () => {
    save.disabled = true;
    const q = r.quarters.find((x) => key(x) === pick.value), a = await gameCall("practice_summary", { p_club: t.club, p_year: q.year, p_term: q.term }).catch(() => null);
    save.disabled = false;
    if (!a?.ok || !a.people.length) return void (msg.textContent = a?.ok ? "Nobody has hours in that quarter." : "That didn't go through. Try again in a minute.");
    const l = el("a"), url = URL.createObjectURL(new Blob(["\ufeff", csvOf(summaryRows(a.people, t.held.names))], { type: "text/csv" }));
    l.href = url;
    l.download = `${pick.selectedOptions[0].textContent.toLowerCase().replaceAll(" ", "-")}-summary.csv`;
    l.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    msg.textContent = "Downloaded.";
  });
  s.fill(el("h2", "ms-more", "Quarter summary"), field("Quarter", pick), note("Everyone's practice, days off and volunteer hours. No rinks, times or reasons. It has people's names in it, so share it only with the board."), msg, save);
}
