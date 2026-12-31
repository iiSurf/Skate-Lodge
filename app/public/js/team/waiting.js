/* Everything that waits for an answer, on one list for the board (the owner's yes 2026-12-30): time off, practice to look at,
   volunteer hours, and for the president, who asked to join. Nobody answers their own: it says so. The database checks it too. */
import { el, button } from "../messages/el.js";
import { dayBrief, dayShort, hoursShort, many } from "./model.js";
import { note, said, part, list, row, words, solid, soft, jelly, go } from "./parts.js";
import { asked } from "./asked.js";
import { OFF, spanOfDays, hAndM } from "./practice/words.js";

const yours = () => el("span", "tm-pill", "Yours");
export async function waiting(t) {
  const r = await t.call("club_waiting");
  if (!r) return;
  const msg = said(), left = [], right = [], asks = r.asks || [];
  if (asks.length) left.push(askedToJoin(t, asks, msg));
  if (r.times.length) left.push(part("Practice to look at", null, list(...r.times.map((x) => row(t.head(x), words(t.who(x.username), `${dayBrief(x.day)}, ${hAndM(x.minutes)}${x.how === "asked" ? ", asked to add it" : x.ice === "none" ? ", no ice then" : ""}`),
    x.me ? yours() : solid("Look"), x.me ? {} : { href: t.href("look", x.id, null, x.username) })))));
  if (r.off.length) right.push(part("Time off", null, ...r.off.map((x) => timeOff(t, x, msg))));
  const sent = r.hours.sent || [], sales = r.hours.fundraisers || [];
  if (sent.length || sales.length) right.push(part("Volunteer hours", null, list(...sent.map((x) => row(t.head(x), words(t.who(x.username), `${x.what}, ${hoursShort(x.asked)}`), x.me ? yours() : solid("Look"), x.me ? {} : { href: t.href("approve") })),
    ...sales.map((f) => row(jelly("heart", "jumplab"), words(f.name, many(f.n, "to look at", "to look at")), solid("Look"), { href: t.href("came", f.id) })))));
  const own = [...r.times, ...r.off, ...sent].some((x) => x.me);
  const none = !left.length && !right.length;
  t.draw({ title: "Waiting for you", left: none ? [el("p", "card", "Nothing is waiting. You're all caught up."), msg, t.link("Practice leaderboard", "leaders", null, "btn btn--plain sf-wide")] : [...left, msg],
    right: [...right, own && note("Someone else on the board, or the president, answers your own.")] });
}
/* Who asked to join: tap a name to set them up, or let everyone in as they are. */
export function askedToJoin(t, asks, msg) {
  const rows = asks.map((p) => {
    const name = t.who(p.username, p.name || t.held.asks?.get(p.username) || p.username);
    return row(t.head(p), words(name, asked(p.at, t.today())), [soft("Look"), go()], { href: t.href("letin", null, null, p.username) });
  });
  const all = button(asks.length > 1 ? `Let all ${asks.length} in` : "Let them in", null, async () => {
    if (await t.save(all, msg, "decide_asks", { p_club: t.club, p_yes: asks.map((p) => p.username), p_no: [] })) {
      await t.fresh();
      t.redraw(asks.length > 1 ? `${asks.length} people are in the club now.` : "They're in the club now.");
    }
  });
  return part("Asked to join", asks.length > 1 ? all : null, list(...rows), note(asks.length > 1 ? "Letting everyone in makes them members, with nothing switched on. You can change anyone later." : "Only let in people you know. They aren't told if you say no."));
}
/* One person's days off, with what a yes does to their goal. */
export function timeOff(t, x, msg) {
  const c = el("section", "lk-card pr-off"), acts = el("div", "mb-sure");
  c.append(row(t.head(x), words(t.who(x.username), `${OFF[x.kind] || "Time off"}, ${spanOfDays(x.from, x.to)}`), x.me ? yours() : null));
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
