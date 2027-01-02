/* Messages (MESSAGES.md; design/messages.jpg, design/club-channels.jpg and screens 6 to 8 of design/friends-pond-chat.jpg,
   approved by the owner 2026-12-22): a club's channels, open and locked, with posts from the club itself, and chats between
   two friends. In the new look since 2026-12-24 (design/new-look-rest-talk.jpg and -desk.jpg). The database decides who sees and writes what (0054_messages.sql, 0056_club_channels.sql). Words and names only ever go on the page as text, and nothing is kept on the phone. */

import { gameCall, signedInAs } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { onWords } from "./account/online.js";
import { headOf } from "./pond/heads.js";
import { clubHead } from "./club/faces.js";
import { ringSweep } from "./coachclip/api.js";
import { inTime, ringPush, clearShown } from "./push.js";
import { alertsCard, forgetCard } from "./messages/alerts.js";
import { ask, readBack } from "./messages/api.js";
import { dayLong, clock, placeOf as teamPlace } from "./team/model.js";
import { drawn, pickAny } from "./messages/emoji.js";
import { REACTIONS, readPlace, placeOf, time, shortWhen, listWhen, lineWords, lineFrom, lookOf, rowsOf, repliesWords, lastReply, say, sayTo, linkOf, inList, toggleList, nextLine, putIn } from "./messages/model.js";
import { el, button, hidden, jewel, act, clockOf, sheetOf, likeIt } from "./messages/el.js";
import { wordsOf as drawWords, photoOf, forgetPhotos, leftOver } from "./messages/words.js";
import { shrink, logoOf } from "./messages/pictures.js";
import { drawMake, peopleSheet, roleWords, pill } from "./messages/channel.js";
import { toUsernames, withNames } from "./messages/atname.js";
import { mentions } from "./messages/mention.js";
import { drawPeople } from "./messages/person.js";
import { besideThread } from "./messages/thread.js";
import { clubNames, forgetNames, called, beside, inFull, calledApart, shortWords, NO_NAMES } from "./club/names.js";
import { wholeYears } from "./util.js";
import { isWide, WIDE, sayUnread, resetSide, askOnce } from "./frame/side.js";
import { storedSession } from "./frame/cloud.js";
import { icon } from "./frame/icons.js";

const $ = (id) => document.getElementById(id);
const VIEWS = ["list", "chat", "people", "make", "forward", "report"];
const EMOJI = Object.fromEntries(REACTIONS.map(([k, e]) => [k, e])), NAMES = Object.fromEntries(REACTIONS.map(([k, , n]) => [k, n]));
const CLOSED = "You can't open this chat. You may have left the club, or you aren't friends any more.";
const OFF = "Messages are switched off for now. Nothing is lost.";
for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
const TROUBLE = "Can't reach your account. This is how it looked a moment ago.";

let chats = null; // my_chats, the newest answer
let lines = new Map(), listNames = new Map(); // each chat's newest message, and the names in each club, for the list
let held = NO_NAMES; // the names in the open channel's club (0064); a chat between friends has none
let mate = NO_NAMES; // and in the club shared with the clubmate whose chat is open (0079)
let now = {}; // where the page is: readPlace's answer
let chat = null; // the open chat: { id, name, with, can_write, … }
let shown = [], root = null, people = {}, more = false, stamp = null, last = 0, read = 0, newIn = [], deletedOnes = []; // what's on the page
let behind = null, wasY = 0; // the chat as it was while one of its threads has the page, for coming back to the same message (the owner, 2026-12-26)
let keepY = 0; // where the chat was, for coming back from Forward or Report
let drawnOn = ""; // the day the open chat was last read: "Today" and "Yesterday" are worked out then
let turn = 0; // goes up with every move, so a late answer never lands on another chat

/* A wide window keeps the list beside the chat, and with room for a third column a thread opens beside it too
   (design/desktop/4-messages.jpg, 2026-12-22). now.side is that thread; now.thread is still a thread on its own. */
const ROOMY = "(min-width: 1240px)";
const roomy = () => typeof matchMedia === "function" && matchMedia(ROOMY).matches;
let left = null, alone = null; // the list's column; a thread asked to open on its own
const side = besideThread({
  row: (m, next) => row(m, next, true),
  known: (m) => [people[m.from], held.names.get(m.from), namedIn(m), chat ? roleOf(m) : ""],
  learn: (p) => Object.assign(people, p),
  where: () => (chat ? (chat.with ? `With ${chat.with}` : chatTitle(chat)) : ""),
  who: () => (chat?.with ? `Only you and ${chat.with}` : chat ? `Everyone in ${chatTitle(chat)} can read this` : ""),
  close: () => (chat ? (location.hash = placeOf({ chat: chat.id })) : closeSide()),
  wide: async () => {
    alone = now.side;
    await move();
    $("ms-h").focus({ preventScroll: true });
    if (!$("ms-write").hidden) toolsOpen(true);
  },
  draft: (at) => draftOf(at.chat, at.thread),
  /* Read in the pane: its "new replies" line goes, and the counts are asked for again. */
  read: (thread) => {
    if (!newIn.some((x) => x.id === thread)) return;
    newIn = newIn.filter((x) => x.id !== thread);
    if (chat && !$("chat").hidden) draw();
    loadChats();
  },
  /* Opened wide, or closed, while it was on its way. The pane reads its own thread. */
  sent: (d, r) => {
    if (![...drafts.values()].includes(d)) return;
    if (d === draft) fillBox();
    if (r.ok) return chat && refresh({});
    if (d === draft && !$("chat").hidden) $("ms-msg").textContent = say(r.why);
    else if (!side.shows(d)) $($("chat").hidden ? "ms-said" : "ms-msg").textContent = "Your reply didn't go through. It's still in the box in its thread.";
  },
  mine: () => stillMe(),
  awake: () => awake(),
  out: (text) => outWords(text),
  people: async () => (chat && !chat.with ? everyone() : []),
  held: () => held,
});
$("main").append(side.box);
/* Nothing of a thread stays beside a list or a form: blocked, left, deleted or shut (review, 2026-12-23). */
const closeSide = () => {
  side.clear();
  sided(false);
};
/* The column beside the chat makes it narrower, and so longer: the end stays the end, and a line being read stays on the screen. On Back and Forward
   the browser has already placed the page. */
let stepped = true;
const sided = (on) => {
  if (document.body.classList.contains("ms-sided") === on) return;
  const end = nearEnd(), at = [...$("ms-log").children].find((n) => n.getBoundingClientRect().bottom > 100), y = at?.getBoundingClientRect().top;
  document.body.classList.toggle("ms-sided", on);
  if ($("chat").hidden) return;
  if (end) toEnd();
  else if (at && stepped) window.scrollBy(0, at.getBoundingClientRect().top - y);
};
const column = () => {
  const on = isWide();
  document.body.classList.toggle("ms-cols", on);
  if (on === Boolean(left)) return;
  if (!on) {
    left.replaceWith($("list")); // taken out of the column as it's put in its place
    left = null;
    return;
  }
  left = el("div", "ms-left");
  const find = el("label", "ms-find"), box = el("input");
  box.type = "search";
  box.placeholder = "Find a chat";
  box.autocomplete = "off";
  box.maxLength = 40;
  box.addEventListener("input", sift);
  find.append(el("span", "sr", "Find a chat"), icon("find"), box);
  const list = $("list");
  list.replaceWith(left);
  left.append(el("h2", null, "Messages"), find, list);
};
/* Find a chat: only what's already in the list, by name. */
function sift() {
  const typed = (left?.querySelector(".ms-find input").value || "").trim().toLowerCase();
  for (const a of $("list").querySelectorAll("a.ms-row, .ms-closed .ms-row")) a.hidden = Boolean(typed) && !a.querySelector(".sf-who b").textContent.toLowerCase().includes(typed);
  for (const c of $("list").querySelectorAll(".ms-group")) c.hidden = Boolean(typed) && ![...c.querySelectorAll(".ms-row")].some((a) => !a.hidden);
}

const head = (over, title, back = null) => {
  document.body.classList.toggle("ms-alone", Boolean(now.thread));
  $("ms-over").textContent = over || "";
  $("ms-over").classList.remove("ms-on");
  $("ms-h").textContent = title;
  $("ms-jewel").replaceChildren();
  $("ms-faces").replaceChildren();
  $("ms-back").hidden = !back;
  if (back) $("ms-back").href = back;
};
const show = (view) => {
  /* Nothing of a chat stays on the page once it's left. */
  if (view === "list" || view === "make" || view === "people") {
    closeSide();
    forgetPhotos();
    $("ms-log").replaceChildren();
    $("ms-people").hidden = true;
    shown = [];
    root = behind = null;
  }
  $("loading").hidden = Boolean(view);
  $("need").hidden = true;
  for (const v of VIEWS) $(v).hidden = v !== view && !(v === "list" && left && chats);
  $("ms-ons").hidden = view !== "list" || Boolean(left) || !$("ms-ons").children.length;
  document.body.classList.toggle("ms-none", view === "list");
  document.body.classList.toggle("ms-in", view === "chat");
  $("ms-foot").hidden = view !== "list";
};
const channelName = (n) => `# ${n}`;
const chatTitle = (c) => (c.with ? c.with : c.locked ? c.name : channelName(c.name));
/* The club as it signs its posts: its short name and logo. */
const clubName = () => chat?.sign?.name || "The club";
const clubLogo = () => logoOf(chat.sign, chat.club_id, () => ask("logo", { club: chat.club_id }));

/* Nothing came: signed out, or no signal, a paused account, no username. */
function cantOpen() {
  $("loading").hidden = true;
  return explainNeed({ failed: Boolean(signedInAs()) });
}

/* Who this page is showing things to. Signed out, or signed in as someone else, in another tab: nothing of theirs stays
   here, half-written words included (sweep, 2026-12-23). Read on this device alone, so losing the signal clears nothing. */
const skater = () => {
  const s = storedSession();
  return s?.ready ? s.user : null;
};
let owner = skater();
const plainBox = $("ms-words").getAttribute("aria-label"); // before it names a chat
const needCard = $("need").cloneNode(true); // its own words, before any "no signal" ones
function stillMe() {
  const is = skater();
  if (is === owner) return true;
  const had = owner;
  owner = is;
  forgetNames();
  held = mate = NO_NAMES;
  if (!had) return true; // signed in since: nothing was here
  turn++;
  line = Promise.resolve();
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  closeSide();
  now = {};
  chat = chats = names = alone = stamp = roster = behind = null;
  lines = new Map();
  forgetCard();
  listNames = new Map();
  newIn = [];
  people = {};
  deletedOnes = [];
  sessionNote = "";
  drafts.clear();
  draft = EMPTY();
  head("", "Messages");
  show("list");
  fillBox();
  $("ms-ons").hidden = true;
  toolsOpen(false);
  for (const id of ["ms-ons", "list", "people", "make", "forward", "report", "ms-unseen", "ms-lock", "ms-hint", "ms-shut", "ms-said", "ms-msg", "ms-names", "ms-names-said", "ms-as"]) $(id).replaceChildren();
  $("ms-as").sign = null;
  $("ms-words").placeholder = "";
  $("ms-words").setAttribute("aria-label", plainBox);
  $("list").hidden = $("ms-foot").hidden = true;
  if (left) left.querySelector(".ms-find input").value = "";
  history.replaceState(null, "", "/messages");
  resetSide();
  $("need").replaceWith(needCard.cloneNode(true));
  if (is) move();
  else explainNeed();
  return false;
}
window.addEventListener("storage", (e) => (!e.key || e.key.startsWith("sb-")) && stillMe());
window.addEventListener("pageshow", (e) => e.persisted && stillMe());

