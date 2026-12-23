/* The board's list of times: each with its minutes, which a tap corrects, and one button that approves them all
   (design/club-life.jpg, screen 9). Nobody can approve their own; the database refuses it too. */
import { headOf } from "../pond/heads.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { hm, typedMinutes } from "./model.js";
import { card, note, said, field, input, lengthBoxes } from "./parts.js";

export function approveList(t, people, none) {
  const rows = people.map((p) => ({ ...p, was: p.state === "waiting" ? null : p.minutes, min: p.state === "waiting" || !p.state ? p.asked : p.minutes, why: p.note || "" }));
  const list = el("section", "card tm-card"), msg = said(), go = button("", "btn sf-wide", async () => {
    const items = todo().map((r) => ({ ...r.key, minutes: r.min, ...(r.why ? { why: r.why } : {}) }));
    const r = await t.save(go, msg, "decide_hours", { p_club: t.club, p_items: items });
    if (!r && !/changed/.test(msg.textContent)) return;
    await t.redraw();
    t.say(r ? `Done. ${r.n === 1 ? "1 person's hours count" : `${r.n} people's hours count`} now.` : "Something changed while you were looking. Here it is again.");
  });
  const todo = () => rows.filter((r) => !r.me && (r.was === null || r.was !== r.min));
  const draw = () => {
    list.replaceChildren(...rows.map((r) => {
      const d = el("div", "tm-line"), w = el("span", "tm-words", r.title), changed = r.min !== r.asked;
      w.append(el("small", null, r.sub));
      if (r.was !== null && r.by) w.append(el("small", null, `${r.was ? "Approved" : "Decided"} by ${r.by}${r.why ? `: ${r.why}` : ""}`));
      const text = r.min ? hm(r.min) : none;
      d.append(headOf(r), w);
      if (r.me) d.append(el("span", "tm-pill", r.was === null ? "Yours" : text));
      else {
        const b = button(text, `tm-pill tm-open ${r.min ? (changed ? "is-warn" : "is-good") : ""}`, () => fix(r, b), `${r.title}: ${text}. Correct it`);
        if (changed && r.min) b.append(hidden(" ✎"));
        d.append(b);
      }
      return d;
    }));
    const n = todo();
    go.hidden = !n.length;
    const yes = n.filter((r) => r.min).length;
    go.textContent = yes ? `Approve ${yes}` : "Save";
  };
  const fix = (r, opener) => {
    const s = sheetOf(opener, `${r.title}'s time`), f = el("form", "stack"), [boxes, h, m] = lengthBoxes(r.min || r.asked), why = input("text", r.why, { max: 120 }), reason = field("Why it's more", why), no = said(), ok = el("button", "btn sf-wide", "Use this time");
    ok.type = "submit";
    const look = () => (reason.hidden = !(typedMinutes(h.value, m.value) > r.asked));
    h.addEventListener("input", look);
    m.addEventListener("input", look);
    look();
    const use = (min) => {
      r.min = min;
      r.why = min > r.asked ? why.value.trim() : "";
      s.close();
      draw();
    };
    f.append(boxes, reason, no, ok, button(none, "btn btn--plain sf-wide", () => use(0)));
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const min = typedMinutes(h.value, m.value);
      if (!min || min > 1440) return (no.textContent = "Check the hours and minutes.");
      if (min > r.asked && why.value.trim().length < 3) return (no.textContent = "More than the time itself needs a reason.");
      use(min);
    });
    s.fill(el("h2", "ms-more", r.title), note(`${r.sub} · ${hm(r.asked)}`), f);
  };
  draw();
  const mine = rows.some((r) => r.me && r.was === null), own = el("p", "tm-warn", "Your own time needs someone else on the board, or the president.");
  return [list, mine && own, msg, go, note("Tap a time to correct the minutes. The club's history keeps who approved it.")];
}
