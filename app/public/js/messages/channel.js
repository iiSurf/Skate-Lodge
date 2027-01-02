/* A channel's people, and making a new one (design/club-channels.jpg, screens 2 and 3). The database decides who may
   (0056_club_channels.sql); a locked channel is never shown, or said to exist, to anyone outside it. */
import { gameCall } from "../account/auto.js";
import { clubNames, called, beside, inFull } from "../club/names.js";
import { clubHead, photoActs } from "../club/faces.js";
import { personDots } from "../safety/menu.js";
import { say } from "./model.js";
import { el, button, jewel, act, sheetOf } from "./el.js";

const AGAIN = "That didn't go through. Try again in a minute.";
const ROLE = { admin: "President", coach: "Coach", skater: "Skater" };
export const roleWords = (p) => (p.role === "admin" ? ROLE.admin : p.title || ROLE[p.role] || "Skater");
export const pill = (p) => el("span", `cl-role cl-role--${p.role !== "admin" && p.title ? "title" : p.role}`, roleWords(p));

/* Someone's place in the club when they have one, and the parts of a small line with a dot between, but none before a pill: it
   stands apart by itself, and on a narrow phone the dot hung at the end of a line. */
const place = (p) => (p.role !== "skater" || p.title ? pill(p) : null);
export const said = (parts) => parts.filter(Boolean).flatMap((x, i) => (i ? [typeof x === "string" ? " · " : " ", x] : [x]));

/* People to tick, from the club's roster, leaving out `not`. picked() gives the names. */
async function choose(club, not, changed) {
  const [r, held] = await Promise.all([gameCall("club_roster", { p_club: club }).catch(() => null), clubNames(club)]);
  if (!r?.ok) return null;
  const rows = r.members.filter((m) => !m.me && !not.includes(m.username)).map((m) => {
    const l = el("label", "ms-pickto"), who = el("span", "sf-who", called(held, m.username)), i = el("input");
    const under = el("span");
    under.append(...said([beside(held, m.username) && m.username, place(m)]));
    who.append(under);
    i.type = "checkbox";
    i.value = m.username;
    i.addEventListener("change", changed);
    l.append(clubHead(m, held), who, i);
    return l;
  });
  return { rows, picked: () => rows.map((x) => x.querySelector("input")).filter((i) => i.checked).map((i) => i.value) };
}

/* #n=club: name it, open or locked, and who's in it. made(chat) goes there. */
export async function drawMake(f, club, { made, here }) {
  const label = el("label", "field"), name = el("input"), top = el("section", "card"), kinds = el("fieldset", "ms-kinds"), invite = el("section", "card ms-to"), msg = el("p", "note"), go = el("button", "btn ms-wide", "Make it");
  name.type = "text";
  name.maxLength = 24;
  name.required = true;
  name.autocomplete = "off";
  name.setAttribute("autocapitalize", "none");
  name.placeholder = "carpools";
  label.append(el("span", null, "The channel's name"), name);
  top.append(label);
  msg.setAttribute("role", "status");
  go.type = "submit";
  let list = null;
  const locked = () => kinds.querySelector("input:checked")?.value === "locked";
  const words = () => {
    const n = list?.picked().length || 0;
    invite.hidden = !locked();
    go.textContent = !locked() || !n ? "Make it" : `Make it, with ${n} ${n === 1 ? "person" : "people"}`;
    msg.textContent = !locked() ? "" : club.open_small || n >= 3 ? "" : "It opens for messages once four people are in it.";
  };
  const kind = (value, icon, title, under) => {
    const l = el("label"), i = el("input");
    i.type = "radio";
    i.name = "ms-kind";
    i.value = value;
    i.checked = value === "open";
    i.addEventListener("change", words);
    l.append(i, jewel(...icon), el("b", null, title), el("small", null, under));
    return l;
  };
  kinds.append(el("legend", "sr", "Who can see it"), kind("open", ["hash", "ice"], "Open", "Everyone in the club"));
  if (club.can_lock) kinds.append(kind("locked", ["lock", "music"], "Locked", "Only people you invite know it's there"));
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    go.disabled = true;
    const r = await gameCall("make_channel", { p_club: club.id, p_name: name.value, p_locked: locked(), p_people: locked() ? list?.picked() || [] : [] }).catch(() => null);
    go.disabled = false;
    if (!here()) return;
    if (!r?.ok) return (msg.textContent = r?.why ? say(r.why) : AGAIN);
    made(r.chat);
  };
  f.replaceChildren(top, kinds, invite, msg, go);
  words();
  if (!club.can_lock) return;
  invite.append(el("h2", "fr-k", "Invite people"));
  list = await choose(club.id, [], words);
  invite.append(...(list?.rows.length ? list.rows : [el("p", "note", list ? "Nobody else is in the club yet." : "The members couldn't be shown. You can invite them once it's made.")]));
}