async function loadChats() {
  /* Always asked again here; the side menu uses the same answer and doesn't ask for its own (2027-01-01). */
  const who = owner, r = await inTime(askOnce("chats", () => gameCall("my_chats"), { ms: 0 }), 15000).catch(() => ({ error: true }));
  if (!stillMe() || (who && who !== owner)) return null;
  if (r && !r.error) {
    chats = r;
    listed = Date.now();
    if (left) fillList();
    else sayUnread(chats);
    if (r.on !== false && (left || !$("list").hidden || !now.chat)) loadLines();
  }
  return r;
}
/* The newest line of every chat (0069), read after the list is up, so it never waits for them. Until a database has it, or
   with no signal, the rows show what they always did. */
let reading = false, again = false;
async function loadLines() {
  if (reading) return void (again = true);
  reading = true;
  const who = owner, r = await ask("lines").catch(() => null);
  const clubs = r?.ok ? (chats?.clubs || []).filter((c) => c.channels.some((x) => r.lines.some((l) => l.chat === x.id && (!l.mine || l.words?.includes("@"))))) : [];
  const got = await Promise.all(clubs.map(async (c) => [c.id, await clubNames(c.id)]));
  reading = false;
  if (again) return (again = false), loadLines(); // something was blocked or deleted meanwhile
  if (!stillMe() || who !== owner || !r?.ok || !chats) return;
  lines = new Map(r.lines.map((l) => [l.chat, l]));
  if (chat) freshLine(false);
  listNames = new Map(got);
  if (!$("list").hidden) fillList();
}
/* The open chat's own newest line, from its page. Against lines that have just come, only when the page's is newer. */
function freshLine(justRead = true) {
  if (now.thread || !chat) return;
  const l = lineFrom(chat, shown), was = lines.get(chat.id);
  if (!l && justRead && was && !more) {
    lines.delete(chat.id);
    if (left && chats) fillList();
  }
  if (!l || (!justRead && was && new Date(was.at) >= new Date(l.at)) || JSON.stringify(was) === JSON.stringify(l)) return;
  lines.set(chat.id, l);
  if (justRead && left && chats) fillList();
}
/* Blocked or deleted: those words leave the list at once, everywhere they were the newest, and what's newest now is read. */
function dropLines(gone) {
  for (const [k, l] of lines) if (gone(l)) lines.delete(k);
  if (behind) behind.shown = behind.shown.filter((m) => !gone(m));
  if (left && chats) fillList();
  loadLines();
}

/* ---------- the list ---------- */

async function openList(said = "") {
  const mine = turn;
  closeSide();
  if (said !== null) $("ms-said").textContent = said;
  if (chats) drawList();
  looked = Date.now(); // the next look is half a minute from now, not a second
  const r = await loadChats();
  if (mine !== turn) return;
  if (!r || r.error) {
    if (chats) return ($("ms-said").textContent = TROUBLE);
    return cantOpen();
  }
  if ($("ms-said").textContent === TROUBLE) $("ms-said").textContent = "";
  drawList();
}

const badge = (n) => {
  const b = el("span", "lk-n ms-n", n > 99 ? "99+" : String(n));
  b.append(el("span", "sr", " new"));
  return b;
};
const head2 = (title, link = null) => {
  const h = el("div", "lk-h");
  h.append(el("h2", null, title), ...(link ? [link] : []));
  return h;
};
/* Who you can write to, whoever is on first. */
const writable = () => (chats?.friends || []).filter((f) => f.can_write).sort((a, b) => (b.on?.step === "now") - (a.on?.step === "now"));
const friendPlace = (f) => (f.chat ? placeOf({ chat: f.chat }) : `#u=${f.username}`);
function drawList() {
  if (left) head("", chats.on === false ? "Messages" : "Pick a chat");
  else head("", "Messages");
  show("list");
  fillList();
}
/* Which link or button of the list this is, once it has been drawn again. */
const nameOf = (x) => x.getAttribute("href") || x.getAttribute("aria-label") || x.textContent;
const namesIn = (club) => listNames.get(club) || (club && club === chat?.club_id ? held : NO_NAMES);
function fillList() {
  if (left) $("list").hidden = false;
  sayUnread(chats);
  const held = document.activeElement?.closest?.("#list :is(a, button, summary), #ms-ons :is(a, button)"), at = held && nameOf(held), inBand = Boolean(held?.closest("#ms-ons"));
  if (chats.on === false) return $("list").replaceChildren(el("p", "card", OFF));
  const out = [], ring = alertsCard(() => chats && ($("list").hidden || fillList()));
  if (ring) out.push(ring);
  const row = (href, name, n, picture, chatId, { said = null, on = false, club = null } = {}) => {
    const a = el("a", `lk-ln ms-row${n ? " is-new" : ""}`), l = chatId && lines.get(chatId), names = namesIn(club);
    a.href = href;
    const who = el("span", "lk-words sf-who"), end = el("span", "ms-end"), line = l ? lineWords(l.words ? { ...l, words: withNames(l.words, names) } : l, { name: (u) => shortWords(names, u), dm: !club }) : said;
    who.append(el("b", null, name));
    if (line) {
      const words = el("small", !l && on ? "is-on" : null, line);
      if (l?.official) words.prepend(el("span", "ms-official", "Official"), " ");
      who.append(words);
    }
    if (l) end.append(clockOf(l.at, listWhen(l.at), shortWhen(l.at)));
    if (n) end.append(badge(n));
    a.append(picture, who, end);
    if (left && ((now.chat && href === placeOf({ chat: now.chat })) || (now.people && href === `#m=${now.people}`))) a.setAttribute("aria-current", "page");
    return a;
  };
  const group = (title, link, ...rows) => {
    const c = el("section", "ms-group"), card = el("div", "lk-card");
    card.append(...rows);
    c.append(head2(title, link), card);
    return c;
  };
  for (const c of chats.clubs || []) {
    const make = el("a", null, left ? "New" : "New channel");
    make.href = `#n=${c.id}`;
    if (left) make.setAttribute("aria-label", `New channel in ${c.name}`);
    const all = row(`#m=${c.id}`, "Club members", 0, jewel("people", "friends"), null, { said: c.people ? peopleWords(c.people) : "Write to someone" });
    all.append(icon("go"));
    out.push(group(wholeYears(c.name), make, all, ...c.channels.map((x) => row(placeOf({ chat: x.id }), x.name, x.new, jewel(...lookOf(x)), x.id, { said: x.locked ? "Only people invited" : x.main ? "Everyone in the club" : null, club: c.id }))));
  }
  const friends = (chats.friends || []).filter((f) => f.can_write || f.chat);
  const dms = friends.map((f) => {
    const on = f.on?.step === "now";
    return row(friendPlace(f), f.username, f.new, headOf(f, on), f.chat, { said: f.club ? "In your club" : onWords(f.on) || "Say hi", on });
  });
  if (!friends.length) {
    const p = el("p", "ms-nobody", chats.clubs?.length ? "Pick someone in Club members, or add a friend." : "Friends can message each other if both are 18 or over, or both are under 18."), a = el("a", "btn", "Your friends");
    a.href = "/friends";
    p.append(a);
    dms.push(p);
  }
  out.push(group("Direct messages", null, ...dms));
  if (chats.closed?.length || chats.closed_channels?.length) {
    const c = el("details", "ms-closed");
    c.open = Boolean($("list").querySelector(".ms-closed[open]"));
    const gone = (n, open) => {
      const l = el("div", "ms-row"), who = el("span", "sf-who");
      who.append(el("b", null, n));
      l.append(who, button("Report", "btn btn--plain btn--small", (e) => open(e.currentTarget), `Report ${n}`));
      return l;
    };
    c.append(el("summary", null, "Closed chats"), el("p", "note", "You can't read these any more, but you can still report what was written: for 60 days after a friendship ends, and 14 after a channel is deleted or you leave its club."),
      ...(chats.closed || []).map((n) => gone(n, (from) => closedSheet(n, from))),
      ...(chats.closed_channels || []).map((x) => gone(`${channelName(x.name)} · ${x.club}`, (from) => closedSheet(`${channelName(x.name)} · ${x.club}`, from, x))));
    out.push(c);
  }
  $("list").replaceChildren(...out);
  fillBand();
  if (at) [...(inBand ? $("ms-ons") : $("list")).querySelectorAll("a, button, summary")].find((x) => nameOf(x) === at)?.focus({ preventScroll: true });
  if (left) sift();
}
/* The faces at the top of the list on a phone: a new message, then your friends, whoever is on first. */
function fillBand() {
  const band = $("ms-ons"), people = left ? [] : writable().slice(0, 12), clubs = chats.clubs || [];
  if (left || (!people.length && !clubs.length)) {
    band.replaceChildren();
    return (band.hidden = true);
  }
  /* The list may be drawn again under the sheet: closing it goes to the button that's there now. */
  const plus = button(null, "ms-on1", () => newSheet({ focus: (o) => $("ms-ons").querySelector("button")?.focus(o) })), ring = hidden(null, "ms-new");
  ring.append(icon("plus"));
  plus.append(ring, el("span", null, "New"));
  band.replaceChildren(plus, ...people.map((f) => {
    const on = f.on?.step === "now", a = el("a", "ms-on1");
    a.href = friendPlace(f);
    a.setAttribute("aria-label", `Message ${f.username}${on ? ", online now" : ""}`);
    a.append(headOf(f, on), hidden(f.username, "ms-on1-n"));
    return a;
  }));
  band.hidden = $("list").hidden;
}
/* "New": someone to write to, or a channel to make. */
function newSheet(opener) {
  const s = sheetOf(opener, "New message"), go = (href) => {
    s.close();
    location.hash = href;
  };
  const people = writable().map((f) => {
    const b = button(null, "ms-act", () => go(friendPlace(f)));
    b.append(headOf(f, f.on?.step === "now"), el("span", null, f.username));
    return b;
  });
  const clubs = (chats?.clubs || []).map((c) => act("people", "friends", chats.clubs.length > 1 ? `Someone in ${c.name}` : "Someone in the club", () => go(`#m=${c.id}`)));
  s.fill(el("h2", "ms-more", "New message"), ...clubs, ...(chats?.clubs || []).map((c) => act("hash", "ice", chats.clubs.length > 1 ? `New channel in ${c.name}` : "New channel", () => go(`#n=${c.id}`))), ...people);
}

/* Reporting someone whose chat with you has closed. */
function closedSheet(name, opener, channel = null) {
  const d = el("dialog", "bell-sheet ms-sheet"), f = el("form", "bell-in"), why = el("fieldset", "ms-to"), msg = el("p", "note", `Skate Lodge opens the last 10 messages they wrote ${channel ? "there" : "to you"}, and nothing else. They're blocked too, and aren't told.`), row = el("div", "sf-btns"), go = el("button", "btn", "Send report");
  d.setAttribute("aria-labelledby", "ms-closed-h");
  const h = el("h2", "ms-more", `Report ${name}`);
  h.id = "ms-closed-h";
  why.append(el("legend", "fr-k", "What's wrong?"), ...REASONS.map(([v, t]) => tick("radio", t, v)[0]));
  msg.setAttribute("role", "status");
  go.type = "submit";
  row.append(button("Cancel", "btn btn--plain", () => d.close()), go);
  const pick = channel ? el("select") : null, who = channel ? el("label", "field") : null;
  if (channel) {
    pick.required = true;
    pick.append(new Option("Choose a person", ""), ...channel.who.map((n) => new Option(n, n)));
    who.append(el("span", null, "Who wrote it?"), pick);
  }
  f.append(...[el("div", "bell-grab"), h, who, why, msg, row].filter(Boolean));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    go.disabled = true;
    const about = pick?.value || name, mine = turn;
    const r = await gameCall("report_closed_chat", { p_username: about, p_chat: channel?.id ?? null, p_reason: f.querySelector('input[name="ms-why"]:checked')?.value }).catch(() => null);
    go.disabled = false;
    if (!r?.ok) return (msg.textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
    ringSweep();
    d.close();
    if (!stillMe() || mine !== turn) return; // signed out, or somewhere else by now
    $("ms-said").textContent = `Thank you. Your report about ${about} went to Skate Lodge.`;
  });
  d.append(f);
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    d.remove();
    opener.focus();
  });
  document.body.append(d);
  d.showModal();
}

