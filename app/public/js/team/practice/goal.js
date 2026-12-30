/* The practice goal and who it's for: anyone on the board, any time (0102; design/practice-leaderboard.jpg, screen 9). It shares
   its quarter's days with volunteer hours. The database checks all of it. */
import { el, button } from "../../messages/el.js";
import { TERMS, dayShort, no } from "../model.js";
import { note, said, part, words, seg, input } from "../parts.js";
import { dayLine, usualDays } from "../quarters.js";
import { bigTime, stepper } from "./pieces.js";

let term = null;
export async function practiceGoal(t) {
  const r = await t.call("practice_board", { p_term: term });
  if (!r) return;
  const q = r.quarter, usual = usualDays(r.year, r.term), from = input("date", q?.starts || usual[0], { need: true }), by = input("date", q?.ends || usual[1], { need: true }), msg = said(), f = el("form", "stack"), c = el("section", "lk-card tm-set pr-goal"), save = el("button", "btn sf-wide", "Save");
  const all = [...r.team.map((p) => ({ ...p, on: true, on_team: p.on_team })), ...r.others.map((p) => ({ ...p, on: false }))].sort((a, b) => Number(b.on) - Number(a.on) || Number(Boolean(b.on_team)) - Number(Boolean(a.on_team)) || t.who(a.username).localeCompare(t.who(b.username))), boxes = new Map(), who = el("div", "lk-card");
  const s = stepper(q?.practice || 1200, { step: 60, min: () => 60, max: () => 30000, say: (v) => bigTime(v, "pr-mid"), label: "The goal" });
  c.append(s.box, el("p", "note", "each skater"), dayLine("Starts", from), dayLine("Done by", by));
  who.append(...all.map((p) => {
    const l = el("label", "lk-ln"), i = el("input", "lk-switch");
    i.type = "checkbox";
    i.setAttribute("role", "switch");
    i.checked = p.on;
    i.disabled = p.me && p.on; // someone else takes yours away
    boxes.set(p.username, [i, p.on]);
    l.append(t.head(p), words(t.who(p.username), p.me && p.on ? "You. Someone else on the board can switch yours off" : p.on ? (p.started ? "Sharing practice" : "Hasn't started yet") : p.on_team ? "Competition team" : t.small(p.username) || null), i);
    return l;
  }));
  save.type = "submit";
  f.append(c, note("Volunteer hours use the same days. Change them here and they change there too. Raising the goal takes back medals that don't reach the new one yet."), part("Who needs practice hours", null, who), msg, save);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries([...boxes].filter(([, [i, was]]) => i.checked !== was).map(([u, [i]]) => [u, i.checked])), n = Object.keys(changes).length, off = Object.values(changes).filter((x) => !x).length;
    if (off && !confirm(`Switch off practice hours for ${off === 1 ? "one skater" : `${off} skaters`}? Their practice time this quarter is removed.`)) return;
    if (!(await t.save(save, msg, "save_practice_goal", { p_club: t.club, p_term: r.term, p_starts: from.value, p_ends: by.value, p_needed: s.get() }, { again: n > 0 }))) return;
    if (n && !(await t.save(save, msg, "save_practice_skaters", { p_club: t.club, p_changes: changes }))) return void (msg.textContent = `The goal is saved. The skaters aren't: ${no(t.why)}`);
    t.go("leaders", null, n ? "Saved. Anyone new taps Start before anything is shared." : "Saved.");
  });
  const none = q?.practice && button("Take away this goal", "btn btn--plain sf-wide", async () => {
    if (!confirm("Take away this goal? Skates already counted are kept, and nobody is behind.")) return;
    if (await t.save(none, msg, "save_practice_goal", { p_club: t.club, p_term: r.term, p_starts: q.starts, p_ends: q.ends, p_needed: null })) t.go("leaders", null, "The goal is gone.");
  });
  t.draw({ title: "Goal and skaters", back: "leaders", left: [seg(TERMS, r.term, (v) => ((term = v), t.redraw()), "Quarter"), f, none, q && note(`This quarter: ${dayShort(q.starts)} to ${dayShort(q.ends)}.`)] });
}
