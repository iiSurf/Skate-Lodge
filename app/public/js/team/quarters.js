/* Team hours: who sets a quarter's hours (the president or the executive board, never the skater: the owner, 2026-12-23), what is
   waiting for approval, and how far along everyone is (design/new-look-mix-hours.jpg, screen 4). The database checks all of it. */
import { gameCall } from "../account/auto.js";
import { meter } from "../frame/meter.js";
import { icon } from "../frame/icons.js";
import { el, button, sheetOf } from "../messages/el.js";
import { TERMS, dayShort, hm, hoursBig, hoursShort, typedMinutes, many, no } from "./model.js";
import { note, input, seg, said, check, lengthBoxes, part, list, row, words, jelly, ends, solid } from "./parts.js";
import { moreFor, myself } from "./more.js";

/* A day that looks like words, and opens the phone's own day picker. */
export const dayLine = (text, i) => {
  const l = el("label", "lk-ln tm-dayline"), end = ends("");
  const say = () => (end.textContent = i.value ? dayShort(i.value) : "Pick a day");
  i.addEventListener("input", say);
  i.setAttribute("aria-label", text);
  /* A computer opens its picker only from a small icon, which isn't drawn here. */
  i.addEventListener("click", () => {
    try {
      i.showPicker?.();
    } catch {
      /* typing the day still works */
    }
  });
  say();
  l.append(words(text), end, i);
  return l;
};
export const usualDays = (year, term) => ({ autumn: [`${year}-09-24`, `${year}-12-11`], winter: [`${year + 1}-01-04`, `${year + 1}-03-19`], spring: [`${year + 1}-03-29`, `${year + 1}-06-11`] })[term];
let term = null, byName = false;
/* A quarter half set stays when the same screen is drawn again: approving someone's hours put back the old hours and days
   without a word (2026-12-26). */
