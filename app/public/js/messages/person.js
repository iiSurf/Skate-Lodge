/* Club members on Messages, and the card behind each one (the owner, 2026-12-24): their picture, their name and a button to
   write to them. Every clubmate has the same button: marking who can't be written to would point out who is under 18 (review,
   2026-12-24). Pressing it asks the database, which has one answer for every reason (chat_with, 0079). Names go on the page as
   text only. */
import { gameCall } from "../account/auto.js";
import { clubNames, called, beside } from "../club/names.js";
import { clubHead, photoActs } from "../club/faces.js";
import { openPersonMenu } from "../safety/menu.js";
import { icon } from "../frame/icons.js";
import { el, button, sheetOf } from "./el.js";
import { pill, said } from "./channel.js";
import { say } from "./model.js";

const AGAIN = "That didn't go through. Try again in a minute.";
const pageOf = (name) => `/friends#u=${encodeURIComponent(name)}`;
/* The president, then titles and coaches, then everyone else by the name that shows, as on the Club page. */
export function inOrder(people, held) {
  const rest = (p) => p.role === "skater" && !p.title, by = (p) => called(held, p.username);
  return [...people.filter((p) => !rest(p)), ...people.filter(rest).sort((a, b) => by(a).localeCompare(by(b), undefined, { sensitivity: "base" }))];
}
const place = (p) => (p.role !== "skater" || p.title ? pill(p) : null);

/* Someone's card. gone(): they were blocked. open(chat): the chat to go to. */
export function personCard(p, opener, { club, president, held, gone, open }) {
  const s = sheetOf(opener, `${p.username}'s card`), face = el("a", "ms-card-pic"), name = el("h2", "ms-card-h", called(held, p.username)), under = el("p", "ms-card-u"), msg = el("p", "note");
  face.href = pageOf(p.username);
  face.setAttribute("aria-label", `${p.username}'s profile`);
  face.append(clubHead(p, held));
  under.append(...said([beside(held, p.username) && p.username, place(p), p.friend && "Friend"]));
  msg.setAttribute("role", "status");
  /* Reported or taken down: off this card, the row behind it and the next card. */
  const down = () => {
    held.photos.ids.delete(p.username);
    for (const x of [face, opener]) x.querySelector(".pd-photo")?.remove();
  };
  const more = button(null, "ms-dots", () => openPersonMenu(p.username, more, photoActs({ club, who: p.username, held, president, down }), { note: president ? "They aren't told if you report or block them." : null, onDone: (what) => what === "block" && (clubNames(club, { fresh: true }), s.close(), gone()) }), `More for ${p.username}`);
  more.append(icon("dots"));
  const big = (pic, words, press) => {
    const b = button(null, "btn ms-wide", async () => {
      b.disabled = true;
      msg.textContent = "";
      if (!(await press(b))) b.disabled = false;
    });
    b.append(icon(pic), el("span", null, words));
    return b;
  };
  const add = () => big("plus", "Add as a friend", async () => {
    const r = await gameCall("ask_friend", { p_username: p.username }).catch(() => null);
    msg.textContent = r?.ok ? `If ${p.username} takes requests, they'll see yours.` : r?.why === "limit" ? say("limit") : AGAIN;
    return r?.ok;
  });
  const main = p.can_message ? big("bubble", "Direct message", async (b) => {
    const r = await gameCall("chat_with", { p_username: p.username }).catch(() => null);
    if (!b.isConnected) return true; // the card was closed meanwhile
    if (r?.ok) return s.close(), open(r.chat), true;
    msg.textContent = !r || r.error ? AGAIN : r.why ? say(r.why) : `${p.username} isn't taking messages from clubmates.`;
    if (r?.ok === false && !r.why && !p.friend) {
      const next = add();
      b.replaceWith(next);
      next.focus({ preventScroll: true });
    }
    return false;
  }) : p.friend ? null : add();
  if (main) main.dataset.first = "1";
  const page = el("a", "btn btn--plain ms-wide", "See profile");
  page.href = pageOf(p.username);
  s.fill(more, face, name, under.childNodes.length ? under : null, main, page, msg);
}

/* The page of everyone in a club. here(): still on the screen. Answers false when it couldn't be read. */
export async function drawPeople(box, club, { here, changed, open }) {
  const [r, held] = await Promise.all([gameCall("club_people", { p_club: club }).catch(() => null), clubNames(club)]);
  if (!here()) return true;
  if (!r || r.error) return false;
  if (!r.ok) return r.why || "gone";
  const president = r.people.some((p) => p.me && p.role === "admin"), all = inOrder(r.people, held), list = el("div", "lk-card ms-people"), msg = el("p", "note"), none = el("p", "ms-people-none", "Nobody by that name.");
  msg.setAttribute("role", "status");
  /* Blocked: they go from the list where it is, so what's typed in "Find someone" and your place in it stay. */
  const gone = (row) => {
    const left = rows.filter((x) => x !== row && !x.hidden && x.tagName === "BUTTON"), next = left.find((x) => rows.indexOf(x) > rows.indexOf(row)) || left.at(-1) || box.querySelector("input");
    rows.splice(rows.indexOf(row), 1);
    row.remove();
    next?.focus();
    changed();
  };
  const rows = all.map((p) => {
    const words = el("span", "lk-words sf-who"), sub = el("small"), row = p.me ? el("div", "lk-ln ms-row") : button(null, "lk-ln ms-row", () => personCard(p, row, { club, president, held, gone: () => gone(row), open }));
    sub.append(...said([beside(held, p.username) && p.username, p.me && "You", place(p)]));
    words.append(el("b", null, called(held, p.username)), ...(sub.childNodes.length ? [sub] : []));
    row.append(clubHead(p, held), words);
    if (!p.me) {
      const can = el("span", "ms-can");
      can.append(icon("bubble"));
      can.hidden = !p.can_message;
      row.append(can);
      row.may = (on) => !p.friend && ((p.can_message = on), (can.hidden = !on));
    }
    row.find = `${called(held, p.username)} ${p.username}`.toLowerCase();
    return row;
  });
  list.append(...rows, none);
  none.hidden = true;
  const out = [];
  if (all.length > 8) {
    const find = el("label", "ms-find"), i = el("input");
    i.type = "search";
    i.placeholder = "Find someone";
    i.autocomplete = "off";
    i.maxLength = 40;
    i.addEventListener("input", () => {
      const typed = i.value.trim().toLowerCase();
      for (const x of rows) x.hidden = Boolean(typed) && !x.find.includes(typed);
      none.hidden = rows.some((x) => !x.hidden);
    });
    find.append(el("span", "sr", "Find someone"), icon("find"), i);
    out.push(find);
  }
  out.push(list);
  if (typeof r.open === "boolean") {
    const l = el("label", "lk-card lk-ln ms-open"), w = el("span", "lk-words"), sw = el("input", "lk-switch");
    w.append(el("b", null, "Clubmates can message me"), el("small", null, "Off: only friends can"));
    sw.type = "checkbox";
    sw.setAttribute("role", "switch");
    sw.checked = r.open;
    sw.addEventListener("change", async () => {
      const on = sw.checked;
      sw.disabled = true;
      const a = await gameCall("set_club_messages", { p_on: on }).catch(() => null);
      sw.disabled = false;
      if (here()) sw.focus({ preventScroll: true });
      if (!a?.ok) return (sw.checked = !on), (msg.textContent = AGAIN);
      msg.textContent = "";
      for (const x of rows) x.may?.(on);
    });
    l.append(w, sw);
    out.push(l, msg);
  }
  box.replaceChildren(...out);
  return true;
}
