/* Practice hours, for the skater they're asked of: what the board and the club will see and a tap to start, how much is left, a
   request for time that wasn't tracked, and time off (0102; design/practice-leaderboard.jpg, the owner's yes 2026-12-30). Nothing
   is shared before Start, and after that only what the skater counts, skate by skate (js/home/practice.js). */
import { gameCall } from "../../account/auto.js";
import { keepPractice, wornMedal, wearMedal } from "../../account/practice.js";
import { icon, thing } from "../../frame/icons.js";
import { el, button } from "../../messages/el.js";
import { rink, justYou, finishScene, seenFinish, sawFinish } from "../../club/rink.js";
import { lastPlace } from "../../place.js";
import { beams } from "../board.js";
import { TERMS, termWord, dayShort, dayBrief, plusDays, hoursShort, no, many, minutesIn } from "../model.js";
import { note, said, part, list, row, words, ends, dayRow, seg, input, select, jelly, go, solid, askFirst } from "../parts.js";
import { isOver, OFF, WHY, MEDAL, hAndM, between, spanOfDays, nextMedal } from "./words.js";
import { bigTime, medalLine, medalImg, facts, onIce, mySpot } from "./pieces.js";

let term = null;
/* What still waits for the board, for the pages that don't list everyone's skates: no goal, or sharing stopped. */
export const waitingOf = (r) => ({ times: (r.times || []).filter((x) => x.state === "waiting"), off: (r.off || []).filter((x) => x.state === "waiting") });
function stillWaiting(t, r, msg) {
  const { times, off } = waitingOf(r);
  return times.length + off.length > 0 && part("Waiting for the board", null, list(...times.map((x) => timeRow(t, x, msg)), ...off.map((x) => offRow(t, x, msg))));
}
/* The quarters to pick from: each with a goal, and this one, goal or not. Last quarter's skates and medals went out of reach as soon as a
   quarter without a goal began (the sweep, 2026-12-30). */
