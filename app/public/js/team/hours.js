/* Volunteer hours: your own on the night rink, the finish line, adding some, and the board's list (design/new-look-mix-hours.jpg,
   the owner's yes 2026-12-23). Who sets them is team/quarters.js. */
import { gameCall } from "../account/auto.js";
import { el, button } from "../messages/el.js";
import { icon, thing } from "../frame/icons.js";
import { goldLine, justYou, rink, finishScene, seenFinish, sawFinish } from "../club/rink.js";
import { termWord, dayShort, dayMonth, clock, span, hm, hoursBig, hoursShort, typedMinutes, firstHoursDay, yearStart, many, no } from "./model.js";
import { card, small, note, pill, line, field, input, seg, said, lengthBoxes, part, list, row, words, dayRow, jelly, ends, soft, solid } from "./parts.js";
import { approveList } from "./approve.js";

/* Three numbers side by side: [number, word, gold]. */
const three = (...items) => {
  const d = el("div", "lk-card lk-nums");
  d.append(...items.filter(Boolean).map(([n, w, gold]) => {
    const x = el("div");
    x.append(el("b", gold ? "is-gold" : null, n), el("small", null, w));
    return x;
  }));
  return d;
};
const big = ([n, w], then) => {
  const p = el("p", "hr-big");
  p.dataset.long = n.length;
  p.append(el("b", null, n), " ", el("span", null, `${w} ${then}`));
  return p;
};
const quarterKey = (t, q) => `${t.club}:${q.term}:${q.starts}`;
/* A fundraiser in the list: your own time, or where it is and how long each time is. */
export function saleRow(t, f, end) {
  const each = f.each ? `, ${hoursShort(f.each)} each` : "";
  return dayRow({ day: f.day, kind: "fundraiser", title: f.name, sub: f.my_from ? `Signed up, ${clock(f.my_from, { full: true })}` : f.mine ? "Signed up" : `${f.place}${each}`, href: t.href("fundraiser", f.id), end: end || (f.open ? (f.mine ? soft : solid)(`${f.open} open`) : ends("Full", "is-mute")) });
}

let term = null;
export async function hours(t) {
  const [r, sales] = await Promise.all([t.call("my_hours"), gameCall("club_fundraisers_list", { p_club: t.club }).catch(() => null)]);
  if (!r) return;
  /* In July and August, what still waits from the spring comes along, in a part of its own (my_hours, 0089). */
  const july = yearStart(t.today()), own = r.list.filter((x) => x.day >= july), before = r.list.filter((x) => x.day < july);
  const q = r.quarters.find((x) => x.term === term) || r.quarters.find((x) => x.term === r.now), within = (x, k) => x.day >= k.starts && x.day <= k.ends, mine = q ? own.filter((x) => within(x, q)) : own, loose = q ? own.filter((x) => !r.quarters.some((k) => within(x, k))) : [];
  /* Just finished: the finish line first, once. */
  if (q?.finish && q.term === r.now && q.served >= q.needed && !seenFinish(quarterKey(t, q))) return t.go("finish");
  const msg = said(), team = r.on_team && q && q.needed > 0, left = team ? Math.max(0, q.needed - q.served) : 0, given = q ? q.served : own.reduce((n, x) => n + x.minutes, 0), waiting = q ? q.waiting : own.reduce((n, x) => n + (x.state === "waiting" ? x.asked : 0), 0);
  const see = team && !left && q.finish && t.link("See the finish line", "finish", null, "hr-pill");
  see && see.prepend(icon("trophy"));
  const hero = [rink(), left ? big(hoursBig(left), "left to volunteer") : team ? big(hoursBig(q.needed), "done") : big(hoursBig(given), q ? `this ${q.term}` : "this year"), see,
    team ? goldLine({ served: q.served, waiting: q.waiting, needed: q.needed, key: quarterKey(t, q), goal: hoursBig(q.needed)[0], say: `${hm(q.served)} approved of ${hm(q.needed)}, ${hm(q.waiting)} waiting` }) : justYou()];
  const entry = (x) => {
    const by = x.state !== "waiting" && x.by ? ` by ${t.who(x.by)}` : "", state = x.state === "waiting" ? "Waiting for approval" : x.state === "yes" ? `Approved${by}` : `${x.own ? "Not approved" : "Didn't come"}${by && `, says ${t.who(x.by)}`}`;
    const d = dayRow({ day: x.day, by: "month", kind: x.state === "yes" ? "yes" : "wait", title: x.what, sub: [x.from ? span(x.from, x.until) : null, state, x.note].filter(Boolean).join(" · "), end: ends(x.state === "waiting" ? hoursShort(x.asked) : hoursShort(x.minutes), x.state === "yes" ? "" : "is-mute") });
    if (x.state === "waiting" && x.own) d.append(button("×", "tm-x", async (e) => {
      if (await t.save(e.currentTarget, msg, "take_back_hours", { p_id: x.id })) t.redraw();
    }, `Take back ${x.what}`));
    return d;
  };
  const coming = (sales?.ok ? sales.list : []).filter((f) => !f.over).slice(0, 3), link = (text, view) => t.link(text, view, null, "");
  const board = r.board && list(row(jelly("people", "music"), words("Team hours", r.to_approve ? many(r.to_approve, "to approve", "to approve") : "Hours each person has left"), r.to_approve ? solid("Look") : soft("Open"), { href: t.href("quarters") }));
  t.draw({ over: "", scene: "hours", hero, title: q ? `${termWord(q.term)} hours` : "My hours",
    left: [three([hoursShort(given), "approved", true], [hoursShort(waiting), "waiting"], q && [dayShort(q.ends), team ? "due" : "quarter ends"]),
      r.quarters.length > 1 && seg(r.quarters.map((x) => [x.term, termWord(x.term)]), q?.term, (v) => ((term = v), t.redraw()), "Quarter"),
      r.on_team && !q && note("This quarter's hours haven't been set yet. The board or the president sets them."), board,
      part("Earn more", link("Fundraisers", "fundraisers"), coming.length ? list(...coming.map((f) => saleRow(t, f))) : note(sales?.can_run ? "No fundraisers yet. Make the first one." : "No fundraisers coming up."))],
    right: [part("So far", link("Add", "add-hours"), mine.length ? list(...mine.map(entry)) : note("Nothing yet. A time you take at a fundraiser shows here once it's over."), msg),
      loose.length > 0 && part("Not in a quarter", null, list(...loose.map(entry)), note("These days aren't in any quarter, so they don't count toward one yet.")),
      before.length > 0 && part("Last school year", null, list(...before.map(entry)))] });
}

