/* Volunteer hours: your own, adding some, the board's list, and the president's quarters (design/club-life.jpg, screens 8 to 10). */
import { gameCall } from "../account/auto.js";
import { headOf } from "../pond/heads.js";
import { el, button, sheetOf } from "../messages/el.js";
import { TERMS, termWord, dayShort, dayMonth, span, hm, typedMinutes, plusDays, no } from "./model.js";
import { card, small, note, pill, row2, line, field, input, pair, seg, said, check, lengthBoxes } from "./parts.js";
import { approveList } from "./approve.js";

let term = null;
export async function hours(t) {
  const r = await t.call("my_hours");
  if (!r) return;
  const q = r.quarters.find((x) => x.term === term) || r.quarters.find((x) => x.term === r.now), within = (x, k) => x.day >= k.starts && x.day <= k.ends, list = q ? r.list.filter((x) => within(x, q)) : r.list, rest = q ? r.list.filter((x) => !r.quarters.some((k) => within(x, k))) : [], msg = said(), team = r.on_team && q, left = team ? Math.max(0, q.needed - q.served) : 0;
  const big = card(small(team ? "Left to do" : "Served and approved"), el("p", "tm-big", team ? (left ? hm(left) : "All done!") : hm(q ? q.served : list.reduce((n, x) => n + x.minutes, 0))));
  if (team && q.needed) {
    const m = el("div", "tm-meter"), served = Math.min(100, (q.served / q.needed) * 100), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    /* Drawn, not styled: the page's rules allow no style written in the markup. */
    svg.setAttribute("viewBox", "0 0 100 1");
    svg.setAttribute("preserveAspectRatio", "none");
    for (const [cls, x, w] of [["tm-m-served", 0, served], ["tm-m-wait", served, Math.min(100 - served, (q.waiting / q.needed) * 100)]]) {
      const b = document.createElementNS(svg.namespaceURI, "rect");
      b.setAttribute("class", cls);
      b.setAttribute("x", x);
      b.setAttribute("width", w);
      b.setAttribute("height", 1);
      svg.append(b);
    }
    m.setAttribute("role", "img");
    m.setAttribute("aria-label", `${hm(q.served)} approved of ${hm(q.needed)}, ${hm(q.waiting)} waiting`);
    m.append(svg);
    big.append(m);
  }
  if (q) big.append(...(team ? [row2("Served and approved", hm(q.served))] : []), row2("Waiting for approval", hm(q.waiting)), ...(team ? [row2(`Needed by ${dayMonth(q.ends)}`, hm(q.needed))] : []));
  const row = (x) => {
    const w = [`${dayShort(x.day)}${x.from ? ` · ${span(x.from, x.until)}` : ""}`, x.state !== "waiting" && x.by ? `${x.state === "yes" ? "approved" : "looked at"} by ${t.who(x.by)}` : null, x.note].filter(Boolean).join(" · ");
    const d = line({ title: x.what, sub: w, end: x.state === "waiting" ? pill(`Waiting · ${hm(x.asked)}`, "is-warn") : x.state === "yes" ? pill(hm(x.minutes), "is-good") : pill(x.own ? "Not approved" : "Didn't come") });
    if (x.state === "waiting" && x.own) d.append(button("×", "tm-x", async (e) => {
      if (await t.save(e.currentTarget, msg, "take_back_hours", { p_id: x.id })) t.redraw();
    }, `Take back ${x.what}`));
    return d;
  };
  const rows = list.map(row);
  t.draw({ over: [r.on_team ? "Competition team" : null, q && `${termWord(q.term)} quarter`].filter(Boolean).join(" · ") || t.name, title: "My hours",
    left: [r.quarters.length > 1 && seg(r.quarters.map((x) => [x.term, termWord(x.term)]), q.term, (v) => ((term = v), t.redraw()), "Quarter"), big, r.on_team && !q && note("The president hasn't set this quarter's hours yet.")],
    right: [card(small(!q ? "This school year" : q.term === r.now ? "This quarter" : `${termWord(q.term)} quarter`), ...(rows.length ? rows : [note("Nothing yet. A time you take at a fundraiser shows here once it's over.")])), rest.length > 0 && card(small("Outside every quarter"), ...rest.map(row), note("The president hasn't set a quarter with these days in it, so they don't count toward one yet.")), msg, t.link("Add other volunteering", "add-hours", null, "btn btn--plain sf-wide"),
      r.board && t.link(r.to_approve ? `Hours to approve · ${r.to_approve}` : "Hours to approve", "approve", null, r.to_approve ? "btn sf-wide" : "btn btn--plain sf-wide"), r.board && t.link(r.president ? "Set the quarters and the team" : "How the team is doing", "quarters", null, "btn btn--plain sf-wide")] });
}