export const quartersOf = (r) => TERMS.filter(([k]) => r.terms.includes(k) || k === r.term || k === r.now);
export async function practice(t) {
  const r = await t.call("my_practice", { p_term: term });
  if (!r) return;
  if (!r.on) return r.board ? t.go("leaders") : t.go("ready");
  if (!r.started) return startPage(t, r);
  const q = r.quarter, s = r.state, msg = said();
  const open = quartersOf(r), quarters = open.length > 1 && seg(open, r.term, (v) => ((term = v), t.redraw()), "Quarter");
  if (!q) return t.draw({ over: "", scene: "hours", title: "My practice hours", hero: [rink(), justYou()], left: [quarters, note("The board hasn't set a goal for this quarter yet. It shows here once they do."), ...more(t, r, msg), stillWaiting(t, r, msg), msg] });
  const left = Math.max(0, s.goal - s.done), key = `practice:${t.club}:${r.term}:${q.starts}`, over = isOver(q, t.today());
  if (!left && r.medals.includes("gold") && r.term === r.now && !seenFinish(key)) return sawFinish(key), t.go("medal");
  const n = el("p", "pr-hero"), under = el("span", null, left && !over ? `to go this ${r.term}` : `practiced this ${r.term}`);
  n.append(bigTime(over ? s.done : left || s.done), under);
  const wait = s.waiting ? row(jelly("clock", "ice"), words("Waiting for the board", null), ends(hAndM(s.waiting))) : null;
  const how = over ? row(jelly(left ? "clock" : "check", "ice"), words(left ? "This quarter is over" : "You reached your goal", left ? `${hAndM(left)} short of your goal` : null), ends(`${hAndM(s.done)} done`)) : s.off_now ? row(jelly("heart", "jumplab"), words("Time off right now", "Your goal is smaller for it"), null) : s.behind ? row(jelly("bell", "coral"), words(`${hAndM(s.behind)} behind an even pace`, "Only you and the board see this"), null)
    : row(jelly("check", "ice"), words(left ? "On pace" : "All done", null), ends(`${hAndM(s.done)} done`));
  t.draw({ over: "", scene: "hours", title: `My ${r.term} practice`, hero: [rink(), n, justYou("night-stroke")],
    left: [quarters, medalLine({ term: r.term, goal: s.goal, done: s.done, won: r.medals, over }),
      list(how, wait, row(jelly("cal", "coach"), words(over ? "It ended" : "Finish by"), ends(dayShort(q.ends))), s.goal !== q.practice && row(jelly("heart", "jumplab"), words("Your goal, with time off"), ends(hAndM(s.goal)))), ...more(t, r, msg)],
    right: [part("Your skates", null, r.times.length ? list(...r.times.map((x) => timeRow(t, x, msg, q))) : note("Nothing yet. Check in at the rink when you start a skate, and count it when you finish.")), msg,
      r.off.length > 0 && part("Time off", null, list(...r.off.map((x) => offRow(t, x, msg))))] });
}
function more(t, r, msg) {
  const told = el("label", "lk-ln"), i = el("input", "lk-switch");
  i.type = "checkbox";
  i.setAttribute("role", "switch");
  i.checked = r.told;
  i.addEventListener("change", async () => {
    i.disabled = true;
    const a = await gameCall("set_practice_heads_up", { p_club: t.club, p_on: i.checked }).catch(() => null);
    i.disabled = false;
    if (!a?.ok) i.checked = !i.checked;
    msg.textContent = a?.ok ? (i.checked ? "You'll get a heads up." : "No more heads ups.") : no(a?.why);
  });
  told.append(jelly("bell", "coach"), words("Heads up", "A private note before you fall behind, once a week at most"), i);
  const stop = button("Stop sharing practice", "btn btn--plain sf-wide", async () => {
    if (!(await askFirst(stop, "Stop sharing practice?", "Nothing new goes to your club, and skates you counted before stay counted.", "Stop sharing"))) return;
    if (await t.save(stop, msg, "start_practice", { p_club: t.club, p_on: false })) keepPractice(false, t.club), t.redraw("Stopped. Start again any time.");
  });
  return [list(row(jelly("clock", "ice"), words("Forgot to track a skate?", "Ask the board to add it"), go(), { href: t.href("practice-ask") }), row(jelly("heart", "jumplab"), words("Ask for time off", "Sick, hurt, exams or away"), go(), { href: t.href("time-off") }),
    row(jelly("trophy", "skill"), words("Competition ready", "Who is keeping up"), go(), { href: t.href("ready") }), told), stop];
}
const HOW = { here: "Checked in and out", asked: "You asked to add it", team: "The board marked you there" };
/* q: the quarter shown. One that waits from another day is there too, and says that it isn't for this goal. */
export function timeRow(t, x, msg, q = null) {
  const state = x.state === "waiting" ? "Waiting for the board" : x.state === "no" ? `Not counted. ${WHY[x.why]?.[1] || ""}`.trim() : x.minutes !== x.asked && x.why ? `Changed from ${hAndM(x.asked)}. ${WHY[x.why]?.[1] || ""}`.trim() : x.late ? "Finished later" : x.how === "here" && x.ice === "unknown" ? "Ice times not known" : null;
  const d = dayRow({ day: x.day, by: "month", kind: x.state, title: x.title || x.rink || HOW[x.how], sub: [x.came && x.went ? between(x.came, x.went) : null, x.how !== "here" && (x.title || x.rink) ? HOW[x.how] : null, state, q && (x.day < q.starts || x.day > q.ends) ? "Outside this goal's days" : null].filter(Boolean).join(" · "), end: ends(x.state === "no" ? "0 m" : hAndM(x.state === "waiting" ? x.asked : x.minutes), x.state === "waiting" ? "is-wait" : "") });
  const back = `Take back ${dayBrief(x.day)}, ${hAndM(x.minutes)}`;
  if (x.how !== "team" && x.state !== "no" && !x.bare) d.append(crossed(back, async (e) => {
    const from = e.currentTarget;
    if (!(await askFirst(from, x.state === "waiting" ? "Take this back?" : `Take back ${hAndM(x.minutes)}?`, x.state === "waiting" ? "The board won't see it." : "It stops counting, and a medal it earned goes too.", "Take it back"))) return;
    if (await t.save(from, msg, "take_back_practice", { p_id: x.id })) t.redraw("Taken back.");
  }));
  return d;
}
const crossed = (label, run) => button("×", "tm-x", run, label); // label: its aria-label
function offRow(t, x, msg) {
  const r = row(jelly("heart", "jumplab"), words(spanOfDays(x.from, x.to), OFF[x.kind] || "Time off"), ends(x.state === "waiting" ? "Waiting" : x.state === "yes" ? "Yes" : "Not this time", x.state === "waiting" ? "is-wait" : ""));
  if (x.state === "waiting") r.append(crossed(`Take back time off, ${spanOfDays(x.from, x.to)}`, async (e) => {
    if (await t.save(e.currentTarget, msg, "take_back_time_off", { p_id: x.id })) t.redraw("Taken back.");
  }));
  return r;
}

