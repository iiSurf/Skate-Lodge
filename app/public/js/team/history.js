/* The club's history for its whole board (the owner's yes 2026-12-30): who did what and when, newest first, a page at a time.
   Nobody can change or delete a line. The database leaves out codes for a new password, a coach's notes and deleted messages,
   and lets a line go after 2 years (club_happened, 0102). Lines hold usernames; the names are laid over them here. */
import { el, button } from "../messages/el.js";
import { gameCall } from "../account/auto.js";
import { icon } from "../frame/icons.js";
import { placeInTime, dayLong, dayMonth, clock, daysTo, no } from "./model.js";
import { note, said, jelly, words, row } from "./parts.js";
import { hAndM } from "./practice/words.js";

const ABOUT = [[null, "Everything"], ["people", "People and jobs"], ["practice", "Practice"], ["hours", "Volunteer hours"], ["money", "Money"], ["calendar", "Calendar"], ["other", "The club"]];
const PIC = { people: ["people", "music"], practice: ["skate", "warmup"], hours: ["heart", "jumplab"], money: ["shirt", "map"], calendar: ["cal", "ice"], other: ["flag", "club"] };
/* Usernames in a line, as the names the club knows them by. Only whole words that are someone's username. */
export const withNames = (text, names) => String(text).replace(/[a-z0-9_]{3,20}/g, (u, i, s) => (names.has(u) && !/[a-z0-9_#]/i.test(s[i - 1] || "") && !/[a-z0-9_]/i.test(s[i + u.length] || "") ? names.get(u) : u));
/* A quarter's lines, said plainly: "21 h each", and no "0h 00m each" when only its days were chosen, as a practice goal does. */
export const plainly = (text) => String(text).replace(/^set (autumn|winter|spring) quarter: 0h 00m each$/, "chose the days of the $1 quarter")
  .replace(/^(set (?:the )?(?:autumn|winter|spring) (?:quarter|practice goal): )(\d+)h (\d\d)m each$/, (_, said, h, m) => `${said}${hAndM(h * 60 + Number(m))} each`);
/* Whoever's name has the typed words in it, as usernames: a line can only be searched by those. */
export const whoIs = (typed, names) => (typed ? [...names].filter(([, n]) => n.toLowerCase().includes(typed.toLowerCase())).map(([u]) => u).slice(0, 50) : []);
const dayWords = (day, today) => (day === today ? "Today" : daysTo(day, today) === 1 ? "Yesterday" : day.slice(0, 4) === today.slice(0, 4) ? dayLong(day) : `${dayMonth(day)}, ${day.slice(0, 4)}`);

let kept = null; // { club, about, find }: what was picked, while this page stays open
export async function history(t) {
  if (!t.same && kept?.club !== t.club) kept = null;
  const s = (kept ||= { club: t.club, about: null, find: "" }), ask = (before = null) => ({ p_before: before, p_about: s.about, p_find: s.find || null, p_who: whoIs(s.find, t.held.names) });
  const first = await t.call("club_happened", ask());
  if (!first) return;
  const apart = new Map([...t.held.names.keys()].map((u) => [u, t.who(u)])); // two with the same name are told apart here too
  const box = el("div", "stack hs-days"), msg = said(), more = button("Show more", "btn btn--plain sf-wide", () => next()), find = el("input"), look = el("label", "bd-find"), picks = el("div", "hs-picks");
  let lines = [], turn = 0, last = null;
  const add = (r, fresh) => {
    if (fresh) (lines = []), (last = null), box.replaceChildren();
    for (const l of r.lines) {
      const at = placeInTime(l.at), [name, c] = PIC[l.about] || PIC.other, what = withNames(plainly(l.action), apart);
      if (at.day !== last) {
        const day = el("section"), h = el("div", "lk-h"), c2 = el("div", "lk-card");
        h.append(el("h2", null, dayWords(at.day, t.today())));
        day.append(h, c2);
        box.append(day);
        last = at.day;
      }
      const w = words(t.who(l.actor), what);
      box.lastElementChild.lastElementChild.append(row(jelly(name, c), w, el("span", "lk-end hs-at", clock(at.time))));
      lines.push(l);
    }
    more.hidden = !r.more;
    if (!lines.length) box.replaceChildren(el("p", "card", s.find || s.about ? "Nothing like that in the history." : "Nothing has happened yet."));
  };
  const load = async (before) => {
    const mine = ++turn, r = await gameCall("club_happened", { p_club: t.club, ...ask(before) }).catch(() => null);
    if (mine !== turn) return;
    msg.textContent = r?.ok ? "" : no(r?.why);
    if (r?.ok) add(r, !before);
    return r;
  };
  const next = async () => {
    more.disabled = true;
    const n = lines.length;
    await load(lines.at(-1)?.id);
    more.disabled = false;
    if (more.hidden && lines.length > n) box.lastElementChild.querySelector(".lk-ln:last-child")?.scrollIntoView({ block: "nearest" });
  };
  picks.setAttribute("role", "group");
  picks.setAttribute("aria-label", "What to show");
  picks.append(...ABOUT.map(([k, text]) => {
    const b = button(text, "hs-pick", () => {
      s.about = k;
      for (const x of picks.children) x.setAttribute("aria-pressed", String(x === b));
      load();
    });
    b.setAttribute("aria-pressed", String(k === s.about));
    return b;
  }));
  find.type = "search";
  find.maxLength = 40;
  find.placeholder = "Find a name or a word";
  find.autocomplete = "off";
  find.value = s.find;
  find.setAttribute("aria-label", "Find a name or a word");
  let wait;
  find.addEventListener("input", () => {
    clearTimeout(wait);
    wait = setTimeout(() => ((s.find = find.value.trim()), load()), 300);
  });
  look.append(icon("find"), find);
  add(first, true);
  t.draw({ title: "History", left: [look, picks, msg, box, more, note("Everyone on the board sees this. Nobody can change it. It keeps 2 years.")] });
}