/* The sheet behind the top of a channel; note says who can read it. changed() reads the channel again; left(words) goes back to the list. */
export async function peopleSheet(chat, opener, { changed, left, note }) {
  const s = sheetOf(opener, "In this channel"), msg = el("p", "note");
  msg.setAttribute("role", "status");
  const sure = (title, note, yes, run, then) => {
    msg.textContent = "";
    const b = button(yes, "btn", async () => {
      b.disabled = true;
      const r = await run().catch(() => null);
      b.disabled = false;
      if (!r?.ok) return (msg.textContent = r?.why ? say(r.why) : AGAIN);
      then();
    }), row = el("div", "sf-btns");
    row.append(button("Cancel", "btn btn--plain", main), b);
    s.fill(el("h2", "ms-more", title), el("p", "note", note), msg, row);
  };
  async function main() {
    const [r, held] = await Promise.all([gameCall("channel_people", { p_chat: chat.id }).catch(() => null), clubNames(chat.club_id)]);
    if (!s.open()) return;
    msg.textContent = "";
    if (!r?.ok) return s.fill(el("h2", "ms-more", "In this channel"), el("p", "note", "Can't reach your account. Try again in a minute."), button("Close", "btn btn--plain ms-wide", s.close));
    const president = r.people.some((p) => p.me && p.role === "admin");
    const rows = r.people.map((p) => {
      const l = el("div", "ms-who-row"), who = el("span", "sf-who", called(held, p.username)), under = el("span");
      under.append(...said([beside(held, p.username) && p.username, p.me && "You", place(p), p.made && "Made this channel"]));
      who.append(under);
      l.append(clubHead(p, held), who);
      if (r.runs && !p.me && p.role !== "admin") l.append(button("Remove", "btn btn--plain btn--small", () => sure(`Remove ${inFull(held, p.username)}?`, "They can't read this channel any more, or see that it's here.", "Remove", () => gameCall("leave_channel", { p_chat: chat.id, p_username: p.username }), () => (changed(), main())), `Remove ${p.username}`));
      /* After a block the database neither names them here nor lets them be removed (leave_channel, 0056), so that is said before. */
      const first = r.runs && p.role !== "admin" ? "They aren't told. To stop them reading this channel, remove them first. Once they're blocked, you can't." : null;
      if (!p.me) l.append(personDots(p.username, inFull(held, p.username), () => [photoActs({ club: chat.club_id, who: p.username, held, president }), { note: first, onDone: () => {
        changed();
        if (s.open()) main();
      } }]));
      return l;
    });
    const h = el("h2", "ms-more", `In this channel · ${r.people.length}`);
    h.tabIndex = -1;
    h.dataset.first = "1"; // not on Remove
    s.fill(h, el("p", "note", note), ...rows,
      r.runs ? act("plus", "ice", "Invite someone", () => add(r.people.map((p) => p.username))) : null,
      chat.locked ? act("out", "coach", "Leave this channel", () => sure("Leave this channel?", r.people.length === 1 ? "You're the last one in it, so it closes." : "You can't read it any more unless someone in it invites you again.", "Leave", () => gameCall("leave_channel", { p_chat: chat.id }), () => (s.close(), left("You left the channel.")))) : null,
      chat.can_delete ? act("bin", "jumplab", "Delete this channel", () => sure(`Delete ${chat.name}?`, "Its messages disappear for everyone. What was written can still be reported for 14 days.", "Delete", () => gameCall("delete_channel", { p_chat: chat.id }), () => (s.close(), left("The channel is deleted.")))) : null,
      act("close", "quiet", "Close", s.close));
  }
  async function add(not) {
    const go = button("Invite", "btn", async () => {
      go.disabled = true;
      const r = await gameCall("add_to_channel", { p_chat: chat.id, p_people: list.picked() }).catch(() => null);
      go.disabled = false;
      if (!r?.ok) return (msg.textContent = r?.why ? say(r.why) : AGAIN);
      changed();
      main();
    });
    const words = () => ((go.disabled = !list?.picked().length), (go.textContent = list?.picked().length > 1 ? `Invite ${list.picked().length}` : "Invite"));
    const list = await choose(chat.club_id, not, () => words());
    if (!s.open()) return;
    words();
    const row = el("div", "sf-btns");
    row.append(button("Back", "btn btn--plain", main), go);
    msg.textContent = list ? "They can read everything written here before." : AGAIN;
    s.fill(el("h2", "ms-more", "Invite people"), ...(list?.rows.length ? list.rows : [el("p", "note", "Everyone in the club is already here.")]), msg, row);
  }
  s.fill(el("h2", "ms-more", "In this channel"), el("p", "note", "Loading…"), button("Close", "btn btn--plain ms-wide", s.close));
  await main();
}