/* ---------- once, before anything is shared ---------- */

const promise = (pic, title, sub) => {
  const d = el("div", "pr-fact"), w = el("span", "lk-words");
  d.dataset.s = "say";
  w.append(el("b", null, title), el("small", null, sub));
  d.append(icon(pic), w);
  return d;
};
function startPage(t, r) {
  const msg = said(), n = el("p", "pr-hero"), c = el("section", "lk-card pr-facts"), young = !r.adult;
  n.append(...(r.quarter ? [bigTime(r.quarter.practice), el("span", null, `of practice this ${r.term}`)] : [el("b", "pr-big pr-big--words", "Practice hours"), el("span", null, "The goal comes soon")]));
  c.append(promise("check", "You choose what to share", "After each skate, count it or keep it to yourself."),
    promise("people", "Your board sees", young ? "The day and how long you skated. Never the rink or the time, because you're under 18." : "The day, rink and times of what you share."),
    promise("flag", "Your club sees", "Your name in the club, once you're competition ready. Never your hours."),
    promise("pin", "Check ins stay 14 days", "So you can ask for time you forgot to track. Your location never leaves your device, only which rink you're at."),
    promise("clock", "Totals stay 2 years", "Your board keeps each quarter's total. Rinks and times go a month after the quarter ends."));
  const yes = button("Start my practice hours", "btn sf-wide", async () => {
    if (await t.save(yes, msg, "start_practice", { p_club: t.club, p_on: true })) keepPractice(true, t.club), t.redraw("You're set. Check in at the rink when you start a skate.");
  });
  const later = t.link("Not yet", "calendar", null, "btn btn--plain sf-wide");
  later.href = `/club#roster=${t.club}`;
  t.draw({ over: "", scene: "hours", title: `You're in ${t.name}`, hero: [rink(), n, justYou("night-stroke")], left: [c, msg, yes, later, note("You can stop any time."), stillWaiting(t, r, msg)] });
}

/* ---------- time that wasn't tracked ---------- */

export async function practiceAsk(t) {
  const [r, week] = await Promise.all([t.call("my_practice"), import("../../passport/checkin.js").then((m) => m.rinkPlaces()).catch(() => [])]);
  if (!r) return;
  if (!r.on || !r.started) return t.go("practice");
  const today = t.today(), last = lastPlace()?.id, rinks = [...week].sort((a, b) => a.name.localeCompare(b.name));
  const where = select(rinks.map((k) => [k.id, k.name]), rinks.some((k) => k.id === last) ? last : rinks[0]?.id), day = input("date", today, { need: true, min: plusDays(today, -7), last: today }), from = input("time", "18:00", { need: true }), until = input("time", "19:00", { need: true });
  const see = el("section", "lk-card pr-facts"), msg = said(), send = el("button", "btn sf-wide", "Send to the board"), f = el("form", "stack"), form = el("section", "lk-card pr-form");
  const line = (name, text, i) => {
    const l = el("label", "lk-ln pr-line-in");
    l.append(jelly(name, "ice"), words(text), i);
    return l;
  };
  form.append(line("pin", "Rink", where), line("cal", "Day", day), line("clock", "Started", from), line("clock", "Stopped", until));
  let turn = 0, wait;
  const look = async () => {
    const mine = ++turn, long = ((minutesIn(until.value) - minutesIn(from.value)) % 1440 + 1440) % 1440;
    send.textContent = long ? `Send ${hAndM(long)} to the board` : "Send to the board";
    const a = day.value && from.value && until.value && where.value ? await gameCall("see_practice", { p_club: t.club, p_rink: where.value, p_day: day.value, p_from: from.value, p_until: until.value }).catch(() => null) : null;
    if (mine !== turn) return;
    see.replaceChildren(el("b", "pr-h", "Your board will also see"), ...(a?.ok ? facts(a, { you: true, rink: r.adult ? rinks.find((k) => k.id === where.value)?.name : "" }) : [el("p", "note", seeNo({ day: day.value, today, times: from.value && until.value, answered: a && !a.error }))]),
      el("p", "note", r.adult ? "The app fills these in, and they can't be changed. It keeps your check ins for 14 days." : "The app fills these in, and they can't be changed. It keeps your check ins for 14 days. You're under 18, so your board isn't told the rink or the times."));
  };
  for (const i of [where, day, from, until]) i.addEventListener("input", () => (clearTimeout(wait), (wait = setTimeout(look, 250))));
  send.type = "submit";
  f.append(form, see, msg, send);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (await t.save(send, msg, "ask_practice", { p_club: t.club, p_rink: where.value, p_day: day.value, p_from: from.value, p_until: until.value })) return t.go("practice", null, "Sent. The board will look at it.");
    msg.textContent = ASK_NO[t.why] || msg.textContent;
  });
  look();
  t.draw({ title: "Ask to add time", back: "practice", left: [rinks.length ? f : el("p", "card", "The rink list isn't available right now. Try again in a minute.")] });
}
/* Why there's nothing to show under "Your board will also see". With no signal it asked for another day (the sweep, 2026-12-30). */
export const seeNo = ({ day, today, times, answered }) => (!day ? "Pick the day first." : day < plusDays(today, -7) || day > today ? "Pick a day in the last week." : !times ? "Fill in when you started and stopped." : answered ? "Check the times." : "This couldn't load just now. You can still send it.");
const ASK_NO = { week: "You can ask for a skate from the last 7 days.", time: "Check the times. It has to be over, and stop after it started.", short: "A skate counts from 25 minutes.", twice: "You already have time for part of that.", waiting: "You have a few waiting already. Let the board look at those first.", limit: "That's the most for today. Try again tomorrow." };

