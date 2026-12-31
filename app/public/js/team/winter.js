/* The club's side of "Run the club" (design/run-the-club.jpg): both goals and how they're going, who is falling behind, and a way
   to everything else the board looks after. */
import { icon, thing } from "../frame/icons.js";
import { meter } from "../frame/meter.js";
import { el } from "../messages/el.js";
import { dayShort, dayNear, hoursShort, many, termWord } from "./model.js";
import { part, list, row, words, go } from "./parts.js";
import { closes } from "./doors.js";
import { hAndM, isOver, lateBy, paceWords } from "./practice/words.js";

/* Who is keeping up with practice, and who isn't, the furthest behind first. null: there's no goal. */
export function paceOf(practice, over = false) {
  if (!practice?.quarter?.practice) return null;
  const going = practice.team.filter((p) => p.started && p.state), by = (p) => lateBy(p.state, over), behind = going.filter((p) => by(p) > 0).sort((a, b) => by(b) - by(a));
  return { on: going.length - behind.length, behind, of: practice.team.length };
}
export function winterPart(t, d, { wide = false } = {}) {
  const { practice, hours, life, roster } = d, president = roster?.role === "admin", over = isOver(practice?.quarter, t.today()), pace = paceOf(practice, over), q = practice?.quarter || hours?.quarter, say = paceWords(over), term = termWord(practice?.term || hours?.term || "autumn").toLowerCase(), out = [];
  const goal = (pic, name, sub, view, change, share, said) => {
    const g = el("div", "rc-goal"), top = el("div", "rc-goal-top"), way = el("a", "rc-who"), edit = el("a", "rc-change", change ? "Change" : "Set it");
    way.href = t.href(view[0]);
    edit.href = t.href(view[1]);
    edit.setAttribute("aria-label", `${change ? "Change" : "Set"} the ${view[2]} goal`);
    way.append(thing(pic, { small: true }), words(name, sub));
    top.append(way, edit);
    g.append(top, ...(change ? [meter(share, "gold", said)] : []));
    return g;
  };
  const goals = [];
  if (practice) goals.push(pace ? goal("warmup", `${hAndM(practice.quarter.practice)} of practice`, `${pace.on} ${say.on}`, ["leaders", "practice-goal", "practice"], true, pace.of ? (pace.on / pace.of) * 100 : 0, `${pace.on} of ${pace.of} ${say.on}`)
    : goal("warmup", "Practice", "No goal yet", ["leaders", "practice-goal", "practice"], false));
  if (hours) {
    const needed = hours.quarter?.needed, done = needed ? hours.team.filter((p) => p.served >= needed).length : 0;
    goals.push(needed ? goal("heart", `${hoursShort(needed)} of volunteering`, `${done} of ${hours.team.length} done`, ["quarters", "quarters", "volunteer"], true, hours.team.length ? (done / hours.team.length) * 100 : 0, `${done} of ${hours.team.length} done`)
      : goal("heart", "Volunteer hours", "None asked for yet", ["quarters", "quarters", "volunteer"], false));
  }
  if (goals.length) out.push(part(`This ${term}`, q && el("span", "rc-aside", `${isOver(q, t.today()) ? "ended" : "until"} ${dayShort(q.ends)}`), list(...goals)));
  if (wide && pace?.behind.length) {
    const more = el("a", null, "All");
    more.href = t.href("leaders");
    more.setAttribute("aria-label", "Everyone's practice");
    out.push(part(say.list, more, list(...pace.behind.slice(0, 3).map((p) => {
      const w = words(t.who(p.username));
      w.append(el("small", "rc-late", `${hAndM(lateBy(p.state, over))} ${say.late}`));
      return row(t.head(p), w, go(), { href: t.href("skater", null, null, p.username) });
    }))));
  }
  const next = life?.coming?.find((x) => x.what === "date"), doors = el("div", "rc-doors"), door = ([pic, name, sub, href]) => {
    const a = el("a", "lk-card rc-door");
    a.href = href;
    a.append(thing(pic, { small: true }), el("b", null, name), ...(sub ? [el("small", null, sub)] : []));
    return a;
  };
  doors.append(...[
    president && ["messages", "Invite people", roster.link ? "Link is on" : "No link yet", `/club#invite=${t.club}`],
    ["ice", "Calendar", next ? `${next.title}, ${dayNear(next.day < life.today ? life.today : next.day, life.today).replace(/^To/, "to")}` : "Nothing coming up", t.href("calendar")],
    ["bake", "Fundraisers", life?.open ? many(life.open, "open spot") : life?.fundraisers ? many(life.fundraisers, "coming up", "coming up") : "None coming up", t.href("fundraisers")],
    ["wardrobe", "Orders", life?.order ? closes(life.order.closes, life.today) : "None open", t.href("orders")],
    ["star", "Board", life?.on_board ? many(life.on_board, "person", "people") : "Who does what", t.href("board")],
    ["journal", "History", "Who did what", t.href("history")],
  ].filter(Boolean).map(door));
  const link = (pic, text, href) => {
    const i = el("span", "rc-ic");
    i.append(icon(pic));
    return row(i, words(text), go(), { href });
  };
  out.push(wide ? part("Everything else", null, doors) : doors);
  if (president) out.push(list(link("flag", "Logo and short name", `/club#sign=${t.club}`), link("key", "Help someone back in", `/club#help=${t.club}`)));
  return out;
}