async function openMake() {
  const mine = turn;
  show(null);
  if (!chats) await loadChats();
  if (mine !== turn) return;
  if (!chats) return cantOpen();
  const club = chats.clubs?.find((c) => c.id === now.make);
  if (!club) return location.replace("/messages");
  head(club.name, "New channel", "/messages");
  show("make");
  window.scrollTo(0, 0);
  drawMake($("make"), club, { here: () => mine === turn, made: (id) => ((chats = null), swap(placeOf({ chat: id }))) });
  $("make").querySelector("input")?.focus();
}

/* Everyone in a club, each with a card to write to them from (messages/person.js). */
async function openPeople() {
  const mine = turn, club = now.people, here = () => mine === turn && stillMe();
  const name = () => chats?.clubs?.find((c) => c.id === club)?.name || "";
  $("ms-said").textContent = "";
  if (left && chats) head(name(), "Club members", "/messages"), show("people");
  else show(null), head(name(), "Club members", "/messages");
  window.scrollTo(0, 0);
  const asked = chats ? null : loadChats();
  /* Another club's people never wait under this one's name (review, 2026-12-24). */
  if ($("people").club !== club) $("people").replaceChildren();
  const r = await drawPeople($("people"), club, { here, changed: () => here() && loadChats(), open: (id) => here() && (location.hash = placeOf({ chat: id })) });
  if (here() && r === true) $("people").club = club;
  await asked;
  if (!here()) return;
  if (r === false && !$("people").children.length) return cantOpen();
  if (typeof r === "string") {
    history.replaceState(null, "", "/messages");
    turn++;
    now = {};
    return openList(r === "off" ? OFF : "You aren't in that club any more.");
  }
  head(name(), "Club members", "/messages");
  show("people");
  if (left && chats) fillList();
}

/* ---------- a chat, or one of its threads ---------- */

let finding = -1; // the turn that is already asking
async function openFriend(name) {
  const mine = turn;
  if (finding === mine) return;
  finding = mine;
  const r = await inTime(gameCall("chat_with", { p_username: name }), 15000).catch(() => ({ error: true }));
  if (finding === mine) finding = -1;
  if (!stillMe() || mine !== turn) return;
  if (!r || r.error) return cantOpen();
  if (!r.ok) {
    history.replaceState(null, "", "/messages");
    now = {};
    return openList(r.why === "off" ? OFF : r.why === "ages" ? "Messages are only between friends who are both 18 or over, or both under 18." : r.why ? say(r.why) : "You can message your friends, and clubmates who take messages.");
  }
  history.replaceState(history.state, "", `/messages${placeOf({ chat: r.chat })}`);
  now = placeHere();
  openChat().then(besideIt);
}

/* What the list already knows about a chat, for its name before it loads. */
function known(id) {
  for (const c of chats?.clubs || []) for (const x of c.channels) if (x.id === id) return { ...x, club: c.name, club_id: c.id };
  const f = chats?.friends?.find((x) => x.chat === id);
  return f ? { id, with: f.username, can_write: f.can_write } : null;
}

async function openChat() {
  const mine = turn;
  chat = null;
  shown = [];
  root = null;
  people = {};
  held = mate = NO_NAMES;
  stamp = null;
  last = read = 0;
  $("ms-log").replaceChildren();
  $("ms-people").hidden = true;
  if (!behind) forgetPhotos();
  $("ms-said").textContent = $("ms-msg").textContent = "";
  /* Nothing of the last chat stays while this one loads: words typed then went to the wrong place (review, 2026-12-22). */
  const k = known(now.chat);
  if (now.thread) head(k ? chatTitle(k) : "", "Replies", placeOf({ chat: now.chat }));
  else {
    head("", k ? k.with || k.name : "Messages", "/messages");
    if (k) $("ms-jewel").append(faceOf(k));
  }
  show(null);
  if (left && chats) fillList();
  roster = null;
  toolsOpen(false);
  useDraft();
  if (!chats) loadChats().then(() => mine === turn && chat && dress());
  await refresh({ first: true });
  if (mine === turn && chat && !chat.with) everyone();
}
/* A thread with the page to itself, and back (the owner, 2026-12-26: Back went to the newest message). The chat is kept as it was, and comes
   back at once with the thread's message where it was on the screen, or the first line in sight when that one wasn't. */
const lineOf = (id) => [...$("ms-log").children].find((n) => n.dataset.key === id);
function leaveBehind(id) {
  const top = (n) => n.getBoundingClientRect().top + window.scrollY - wasY, sees = (n) => n && top(n) + n.offsetHeight > 90 && top(n) < tall() - 60;
  const at = [lineOf(id), ...$("ms-log").children].find((n) => sees(n) && n.classList.contains("ms-m"));
  behind = { chat, shown, root, people, held, mate, stamp, more, last, read, newIn, roster, names, nodes: [...$("ms-log").children], y: wasY, end: bottom() - tall() - wasY < 4, key: at?.dataset.key, top: at && top(at) };
}
function comeBack(thread) {
  const b = behind;
  ({ chat, shown, root, people, held, mate, stamp, more, last, read, roster, names } = b);
  behind = null;
  newIn = b.newIn.filter((t) => t.id !== thread);
  const asked = names;
  $("ms-said").textContent = $("ms-msg").textContent = "";
  $("ms-log").replaceChildren(...b.nodes);
  show("chat");
  if (left && chats) fillList();
  toolsOpen(false);
  useDraft();
  names = asked;
  draw();
  if (b.end) return toEnd();
  window.scrollTo(0, b.y);
  const at = b.key && lineOf(b.key);
  if (at) window.scrollBy(0, at.getBoundingClientRect().top - b.top);
}
window.addEventListener("scroll", () => (wasY = window.scrollY), { passive: true }); // heard a moment later than Back and Forward move the page
/* A chat's picture: the friend's face, or the channel's tile. */
const friendOf = (c) => c.with && chats?.friends?.find((x) => x.username === c.with);
const faceOf = (c) => (c.with ? headOf(friendOf(c) || personOf(c.with), friendOf(c)?.on?.step === "now") : jewel(...lookOf(c)));

/* Who is in the open channel: how many, their faces at the top, and who is its president. Asked once each time it opens. */
let roster = null; // { chat, people }, once it has come
function everyone(fresh = false) {
  if (!chat || chat.with) return Promise.resolve([]);
  if (names && !fresh) return names;
  const id = chat.id;
  const asked = gameCall("channel_people", { p_chat: id }).then((r) => (r?.ok && Array.isArray(r.people) ? r.people : []), () => []);
  names = asked;
  asked.then((all) => {
    if (!all.length && names === asked) names = null; // didn't come: the next look tries again
    if (!all.length || chat?.id !== id || !stillMe()) return; // a thread opened meanwhile is still this channel
    roster = { chat: id, people: all };
    if (!$("chat").hidden) draw();
    side.redraw();
  });
  return asked;
}
/* Someone was blocked in a channel: their photo and name go from its top and from who can be named, not only their messages. */
async function hideFrom() {
  if (chat?.club_id) await Promise.all([clubNames(chat.club_id, { fresh: true }), everyone(true)]);
  return refresh();
}
const inRoster = (name) => (roster && roster.chat === chat?.id ? roster.people.find((p) => p.username === name) : null);

/* An iPhone lays its keyboard over the page, then scrolls the page's visible part (visualViewport) down behind it, so the box hid
   behind the keys or the chat went off the top. While the keys are up the chat is shorter by their height (--keys, messages.css),
   and the box stays right above them (--keys-lift: what the phone hasn't scrolled by itself yet). clientHeight, not innerHeight, which
   an iPhone shrinks only sometimes. */
const seen = window.visualViewport;
let keys = 0, room = 0;
const tall = () => (keys ? seen.height : document.documentElement.clientHeight);
const bottom = () => (keys ? document.querySelector("main").getBoundingClientRect().bottom + window.scrollY : document.documentElement.scrollHeight);
const nearEnd = () => window.scrollY + tall() >= bottom() - 160;
/* To the exact end: told to go past it, an iPhone sometimes stays there, with the write box floating halfway up. */
const toEnd = () => window.scrollTo(0, Math.max(0, bottom() - tall()));
function keysUp() {
  const writing = $("ms-write").contains(document.activeElement) && seen.scale < 1.05;
  const now = writing ? Math.round(document.documentElement.clientHeight - seen.height) : 0, up = now > 120 ? now : 0, put = (k, v) => document.body.style.setProperty(k, `${v}px`);
  if (up !== keys) {
    const end = !keys || nearEnd();
    keys = up;
    put("--keys", up);
    if (!up) put("--keys-pad", (room = 0));
    if (end && !$("chat").hidden) toEnd();
  }
  put("--keys-lift", Math.max(0, Math.round(keys - (keys && seen.offsetTop))));
  /* The phone slides the page up a little behind the clock too, so the name comes down by as much, and the chat's
     first line leaves it that room for as long as the keys are up (2026-12-26). */
  const slid = keys ? Math.max(0, Math.round(seen.offsetTop)) : 0, more = Math.min(slid, 60);
  put("--keys-top", slid);
  if (more > room) {
    const end = nearEnd();
    put("--keys-pad", (room = more));
    if (end && !$("chat").hidden) toEnd();
  }
}
if (seen) {
  for (const e of ["resize", "scroll"]) seen.addEventListener(e, keysUp);
  $("ms-write").addEventListener("focusout", () => setTimeout(keysUp, 300));
}

/* One look at a time, in the order asked for. Leaving a chat starts a new line. */
let line = Promise.resolve();
const inLine = (f) => (line = line.then(f, f));
const refresh = (opts) => {
  if (side.open && !opts) side.refresh();
  return inLine(() => load(opts));
};

async function load({ first = !chat, stay = false } = {}) {
  /* Everything on the page is read again, back to its oldest message, so nothing deleted stays and nothing is skipped. */
  const club = chat?.club_id ?? known(now.chat)?.club_id;
  if (club) clubNames(club); // asked for beside the messages, not after them
  const mine = turn, r = await readBack({ chat: now.chat, thread: now.thread || null }, shown);
  const names = r.ok && r.chat.club_id ? await clubNames(r.chat.club_id, { wanted: Object.keys(r.people || {}) }) : NO_NAMES;
  const theirs = r.ok && r.chat.mate ? await clubNames(r.chat.mate, { wanted: [r.chat.with] }) : NO_NAMES;
  if (!stillMe() || mine !== turn) return false;
  if (!r.ok) {
    /* No signal while a chat is open: it stays as it was, and the next look tries again. */
    if (r.why && r.why !== "off") {
      if (first) cantOpen();
      return false;
    }
    turn++;
    now = {};
    for (const d of document.querySelectorAll("dialog[open]")) d.close(); // its buttons are about a chat that's gone
    chat = null;
    history.replaceState(null, "", "/messages");
    openList(r.why === "off" ? OFF : CLOSED);
    return false;
  }
  const end = first || (stay ? bottom() - tall() - window.scrollY < 4 : nearEnd());
  const line1 = stay && !end && [...$("ms-log").children].find((n) => n.getBoundingClientRect().bottom > 90), top1 = line1 && line1.getBoundingClientRect().top;
  drawnOn = new Date().toDateString();
  chat = r.chat;
  chat.deleted = Boolean(r.deleted);
  held = names;
  mate = theirs;
  stamp = r.stamp;
  root = r.root;
  shown = r.messages;
  more = r.more;
  last = r.last;
  newIn = r.threads || [];
  Object.assign(people, r.people);
  if (now.forward || now.report) return true;
  show("chat");
  draw();
  if (end) toEnd();
  else if (line1) {
    const n = lineOf(line1.dataset.key);
    if (n) window.scrollBy(0, n.getBoundingClientRect().top - top1);
  }
  freshLine();
  markRead();
  return true;
}

