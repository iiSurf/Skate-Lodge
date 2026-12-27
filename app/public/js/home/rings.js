/* Home's three rings (design/new-look-mix-home.jpg, the owner's yes 2026-12-23): sessions this week, volunteer hours (or days in
   a row, without a club that asks for hours), and tonight's skills. Each line opens the page behind its number. */

import { rings } from "../frame/ring.js";
import { sessionsThisWeek, streakDays, hoursNice } from "./logic.js";
import { placeOf } from "../team/model.js";
import { weekKey } from "../util.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const $ = (id) => document.getElementById(id);

export const GOAL = 3; // the weekly goal until a skater sets their own (0007_xp.sql uses the same)

/* The account's week is Pacific: early on Monday further east it is still the last one, and isn't this week's (2026-12-26). */
/* The three lines: { n, of, words, href, part }. week: the account's own count of this week, once it's here; hours: the
   club's quarter ({ club, needed, served } in minutes), or null; skills: tonight's (practice/tonight.js). */
export function ringLines({ sessions, today, week: theirs = null, goal = null, hours = null, skills = [] }) {
  const week = theirs?.start === weekKey(today) ? theirs : null;
  const n = Math.max(sessionsThisWeek(sessions, today), week ? (week.sessions || 0) + (week.off_ice || 0) : 0), of = goal || GOAL, run = streakDays(sessions, today), done = skills.filter((x) => x.done).length;
  return [
    { c: "a", n: String(n), of: String(of), words: "Sessions this week", say: `${n} of ${of} sessions this week`, href: "/sessions#week", part: n / of },
    hours && hours.needed > 0
      ? { c: "b", n: hoursNice(hours.served), of: hoursNice(hours.needed), words: "Volunteer hours", say: `${hoursNice(hours.served)} of ${hoursNice(hours.needed)} volunteer hours`, href: `/team${placeOf({ club: hours.club, view: "hours" })}`, part: hours.served / hours.needed }
      : { c: "b", n: String(run), of: null, words: run === 1 ? "Day in a row" : "Days in a row", say: `${run} ${run === 1 ? "day" : "days"} in a row`, href: "/sessions#days", part: run / 7 },
    { c: "c", n: String(done), of: skills.length ? String(skills.length) : null, words: "Tonight's skills", say: skills.length ? `${done} of ${skills.length} of tonight's skills done` : "No skills picked for tonight", href: "/practice", part: skills.length ? done / skills.length : 0 },
  ];
}

let view = null;
export function showRings(facts) {
  const box = $("hm-rings-in"), lines = ringLines(facts);
  if (!view) {
    const g = rings(118, [{ r: 53, w: 12, c: "a" }, { r: 38.5, w: 12, c: "b" }, { r: 24, w: 12, c: "c" }]), list = el("ul", "hm-rl");
    const rows = lines.map((x) => {
      const li = el("li"), a = el("a"), num = el("span", "hm-rn"), words = el("span", "hm-rw");
      num.dataset.c = x.c;
      for (const s of [num, words]) s.setAttribute("aria-hidden", "true");
      a.append(num, words);
      li.append(a);
      list.append(li);
      return { a, num, words };
    });
    view = { g, rows };
    box.replaceChildren(g.svg, list);
  }
  lines.forEach((x, i) => {
    const { a, num, words } = view.rows[i];
    view.g.set(i, x.part);
    a.href = x.href;
    a.setAttribute("aria-label", x.say);
    num.replaceChildren(x.n, ...(x.of ? [el("i", null, `/${x.of}`)] : []));
    words.textContent = x.words;
  });
}