export async function addHours(t) {
  const f = el("form", "stack"), what = input("text", "", { max: 60, need: true, place: "Food bank" }), day = input("date", t.today(), { need: true, last: t.today(), min: plusDays(t.today(), -200) }), [boxes, h, m] = lengthBoxes(null), msg = said(), go = el("button", "btn sf-wide", "Send it for approval");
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
  t.draw({ over: "Volunteer hours", title: "To approve", back: "hours",
    left: [card(small("Fundraisers"), ...(r.fundraisers.length ? r.fundraisers.map((f) => line({ kind: "fundraiser", title: f.name, sub: dayMonth(f.day), href: t.href("came", f.id), end: pill(`${f.n} to look at`, "is-warn") })) : [note("Nothing waiting.")]))],
    right: [small("Sent in by skaters"), ...(r.sent.length ? approveList(t, r.sent.map((x) => ({ ...x, title: x.what, sub: [t.who(x.username), t.small(x.username, dayShort(x.day))].join(" · "), state: "waiting", key: { id: x.id } })), "Not approved") : [card(note("Nothing waiting."))])] });
}

export async function quarters(t) {
  const r = await t.call("team_hours", { p_term: term });
  if (!r) return;
  const q = r.quarter, msg = said(), f = el("form", "stack"), year = r.year;
  /* Usual days for a quarter that isn't set yet, for the president to change. */
  const usual = { autumn: [`${year}-09-24`, `${year}-12-11`], winter: [`${year + 1}-01-04`, `${year + 1}-03-19`], spring: [`${year + 1}-03-29`, `${year + 1}-06-11`] }[r.term];
  const starts = input("date", q?.starts || usual[0], { need: true }), ends = input("date", q?.ends || usual[1], { need: true }), [boxes, h, m] = lengthBoxes(q ? q.needed : 600), save = el("button", "btn sf-wide", "Save");
  save.type = "submit";
  const each = el("fieldset", "field");
  each.append(el("legend", null, "Each skater needs"), boxes);
  f.append(card(pair(field("Starts", starts), field("Ends", ends)), each), msg, save);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const min = typedMinutes(h.value, m.value);
    if (min === null) return (msg.textContent = no("minutes"));
    if (!(await t.save(save, msg, "set_quarter", { p_club: t.club, p_term: r.term, p_starts: starts.value, p_ends: ends.value, p_needed: min }))) return;
    await t.redraw("Saved.");
  });
  const people = r.team.map((p) => {
    const left = q ? Math.max(0, q.needed - p.served) : null, d = el("div", "tm-line"), w = el("span", "tm-words", t.who(p.username));
    w.append(el("small", null, t.small(p.username, q ? `${hm(p.served)} of ${hm(q.needed)}${p.waiting ? ` · ${hm(p.waiting)} waiting` : ""}` : "No hours set yet")));
    d.append(headOf(p), w, ...(q ? [left ? pill(`${hm(left)} left`, left > q.needed / 2 ? "is-warn" : "") : pill("Done", "is-good")] : []));
    return d;
  });
  t.draw({ title: "Volunteer hours", back: "hours", left: [seg(TERMS, r.term, (v) => ((term = v), t.redraw()), "Quarter"), r.can_edit ? f : card(...(q ? [row2("Starts", dayMonth(q.starts)), row2("Ends", dayMonth(q.ends)), row2("Each skater needs", hm(q.needed))] : [note("The president hasn't set this quarter yet.")]))],
    right: [card(small(`Competition team · ${r.team.length}`), ...(people.length ? people : [note("Nobody yet.")])), r.can_edit && button("Choose who's on the team", "btn btn--plain sf-wide", (e) => teamSheet(t, e.currentTarget))] });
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