/* Said to the server once it has really been on the screen; asked again if it didn't get through. */
async function markRead() {
  if (!chat || !awake() || last <= read || now.forward || now.report) return;
  const mine = turn, n = last, r = await gameCall("mark_chat_read", { p_chat: chat.id, p_seq: n, p_thread: now.thread || null }).catch(() => null);
  if (mine === turn && r?.ok) {
    read = Math.max(read, n);
    /* Read here, so its number in the list and the menu goes too: all but the new replies still in its threads. The page is
       told of five threads at most, so with that many, or after reading a thread on its own page, the counts are asked for
       again (the sweep, 2026-12-25). */
    if (!chats) return void loadChats();
    const k = [...(chats.clubs || []).flatMap((c) => c.channels), ...(chats.friends || [])].find((x) => (x.chat ?? x.id) === chat?.id);
    if (!k?.new) return;
    if (now.thread || newIn.length > 4) return void loadChats();
    k.new = newIn.reduce((sum, t) => sum + t.n, 0);
    left ? fillList() : sayUnread(chats);
  }
}

const peopleWords = (n) => `${n} ${n === 1 ? "person" : "people"}`;
function dress() {
  if (now.thread) return head(chatTitle(chat), "Replies", placeOf({ chat: chat.id })), ($("ms-people").hidden = true);
  const f = friendOf(chat), all = roster?.chat === chat.id ? roster.people : [], n = chat.locked ? chat.people : all.length;
  /* Whoever wrote last comes first, then the rest of the channel. */
  const wrote = [...new Set(shown.map((m) => !m.gone && !m.official && !m.mine && m.from).filter(Boolean).reverse())].map((u) => inRoster(u) || personOf(u));
  const some = [...wrote, ...all.filter((p) => !p.me && !wrote.some((w) => w.username === p.username))].slice(0, 4);
  const sign = JSON.stringify([chat.id, chat.with, chat.name, chat.locked, n, f, all.length, some.map((p) => p.username), Object.keys(people), [...(held.photos?.ids || [])]]);
  /* The faces are drawn again only when they change, so they don't blink. */
  const same = $("ms-jewel").sign === sign && $("ms-jewel").children.length, pic = [...$("ms-jewel").children], faces = [...$("ms-faces").children];
  head(chat.mate ? [mate.names.get(chat.with), chats?.clubs?.find((c) => c.id === chat.mate)?.name || "In your club"].filter(Boolean).join(" · ") : chat.with ? onWords(f?.on) || "Friend" : n ? peopleWords(n) : chat.club, chat.with || chat.name, "/messages");
  if (same) {
    $("ms-jewel").replaceChildren(...pic);
    $("ms-faces").replaceChildren(...faces);
  } else {
    $("ms-jewel").replaceChildren(faceOf(chat));
    $("ms-faces").replaceChildren(...(chat.with ? [] : some.map((p) => clubHead(p, held))));
    $("ms-jewel").sign = sign;
  }
  $("ms-people").hidden = false;
  $("ms-people").setAttribute("aria-label", chat.with ? `${chat.with}'s page` : "Who's in this channel");
  $("ms-over").classList.toggle("ms-on", f?.on?.step === "now");
}
/* Who can read this, in full: behind the short line at the start of a chat, and in the sheet of who's in a channel. */
const whoReads = () => (chat.with ? `Only you and ${chat.with} see this chat. Skate Lodge opens a message only if one of you reports it.`
  : chat.locked ? `${chat.people === 1 ? "Only you" : `Only the ${chat.people} people in here`} can see this channel. The president isn't let in unless invited. Skate Lodge opens a message only if someone reports it.`
  : `Everyone in ${chat.club} can read this, and so can anyone who joins later. Skate Lodge opens a message only if someone reports it.`);
