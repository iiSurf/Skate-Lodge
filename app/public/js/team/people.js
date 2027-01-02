/* Everyone in the club with their switches, on "Run the club" (design/run-the-club.jpg): the competition team, which only the
   president switches, and practice hours, which the board does. A tap on a name opens their place in the club (member.js),
   their practice, or Block and Report where the reader has neither. */
import { gameCall } from "../account/auto.js";
import { icon, thing } from "../frame/icons.js";
import { el, button } from "../messages/el.js";
import { many, no } from "./model.js";
import { part, input, askFirst } from "./parts.js";
import { openIn } from "./insheet.js";
import { member } from "./member.js";
import { openMore } from "./more.js";
import { shortWords } from "../club/names.js";
import { namesOf } from "./practice/goal.js";

const SOME = 10;
let find = "", all = false;
const put = new Map(); // a switch on its way: "mossy_axel:team" -> how it was put
let line = Promise.resolve(), busy = 0;
export function forgetPeople() {
  [find, all] = ["", false];
  put.clear();
}

/* The president first, then whoever has a title, the competition team, and everyone else, each by name. */
export function inOrder(members, name = (u) => u) {
  const rank = (m) => (m.role === "admin" ? 0 : m.title ? 1 : m.on_team ? 2 : 3);
  return [...members].sort((a, b) => rank(a) - rank(b) || name(a.username).localeCompare(name(b.username), undefined, { sensitivity: "base" }));
}
/* Everyone in the club, with what the practice list knows of them. Without the president's list, who is on the team comes from there too. */
export function everyone(roster, practice) {
  const on = new Set(practice?.team.map((p) => p.username)), other = new Map(practice?.others.map((p) => [p.username, p]));
  return (roster?.members || []).map((m) => ({ ...m, on_team: m.on_team ?? other.get(m.username)?.on_team ?? null, practice: on.has(m.username) }));
}
export const needHours = (people) => people.filter((m) => m.on_team && !m.practice);
/* What stands under a name. */
export const place = (m, president) => [m.me && "You", m.role === "admin" ? (m.me ? "president" : "President") : m.title].filter(Boolean).join(", ") || (president && !m.on_team ? "Skates for fun" : null);