let half = null;
export async function quarters(t) {
  if (!t.same) half = null; // a new visit shows what the club has now
  const [r, held, me] = await Promise.all([t.call("team_hours", { p_term: term }), gameCall("hours_waiting", { p_club: t.club }).catch(() => null), myself()]);
  if (!r) return;
  const q = r.quarter, msg = said(), year = r.year, pick = seg(TERMS, r.term, (v) => ((term = v), t.redraw()), "Quarter");
  /* Usual days for a quarter that isn't set yet, for whoever sets it to change. */
  const usual = usualDays(year, r.term);
  const mine = `${t.club}|${year}|${r.term}`, was = half?.of === mine ? half : null;
  let needed = was ? was.needed : q ? q.needed : 600;
  const setter = () => {
    const f = el("form", "lk-card tm-set"), top = el("div", "tm-each"), number = button(null, "tm-eachn", () => typeIt(number)), from = input("date", was?.from || q?.starts || usual[0], { need: true }), by = input("date", was?.by || q?.ends || usual[1], { need: true }), save = el("button", "btn sf-wide", "Save");
    save.type = "submit";
    const step = (name, way, say) => {
      const b = button(null, "tm-step", () => {
        needed = Math.max(0, Math.min(12000, way > 0 ? Math.floor(needed / 60) * 60 + 60 : Math.ceil(needed / 60) * 60 - 60));
        draw();
      }, say);
      b.append(icon(name));
      return b;
    }, less = step("minus", -1, "An hour less"), more = step("plus", 1, "An hour more");
    const draw = () => {
      const [n, w] = hoursBig(needed), b = el("b", null, n);
      b.append(el("small", null, w === "minutes" ? " min" : " h"));
      number.replaceChildren(b, el("small", null, "each skater"));
      number.setAttribute("aria-label", `${hm(needed)} each skater. Type it`);
      less.disabled = needed <= 0;
      /* Nothing to save until something is different. */
      const [w0, w1, w2] = q ? [q.needed, q.starts, q.ends] : [600, ...usual], same = needed === w0 && from.value === w1 && by.value === w2;
      save.hidden = Boolean(q) && same;
      half = same ? null : { of: mine, needed, from: from.value, by: by.value };
    };
    const typeIt = (opener) => {
      const s = sheetOf(opener, "Hours for each skater"), g = el("form", "stack"), [boxes, h, m] = lengthBoxes(needed), wrong = said(), ok = el("button", "btn sf-wide", "Use this");
      ok.type = "submit";
      g.append(boxes, wrong, ok);
      g.addEventListener("submit", (e) => {
        e.preventDefault();
        const min = typedMinutes(h.value, m.value);
        if (min === null) return (wrong.textContent = no("minutes"));
        needed = min;
        s.close();
        draw();
      });
      s.fill(el("h2", "ms-more", "Hours for each skater"), g);
    };
    for (const i of [from, by]) i.addEventListener("input", draw);
    top.append(less, number, more);
    f.append(top, dayLine("Starts", from), dayLine("Done by", by), save);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      save.focus({ preventScroll: true }); // an iPhone leaves it in the date
      if (await t.save(save, msg, "set_quarter", { p_club: t.club, p_term: r.term, p_starts: from.value, p_ends: by.value, p_needed: needed })) (half = null), await t.redraw("Saved.");
    });
    draw();
    return f;
  };
  const read = () => (q ? list(row(null, words("Each skater"), ends(hoursShort(q.needed))), row(null, words("Starts"), ends(dayShort(q.starts))), row(null, words("Done by"), ends(dayShort(q.ends)))) : note("The president hasn't set this quarter yet."));

  /* What waits: a skater's own entry is one tap; a fundraiser opens its list of who came. */
  const sent = held?.ok ? held.sent.filter((x) => !x.me) : []; // your own is someone else's to approve, so it isn't counted here
  const waits = held?.ok ? [...sent.map((x) => {
    const go = button("Approve", "lk-pill", async () => {
      if (await t.save(go, msg, "decide_hours", { p_club: t.club, p_items: [{ id: x.id, minutes: x.asked, was: null }] })) await t.redraw(`Approved. ${t.who(x.username)} has ${hoursShort(x.asked)} more.`);
    }, `Approve ${hm(x.asked)} for ${t.who(x.username)}, ${x.what}`);
    return row(t.head(x), words(t.who(x.username), `${x.what}, ${hoursShort(x.asked)}`), [go, moreFor(t, x)]);
  }), ...held.fundraisers.map((f) => row(jelly("heart", "jumplab"), words(f.name, many(f.n, "to look at", "to look at")), solid("Look"), { href: t.href("came", f.id) }))] : [];
  const count = held?.ok ? sent.length + held.fundraisers.reduce((n, f) => n + f.n, 0) : 0, all = t.link(`All ${count}`, "approve", null, "");

  /* Everyone on the team: most left first, or by name. */
  const team = el("div", "lk-card"), order = button("", null, () => ((byName = !byName), people()));
  const people = () => {
    const left = (p) => (q ? Math.max(0, q.needed - p.served) : 0), rows = [...r.team].sort((a, b) => (byName ? 0 : left(b) - left(a)) || t.who(a.username).localeCompare(t.who(b.username), undefined, { sensitivity: "base" }));
    order.textContent = byName ? "By name" : "Hours left";
    order.setAttribute("aria-label", `Sorted ${byName ? "by name" : "by hours left"}. Change it`);
    team.replaceChildren(...rows.map((p) => {
      const n = left(p), w = words(t.who(p.username), t.small(p.username, q && p.waiting ? `${hoursShort(p.waiting)} waiting` : null) || null);
      if (q?.needed) w.firstChild.after(meter((p.served / q.needed) * 100, n ? "gold" : "done", `${hm(p.served)} of ${hm(q.needed)}`));
      return row(t.head(p), w, [q ? (n || !q.needed ? ends(hoursShort(q.needed ? n : p.served)) : ends("Done", "is-done")) : null, moreFor(t, { ...p, me: p.username === me })]);
    }));
  };
  people();
  /* can_team: who's on the team is the president's (0068); before that script, whoever could set the hours was the president. */
  const chooses = "can_team" in r ? r.can_team : r.can_edit;
  t.draw({ over: "", title: "Team hours", back: "hours", left: [pick, r.can_edit ? setter() : read(), msg, waits.length > 0 && part("To approve", all, list(...waits.slice(0, 3)))],
    right: [part("Competition team", r.team.length > 1 && q ? order : null, r.team.length ? team : note("Nobody yet.")), chooses && button("Choose who's on the team", "btn btn--plain sf-wide", (e) => teamSheet(t, e.currentTarget))] });
}

async function teamSheet(t, opener) {
  opener.disabled = true;
  const r = await gameCall("club_roster", { p_club: t.club }).catch(() => null);
  opener.disabled = false;
  if (!r?.ok) return t.say(no());
  const s = sheetOf(opener, "Who's on the competition team"), f = el("form", "stack"), msg = said(), save = el("button", "btn sf-wide", "Save"), rows = r.members.map((m) => [m.username, ...check(t.who(m.username), m.on_team, t.small(m.username, m.title))]);
  save.type = "submit";
  f.append(...rows.map(([, l]) => l), msg, save);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!(await t.save(save, msg, "set_team", { p_club: t.club, p_usernames: rows.filter(([, , i]) => i.checked).map(([u]) => u) }))) return;
    s.close();
    t.redraw();
  });
  s.fill(el("h2", "ms-more", "Who's on the competition team"), f);
}
