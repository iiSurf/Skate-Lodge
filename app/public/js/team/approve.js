/* The board's list of times: each with its minutes, which a tap corrects, and one button that approves them all
   (design/club-life.jpg, screen 9). Nobody can approve their own; the database refuses it too. */
import { icon } from "../frame/icons.js";
import { el, button, sheetOf } from "../messages/el.js";
import { hm, typedMinutes } from "./model.js";
import { note, said, field, input, lengthBoxes } from "./parts.js";
import { moreFor } from "./more.js";

export function approveList(t, people, none) {
  const rows = people.map((p) => ({ ...p, was: p.state === "waiting" ? null : p.minutes, min: p.state === "waiting" || !p.state ? p.asked : p.minutes, why: p.note || "" }));
  const list = el("section", "card tm-card"), msg = said(), go = button("", "btn sf-wide", async () => {
    const items = todo().map((r) => ({ ...r.key, minutes: r.min, was: r.was, ...(r.why ? { why: r.why } : {}) }));
    let n = 0;
    for (let i = 0; i < items.length; i += 150) {
      const r = await t.save(go, msg, "decide_hours", { p_club: t.club, p_items: items.slice(i, i + 150) }, { again: true });
      if (!r) return t.why === "gone" || i ? t.redraw("Something changed while you were looking. Here it is again.") : null;
      n += r.n;
    }
    go.disabled = true;
    await t.redraw(`Done. ${n === 1 ? "1 time counts" : `${n} times count`} now.`);
  });
  const todo = () => rows.filter((r) => !r.me && (r.was === null || r.was !== r.min));
  const draw = (focus = null) => {
    list.replaceChildren(...rows.map((r) => {
      const d = el("div", "tm-line"), w = el("span", "tm-words", r.title), changed = r.min !== r.asked;
      w.append(el("small", null, r.sub));
      if (r.was !== null && r.by) w.append(el("small", null, `${r.was ? "Approved" : "Decided"} by ${t.who(r.by)}${r.why ? `: ${r.why}` : ""}`));
      const text = r.min ? hm(r.min) : none;
      d.append(t.head(r), w);
      if (r.me) d.append(el("span", "tm-pill", r.was === null ? "Yours" : text));
      else {
        const b = button(text, `tm-pill tm-open ${r.min ? (changed ? "is-warn" : "is-good") : ""}`, () => fix(r, b), `${r.title}: ${text}. Correct it`);
        if (changed && r.min) b.append(" ", icon("pen"));
        if (r === focus) queueMicrotask(() => b.focus({ preventScroll: true }));
        /* Their times still need an answer after a block, and what's been corrected here stays. */
        d.append(b, moreFor(t, r, { done: () => {}, down: () => d.querySelector(".pd-photo")?.remove() }));
      }
      return d;
    }));
    const n = todo();
    go.hidden = !n.length;
    const yes = n.filter((r) => r.min).length;
    go.textContent = yes ? `Approve ${yes}` : "Save";
  };
  const fix = (r, opener) => {
    const s = sheetOf(opener, `${r.title}'s time`), f = el("form", "stack"), [boxes, h, m] = lengthBoxes(r.min || r.asked), why = input("text", r.why, { max: 120 }), reason = field("Why you added time", why), no = said(), ok = el("button", "btn sf-wide", "Use this time");
    ok.type = "submit";
    const look = () => (reason.hidden = !(typedMinutes(h.value, m.value) > r.asked));
    h.addEventListener("input", look);
    m.addEventListener("input", look);
    look();
    const use = (min) => {
      r.min = min;
      r.why = min > r.asked ? why.value.trim() : "";
      s.close();
      setTimeout(() => draw(r), 0); // after the sheet has given the focus back
    };
    f.append(boxes, reason, no, ok, button(none, "btn btn--plain sf-wide", () => use(0)));
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const min = typedMinutes(h.value, m.value);
      if (!min || min > 1440) return (no.textContent = "Check the hours and minutes.");
      if (min > r.asked && why.value.trim().length < 3) return (no.textContent = "Give a reason for adding extra time.");
      use(min);
    });
    s.fill(el("h2", "ms-more", r.title), note(`${r.sub} · ${hm(r.asked)}`), f);
  };
  draw();
  const mine = rows.some((r) => r.me && r.was === null), own = el("p", "tm-warn", "Someone else on the board, or the president, has to approve your own time.");
  return [list, mine && own, msg, go, note("Tap a time to correct the minutes. The club's history shows who approved it.")];
}
