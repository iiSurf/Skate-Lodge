/* One event, opened from the calendar (design/club-calendar.jpg, screens 2 and 4): when, where, its details and your reminder; and, for
   the president alone, the pencil and the bin. The database decides who may change it, every time (0101). A small window beside the
   event on a computer, a sheet from the bottom on a phone. */
import { gameCall } from "../account/auto.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { icon } from "../frame/icons.js";
import { isWide } from "../frame/side.js";
import { kindWord, dayBrief, no } from "./model.js";
import { colourOf, whenLines } from "./caldays.js";
import { remindCard, said } from "./parts.js";
import { oneDate } from "./phone.js";

/* "Only this one", or it and the ones after it: gives false, true, or null when it's closed. */
export function whichOnes(opener, title, after, words = ["Only this one", `This one and the ${after} after it`]) {
  return new Promise((done) => {
    const w = sheetOf(opener, title), answer = (v) => () => (done(v), w.close()), box = el("div", "stack");
    box.append(button(words[0], "btn sf-wide", answer(false)), ...(after ? [button(words[1], "btn btn--plain sf-wide", answer(true))] : []), button("Cancel", "btn btn--plain sf-wide", answer(null)));
    w.fill(el("h2", "ms-more", title), box);
    box.closest("dialog")?.addEventListener("close", () => done(null)); // after an answer, this one changes nothing
  });
}
export const repeatWords = (r) => (r ? `Every week until ${dayBrief(r.last)}` : null);
/* Takes one off the calendar, asking first. Gives true once it's gone. over: it has ended, and may have who came. */
export async function takeOff(opener, d, msg, over) {
  const n = d.repeats?.after || 0, all = await whichOnes(opener, `Remove ${d.title}?${over ? " Anyone marked as there in the last 14 days loses its XP." : ""}`, n, n ? undefined : ["Remove it"]);
  if (all === null) return false;
  const r = await gameCall("remove_club_event", { p_id: d.id, p_all: all }).catch(() => null);
  if (!r?.ok) msg.textContent = no(r?.why);
  return Boolean(r?.ok);
}

const fact = (name, ...kids) => {
  const p = el("div", "cal-fact"), w = el("div");
  w.append(...kids);
  p.append(icon(name), w);
  return p;
};
const PAGES = { fundraiser: ["Open the fundraiser", "fundraiser"], order: ["Open the order", "order"] };

/* d: as the calendar has it. href(view, id): that screen in its club. today: the club's day. changed(words): it was taken off.
   signed: you have a time at this fundraiser. club: its club's name, for someone in more than one. */
export async function eventSheet(d, opener, { can = false, href, today, changed, signed = false, club = null }) {
  const w = sheetOf(opener, d.title), box = el("div", "cal-pop"), acts = el("div", "cal-acts"), top = el("div", "cal-pop-h"), words = el("div"), rest = el("div", "cal-rest"), msg = said(), h = el("h2", null, d.title), square = hidden("", "cal-square");
  const close = button(null, "cal-act", w.close, "Close"), over = (d.last_day || d.day) < today;
  close.append(icon("close"));
  square.dataset.c = colourOf(d);
  words.append(h, ...whenLines(d).map((x) => el("p", null, x)));
  top.append(square, words);
  if (d.place) rest.append(fact("pin", d.place));
  if (club) rest.append(fact("flag", club));
  if (signed) rest.append(fact("check", "You're signed up"));
  acts.append(close);
  box.append(acts, top, rest, msg);
  w.fill(box);
  close.focus();
  const dialog = box.closest("dialog");
  dialog?.classList.add("cal-dlg");
  /* Beside the event, wholly on the page. */
  const place = () => {
    if (!isWide() || !opener?.isConnected || !dialog?.isConnected) return;
    const o = opener.getBoundingClientRect(), wide = dialog.offsetWidth, high = dialog.offsetHeight, gap = 10;
    const x = o.right + gap + wide < innerWidth ? o.right + gap : o.left - gap - wide > 0 ? o.left - gap - wide : Math.max(gap, (innerWidth - wide) / 2);
    dialog.classList.add("is-beside");
    dialog.style.setProperty("--x", `${Math.round(x)}px`);
    dialog.style.setProperty("--y", `${Math.round(Math.max(gap, Math.min(o.top - 40, innerHeight - high - gap)))}px`);
  };
  const link = (text, to, cls = "btn sf-wide") => {
    const a = el("a", cls, text);
    a.href = to;
    return a;
  };
  if (d.what === "ice") rest.append(link("Open Ice", "/"));
  else if (PAGES[d.what]) rest.append(link(PAGES[d.what][0], href(PAGES[d.what][1], d.ref)));
  place();
  if (d.what !== "date") return;
  const r = await gameCall("club_date", { p_id: d.ref }).catch(() => null);
  if (!w.open()) return;
  if (!r?.ok) return void (msg.textContent = r && !r.error ? "This isn't on the calendar any more." : no("signal"));
  if (r.repeats?.after || r.repeats?.last > r.day) rest.append(fact("loop", repeatWords(r.repeats)));
  if (r.details) rest.append(fact("list", el("p", "tm-lines", r.details)));
  if (!r.place && !r.repeats && !r.details) rest.append(fact("flag", kindWord(r.kind)));
  if (over) r.kind !== "registration" && rest.append(link("Who came", href("date", d.ref), "btn btn--plain sf-wide"));
  else rest.append(remindCard({ what: "date", id: r.id, day: r.day, at: r.at, today, remind: r.remind }), oneDate({ what: "date", ref: r.id, title: r.title, day: r.day, last_day: r.last_day, at: r.at, until: r.until, place: r.place }));
  if (can && r.can_edit) {
    const pen = link(null, href("add-date", d.ref), "cal-act"), bin = button(null, "cal-act", async () => {
      bin.disabled = true;
      const gone = await takeOff(bin, r, msg, over);
      bin.disabled = false;
      if (!gone) return;
      w.close();
      changed(r.repeats?.after ? "Removed from the calendar." : `${r.title} is off the calendar.`);
    }, "Remove");
    pen.setAttribute("aria-label", "Change");
    pen.append(icon("pen"));
    bin.append(icon("bin"));
    acts.prepend(pen, bin);
  }
  place();
}