function draw() {
  dress();
  const where = chat.with ? chat.with : chatTitle(chat);
  $("ms-lock").hidden = more && !chat.deleted; // the way to report a deleted message is in here
  $("ms-lock").replaceChildren(icon(chat.with || chat.locked ? "lock" : "people"), el("span", null, chat.with ? `Only you and ${chat.with}` : chat.locked ? (chat.people === 1 ? "Only you" : `Only the ${chat.people} people here`) : `Everyone in ${chat.club}`), el("small", null, "Skate Lodge opens a message only if it's reported"));
  $("ms-older-row").hidden = !more;
  $("ms-unseen").replaceChildren(...(now.thread ? [] : newIn).map((t) => {
    const a = el("a", "ms-unseen", `${t.n} new ${t.n === 1 ? "reply" : "replies"} in a thread`);
    a.prepend(icon("reply"));
    a.href = placeOf({ chat: chat.id, thread: t.id });
    return a;
  }));
  $("ms-hint").hidden = Boolean(now.thread) || shown.length > 5;
  $("ms-hint").textContent = shown.length ? `${isWide() && matchMedia("(hover: hover)").matches ? "Point at" : "Hold"} a message to react or reply.` : chat.can_write ? "No messages yet. Say hello!" : "Nothing yet.";
  $("ms-write").hidden = !chat.can_write;
  tools();
  const shut = chat.mate && !chat.can_write ? "One of you has turned off messages from clubmates. You can still read this."
    : chat.with && !chat.can_write ? "One of you is 18 or over and the other is under 18, so this chat is closed to new messages. You can still read it."
    : chat.unchecked && !chat.can_write ? "Nobody can write here until Skate Lodge has checked the club again." // from 0059 on
    : chat.small ? (chat.locked ? "This channel opens for messages once four people are in it." : "A club's channels take new messages once it has four members.") : "";
  $("ms-shut").hidden = !shut;
  $("ms-shut").textContent = shut;
  $("ms-words").placeholder = now.thread ? "Reply" : "Message";
  $("ms-words").setAttribute("aria-label", now.thread ? "Reply in thread" : `Message ${where}`);

  /* Only rows that changed are drawn again, so pictures don't blink and a screen reader hears only what's new. */
  const log = $("ms-log"), had = new Map([...log.children].map((n) => [n.dataset.key, n])), want = [];
  const put = (key, sign, make) => {
    let n = had.get(key);
    if (!n || n.sign !== sign) {
      const fresh = make();
      fresh.dataset.key = key;
      fresh.sign = sign;
      const was = document.activeElement;
      if (n?.contains(was)) setTimeout(() => likeIt(fresh, was)?.focus({ preventScroll: true }));
      n = fresh;
    }
    want.push(n);
  };
  const replies = Math.max(root?.replies?.n || 0, shown.filter((m) => !m.gone).length), today = new Date().toDateString();
  const dayLine = (text) => {
    const d = el("p", "ms-day");
    d.append(el("span", null, text));
    return d;
  };
  const one = (m, next) => put(m.id, JSON.stringify([m, next, (m.forwarded || m.replies) && today, chat.with, m.official && chat.sign, people[m.from], held.names.get(m.from), namedIn(m), held.photos?.ids.get(m.from), roleOf(m), m.replies && m.replies.who?.map((w) => [people[w], held.photos?.ids.get(w)])]), () => row(m, next));
  if (root) {
    for (const r of rowsOf([root])) r.m ? one(r.m, false) : put(`root ${r.key}`, r.day, () => dayLine(r.day));
    if (replies) put("replies", String(replies), () => countLine(replies));
    const first = new Date(root.at).toDateString();
    for (const r of rowsOf(shown)) if (r.m) one(r.m, r.next); else if (new Date(shown.find((m) => r.key === dayOf(m)).at).toDateString() !== first) put(r.key, r.day, () => dayLine(r.day));
  } else for (const r of rowsOf(shown)) r.m ? one(r.m, r.next) : put(r.key, r.day, () => dayLine(r.day));
  const keep = new Set(want);
  for (const n of [...log.children]) if (!keep.has(n)) n.remove();
  want.forEach((n, i) => log.children[i] !== n && log.insertBefore(n, log.children[i] || null));
}
/* Between a message and its replies: "2 replies", and a thin line. */
const countLine = (n) => {
  const d = el("p", "ms-day ms-count");
  d.append(el("span", null, repliesWords(n)));
  return d;
};
const dayOf = (m) => ((d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)(new Date(m.at));

const personOf = (name) => ({ username: name, ...(people[name] || {}) });
const wordsOf = (m) => drawWords(m, chats?.me || (shown.find((x) => x.mine && x.from) || {}).from, held);
const when = (m) => clockOf(m.at, time(m.at), shortWhen(m.at));
/* The writer's place in the club, beside their name: "President", a title, "Coach". Nothing for everyone else. */
function roleOf(m) {
  const p = !m.official && !chat.with && m.from ? inRoster(m.from) : null;
  return p && (p.role !== "skater" || p.title) ? roleWords(p) : "";
}
function quote(f, label = "Forwarded") {
  const q = el("div", "ms-fwd");
  if (f.gone) q.append(el("p", "note", "The forwarded message was deleted."));
  else q.append(el("p", "ms-fwd-from", [label, f.from && `${calledApart(held, f.from)} in ${channelName(f.channel)}`, f.at && shortWhen(f.at)].filter(Boolean).join(" · ")), ...[f.words != null || f.broken ? wordsOf(f) : null, f.photo ? photoOf(f.photo_id || f.id, f.from || "a channel") : null].filter(Boolean));
  return q;
}
/* A fundraiser posted by the club's board (0060; design/club-life.jpg, screen 7), with the places open as of the last look. */
function fundraiserCard(c) {
  const d = el("div", "tm-post"), name = el("b"), at = `/team${teamPlace({ club: c.club, view: "fundraiser", id: c.id })}`;
  name.append(c.name);
  d.append(name, el("p", null, dayLong(c.day)), el("p", null, `${clock(c.from)} to ${clock(c.until)} · ${c.place}`), el("span", `tm-pill${c.open ? " is-good" : ""}`, c.over ? "It's over" : c.open ? `${c.open} of ${c.total} spots open` : "No spots open"));
  if (!c.over) {
    const a = el("a", "btn sf-wide", c.open ? "Pick a time" : "See the times");
    a.href = at;
    d.append(a);
  }
  return d;
}
function reactions(m) {
  if (!m.reactions?.length) return null;
  const r = el("div", "ms-re");
  for (const x of m.reactions) {
    const b = button(null, null, () => react(m, x.e, !x.mine));
    b.setAttribute("aria-pressed", String(x.mine));
    b.setAttribute("aria-label", `${NAMES[x.e] || x.e}, ${x.n}`);
    b.append(hidden(EMOJI[x.e] || drawn(x.e)));
    if (!chat.with || x.n > 1) b.append(hidden(` ${x.n}`));
    if (chat.with && !chat.can_write) b.disabled = true;
    r.append(b);
  }
  return r;
}
function threadLink(m, inThread = false) {
  if (!m.replies || now.thread || inThread) return null;
  const a = el("a", "ms-thread"), faces = el("span", "lk-faces");
  a.href = placeOf({ chat: chat.id, thread: m.id });
  for (const w of m.replies.who || []) faces.append(clubHead(personOf(w), held));
  const last = el("small"), words = lastReply(m.replies.last);
  last.append(el("span", null, "Last reply "), words.slice(11)); // a phone leaves the first two words out when several people replied, so the time fits
  a.append(faces, el("b", null, repliesWords(m.replies.n)), last);
  return a;
}

/* What stays where a photo was: one line (the owner, 2026-12-26). Words leave nothing, unless people replied to them. */
/* Everything in a message that shows someone's name, as it reads now: when it changes, the row is drawn again. */
const namedIn = (m) => [withNames(m.words, held), withNames(m.forwarded?.words, held), held.names.get(m.forwarded?.from)];
const photoGone = (m) => (m.photo_gone === "president" ? "The president deleted a photo" : `${m.mine && !m.official ? "You" : m.official || !m.from ? clubName() : calledApart(held, m.from)} deleted a photo`);
/* Only the president deletes what someone else wrote. */
const canRemove = () => chat.can_remove ?? chat.admin;

/* One message (the owner, 2026-12-26: no bubbles, everyone's at the left): the writer's small picture, their name and the time, the
   words straight on the page, then the reactions and the replies. One that follows its writer's last shows its time where the picture was. */
function row(m, next, inThread = false) {
  const mine = Boolean(m.mine && !m.official);
  const r = el("div", `ms-m${mine ? " is-mine" : ""}${next ? " is-next" : ""}${m.official ? " is-club" : ""}`);
  const name = m.official ? clubName() : m.from ? called(held, m.from) : "You", small = !m.official && m.from && beside(held, m.from);
  const face = () => {
    if (!next && !m.gone) return m.official ? clubLogo() : clubHead(personOf(m.from || ""), held);
    const g = el("span", "ms-gut");
    if (!m.gone) g.append(when(m));
    return g;
  };
  /* The way in for a mouse or a keyboard: reply, and the rest. */
  const tools = (...all) => {
    const t = el("div", "ms-opts");
    t.append(...all);
    return t;
  };
  const w = el("div", "ms-w");
  if (m.gone) {
    w.classList.add("ms-gone");
    if (m.photo_gone) w.classList.add("ms-gone--photo");
    w.append(el("p", "note", m.gone === "hidden" ? "A message hidden from you" : m.photo_gone ? photoGone(m) : m.can_report && (m.from || m.official) ? `A message from ${m.from ? calledApart(held, m.from) : clubName()} was deleted` : "This message was deleted"), ...[threadLink(m, inThread)].filter(Boolean));
    r.append(face(), w);
    /* Deleting it doesn't stop a report (0054): the same hold, straight to the quiet choices. */
    const admins = m.gone === "hidden" && canRemove();
    if (m.can_report || admins) {
      const more = button(null, "ms-opt", () => sheet(m, more, inThread), admins ? `Delete a message hidden from you, ${time(m.at)}` : `${m.from ? "Report or block" : "Report"}: ${m.photo_gone ? photoGone(m) : `a message from ${m.from || clubName()}, deleted`}`);
      more.append(icon("dots"));
      w.append(tools(more));
      holdable(r, w, () => sheet(m, more, inThread));
    }
    return r;
  }
  const options = button(null, "ms-opt", () => sheet(m, options, inThread), `React, reply and more: ${name}, ${time(m.at)}`);
  options.append(icon("dots"));
  if (!next) {
    const p = el("p", "ms-who"), role = roleOf(m);
    p.append(el("b", null, name), ...(small ? [el("span", "ms-user", small)] : []), ...(m.official ? [el("span", "ms-official", "Official")] : role ? [pill(inRoster(m.from))] : []), when(m));
    w.append(p);
  }
  const said = el("div", "ms-said");
  if (next) said.append(el("span", "sr", `${name}:`));
  said.append(...[m.photo ? photoOf(m.id, name) : null, m.words != null || m.broken ? wordsOf(m) : null, m.forwarded ? quote(m.forwarded) : null, m.card ? fundraiserCard(m.card) : null].filter(Boolean));
  const all = [options];
  if (!now.thread && !inThread && (chat.can_write || m.replies)) {
    const reply = button(null, "ms-opt-reply", () => (location.hash = placeOf({ chat: chat.id, thread: m.id })), `${chat.can_write ? "Reply in thread" : "Open the thread"}: ${name}, ${time(m.at)}`);
    reply.append(icon("reply"));
    all.unshift(reply);
  }
  w.append(said, ...[reactions(m), threadLink(m, inThread)].filter(Boolean), tools(...all));
  r.append(face(), w);
  holdable(r, w, () => sheet(m, options, inThread));
  return r;
}

/* Held for half a second, or a right click. A finger that moves is scrolling. A hold may start on a photo or a link too, which
   can be all there is of a message, or it couldn't be reported (the separate review, 2026-12-24); the tap at its end opens neither. */
function holdable(r, w, open) {
  let timer = 0, at = null, held = false;
  const stop = () => {
    clearTimeout(timer);
    r.classList.remove("is-held");
  };
  w.addEventListener("pointerdown", (e) => {
    held = false;
    const on = e.target.closest("button, a");
    if (e.button || (on && !on.matches(".ms-photo, .ms-url"))) return;
    at = [e.clientX, e.clientY];
    r.classList.add("is-held");
    clearTimeout(timer);
    timer = setTimeout(() => {
      stop();
      held = true;
      /* Lifting the finger is not a tap on the menu that came up under it. */
      const lift = (e) => (e.preventDefault(), e.stopPropagation());
      window.addEventListener("click", lift, true);
      const up = () => (setTimeout(() => (held = false), 400), setTimeout(() => window.removeEventListener("click", lift, true), 60));
      for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, up, { once: true });
      open();
    }, 450);
  });
  w.addEventListener("click", (e) => {
    if (!held) return;
    held = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  w.addEventListener("pointermove", (e) => at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10 && stop());
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) w.addEventListener(t, stop);
  w.addEventListener("contextmenu", (e) => {
    if (e.target.closest("a")) return;
    e.preventDefault();
    stop();
    if (!document.querySelector("dialog[open]")) open();
  });
}

const reacting = new Set();
/* A finger, or keys: only keys need the ring that shows where they are (messages.css). */
addEventListener("pointerdown", (e) => document.body.classList.toggle("is-touched", e.pointerType !== "mouse"), true);
addEventListener("keydown", (e) => /^(Tab|Arrow|Enter$|Escape$)/.test(e.key) && document.body.classList.remove("is-touched"), true);
async function react(m, e, on) {
  /* One tap at a time, without switching the button off: that threw a keyboard's place to the top of the page. */
  const key = `${m.id} ${e}`;
  if (reacting.has(key)) return;
  reacting.add(key);
  const r = await gameCall("react", { p_id: m.id, p_emoji: e, p_on: on }).catch(() => null);
  reacting.delete(key);
  if (!stillMe()) return;
  if (!r?.ok) return ($("ms-msg").textContent = r?.why === "emojis" && m.reactions?.filter((x) => x.mine).length > 9 ? "You have 10 emoji on this message. Take one off first." : ["limit", "emojis"].includes(r?.why) ? say(r.why) : r && !r.error && !EMOJI[e] ? "That emoji can't be used here. Try another one." : "That didn't go through. Try again in a minute.");
  $("ms-msg").textContent = "";
  await refresh();
}

/* ---------- hold a message ---------- */

function sheet(m, opener, inThread = false) {
  /* Where it is: a thread beside the chat is a place of its own, for Forward and Report to come back to. */
  const here = { chat: chat.id, thread: now.thread || (now.side ?? null) };
  if (document.querySelector("dialog[open]")) return;
  const d = el("dialog", "bell-sheet ms-sheet"), box = el("div", "bell-in");
  d.setAttribute("aria-label", "This message");
  d.append(box);
  d.addEventListener("click", (e) => e.target === d && d.close());
  let to = opener;
  d.addEventListener("close", () => {
    d.remove();
    to?.focus?.({ preventScroll: true });
  });
  const go = (place) => {
    to = null;
    d.close();
    location.hash = placeOf(place);
  };
  const isAdmin = canRemove() && !m.mine;
  const main = (from) => {
    const pick = el("div", "ms-pick");
    for (const [k, e, n] of REACTIONS) {
      const mine = Boolean(m.reactions?.find((x) => x.e === k)?.mine);
      const b = button(null, null, () => {
        d.close();
        react(m, k, !mine);
      });
      b.setAttribute("aria-label", n);
      b.setAttribute("aria-pressed", String(mine));
      b.append(hidden(e));
      pick.append(b);
    }
    /* The 7th: every other emoji, from the phone's own keyboard. */
    const any = button(null, "ms-any", () => {
      pickAny(box, { back: () => main(".ms-any"), done: (e) => {
        d.close();
        react(m, e, true);
      } });
    }, "More emoji");
    any.append(icon("smileplus"));
    pick.append(any);
    const acts = [];
    if (!chat.with || chat.can_write) acts.push(pick);
    if (!now.thread && !inThread && (chat.can_write || m.replies)) acts.push(act("reply", "ice", chat.can_write ? "Reply in thread" : "Open the thread", () => go({ chat: chat.id, thread: m.id })));
    const words = m.words || m.forwarded?.words;
    if (words) acts.push(act("copy", "programs", "Copy message", async () => {
      d.close();
      const ok = await navigator.clipboard?.writeText(withNames(words, held)).then(() => true, () => false);
      $("ms-msg").textContent = ok ? "Copied." : "This device didn't let the page copy.";
      if (ok) setTimeout(() => $("ms-msg").textContent === "Copied." && $("ms-msg").replaceChildren(), 2200); // it sits over the newest message
    }));
    if (!chat.with && !chat.locked && !m.forwarded) acts.push(act("go", "map", "Forward", () => go({ ...here, forward: m.id })));
    if (m.reactions?.length) acts.push(act("smile", "friends", "Who reacted", who));
    if (m.mine) acts.push(act("bin", "jumplab", "Delete", () => remove(m.photo ? "Delete your photo for everyone?" : "Delete your message for everyone?")));
    const dots = m.mine ? null : button(null, "ms-dots", rest, "More");
    dots?.append(icon("dots"));
    box.replaceChildren(el("div", "bell-grab"), ...[dots].filter(Boolean), ...acts);
    (typeof from === "string" ? box.querySelector(from) : box.querySelector(".ms-pick button, .ms-act"))?.focus();
  };
  /* Who reacted with what, so nobody can react unseen (0095). */
  const who = async () => {
    const list = el("div", "ms-whos"), note = el("p", "note", "Loading…");
    note.setAttribute("role", "status");
    box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "Who reacted"), act("back", "quiet", "Back", main), list, note);
    box.querySelector(".ms-act").focus();
    const r = await gameCall("who_reacted", { p_id: m.id }).catch(() => null);
    if (!stillMe() || !list.isConnected) return;
    note.textContent = r?.ok ? (r.list.length ? "" : "Nobody now.") : "Can't reach that. Try again in a minute.";
    for (const x of r?.ok ? r.list : []) {
      const p = el("p", "ms-whos-row"), names = el("span");
      names.append(...x.who.flatMap((n, i) => [i ? ", " : "", inFull(held, n)]));
      p.append(hidden(EMOJI[x.e] || drawn(x.e)), el("span", "sr", `${NAMES[x.e] || x.e}: `), names);
      list.append(p);
    }
  };
  /* The quiet rest, out of the way of the fun (the owner, 2026-12-22). */
  const rest = () => {
    /* Written by someone hidden from this admin by a block or a pause: no name and no words, but it can still go. */
    if (m.gone === "hidden") {
      box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "A message hidden from you"), el("p", "note", "You and its writer don't see each other's messages, or their account is paused. As president you can still delete it."),
        act("close", "quiet", "Close", () => d.close()), act("bin", "jumplab", "Delete, as president", () => remove("Delete this message for everyone?")));
      box.classList.add("ms-quiet");
      return box.querySelector(".ms-act").focus();
    }
    box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "More"), act(m.gone ? "close" : "back", "quiet", m.gone ? "Close" : "Back", m.gone ? () => d.close() : main), act("flag", "warmup", "Report this message", () => go({ ...here, report: m.id })),
      ...(m.official || !m.from ? [] : [act("minus", "jumplab", `Block ${inFull(held, m.from)}`, () => sure(`Block ${inFull(held, m.from)}?`, "Neither of you sees the other's messages, and you're no longer friends. They aren't told. You can unblock them on your account page.", "Block", () => gameCall("block_user", { p_username: m.from }).then((r) => (r?.ok && ringSweep(), r)), () => {
        /* A thread its blocked writer started can't be read any more: back to its chat. */
        if ((now.thread || now.side) && chat && !canRemove() && found(now.thread || now.side)?.from === m.from) {
          sessionNote = `${m.from} is blocked. You can unblock them on your account page.`;
          dropLines((l) => !l.official && !l.mine && l.from === m.from);
          if (now.side && chat.club_id) clubNames(chat.club_id, { fresh: true }), everyone(true); // who is here, without them
          return leaveTo(placeOf({ chat: chat.id }));
        }
        if (!chat?.with) return dropLines((l) => !l.official && !l.mine && l.from === m.from), hideFrom();
        history.replaceState(null, "", "/messages");
        turn++;
        now = {};
        chat = chats = null;
        openList(`${m.from} is blocked. You can unblock them on your account page.`);
      }))]), ...(isAdmin && !m.gone ? [act("bin", "jumplab", "Delete, as president", () => remove(`Delete ${m.official ? "the club" : m.from}'s message for everyone?`))] : []));
    box.classList.add("ms-quiet");
    box.querySelector(".ms-act").focus();
  };
  const remove = (words) => sure(words, m.photo ? "The photo disappears right away, here and anywhere it was forwarded. One line stays in its place, saying it was deleted. It's kept for 14 days in case someone reports it, then wiped." : "It disappears right away, here and anywhere it was forwarded. Its words are kept for 14 days in case someone reports it, then wiped.", "Delete", async () => {
    const r = await gameCall("delete_message", { p_id: m.id });
    if (r?.ok || r?.error || !stillMe()) return r;
    /* Already deleted, on another device or by a first try whose answer was lost: then it's done. */
    if (side.open) await side.refresh();
    await inLine(() => load());
    const is = found(m.id);
    return !is || is.gone === "deleted" ? { ok: true } : r;
  }, () => {
    dropLines((l) => l.id === m.id);
    /* An open thread with nothing left in it goes back to the chat. */
    const at = now.thread || now.side, open = now.thread ? [root, ...shown] : side.messages;
    if (at && open.some((x) => x?.id === m.id) && !(at === m.id && m.replies?.n) && !open.some((x) => x && x.id !== m.id && !x.gone)) return leaveTo(placeOf({ chat: chat.id }));
    refresh();
  });
  const sure = (words, note, label, run, then) => {
    const msg = el("p", "note", note);
    msg.setAttribute("role", "status");
    const yes = button(label, "btn", async () => {
      yes.disabled = true;
      const mine = turn, r = await run().catch(() => null);
      if (!stillMe()) return;
      if (!r?.ok) {
        yes.disabled = false;
        return (msg.textContent = "That didn't go through. Try again in a minute.");
      }
      to = $("ms-h");
      d.close();
      if (mine !== turn) return chat && refresh(); // another chat by now
      then();
    });
    const row = el("div", "sf-btns");
    row.append(button("Cancel", "btn btn--plain", () => d.close()), yes);
    box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", words), msg, row);
    yes.focus();
  };
  document.body.append(d);
  d.showModal();
  (m.gone ? rest : main)(); // after opening, which would put the focus on the small dots
}