/* ---------- time off ---------- */

export async function timeOffPage(t) {
  const r = await t.call("my_practice");
  if (!r) return;
  if (!r.on || !r.started) return t.go("practice");
  const today = t.today(), q = r.quarter, s = r.state, [first, last] = offDays(today, q), from = input("date", first, { need: true }), to = input("date", last, { need: true }), msg = said(), chips = el("div", "pr-chips"), then = el("section", "lk-card pr-then"), send = el("button", "btn sf-wide", "Send to the board"), f = el("form", "stack"), dates = el("section", "lk-card pr-form");
  let kind = null;
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Why");
  chips.append(...Object.entries(OFF).map(([k, text]) => {
    const b = button(text, "pr-chip", () => {
      kind = k;
      for (const x of chips.children) x.setAttribute("aria-pressed", String(x === b));
    });
    b.setAttribute("aria-pressed", "false");
    return b;
  }));
  const line = (text, i) => {
    const l = el("label", "lk-ln pr-line-in");
    l.append(jelly("cal", "ice"), words(text), i);
    return l;
  };
  dates.append(line("From", from), line("Until", to));
  /* The same sum the database does (practice_goal): the goal by its share of days, to the nearest 15 minutes. */
  const look = () => {
    then.hidden = !q || !s;
    if (then.hidden) return;
    const a = from.value > q.starts ? from.value : q.starts, b = to.value < q.ends ? to.value : q.ends, days = Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1) || 0, goal = goalAfter(q.practice, s.days_off + days, q.starts, q.ends), sum = el("p", "pr-sum");
    sum.append(el("s", null, hAndM(s.goal)), " ", bigTime(goal, "pr-mid"));
    then.replaceChildren(el("b", "pr-h", "If the board says yes"), sum, el("p", "note", "Your goal gets smaller, so a week in bed doesn't put you behind."));
  };
  for (const i of [from, to]) i.addEventListener("input", look);
  look();
  send.type = "submit";
  f.append(chips, dates, then, msg, send, note("Only the board sees why. Nothing is typed, and the reason goes a month after the quarter ends."));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!kind) return void (msg.textContent = "Pick why first.");
    if (await t.save(send, msg, "ask_time_off", { p_club: t.club, p_kind: kind, p_from: from.value, p_to: to.value })) return t.go("practice", null, "Sent. The board will answer.");
    msg.textContent = t.why === "day" ? offNo(from.value, to.value, today, q) : OFF_NO[t.why] || msg.textContent;
  });
  t.draw({ title: "Ask for time off", back: "practice", left: [f] });
}
/* A week from today, inside the goal's own days when there is one: before a quarter starts, its first week. */
export function offDays(today, q) {
  const a = q && today < q.starts ? q.starts : today, b = plusDays(a, 6);
  return [a, q && a <= q.ends && b > q.ends ? q.ends : b];
}
/* Why those days can't be asked for: the database takes days inside a quarter with a goal, and not over for more than 30 days. */
export function offNo(from, to, today, q) {
  if (to < from) return "Check the days. The last one can't come before the first.";
  if (from < plusDays(today, -30)) return "Those days are too long ago.";
  return q ? `Pick days from ${dayShort(q.starts)} to ${dayShort(q.ends)}, while this goal runs.` : "No practice goal is set for those days yet, so there's no time off to ask for.";
}
const OFF_NO = { offtwice: "You already asked for some of those days.", waiting: "You have a few waiting already. Let the board look at those first.", limit: "That's the most for today. Try again tomorrow." };
export function goalAfter(goal, off, starts, ends) {
  const whole = Math.round((Date.parse(ends) - Date.parse(starts)) / 86400000) + 1;
  return Math.max(0, Math.round((goal * Math.max(0, whole - off)) / whole / 15) * 15);
}