/* The finish line: opened by itself once, the first time your hours page finds the quarter done, and from there whenever you like. */
export async function finish(t) {
  const [r, badges] = await Promise.all([t.call("my_hours"), gameCall("my_badges").catch(() => null)]);
  if (!r) return;
  const all = r.quarters.filter((x) => x.finish), q = all.find((x) => x.term === term) || all.find((x) => x.term === r.now) || all.at(-1);
  if (!q) return t.go("hours");
  sawFinish(quarterKey(t, q));
  const [n, w] = hoursBig(q.finish.needed || q.needed), number = el("p", "hr-big hr-big--mid"), first = Array.isArray(badges) && badges.some((b) => b.id === "finish-1" && b.earned === q.finish.day), xp = el("span", "hr-xp", `+${q.finish.xp}`), won = list(row(thing("trophies", { color: "music", cls: "hr-cup" }), words("You crossed the finish line", first ? "New trophy" : dayMonth(q.finish.day)), xp)), go = el("a", "hr-pill hr-pill--wide", "See my trophies");
  number.append(el("b", null, n), " ", el("span", null, w));
  xp.append(el("small", null, " XP"));
  go.href = "/trophies#room";
  t.draw({ over: "", scene: "finish", title: `${termWord(q.term)} hours`, back: "hours", hero: [rink()], left: [number, finishScene(n), won, go] });
}

export async function addHours(t) {
  const f = el("form", "stack"), what = input("text", "", { max: 60, need: true, place: "Food bank" }), day = input("date", t.today(), { need: true, last: t.today(), min: firstHoursDay(t.today()) }), [boxes, h, m] = lengthBoxes(null), msg = said(), go = el("button", "btn sf-wide", "Send it for approval");
  go.type = "submit";
  f.append(card(field("What you did", what), field("Day", day), boxes), msg, go, note("It counts once the board or the president approves it."));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const min = typedMinutes(h.value, m.value);
    if (!min || min > 1440) return (msg.textContent = no("minutes"));
    if (await t.save(go, msg, "add_hours", { p_club: t.club, p_what: what.value, p_day: day.value, p_minutes: min })) t.go("hours");
  });
  t.draw({ over: "My hours", title: "Other volunteering", back: "hours", left: [f] });
}

export async function approve(t) {
  const r = await t.call("hours_waiting");
  if (!r) return;
  t.draw({ over: "", title: "To approve", back: "quarters",
    left: [card(small("Fundraisers"), ...(r.fundraisers.length ? r.fundraisers.map((f) => line({ kind: "fundraiser", title: f.name, sub: dayMonth(f.day), href: t.href("came", f.id), end: pill(`${f.n} to look at`, "is-warn") })) : [note("Nothing waiting.")]))],
    right: [small("Sent in by skaters"), ...(r.sent.length ? approveList(t, r.sent.map((x) => ({ ...x, title: x.what, sub: [t.who(x.username), t.small(x.username, dayShort(x.day))].join(" · "), state: "waiting", key: { id: x.id } })), "Not approved") : [card(note("Nothing waiting."))])] });
}