/* ---------- writing ---------- */

/* What's in the box, for each chat and thread, kept while this page is open and never on the phone. Its number stays the
   same until it's through, so sending again after a lost answer never sends it twice. */
const drafts = new Map();
let draft = { words: "" };
const EMPTY = () => ({ words: "", photo: null, getting: 0, club: false, id: null, for: null, sending: false });
const box = $("ms-words");
/* The pane beside a chat (messages/thread.js) uses the same ones, so words follow a thread from one to the other. */
function draftOf(chatId, thread) {
  const key = `${chatId} ${thread || ""}`;
  if (!drafts.has(key)) drafts.set(key, EMPTY());
  return drafts.get(key);
}
function useDraft() {
  draft = draftOf(now.chat, now.thread);
  names = null;
  picker.hide();
  fillBox();
}
/* Back to this page from another one: the browser puts the words back in the box by itself, after the page was drawn. */
window.addEventListener("pageshow", () => {
  if (!now.chat || !box.value || draft.words) return;
  draft.words = box.value;
  fillBox();
});
/* The + beside the box: a photo, a list, a link and an @, and who it's sent as. */
let toolsOn = false;
function toolsOpen(on) {
  toolsOn = Boolean(on);
  $("ms-tools").hidden = !toolsOn;
  $("ms-plus").setAttribute("aria-expanded", String(toolsOn));
  if (toolsOn) picker.hide();
  if (chat) tools();
}
function fillBox() {
  if (box.value !== draft.words) box.value = draft.words;
  $("ms-send").disabled = Boolean(draft.sending || draft.getting);
  box.style.setProperty("height", "auto");
  if (box.value) box.style.setProperty("height", `${Math.min(box.scrollHeight, 160)}px`);
  tools();
}
box.addEventListener("input", () => {
  draft.words = box.value;
  fillBox();
  pickName();
});

/* ---------- the row above the keyboard: photo, list, @ and link; and who it's sent as ---------- */

function tools() {
  const channel = Boolean(chat && !chat.with);
  $("ms-photo").hidden = !(channel && chat.photos);
  $("ms-at").hidden = !channel;
  $("ms-bullets").setAttribute("aria-pressed", String(inList(box.value, box.selectionStart ?? 0)));
  const as = $("ms-as"), sign = JSON.stringify([channel && chat.as_club, chat?.sign, draft.club]);
  as.hidden = !(channel && chat.as_club && (toolsOn || draft.club)); // posting as the club always shows
  if (!as.hidden && as.sign !== sign) {
    const me = chats?.me || "Yourself", had = as.contains(document.activeElement);
    const one = (club, picture, name) => {
      const b = button(null, club ? "is-club" : null, () => {
        draft.club = club;
        tools();
      });
      b.setAttribute("aria-pressed", String(draft.club === club));
      b.append(picture, el("span", null, name), ...(draft.club === club ? [hidden("✓")] : []));
      return b;
    };
    as.replaceChildren(one(false, clubHead(personOf(me), held), me), one(true, clubLogo(), clubName()));
    as.sign = sign;
    if (had) as.querySelector('[aria-pressed="true"]').focus();
  }
  const pic = $("ms-pic");
  pic.hidden = !draft.photo;
  if (pic.photo !== draft.photo) {
    pic.photo = draft.photo;
    pic.replaceChildren();
    if (draft.photo) {
      const i = new Image();
      i.alt = "The photo you're sending";
      i.src = `data:image/jpeg;base64,${draft.photo}`;
      const out = button(null, null, () => {
        draft.photo = null;
        fillBox();
        $("ms-plus").focus();
      }, "Take the photo out");
      out.append(icon("close"));
      pic.append(i, out);
    }
  }
}
/* A tap on these keeps the keyboard up. */
for (const id of ["ms-plus", "ms-bullets", "ms-at", "ms-names", "ms-as"]) $(id).addEventListener("pointerdown", (e) => document.activeElement === box && e.preventDefault());
document.addEventListener("selectionchange", () => {
  if (document.activeElement !== box) return;
  $("ms-bullets").setAttribute("aria-pressed", String(inList(box.value, box.selectionStart)));
  pickName();
});
const putWords = ({ text, at }) => {
  if (text.length > box.maxLength) return;
  draft.words = box.value = text;
  fillBox();
  box.focus({ preventScroll: true });
  box.setSelectionRange(at, at);
};
$("ms-plus").addEventListener("click", () => toolsOpen(!toolsOn));
$("ms-write").addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !toolsOn) return;
  toolsOpen(false);
  $("ms-plus").focus();
});
$("ms-bullets").addEventListener("click", () => {
  toolsOpen(false);
  putWords(toggleList(box.value, box.selectionStart, box.selectionEnd));
});
box.addEventListener("beforeinput", (e) => {
  if (e.inputType !== "insertLineBreak" && e.inputType !== "insertParagraph") return;
  const on = box.selectionStart === box.selectionEnd && nextLine(box.value, box.selectionStart);
  if (!on) return;
  e.preventDefault();
  putWords(on);
});

/* @ : the channel's people, by name (messages/mention.js). */
let names = null;
const picker = mentions({ box, list: $("ms-names"), said: $("ms-names-said"), people: async () => (chat && !chat.with ? everyone() : []), held: () => held, here: () => `${turn} ${chat?.id}`,
  put: (from, to, text) => putWords(putIn(box.value, from, to, text)) });
const pickName = () => picker.look();
/* As it's sent: each @name made a username. Who's in the channel is known by now, or the club's names are. Null if someone else
   signed in meanwhile: it's never sent as them. */
async function outWords(text) {
  if (!text.includes("@") || !chat || chat.with) return text;
  const h = held, who = owner, all = await inTime(everyone(), 4000).catch(() => []);
  if (skater() !== who || owner !== who) return null;
  return toUsernames(text, all.map((p) => p.username), h);
}
$("ms-at").addEventListener("click", () => {
  toolsOpen(false);
  putWords(putIn(box.value, box.selectionStart, box.selectionEnd, "@"));
  pickName();
});

$("ms-link").addEventListener("click", () => {
  toolsOpen(false);
  const from = box.selectionStart, to = box.selectionEnd, s = sheetOf($("ms-plus"), "Add a link"), f = el("form", "stack"), label = el("label", "field"), i = el("input"), msg = el("p", "note", "People see where it goes before it opens."), row = el("div", "sf-btns"), go = el("button", "btn", "Add it");
  i.type = "text";
  i.inputMode = "url";
  i.maxLength = 1000;
  i.autocomplete = "off";
  i.setAttribute("autocapitalize", "none");
  i.placeholder = "https://";
  label.append(el("span", null, "The link"), i);
  msg.setAttribute("role", "status");
  go.type = "submit";
  row.append(button("Cancel", "btn btn--plain", s.close), go);
  f.append(label, msg, row);
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    const typed = i.value.trim(), u = linkOf(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    if (!u) return (msg.textContent = "Use a whole address that starts with https://");
    s.close();
    putWords(putIn(box.value, from, to, `${u.href} `));
  });
  s.fill(el("h2", "ms-more", "Add a link"), f);
});