export function peoplePart(t, d, { again, after }) {
  const { roster, practice } = d, president = roster?.role === "admin", team = president && roster.members.some((m) => "on_team" in m), out = [];
  if (!roster) return [part("People", null, el("p", "card", "The list of members didn't come through. Try again in a minute."))];
  const people = inOrder(everyone(roster, practice).map((m) => ({ ...m, on_team: put.get(`${m.username}:team`) ?? m.on_team, practice: put.get(`${m.username}:practice`) ?? m.practice })), t.who);

  /* One after another, and each from what the club has right then: a switch never puts back what another one just changed. */
  const change = (keys, on, run) => {
    for (const k of keys) put.set(k, on);
    busy++;
    line = line.then(run).catch(() => no()).then(async (words) => {
      busy--;
      for (const k of keys) put.delete(k);
      if (!busy) await (words ? after(words) : again());
      else if (words) after(words);
    });
  };
  const setTeam = async (m, on) => {
    const now = await gameCall("club_roster", { p_club: t.club }).catch(() => null), x = now?.ok && now.role === "admin" && now.members.find((y) => y.username === m.username);
    if (!x) return no(now?.ok ? "gone" : null);
    const r = await (x.me ? gameCall("set_jobs", { p_club: t.club, p_username: x.username, p_board: false, p_purchaser: false, p_team: on })
      : gameCall("save_member", { p_club: t.club, p_username: x.username, p_new: false, p_team: on, p_practice: Boolean(x.practice), p_title: x.title || null, p_board: Boolean(x.board), p_purchaser: Boolean(x.purchaser), p_lock: Boolean(x.can_lock) })).catch(() => null);
    return r?.ok ? null : r?.why === "take" ? "They can't be put on the team." : no(r?.why);
  };
  const setPractice = async (names, on) => {
    const r = await gameCall("save_practice_skaters", { p_club: t.club, p_changes: Object.fromEntries(names.map((u) => [u, on])) }).catch(() => null);
    return r?.ok ? (on ? "Practice hours are on. They tap Start before anything is shared." : null) : no(r?.why);
  };
  const toggle = (m, what, name) => {
    const i = el("input", "lk-switch"), on = m[what === "team" ? "on_team" : "practice"];
    i.type = "checkbox";
    i.setAttribute("role", "switch");
    i.setAttribute("aria-label", `${name}, ${what === "team" ? "competition team" : "practice hours"}`);
    i.checked = Boolean(on);
    i.disabled = what === "practice" && m.me && on; // someone else takes yours away
    i.addEventListener("change", async () => {
      const want = i.checked;
      if (what === "practice" && !want && !(await askFirst(i, `Switch off practice hours for ${name}?`, "They leave the leaderboard, and anything of theirs still waiting for the board is removed.", "Switch off"))) return void (i.checked = true);
      change([`${m.username}:${what}`], want, () => (what === "team" ? setTeam(m, want) : setPractice([m.username], want)));
    });
    return i;
  };

  const search = input("search", find, { max: 40, place: "Find someone", label: "Find someone" }), hunt = el("div", "bd-find rc-find"), box = el("div", "lk-card rc-people"), more = button("", "btn btn--plain sf-wide", () => {
    all = true;
    fill();
    box.querySelectorAll(".rc-pp")[SOME]?.querySelector("button, a, input")?.focus({ preventScroll: true });
  });
  if (team && practice) box.classList.add("is-both");
  const personRow = (m) => {
    const r = el("div", "rc-pp"), name = t.who(m.username), sub = place(m, team), edit = president && !m.me, theirs = !edit && practice && m.practice && !m.me;
    const who = edit ? button(null, "rc-who", () => openIn(t, who, `${name}'s place`, { view: "title", who: m.username }, member, after), `${name}${sub ? `, ${sub}` : ""}. Change their place in the club`) : theirs || m.me ? el(theirs ? "a" : "span", "rc-who") : button(null, "rc-who", () => openMore(t, m, who), `${name}${sub ? `, ${sub}` : ""}. Block or report`), w = el("span", "lk-words");
    if (theirs) who.href = t.href("skater", null, null, m.username);
    w.append(el("b", null, name), ...(sub ? [el("small", null, sub)] : []));
    who.append(t.head(m), w);
    r.append(who, ...(team ? [toggle(m, "team", name)] : []), ...(practice ? [toggle(m, "practice", name)] : []));
    return r;
  };
  const plain = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  function fill() {
    const q = plain(find.trim()), found = q ? people.filter((m) => plain(`${t.full(m.username)} ${m.title || ""}`).includes(q)) : people, some = q || all ? found : found.slice(0, found.length > SOME + 2 ? SOME : found.length), top = el("div", "rc-pp rc-cols");
    top.setAttribute("aria-hidden", "true"); // each switch says which it is
    top.append(el("span"), ...(team ? [el("span", null, "Team")] : []), ...(practice ? [el("span", null, "Practice")] : []));
    box.replaceChildren(...(team || practice ? [top] : []), ...(some.length ? some.map(personRow) : [el("p", "note rc-nobody", "Nobody by that name.")]));
    more.hidden = some.length === found.length;
    more.textContent = `See all ${found.length}`;
  }
  search.addEventListener("input", () => ((find = search.value), fill()));
  hunt.append(icon("find"), search);
  fill();

  const need = practice && needHours(people);
  if (need?.length) {
    const card = el("section", "rc-need"), w = el("span", "lk-words"), on = button("Switch on", "lk-pill", () => {
      on.disabled = true;
      change(need.map((m) => `${m.username}:practice`), true, () => setPractice(need.map((m) => m.username), true));
    }, `Switch on practice hours for ${need.length === 1 ? "one skater" : `${need.length} skaters`}`);
    w.append(el("b", null, `${need.length} ${need.length === 1 ? "needs" : "need"} practice hours`), el("small", null, namesOf(need.map((m) => shortWords(t.held, m.username)))));
    card.append(thing("trophies", { small: true }), w, on);
    out.push(card);
  }
  return [part("People", el("span", "rc-aside", many(people.length, "member")), hunt, ...out, box, more)];
}