/* ---------- competition ready: what everyone in the club sees ---------- */

export async function ready(t) {
  const r = await t.call("club_ready");
  if (!r) return;
  const acts = [r.mine && t.link("My hours", "practice"), r.board && t.link("Practice leaderboard", "leaders", null, "btn btn--plain sf-wide")].filter(Boolean);
  if (!r.on) return t.draw({ title: "Competition ready", scene: "show", hero: [beams()], left: [el("p", "card", "No practice goal is running right now. Once one starts, everyone keeping up is here."), ...acts] });
  const line = onIce(t, [...r.ready].sort((a, b) => Number(b.me) - Number(a.me)));
  if (r.mine && !r.mine.ready) line.append(mySpot(r.mine.to_go));
  const mine = r.mine && !r.mine.ready && list(row(null, words(r.mine.to_go ? `${hAndM(r.mine.to_go)} to your spot` : "Your spot is waiting", "Only you see this"), solid("My hours"), { href: t.href("practice") }));
  t.draw({ title: "Competition ready", scene: "ready", hero: [beams(), line.childElementCount ? line : el("p", "pr-none", "Nobody yet. The first skate counts.")],
    left: [mine, !mine && r.mine && t.link("My hours", "practice"), r.board && t.link("Practice leaderboard", "leaders", null, "btn btn--plain sf-wide"), note("Everyone keeping up with their practice. No hours are shown, and nobody is shown as behind.")] });
}

/* ---------- a medal ---------- */

export async function medal(t) {
  const [r, badges] = await Promise.all([t.call("my_practice", { p_term: term }), gameCall("my_badges").catch(() => null)]);
  if (!r) return;
  const won = r.medals || [], best = ["gold", "silver", "bronze"].find((m) => won.includes(m));
  if (!best) return t.go("practice");
  const id = `medal-${r.term}-${best}`, times = Array.isArray(badges) ? badges.find((b) => b.id === id)?.times || 1 : 1, scene = finishScene(MEDAL[best]), n = el("p", "pr-hero is-mid"), worn = medalImg(r.term, best);
  worn.classList.add("pr-worn");
  scene.append(worn);
  n.append(bigTime(r.state.done), el("span", null, `${termWord(r.term)} practice`));
  const prize = list(row(medalImg(r.term, best), words(`${termWord(r.term)} ${MEDAL[best].toLowerCase()}`, times > 1 ? `Yours ${times} times now` : "Yours to keep"), best === "gold" ? el("span", "hr-xp", "+150 XP") : null));
  const next = nextMedal(r.state.goal, r.state.done), see = el("a", "hr-pill hr-pill--wide", "See your trophies"), say = () => (wear.textContent = wornMedal()?.term === r.term && wornMedal()?.medal === best ? "Take it off on Home" : "Wear it on Home");
  const wear = button("", "hr-pill hr-pill--wide", () => (wearMedal(wornMedal()?.term === r.term && wornMedal()?.medal === best ? null : { term: r.term, medal: best }), say()));
  say();
  see.href = "/trophies#room";
  t.draw({ over: "", scene: "finish", title: `${termWord(r.term)} practice`, back: "practice", hero: [rink()], left: [n, scene, prize, wear, see, next && el("p", "note pr-white", `${MEDAL[next.medal]} is ${hAndM(next.left)} away.`)] });
}