$("ms-photo").addEventListener("click", () => {
  $("ms-file").click();
  toolsOpen(false);
});
$("ms-file").addEventListener("change", async () => {
  const [file] = $("ms-file").files, d = draft, mine = (d.pick = (d.pick || 0) + 1);
  $("ms-file").value = "";
  if (!file) return;
  d.getting = mine;
  fillBox();
  $("ms-msg").textContent = "Getting the photo ready…";
  try {
    const photo = await shrink(file);
    if (mine !== d.pick) return;
    d.photo = photo;
    if (d === draft) $("ms-msg").textContent = "";
  } catch {
    if (mine !== d.pick) return;
    if (d === draft) $("ms-msg").textContent = say("photo");
  }
  d.getting = 0;
  if (d === draft) fillBox();
});
/* A real keyboard sends with Enter (Shift and Enter for a new line); a phone's Return is a new line. */
box.addEventListener("keydown", (e) => {
  if (picker.key(e)) return;
  if (e.key !== "Enter" || inList(box.value, box.selectionStart) || e.shiftKey || e.isComposing || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  e.preventDefault();
  $("ms-write").requestSubmit();
});
$("ms-write").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = draft, words = d.words.trim(), place = { chat: now.chat, thread: now.thread || null };
  if (!chat || (!words && !d.photo) || d.sending || d.getting || !stillMe()) return;
  /* Written as the club by someone who has just stopped being its president: never sent under their own name unasked. */
  if (d.club && !chat.as_club) {
    d.club = false;
    return ($("ms-msg").textContent = "You can't post as the club any more. Send again to post as yourself.");
  }
  const name = chatTitle(chat), photo = d.photo, club = d.club, all = JSON.stringify([words, photo, club]);
  if (d.for !== all) (d.id = crypto.randomUUID()), (d.for = all);
  d.sending = true;
  toolsOpen(false);
  fillBox();
  $("ms-msg").textContent = "";
  const out = await outWords(words);
  if (out === null) return;
  const r = await ask("send", { ...place, id: d.id, words: out, ...(photo ? { photo } : {}), ...(club ? { as_club: true } : {}) });
  d.sending = false;
  if (r.ok) {
    d.for = null;
    d.words = leftOver(d.words, words); // words typed while it was on its way stay
    if (d.photo === photo) d.photo = null;
    d.club = false; // back to yourself each time, so nothing goes out as the club by accident
  }
  if (![...drafts.values()].includes(d)) return; // someone else is signed in by now
  const here = d === draft && !$("chat").hidden;
  if (d === draft) fillBox();
  if (side.shows(d)) side.refill();
  if (!r.ok) {
    if (here) return ($("ms-msg").textContent = sayTo(r.why, words, out));
    const said = `Your message in ${name} didn't go through. It's still in the box there.`;
    return ($($("chat").hidden ? "ms-said" : "ms-msg").textContent = said);
  }
  ringPush();
  if (!here) return;
  box.focus({ preventScroll: true });
  await refresh();
  if (d === draft && !$("chat").hidden) toEnd();
});

$("ms-older").addEventListener("click", async () => {
  const b = $("ms-older");
  b.disabled = true;
  await inLine(async () => {
    const mine = turn, r = await ask("read", { chat: now.chat, thread: now.thread || null, before: shown[0].seq });
    if (!stillMe() || mine !== turn) return;
    if (!r.ok) return ($("ms-msg").textContent = "Can't reach the earlier messages. Try again in a minute.");
    $("ms-msg").textContent = "";
    const from = document.documentElement.scrollHeight - window.scrollY;
    shown = [...r.messages, ...shown];
    more = r.more;
    Object.assign(people, r.people);
    if (!$("chat").hidden) draw();
    window.scrollTo(0, document.documentElement.scrollHeight - from);
  });
  b.disabled = false;
});

/* ---------- forward ---------- */

const found = (id) => (root?.id === id ? root : shown.find((m) => m.id === id) || side.messages.find((m) => m.id === id) || deletedOnes.find((m) => m.id === id));

async function openForward() {
  const mine = turn, m = found(now.forward), f = $("forward"), { chat: from } = now, thread = now.thread || now.side, back = placeOf({ chat: from, thread });
  if (!chats) await loadChats();
  if (mine !== turn) return;
  if (!m || m.gone || chat.with || chat.locked) return leaveTo(back);
  head(chatTitle(chat), "Forward", back);
  const what = el("section", "card"), to = el("fieldset", "card ms-to"), line = el("input"), msg = el("p", "note"), go = el("button", "btn ms-wide", "Forward");
  what.append(quote({ ...m, photo_id: m.id, from: m.official ? clubName() : m.mine ? "You" : m.from, channel: chat.name }, null));
  to.append(el("legend", "fr-k", "Send to"));
  const places = [
    ...(chats?.clubs || []).filter((c) => !m.photo || c.id === chat.club_id).flatMap((c) => c.channels.filter((x) => x.can_write && x.id !== from).map((x) => ({ chat: x.id, club: c.id, name: channelName(x.name), look: lookOf(x), under: chats.clubs.length > 1 ? c.name : null }))),
    ...(m.photo ? [] : chats?.friends || []).filter((x) => x.can_write).map((x) => ({ chat: x.chat, friend: x.username, name: x.username, head: x })),
  ];
  const picked = () => places.filter((p) => p.box.checked);
  let sending = false;
  const title = () => {
    const n = picked();
    go.textContent = !n.length ? "Forward" : n.length === 1 ? `Forward to ${n[0].name}` : `Forward to ${n.length} chats`;
    go.disabled = !n.length || sending;
  };
  for (const p of places) {
    const l = el("label", "ms-pickto"), who = el("span", "sf-who", p.name);
    if (p.under) who.append(el("span", null, p.under));
    p.box = el("input");
    p.box.type = "checkbox";
    p.box.addEventListener("change", title);
    p.id = crypto.randomUUID(); // kept until it's through, so trying again never sends it twice
    l.append(p.head ? headOf(p.head) : jewel(...p.look));
    l.append(who, p.box);
    to.append(l);
  }
  if (!places.length) to.append(el("p", "note", "There's no other chat you can write in yet."));
  line.type = "text";
  line.maxLength = 300;
  line.placeholder = "Add a line (optional)";
  line.setAttribute("aria-label", "Add a line, optional");
  line.className = "ms-line-in";
  msg.setAttribute("role", "status");
  go.type = "submit";
  f.onsubmit = async (e) => {
    e.preventDefault();
    const n = picked(), words = line.value.trim();
    if (!n.length || sending || !stillMe()) return;
    go.disabled = sending = true;
    let failed = null;
    /* Four at a time, each to its own chat with its own number. */
    const queue = [...n];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let p; (p = queue.shift()); ) {
        if (!p.chat) p.chat = (await gameCall("chat_with", { p_username: p.friend }).catch(() => null))?.chat;
        if (!stillMe()) return;
        const out = p.club && words.includes("@") ? toUsernames(words, [], await clubNames(p.club)) : words; // by the names in the club it goes to
        if (!stillMe()) return;
        const r = p.chat ? await ask("send", { chat: p.chat, id: p.id, words: out, forward: m.id }) : { ok: false, why: "server" };
        if (r.ok) {
          p.box.checked = false;
          p.box.disabled = true;
        } else failed = r.why || "forward";
      }
    }));
    sending = false;
    ringPush();
    if (mine !== turn) return;
    title();
    if (failed) return (msg.textContent = failed === "signal" || failed === "server" ? "That didn't reach every chat. The ones it missed are still checked: try again in a minute." : say(failed));
    sessionNote = n.length === 1 ? `Forwarded to ${n[0].name}.` : `Forwarded to ${n.length} chats.`;
    leaveTo(back);
  };
  f.replaceChildren(what, to, el("p", "note", `Only chats you can already write in are listed.${m.photo ? " A photo stays in its club." : ""}`), line, msg, go);
  title();
  show("forward");
  window.scrollTo(0, 0);
}
let sessionNote = ""; // said on the chat after coming back from forward or report

/* ---------- report ---------- */

const REASONS = [["unkind", "It's unkind"], ["pretending", "Pretending to be someone"], ["under-13", "Seems under 13"], ["other", "Something else"]];
function tick(type, text, value) {
  const l = el("label", "ms-pickto"), i = el("input");
  i.type = type;
  if (type === "radio") (i.name = "ms-why"), (i.value = value), (i.required = true);
  l.append(el("span", "sf-who", text), i);
  return [l, i];
}
async function openReport() {
  const on = found(now.report), m = on?.gone && !on.can_report ? deletedOnes.find((x) => x.id === on.id) || on : on; // the president's nameless one, from inside its thread
  const f = $("report"), back = placeOf({ chat: now.chat, thread: now.thread || now.side });
  if (!m || (m.gone && !m.can_report) || m.mine) return leaveTo(back);
  const mine = turn, dm = Boolean(chat.with);
  head(chatTitle(chat), "Report", back);
  const what = el("section", "card ms-to"), why = el("fieldset", "card ms-to"), p = el("div", "ms-reported");
  const who = m.nameless ? "Someone hidden from you" : m.official || !m.from ? clubName() : m.from, club = m.official || !m.from;
  p.append(el("b", null, `${who} · ${shortWhen(m.at)}`), ...[m.gone ? el("p", "note", "The deleted message.") : null, m.words != null || m.broken ? wordsOf(m) : null, m.photo && !m.gone ? photoOf(m.id, who) : null, m.forwarded ? quote(m.forwarded) : null].filter(Boolean));
  const [five, before] = tick("checkbox", "And the 5 messages before it"), [also, block] = tick("checkbox", `Also block ${m.from}`);
  block.checked = !club;
  also.hidden = club;
  what.append(el("h2", "fr-k", "We'll open"), p, five);
  why.append(el("legend", "fr-k", "What's wrong?"), ...REASONS.map(([v, t]) => tick("radio", t, v)[0]));
  const msg = el("p", "note", "Nothing else in the chat is opened. They aren't told who reported it."), row = el("div", "sf-btns"), go = el("button", "btn", "Send report");
  msg.setAttribute("role", "status");
  go.type = "submit";
  row.append(button("Cancel", "btn btn--plain", () => leaveTo(back)), go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    const r = await gameCall("report_message", { p_id: m.id, p_reason: f.querySelector('input[name="ms-why"]:checked')?.value, p_before: before.checked, p_block: block.checked }).catch(() => null);
    if (!r?.ok) return (go.disabled = false), (msg.textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
    if (block.checked) await gameCall("block_user", { p_username: m.from }).catch(() => null), ringSweep(); // the report itself blocks nobody for a president who was blocked meanwhile
    if (!stillMe() || mine !== turn) return;
    const said = `Thank you. Your report went to Skate Lodge${block.checked ? `, and ${m.from} is blocked. You can unblock them on your account page.` : "."}`;
    if (block.checked && dm) {
      history.replaceState(null, "", "/messages");
      turn++;
      now = {};
      chat = chats = null;
      return openList(said);
    }
    if (block.checked && chat?.club_id) clubNames(chat.club_id, { fresh: true }), everyone(true); // who is here, without them
    sessionNote = said;
    if (block.checked) dropLines((l) => !l.official && !l.mine && l.from === m.from);
    /* A thread they started can't be read any more, so back to its chat. */
    const thread = now.thread || now.side;
    leaveTo(block.checked && thread && !canRemove() && found(thread)?.from === m.from ? placeOf({ chat: now.chat }) : back);
  };
  f.replaceChildren(what, why, msg, also, row);
  show("report");
  window.scrollTo(0, 0);
}

/* ---------- moving about ---------- */

/* The address, and whether its thread opens beside its chat or on its own. */
function placeHere() {
  const p = readPlace(location.hash);
  if (p.thread !== alone) alone = null;
  return p.thread && roomy() && !alone ? { ...p, thread: null, side: p.thread } : p;
}
/* The column on the right follows the address. */
function besideIt() {
  if (now.side && chat) side.show(now.chat, now.side);
  else side.clear();
  sided(Boolean(now.side && chat));
}
/* In a chat without room for a third column this page keeps its own place: an iPhone put a chat back to its top a moment after it had been set
   right, because the thread it came from was shorter (seen in the simulator, 2026-12-26). With the thread beside it, the browser's own is right. */
const ownPlace = () => (history.scrollRestoration = now.chat && !roomy() ? "manual" : "auto");
async function move() {
  const was = now, had = chat;
  turn++;
  line = Promise.resolve();
  document.querySelector("dialog[open]")?.close();
  column();
  now = placeHere();
  ownPlace();
  const same = had && was.chat === now.chat && was.thread === now.thread;
  if (!same || !now.side) {
    closeSide();
  }
  if (now.friend) {
    /* The last chat goes at once, with its box: words typed now would have nowhere to go. */
    chat = null;
    head("", "Messages", "/messages");
    show(null);
    return openFriend(now.friend);
  }
  if (now.make || now.people) {
    chat = null;
    return now.make ? openMake() : openPeople();
  }
  if (!now.chat) {
    chat = null;
    if (was.chat || was.friend) window.scrollTo(0, 0);
    return openList().then(first);
  }
  if (now.forward || now.report) {
    /* Opened from a chat already on the page; an old address with nothing behind it goes to the chat. */
    if (!same) return swap(placeOf({ chat: now.chat, thread: now.thread || now.side }));
    if (!was.forward && !was.report) keepY = window.scrollY;
    return now.forward ? openForward() : openReport();
  }
  if (same) {
    const back = was.forward || was.report;
    show("chat");
    draw();
    fillBox();
    if (back || !left) window.scrollTo(0, keepY);
    besideIt();
    $("ms-msg").textContent = sessionNote;
    sessionNote = "";
    return refresh({}); // the pane has just read its own
  }
  const mine = turn, whole = had && was.chat === now.chat && !now.friend, out = whole && was.thread && !now.thread;
  if (whole && !was.thread && now.thread && !was.forward && !was.report) leaveBehind(now.thread);
  else if (!out) behind = null;
  if (out && behind) {
    comeBack(was.thread);
    besideIt();
    $("ms-msg").textContent = sessionNote;
    sessionNote = "";
    return refresh({ stay: true });
  }
  await openChat();
  /* The thread was opened by its address, so there was no chat to come back to: its message in the middle. */
  if (out && mine === turn && chat) lineOf(was.thread)?.scrollIntoView({ block: "center" });
  besideIt();
  if (mine !== turn || !chat || !sessionNote) return;
  $("ms-msg").textContent = sessionNote;
  sessionNote = "";
}
/* The page opens on its list, never in a channel (the owner, 2026-12-24). A wide window has room beside the list, so there it's
   the club's members, or without a club the friend you wrote with last. Only as the page opens, and never over something
   the list has to say. */
let started = false;
/* A window made wider or narrower, or a tablet turned: only the columns change, and a thread moves between its pane and
   its own page. A form half filled in, an open sheet and where you'd scrolled to all stay (review, 2026-12-23). */
function resized() {
  column();
  ownPlace();
  if (chats && left) fillList();
  const showing = VIEWS.find((v) => v !== "list" && !$(v).hidden);
  if (!left && showing) $("list").hidden = true;
  if (showing !== "chat" || !chat) return;
  const sheet = document.querySelector("dialog[open]");
  if (sheet) return sheet.addEventListener("close", resized, { once: true });
  const to = placeHere();
  if ((to.thread || null) !== (now.thread || null) || (to.side || null) !== (now.side || null)) return move();
  draw();
}
function first() {
  const go = !started && left && chats && chats.on !== false && !$("ms-said").textContent && !location.hash;
  started = true;
  const club = go && chats.clubs?.[0]?.id, c = go && chats.friends?.find((f) => f.chat)?.chat;
  if (!club && !c) return;
  history.replaceState(history.state, "", club ? `#m=${club}` : placeOf({ chat: c }));
  move();
}
/* Where each place was opened from is kept with it, so an arrow or Cancel to that place is the phone's own Back: it never
   opens again what was just left, and leaves no second copy of the list to press Back through (2026-12-26). A place opened
   from somewhere else, or straight from its address, is swapped for the one the arrow names. */
let swapped = false, leaving = 0;
function swap(place) {
  swapped = true;
  location.replace(place);
}
function leaveTo(place) {
  if (Date.now() - leaving < 1000) return; // a second tap while the first is on its way
  if (history.state?.from === place) return (leaving = Date.now()), history.back();
  if (place) return swap(place);
  history.replaceState({ from: null }, "", "/messages");
  move();
}
/* On Back and Forward the browser puts the page where it was, so the column has to be there, or gone, before it does. */
window.addEventListener("popstate", () => {
  if (!history.state || !chat || $("chat").hidden) return;
  const p = placeHere();
  if (p.chat === now.chat && p.thread === now.thread && !p.forward && !p.report) document.body.classList.toggle("ms-sided", Boolean(p.side));
});
window.addEventListener("hashchange", (e) => {
  stepped = !history.state;
  if (!history.state) history.replaceState({ from: swapped || !e?.oldURL ? null : new URL(e.oldURL).hash }, "");
  swapped = false;
  leaving = 0;
  move();
});
if (!history.state) history.replaceState({ from: null }, "");
if (typeof matchMedia === "function") for (const q of [WIDE, ROOMY]) matchMedia(q).addEventListener?.("change", resized);
$("ms-people").addEventListener("click", () => {
  if (!chat || document.querySelector("dialog[open]")) return;
  if (chat.with) return location.assign(`/friends#u=${chat.with}`);
  peopleSheet(chat, $("ms-people"), {
    note: whoReads(),
    changed: () => (everyone(true), refresh()),
    left: (said) => {
      history.replaceState(null, "", "/messages");
      turn++;
      now = {};
      chat = chats = null;
      openList(said);
    },
  });
});
/* A sheet's title takes the focus, not the button below it. */
function sheetTitle(words) {
  const h = el("h2", "ms-more", words);
  h.tabIndex = -1;
  h.dataset.first = "1";
  return h;
}
/* A deleted message leaves nothing in the chat, and can still be reported for 14 days: who wrote it and when, never the words. */
async function deletedSheet(s) {
  const id = chat.id, thread = now.thread || now.side, name = (m) => (m.nameless ? "Someone hidden from you" : m.from ? called(held, m.from) : clubName());
  const ask = (before = null) => inTime(gameCall("deleted_messages", { p_chat: id, p_before: before }), 15000).catch(() => null);
  s.fill(sheetTitle("Report a deleted message"), el("p", "note", "Loading…"), button("Close", "btn btn--plain ms-wide", s.close));
  let r = await ask();
  if (!s.open() || chat?.id !== id) return;
  deletedOnes = r?.ok ? r.messages : [];
  const rows = () => deletedOnes.map((m) => act("flag", "warmup", `${name(m)}${m.was_photo ? ", a photo" : ""} · ${shortWhen(m.at)}`, () => {
    s.close();
    location.hash = placeOf({ chat: id, thread, report: m.id });
  }));
  const older = button("Show earlier", "btn btn--plain ms-wide", async () => {
    older.disabled = true;
    const next = await ask(deletedOnes.at(-1).seq);
    if (!s.open() || chat?.id !== id) return;
    older.disabled = false;
    if (!next?.ok) return (older.textContent = "Try again");
    older.textContent = "Show earlier";
    r = next;
    const box = older.closest("dialog"), at = box.scrollTop, had = deletedOnes.length;
    deletedOnes.push(...next.messages);
    draw();
    box.scrollTop = at;
    (box.querySelectorAll(".ms-act")[had] || older).focus({ preventScroll: true }); // on from where they were
  });
  const draw = () => s.fill(sheetTitle("Report a deleted message"), el("p", "note", r?.ok ? "Deleted in the last 14 days. Skate Lodge can still read one if you report it." : "Can't reach your account. Try again in a minute."), ...rows(),
    r?.ok && r.more ? older : null, button("Close", "btn btn--plain ms-wide", s.close));
  draw();
}
$("ms-lock").addEventListener("click", () => {
  if (!chat || document.querySelector("dialog[open]")) return;
  const s = sheetOf($("ms-lock"), "Who can read this");
  s.fill(sheetTitle("Who can read this"), el("p", "note", whoReads()), ...(chat.deleted ? [act("flag", "warmup", "Report a deleted message", () => deletedSheet(s))] : []), button("OK", "btn ms-wide", s.close));
});
$("ms-back").addEventListener("click", (e) => {
  e.preventDefault();
  leaveTo(new URL($("ms-back").href, location.href).hash);
});

/* While a chat is on the screen: "anything new?" every 4 seconds, and every 15 once nobody has touched the page for
   three minutes. The list looks every 30. Nothing at all while the page is hidden. */
let touched = Date.now(), lookedAt = 0, looked = 0, listed = Date.now(), looking = false;
/* Only what a person does. "scroll" isn't: the page scrolls itself to each new message, so an empty room read them all (found 2026-12-27). */
for (const t of ["pointerdown", "keydown", "wheel", "touchmove"]) window.addEventListener(t, () => (touched = Date.now()), { passive: true });
/* Someone is really here: the page is showing, and was touched in the last two minutes. A chat left open on a computer at home
   doesn't count as read, so the phone still rings (0096). */
const awake = () => document.visibilityState === "visible" && Date.now() - touched < 120000;
/* Said to the server every ten seconds or so, so an alert waits a moment for whoever has the chat in front of them. */
function here() {
  if (!awake() || Date.now() - lookedAt < 10000) return;
  lookedAt = Date.now();
  gameCall("looking_at", { p_chat: chat.id }).catch(() => {}); // no signal, or a database without it yet: asked again next time
}
async function look(force = false) {
  if (document.visibilityState === "visible" && !stillMe()) return;
  if (looking || document.visibilityState !== "visible" || (!force && Date.now() - looked < (!now.chat && !now.friend && chats ? 30000 : Date.now() - touched < 180000 ? 4000 : 15000))) return;
  looking = true;
  looked = Date.now();
  const mine = turn;
  try {
    if (now.make) return;
    if (now.people) {
      if (Date.now() - listed > 30000) (listed = Date.now()), await loadChats();
      return;
    }
    if (now.friend) await openFriend(now.friend);
    else if (now.chat && !chat) {
      await refresh(); // it didn't open: try again
      if (mine === turn) besideIt();
    }
    else if (chat) {
      if (Date.now() - listed > (left ? 30000 : 60000)) {
        listed = Date.now();
        await loadChats();
        if (mine === turn && chat && !$("chat").hidden) dress();
        /* A fourth member opens a channel without a word in it, and a clubmate can switch messages off or on, so its number
           doesn't change. */
        const k = mine === turn && chat && known(chat.id);
        if (k && Boolean(k.can_write) !== Boolean(chat.can_write)) await refresh();
        if (mine !== turn) return;
      }
      markRead();
      side.seen();
      here();
      /* One that never answers doesn't stop the next look. */
      const s = await inTime(gameCall("chat_stamp", { p_chat: chat.id }), 10000);
      if (mine !== turn || s?.error) return;
      if (s !== stamp || drawnOn !== new Date().toDateString()) await refresh(); // or a new day has begun
      else if (side.open && !(side.stamp >= s)) await side.refresh(); // the pane missed a read
    } else await openList(null);
  } catch {
    /* No signal: the next look tries again. */
  } finally {
    looking = false;
  }
}
setInterval(look, 1000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") (touched = Date.now()), clearShown();
  look(true);
});
clearShown();

move();
