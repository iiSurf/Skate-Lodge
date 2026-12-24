/* Messages (MESSAGES.md; design/messages.jpg, design/club-channels.jpg and screens 6 to 8 of design/friends-pond-chat.jpg,
   approved by the owner 2026-12-22): a club's channels, open and locked, with posts from the club itself, and chats between
   two friends. The database decides who sees and writes what (0054_messages.sql, 0056_club_channels.sql). Words and names only ever go on the page as text, and nothing is kept on the phone. */

import { gameCall, signedInAs } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { onWords } from "./account/online.js";
import { headOf } from "./pond/heads.js";
import { ringSweep } from "./coachclip/api.js";
import { inTime, ringPush } from "./push.js";
import { ask, readBack } from "./messages/api.js";
import { dayLong, clock, placeOf as teamPlace } from "./team/model.js";
import { REACTIONS, readPlace, placeOf, time, shortWhen, rowsOf, repliesWords, say, linkOf, inList, toggleList, nextLine, atPart, putIn } from "./messages/model.js";
import { el, button, hidden, sheetOf } from "./messages/el.js";
import { wordsOf as drawWords, photoOf, forgetPhotos } from "./messages/words.js";
import { shrink, logoOf } from "./messages/pictures.js";
import { drawMake, peopleSheet, roleWords } from "./messages/channel.js";
import { besideThread } from "./messages/thread.js";
import { clubNames, forgetNames, called, beside, inFull, NO_NAMES } from "./club/names.js";
import { isWide, WIDE, sayUnread, resetSide } from "./frame/side.js";
import { storedSession } from "./frame/cloud.js";

const $ = (id) => document.getElementById(id);
const VIEWS = ["list", "chat", "make", "forward", "report"];
const EMOJI = Object.fromEntries(REACTIONS.map(([k, e]) => [k, e])), NAMES = Object.fromEntries(REACTIONS.map(([k, , n]) => [k, n]));
const CLOSED = "You can't open this chat. You may have left the club, or you aren't friends any more.";
const OFF = "Messages are switched off for now. Nothing is lost.";
const TROUBLE = "Can't reach your account. This is how it looked a moment ago.";

let chats = null; // my_chats, the newest answer
let held = NO_NAMES; // the names in the open channel's club (0064); a chat between friends has none
let now = {}; // where the page is: readPlace's answer
let chat = null; // the open chat: { id, name, with, can_write, … }
let shown = [], root = null, people = {}, more = false, stamp = null, last = 0, read = 0, newIn = []; // what's on the page
let keepY = 0; // where the chat was, for coming back from Forward or Report
let turn = 0; // goes up with every move, so a late answer never lands on another chat

/* A wide window keeps the list beside the chat, and with room for a third column a thread opens beside it too
   (design/desktop/4-messages.jpg, 2026-12-22). now.side is that thread; now.thread is still a thread on its own. */
const ROOMY = "(min-width: 1240px)";
const roomy = () => typeof matchMedia === "function" && matchMedia(ROOMY).matches;
let left = null, alone = null; // the list's column; a thread asked to open on its own
const side = besideThread({
  row: (m, next) => row(m, next, true),
  learn: (p) => Object.assign(people, p),
  close: () => (chat ? (location.hash = placeOf({ chat: chat.id })) : closeSide()),
  wide: async () => {
    alone = now.side;
    await move();
    $("ms-h").focus({ preventScroll: true });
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
});
$("main").append(side.box);
/* Nothing of a thread stays beside a list or a form: blocked, left, deleted or shut (review, 2026-12-23). */
const closeSide = () => {
  side.clear();
  document.body.classList.remove("ms-sided");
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
  find.append(el("span", "sr", "Find a chat"), box);
  const list = $("list");
  list.replaceWith(left);
  left.append(el("h2", null, "Messages"), find, list);
};
/* Find a chat: only what's already in the list, by name. */
function sift() {
  const typed = (left?.querySelector(".ms-find input").value || "").trim().toLowerCase();
  for (const a of $("list").querySelectorAll("a.ms-row, .ms-closed .ms-row")) a.hidden = Boolean(typed) && !a.querySelector(".sf-who").textContent.toLowerCase().includes(typed);
  for (const c of $("list").querySelectorAll(".ms-card")) c.hidden = Boolean(typed) && ![...c.querySelectorAll(".ms-row")].some((a) => !a.hidden);
}

const head = (over, title, back = null) => {
  document.body.classList.toggle("ms-alone", Boolean(now.thread));
  $("ms-over").textContent = over || "";
  $("ms-h").textContent = title;
  $("ms-back").hidden = !back;
  if (back) $("ms-back").href = back;
};
const show = (view) => {
  /* Nothing of a chat stays on the page once it's left. */
  if (view === "list" || view === "make") {
    closeSide();
    forgetPhotos();
    $("ms-log").replaceChildren();
    $("ms-people").hidden = true;
    shown = [];
    root = null;
  }
  $("loading").hidden = Boolean(view);
  $("need").hidden = true;
  for (const v of VIEWS) $(v).hidden = v !== view && !(v === "list" && left && chats);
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
  held = NO_NAMES;
  if (!had) return true; // signed in since: nothing was here
  turn++;
  line = Promise.resolve();
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  closeSide();
  now = {};
  chat = chats = names = alone = stamp = null;
  newIn = [];
  people = {};
  sessionNote = "";
  drafts.clear();
  draft = EMPTY();
  head("", "Messages");
  show("list");
  fillBox();
  for (const id of ["list", "make", "forward", "report", "ms-unseen", "ms-lock", "ms-hint", "ms-shut", "ms-said", "ms-msg", "ms-names", "ms-names-said", "ms-as"]) $(id).replaceChildren();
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
  const r = await inTime(gameCall("my_chats"), 15000).catch(() => ({ error: true }));
  if (!stillMe()) return null;
  if (r && !r.error) {
    chats = r;
    if (left) fillList();
  }
  return r;
}

/* ---------- the list ---------- */

async function openList(said = "") {
  const mine = turn;
  closeSide();
  if (said !== null) $("ms-said").textContent = said;
  if (chats) drawList();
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
  const b = el("span", "ms-n", n > 99 ? "99+" : String(n));
  b.append(el("span", "sr", " new"));
  return b;
};
function drawList() {
  if (left) head("", chats.on === false ? "Messages" : "Pick a chat");
  else head(chats.clubs?.length === 1 ? chats.clubs[0].name : "", "Messages");
  show("list");
  fillList();
}
function fillList() {
  if (left) $("list").hidden = false;
  sayUnread(chats);
  const at = document.activeElement?.closest?.("#list a")?.getAttribute("href");
  if (chats.on === false) return $("list").replaceChildren(el("p", "card", OFF));
  const out = [];
  const row = (href, name, n, picture = null, under = null, on = false) => {
    const a = el("a", "ms-row");
    a.href = href;
    const who = el("span", "sf-who", name);
    if (under) who.append(el("span", on ? "is-on" : null, under));
    if (picture) a.append(picture);
    a.append(who, n ? badge(n) : hidden("›", "fr-go"));
    if (left && now.chat && href === placeOf({ chat: now.chat })) a.setAttribute("aria-current", "page");
    return a;
  };
  const card = (title, ...rows) => {
    const c = el("section", "card ms-card");
    c.append(el("h2", "fr-k", title), ...rows);
    return c;
  };
  for (const c of chats.clubs || []) {
    if (chats.clubs.length > 1) out.push(el("p", "ms-club", c.name));
    const open = c.channels.filter((x) => !x.locked), locked = c.channels.filter((x) => x.locked);
    const rows = (list, icon) => list.map((x) => row(placeOf({ chat: x.id }), icon ? x.name : channelName(x.name), x.new, icon ? hidden(icon) : null));
    if (open.length) out.push(card("Channels", ...rows(open)));
    if (locked.length) out.push(card("Locked · only people invited", ...rows(locked, "🔒")));
    const make = el("a", "btn btn--plain ms-wide", "+ New channel");
    make.href = `#n=${c.id}`;
    out.push(make);
  }
  const friends = (chats.friends || []).filter((f) => f.can_write || f.chat);
  const dms = card("Direct messages · friends", ...friends.map((f) => {
    const on = f.on?.step === "now";
    return row(f.chat ? placeOf({ chat: f.chat }) : `#u=${f.username}`, f.username, f.new, headOf(f, on), onWords(f.on), on);
  }));
  if (!friends.length) {
    const p = el("p", "note", "You can message a friend once you've both said yes to being friends, if you're both 18 or over, or both under 18. ");
    const a = el("a", null, "See your friends");
    a.href = "/friends";
    p.append(a);
    dms.append(p);
  }
  out.push(dms);
  if (chats.closed?.length || chats.closed_channels?.length) {
    const c = el("details", "ms-closed");
    c.open = Boolean($("list").querySelector(".ms-closed[open]"));
    c.append(el("summary", null, "Closed chats"), el("p", "note", "You can't read these any more, but you can still report what was written: for 60 days after a friendship ends, and 14 after a channel is deleted or you leave its club."),
      ...chats.closed.map((n) => {
        const l = el("div", "ms-row");
        l.append(el("span", "sf-who", n), button("Report", "btn btn--plain btn--small", (e) => closedSheet(n, e.currentTarget), `Report ${n}`));
        return l;
      }),
      ...(chats.closed_channels || []).map((x) => {
        const l = el("div", "ms-row"), n = `${channelName(x.name)} · ${x.club}`;
        l.append(el("span", "sf-who", n), button("Report", "btn btn--plain btn--small", (e) => closedSheet(n, e.currentTarget, x), `Report ${n}`));
        return l;
      }));
    out.push(c);
  }
  $("list").replaceChildren(...out);
  if (at) [...$("list").querySelectorAll("a")].find((a) => a.getAttribute("href") === at)?.focus({ preventScroll: true });
  if (left) sift();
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
  drawMake($("make"), club, { here: () => mine === turn, made: (id) => ((chats = null), location.replace(placeOf({ chat: id }))) });
  $("make").querySelector("input")?.focus();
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
    return openList(r.why === "off" ? OFF : r.why === "ages" ? "Messages are only between friends who are both 18 or over, or both under 18." : "You can only message your friends.");
  }
  history.replaceState(null, "", `/messages${placeOf({ chat: r.chat })}`);
  now = placeHere();
  openChat().then(besideIt);
}

/* What the list already knows about a chat, for its name before it loads. */
function known(id) {
  for (const c of chats?.clubs || []) for (const x of c.channels) if (x.id === id) return { ...x, club: c.name, club_id: c.id };
  const f = chats?.friends?.find((x) => x.chat === id);
  return f ? { id, with: f.username } : null;
}

async function openChat() {
  const mine = turn;
  chat = null;
  shown = [];
  root = null;
  people = {};
  held = NO_NAMES;
  stamp = null;
  last = read = 0;
  $("ms-log").replaceChildren();
  $("ms-people").hidden = true;
  forgetPhotos();
  $("ms-said").textContent = $("ms-msg").textContent = "";
  /* Nothing of the last chat stays while this one loads: words typed then went to the wrong place (review, 2026-12-22). */
  const k = known(now.chat);
  if (now.thread) head(k ? chatTitle(k) : "", "Thread", placeOf({ chat: now.chat }));
  else head(k?.club, k ? chatTitle(k) : "Messages", "/messages");
  show(null);
  if (left && chats) fillList();
  useDraft();
  if (!chats) loadChats().then(() => mine === turn && chat && dress());
  await refresh({ first: true });
}

/* An iPhone lays its keyboard over the page, then scrolls the page's visible part (visualViewport) down behind it, so the box hid
   behind the keys or the chat went off the top. While the keys are up the chat is shorter by their height (--keys, messages.css),
   and the box stays right above them (--lift: what the phone hasn't scrolled by itself yet). clientHeight, not innerHeight, which
   an iPhone shrinks only sometimes. */
const seen = window.visualViewport;
let keys = 0;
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
    if (end && !$("chat").hidden) toEnd();
  }
  put("--lift", Math.max(0, Math.round(keys - (keys && seen.offsetTop))));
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

async function load({ first = !chat } = {}) {
  /* Everything on the page is read again, back to its oldest message, so nothing deleted stays and nothing is skipped. */
  const club = chat?.club_id ?? known(now.chat)?.club_id;
  if (club) clubNames(club); // asked for beside the messages, not after them
  const mine = turn, r = await readBack({ chat: now.chat, thread: now.thread || null }, shown);
  const names = r.ok && r.chat.club_id ? await clubNames(r.chat.club_id, { wanted: Object.keys(r.people || {}) }) : NO_NAMES;
  if (!stillMe() || mine !== turn) return false;
  if (!r.ok) {
    /* No signal while a chat is open: it stays as it was, and the next look tries again. */
    if (r.why && r.why !== "off") {
      if (first) cantOpen();
      return false;
    }
    turn++;
    now = {};
    chat = null;
    history.replaceState(null, "", "/messages");
    openList(r.why === "off" ? OFF : CLOSED);
    return false;
  }
  const end = first || nearEnd();
  chat = r.chat;
  held = names;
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
  markRead();
  return true;
}

/* Said to the server once it has really been on the screen; asked again if it didn't get through. */
async function markRead() {
  if (!chat || document.visibilityState !== "visible" || last <= read || now.forward || now.report) return;
  const mine = turn, n = last, r = await gameCall("mark_chat_read", { p_chat: chat.id, p_seq: n, p_thread: now.thread || null }).catch(() => null);
  if (mine === turn && r?.ok) {
    read = Math.max(read, n);
    /* Read here, so its number in the list and the menu goes too. */
    const k = left && !now.thread && [...(chats?.clubs || []).flatMap((c) => c.channels), ...(chats?.friends || [])].find((x) => (x.chat ?? x.id) === chat?.id);
    if (k?.new) {
      k.new = 0;
      fillList();
    }
  }
}

function dress() {
  const f = chat.with && chats?.friends?.find((x) => x.username === chat.with);
  if (now.thread) head(chatTitle(chat), "Thread", placeOf({ chat: chat.id }));
  else head(chat.with ? onWords(f?.on) || "Friend" : chat.locked ? `🔒 Locked · ${chat.people} ${chat.people === 1 ? "person" : "people"}` : chat.club, chatTitle(chat), "/messages");
  $("ms-people").hidden = Boolean(chat.with || now.thread);
  $("ms-over").classList.toggle("ms-on", !now.thread && f?.on?.step === "now");
}
function draw() {
  dress();
  const where = chat.with ? chat.with : chatTitle(chat);
  $("ms-lock").hidden = Boolean(now.thread) || more;
  $("ms-lock").textContent = "";
  $("ms-lock").append(hidden(chat.with || chat.locked ? "🔒 " : "👥 "), chat.with
    ? `Only you and ${chat.with} see this chat. Skate Lodge opens a message only if one of you reports it.`
    : chat.locked ? `${chat.people === 1 ? "Only you" : `Only the ${chat.people} people in here`} can see this channel. The president isn't let in unless invited. Skate Lodge opens a message only if someone reports it.`
    : `Everyone in ${chat.club} can read this, and so can anyone who joins later. Skate Lodge opens a message only if someone reports it.`);
  $("ms-older-row").hidden = !more;
  $("ms-unseen").replaceChildren(...(now.thread ? [] : newIn).map((t) => {
    const a = el("a", "ms-unseen", `${t.n} new ${t.n === 1 ? "reply" : "replies"} in a thread`);
    a.prepend(hidden("💬 "));
    a.href = placeOf({ chat: chat.id, thread: t.id });
    return a;
  }));
  $("ms-hint").hidden = !now.thread && shown.length > 5;
  $("ms-hint").textContent = now.thread ? (chat.with ? `Only you and ${chat.with} can read this thread.` : `Everyone in ${where} can read this thread.`)
    : shown.length ? `${isWide() && matchMedia("(hover: hover)").matches ? "Point at" : "Hold"} a message to react, reply or do more.` : chat.can_write ? "No messages yet. Say hello!" : "Nothing yet.";
  $("ms-write").hidden = !chat.can_write;
  tools();
  const shut = chat.with && !chat.can_write ? "One of you is 18 or over and the other is under 18, so this chat is closed to new messages. You can still read it."
    : chat.unchecked && !chat.can_write ? "Nobody can write here until Skate Lodge has checked the club again." // from 0059 on
    : chat.small ? (chat.locked ? "This channel opens for messages once four people are in it." : "A club's channels take new messages once it has four members.") : "";
  $("ms-shut").hidden = !shut;
  $("ms-shut").textContent = shut;
  $("ms-words").placeholder = now.thread ? "Reply in thread" : `Message ${where}`;
  $("ms-words").setAttribute("aria-label", $("ms-words").placeholder);

  /* Only rows that changed are drawn again, so pictures don't blink and a screen reader hears only what's new. */
  const log = $("ms-log"), had = new Map([...log.children].map((n) => [n.dataset.key, n])), want = [];
  const put = (key, sign, make) => {
    let n = had.get(key);
    if (!n || n.sign !== sign) {
      const fresh = make();
      fresh.dataset.key = key;
      fresh.sign = sign;
      if (n?.contains(document.activeElement)) setTimeout(() => fresh.querySelector("button")?.focus({ preventScroll: true }));
      n = fresh;
    }
    want.push(n);
  };
  const replies = Math.max(root?.replies?.n || 0, shown.length);
  const dayLine = (text) => {
    const d = el("p", "ms-day");
    d.append(el("span", null, text));
    return d;
  };
  const one = (m, next) => put(m.id, JSON.stringify([m, next, chat.with, m.official && chat.sign, people[m.from], held.names.get(m.from), m.replies && m.replies.who?.map((w) => people[w])]), () => row(m, next));
  if (root) {
    for (const r of rowsOf([root])) r.m ? one(r.m, false) : put(`root ${r.key}`, r.day, () => dayLine(r.day));
    if (shown.length) put("replies", String(replies), () => {
      const d = dayLine(repliesWords(replies));
      d.classList.add("ms-day--plain");
      return d;
    });
    const first = new Date(root.at).toDateString();
    for (const r of rowsOf(shown)) if (r.m) one(r.m, r.next); else if (new Date(shown.find((m) => r.key === dayOf(m)).at).toDateString() !== first) put(r.key, r.day, () => dayLine(r.day));
  } else for (const r of rowsOf(shown)) r.m ? one(r.m, r.next) : put(r.key, r.day, () => dayLine(r.day));
  const keep = new Set(want);
  for (const n of [...log.children]) if (!keep.has(n)) n.remove();
  want.forEach((n, i) => log.children[i] !== n && log.insertBefore(n, log.children[i] || null));
}
const dayOf = (m) => ((d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)(new Date(m.at));

const personOf = (name) => ({ username: name, ...(people[name] || {}) });
const wordsOf = (m) => drawWords(m, chats?.me || (shown.find((x) => x.mine && x.from) || {}).from);
const when = (m) => {
  const t = el("time", null, time(m.at));
  t.dateTime = m.at;
  return t;
};
function quote(f, label = "Forwarded") {
  const q = el("div", "ms-fwd");
  if (f.gone) q.append(el("p", "note", "The forwarded message was deleted."));
  else q.append(el("p", "ms-fwd-from", [label, f.from && `${f.from} in ${channelName(f.channel)}`, f.at && shortWhen(f.at)].filter(Boolean).join(" · ")), ...[f.words != null || f.broken ? wordsOf(f) : null, f.photo ? photoOf(f.photo_id || f.id, f.from || "a channel") : null].filter(Boolean));
  return q;
}
/* A fundraiser posted by the club's board (0060; design/club-life.jpg, screen 7), with the places open as of the last look. */
function fundraiserCard(c) {
  const d = el("div", "tm-post"), name = el("b"), at = `/team${teamPlace({ club: c.club, view: "fundraiser", id: c.id })}`;
  name.append(hidden("🙌 "), c.name);
  d.append(name, el("p", null, dayLong(c.day)), el("p", null, `${clock(c.from)} to ${clock(c.until)} · ${c.place}`), el("span", `tm-pill${c.open ? " is-good" : ""}`, c.over ? "It's over" : c.open ? `${c.open} of ${c.total} places open` : "No places open"));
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
    const b = button(null, null, (e) => react(m, x.e, !x.mine, e.currentTarget));
    b.setAttribute("aria-pressed", String(x.mine));
    b.setAttribute("aria-label", `${NAMES[x.e]}, ${x.n}`);
    b.append(hidden(EMOJI[x.e]));
    if (!chat.with || x.n > 1) b.append(hidden(` ${x.n}`));
    if (chat.with && !chat.can_write) b.disabled = true;
    r.append(b);
  }
  return r;
}
function threadLink(m, inThread = false) {
  if (!m.replies || now.thread || inThread) return null;
  const a = el("a", "ms-thread");
  a.href = placeOf({ chat: chat.id, thread: m.id });
  for (const w of m.replies.who || []) a.append(headOf(personOf(w)));
  a.append(el("b", null, repliesWords(m.replies.n)), el("span", "ms-last", `Last ${shortWhen(m.replies.last)}`));
  return a;
}

function row(m, next, inThread = false) {
  const mine = m.mine, dm = Boolean(chat.with);
  const r = el("div", `ms-m${dm ? " ms-dm" : ""}${dm && mine ? " is-mine" : ""}${next ? " is-next" : ""}`);
  const name = m.official ? clubName() : mine ? "You" : m.from && called(held, m.from), small = !m.official && !mine && m.from && beside(held, m.from);
  if (m.gone) {
    const w = el("div", "ms-w ms-gone");
    w.append(el("p", "note", m.gone === "hidden" ? "A message you don't see" : m.can_report ? `${m.from ? called(held, m.from) : clubName()} deleted a message` : "This message was deleted"), ...[threadLink(m, inThread)].filter(Boolean));
    if (!dm) r.append(el("span", "ms-nohead"));
    r.append(w);
    /* Deleting it doesn't stop a report (0054): the same hold, straight to the quiet choices. */
    const admins = m.gone === "hidden" && chat.admin;
    if (m.can_report || admins) {
      const more = button(null, "ms-opt", () => sheet(m, more, inThread), admins ? `Delete a message you don't see, ${time(m.at)}` : `${m.from ? "Report or block" : "Report"}: ${m.from || clubName()} deleted a message`);
      more.append(hidden("⋯"));
      w.append(more);
      holdable(r, w, () => sheet(m, more, inThread));
    }
    return r;
  }
  const w = el("div", "ms-w");
  const options = button(null, "ms-opt", () => sheet(m, options, inThread), `React, reply and more: ${name}, ${time(m.at)}`);
  options.append(hidden("☺"));
  const body = [m.words != null || m.broken ? wordsOf(m) : null, m.photo ? photoOf(m.id, name) : null, m.forwarded ? quote(m.forwarded) : null, m.card ? fundraiserCard(m.card) : null];
  if (dm) {
    const bubble = el("div", "ms-bub");
    bubble.append(el("span", "sr", `${name}:`), ...body.filter(Boolean));
    w.append(bubble, ...[reactions(m), threadLink(m, inThread)].filter(Boolean), when(m), options);
  } else {
    if (next) w.append(el("span", "sr", `${name}, `), when(m));
    else {
      const top = el("p", "ms-who");
      top.append(el("b", null, name), " ", ...(small ? [el("span", "ms-user", small), " "] : []), ...(m.official ? [el("span", "ms-official", "Official"), " "] : []), when(m));
      w.append(top);
    }
    w.append(...[...body, reactions(m), threadLink(m, inThread)].filter(Boolean), options);
    if (m.official) r.classList.add("is-club");
    r.append(next ? el("span", "ms-nohead") : m.official ? clubLogo() : headOf(personOf(m.from)));
  }
  r.append(w);
  holdable(r, w, () => sheet(m, options, inThread));
  return r;
}

/* Held for half a second, or a right click. A finger that moves is scrolling. */
function holdable(r, w, open) {
  let timer = 0, at = null;
  const stop = () => {
    clearTimeout(timer);
    r.classList.remove("is-held");
  };
  w.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("button, a")) return;
    at = [e.clientX, e.clientY];
    r.classList.add("is-held");
    clearTimeout(timer);
    timer = setTimeout(() => {
      stop();
      open();
    }, 450);
  });
  w.addEventListener("pointermove", (e) => at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10 && stop());
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) w.addEventListener(t, stop);
  w.addEventListener("contextmenu", (e) => {
    if (e.target.closest("a")) return;
    e.preventDefault();
    stop();
    if (!document.querySelector("dialog[open]")) open();
  });
}

async function react(m, e, on, from = null) {
  if (from) from.disabled = true;
  const r = await gameCall("react", { p_id: m.id, p_emoji: e, p_on: on }).catch(() => null);
  if (from) from.disabled = false;
  if (!stillMe()) return;
  if (!r?.ok) return ($("ms-msg").textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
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
  const act = (icon, text, run) => {
    const b = button(null, "ms-act", run);
    b.append(hidden(icon), el("span", null, text));
    return b;
  };
  const isAdmin = chat.admin && !m.mine;
  const main = () => {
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
    const acts = [];
    if (!chat.with || chat.can_write) acts.push(pick);
    if (!now.thread && !inThread && (chat.can_write || m.replies)) acts.push(act("💬", chat.can_write ? "Reply in thread" : "Open the thread", () => go({ chat: chat.id, thread: m.id })));
    if (!chat.with && !chat.locked && !m.forwarded) acts.push(act("➡️", "Forward", () => go({ ...here, forward: m.id })));
    if (m.words) acts.push(act("📋", "Copy the words", async () => {
      d.close();
      const ok = await navigator.clipboard?.writeText(m.words).then(() => true, () => false);
      $("ms-msg").textContent = ok ? "Copied." : "This device didn't let the page copy.";
    }));
    if (m.mine) acts.push(act("🗑️", "Delete", () => remove("Delete your message for everyone?")));
    const dots = m.mine ? null : button("⋯", "ms-dots", rest, "More");
    box.replaceChildren(el("div", "bell-grab"), ...[dots].filter(Boolean), ...acts);
    box.querySelector(".ms-pick button, .ms-act")?.focus();
  };
  /* The quiet rest, out of the way of the fun (the owner, 2026-12-22). */
  const rest = () => {
    /* Written by someone hidden from this admin by a block or a pause: no name and no words, but it can still go. */
    if (m.gone === "hidden") {
      box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "A message you don't see"), el("p", "note", "You and its writer don't see each other's messages, or their account is paused. As president you can still delete it."),
        act("‹", "Close", () => d.close()), act("🗑️", "Delete, as president", () => remove("Delete this message for everyone?")));
      box.classList.add("ms-quiet");
      return box.querySelector(".ms-act").focus();
    }
    box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "More"), act("‹", m.gone ? "Close" : "Back", m.gone ? () => d.close() : main), act("⚐", "Report this message", () => go({ ...here, report: m.id })),
      ...(m.official || !m.from ? [] : [act("⊘", `Block ${inFull(held, m.from)}`, () => sure(`Block ${inFull(held, m.from)}?`, "Neither of you sees the other's messages, and you're no longer friends. They aren't told. You can unblock them on your account page.", "Block", () => gameCall("block_user", { p_username: m.from }).then((r) => (r?.ok && ringSweep(), r)), () => {
        /* A thread its blocked writer started can't be read any more: back to its chat. */
        if (now.thread && chat && !chat.admin && root?.from === m.from) {
          sessionNote = `${m.from} is blocked. You can unblock them on your account page.`;
          return location.replace(placeOf({ chat: chat.id }));
        }
        if (!chat?.with) return refresh();
        history.replaceState(null, "", "/messages");
        turn++;
        now = {};
        chat = chats = null;
        openList(`${m.from} is blocked. You can unblock them on your account page.`);
      }))]), ...(isAdmin && !m.gone ? [act("🗑️", "Delete, as president", () => remove(`Delete ${m.official ? "the club" : m.from}'s message for everyone?`))] : []));
    box.classList.add("ms-quiet");
    box.querySelector(".ms-act").focus();
  };
  const remove = (words) => sure(words, "It goes at once, here and anywhere it was forwarded. Its words are wiped 14 days later, in case someone reports it.", "Delete", () => gameCall("delete_message", { p_id: m.id }), () => refresh());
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
  $("ms-names").hidden = true;
  fillBox();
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
  as.hidden = !(channel && chat.as_club);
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
    as.replaceChildren(hidden("Send as"), one(false, headOf(personOf(me)), me), one(true, clubLogo(), clubName()));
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
      pic.append(i, button("✕", null, () => {
        draft.photo = null;
        fillBox();
        $("ms-photo").focus();
      }, "Take the photo out"));
    }
  }
}
/* A tap on these keeps the keyboard up. */
for (const id of ["ms-bullets", "ms-at", "ms-names", "ms-as"]) $(id).addEventListener("pointerdown", (e) => document.activeElement === box && e.preventDefault());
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
$("ms-bullets").addEventListener("click", () => putWords(toggleList(box.value, box.selectionStart, box.selectionEnd)));
box.addEventListener("beforeinput", (e) => {
  if (e.inputType !== "insertLineBreak" && e.inputType !== "insertParagraph") return;
  const on = box.selectionStart === box.selectionEnd && nextLine(box.value, box.selectionStart);
  if (!on) return;
  e.preventDefault();
  putWords(on);
});

box.addEventListener("blur", () => setTimeout(() => $("ms-names").contains(document.activeElement) || ($("ms-names").hidden = true), 150));
$("ms-names").addEventListener("focusout", (e) => $("ms-names").contains(e.relatedTarget) || e.relatedTarget === box || ($("ms-names").hidden = true));

/* @ : the channel's people whose name starts like that. */
let names = null;
async function pickName() {
  const list = $("ms-names"), part = chat && !chat.with ? atPart(box.value, box.selectionStart) : null;
  if (part === null) return (list.hidden = true);
  if (!names) {
    const mine = turn, id = chat.id;
    names = gameCall("channel_people", { p_chat: id }).then((r) => (r?.ok ? r.people : []), () => []);
    if (!(await names).length) names = null;
    if (mine !== turn || chat?.id !== id || !names) return;
  }
  const all = await names, still = atPart(box.value, box.selectionStart);
  if (still === null || !all) return (list.hidden = true);
  const hits = all.filter((p) => !p.me && [p.username, held.names.get(p.username) || ""].some((n) => n.toLowerCase().startsWith(still.toLowerCase()))).slice(0, 5);
  $("ms-names-said").textContent = hits.length ? `${hits.length} ${hits.length === 1 ? "person" : "people"} to choose from` : "";
  list.hidden = !hits.length;
  list.replaceChildren(...hits.map((p) => {
    const b = button(null, null, () => {
      const at = box.selectionStart, n = atPart(box.value, at) ?? "";
      list.hidden = true;
      putWords(putIn(box.value, at - n.length - 1, at, `@${p.username} `));
      list.hidden = true;
    }, `@${p.username}, ${beside(held, p.username) ? `${called(held, p.username)}, ` : ""}${roleWords(p)}`);
    b.append(headOf(p), el("span", null, called(held, p.username)), el("small", null, [beside(held, p.username), roleWords(p)].filter(Boolean).join(" · ")));
    return b;
  }));
}
$("ms-at").addEventListener("click", () => {
  putWords(putIn(box.value, box.selectionStart, box.selectionEnd, "@"));
  pickName();
});

$("ms-link").addEventListener("click", () => {
  const from = box.selectionStart, to = box.selectionEnd, s = sheetOf($("ms-link"), "Add a link"), f = el("form", "stack"), label = el("label", "field"), i = el("input"), msg = el("p", "note", "People see where it goes before it opens."), row = el("div", "sf-btns"), go = el("button", "btn", "Add it");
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

$("ms-photo").addEventListener("click", () => $("ms-file").click());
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
  if (e.key === "Escape" && !$("ms-names").hidden) return ($("ms-names").hidden = true);
  if (e.key === "Enter" && !e.isComposing && !$("ms-names").hidden && atPart(box.value, box.selectionStart)) {
    e.preventDefault();
    return $("ms-names").querySelector("button")?.click();
  }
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
  fillBox();
  $("ms-msg").textContent = "";
  const r = await ask("send", { ...place, id: d.id, words, ...(photo ? { photo } : {}), ...(club ? { as_club: true } : {}) });
  d.sending = false;
  if (r.ok) {
    d.for = null;
    if (d.words.trim() === words) d.words = ""; // words typed while it was on its way stay
    if (d.photo === photo) d.photo = null;
    d.club = false; // back to yourself each time, so nothing goes out as the club by accident
  }
  if (![...drafts.values()].includes(d)) return; // someone else is signed in by now
  const here = d === draft && !$("chat").hidden;
  if (d === draft) fillBox();
  if (side.shows(d)) side.refill();
  if (!r.ok) {
    if (here) return ($("ms-msg").textContent = say(r.why));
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

const found = (id) => (root?.id === id ? root : shown.find((m) => m.id === id) || side.messages.find((m) => m.id === id));

async function openForward() {
  const mine = turn, m = found(now.forward), f = $("forward"), { chat: from } = now, thread = now.thread || now.side, back = placeOf({ chat: from, thread });
  if (!chats) await loadChats();
  if (mine !== turn) return;
  if (!m || m.gone || chat.with || chat.locked) return location.replace(back);
  head(chatTitle(chat), "Forward", back);
  const what = el("section", "card"), to = el("fieldset", "card ms-to"), line = el("input"), msg = el("p", "note"), go = el("button", "btn ms-wide", "Forward");
  what.append(quote({ ...m, photo_id: m.id, from: m.official ? clubName() : m.mine ? "You" : m.from, channel: chat.name }, null));
  to.append(el("legend", "fr-k", "Send to"));
  const places = [
    ...(chats?.clubs || []).filter((c) => !m.photo || c.id === chat.club_id).flatMap((c) => c.channels.filter((x) => x.can_write && x.id !== from).map((x) => ({ chat: x.id, name: x.locked ? `🔒 ${x.name}` : channelName(x.name), under: chats.clubs.length > 1 ? c.name : null }))),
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
    if (p.head) l.append(headOf(p.head));
    l.append(who, p.box);
    to.append(l);
  }
  if (!places.length) to.append(el("p", "note", "There's no other chat you can write in yet."));
  line.type = "text";
  line.maxLength = 300;
  line.placeholder = "Add a line (optional)";
  line.setAttribute("aria-label", "Add a line, optional");
  line.className = "ms-line";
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
        const r = p.chat ? await ask("send", { chat: p.chat, id: p.id, words, forward: m.id }) : { ok: false, why: "server" };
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
    if (failed) return (msg.textContent = failed === "signal" || failed === "server" ? "That didn't reach every chat. The ones still ticked are left: try again in a minute." : say(failed));
    sessionNote = n.length === 1 ? `Forwarded to ${n[0].name}.` : `Forwarded to ${n.length} chats.`;
    location.replace(back);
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
  const m = found(now.report), f = $("report"), back = placeOf({ chat: now.chat, thread: now.thread || now.side });
  if (!m || (m.gone && !m.can_report) || m.mine) return location.replace(back);
  const mine = turn, dm = Boolean(chat.with);
  head("Messages", "Report a message", back);
  const what = el("section", "card ms-to"), why = el("fieldset", "card ms-to"), p = el("div", "ms-reported");
  const who = m.official || !m.from ? clubName() : m.from, club = m.official || !m.from;
  p.append(el("b", null, `${who} · ${shortWhen(m.at)}`), ...[m.gone ? el("p", "note", "The message they deleted.") : null, m.words != null || m.broken ? wordsOf(m) : null, m.photo && !m.gone ? photoOf(m.id, who) : null, m.forwarded ? quote(m.forwarded) : null].filter(Boolean));
  const [five, before] = tick("checkbox", "And the 5 messages before it"), [also, block] = tick("checkbox", `Also block ${m.from}`);
  block.checked = !club;
  also.hidden = club;
  what.append(el("h2", "fr-k", "We'll open"), p, five);
  why.append(el("legend", "fr-k", "What's wrong?"), ...REASONS.map(([v, t]) => tick("radio", t, v)[0]));
  const msg = el("p", "note", "Nothing else in the chat is opened. They aren't told who reported it."), row = el("div", "sf-btns"), go = el("button", "btn", "Send report");
  msg.setAttribute("role", "status");
  go.type = "submit";
  row.append(button("Cancel", "btn btn--plain", () => location.replace(back)), go);
  f.onsubmit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    const r = await gameCall("report_message", { p_id: m.id, p_reason: f.querySelector('input[name="ms-why"]:checked')?.value, p_before: before.checked, p_block: block.checked }).catch(() => null);
    go.disabled = false;
    if (!r?.ok) return (msg.textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
    if (block.checked) ringSweep();
    if (!stillMe() || mine !== turn) return;
    const said = `Thank you. Your report went to Skate Lodge${block.checked ? `, and ${m.from} is blocked. You can unblock them on your account page.` : "."}`;
    if (block.checked && dm) {
      history.replaceState(null, "", "/messages");
      turn++;
      now = {};
      chat = chats = null;
      return openList(said);
    }
    sessionNote = said;
    /* A thread they started can't be read any more, so back to its chat. */
    const thread = now.thread || now.side;
    location.replace(block.checked && thread && !chat.admin && found(thread)?.from === m.from ? placeOf({ chat: now.chat }) : back);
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
  document.body.classList.toggle("ms-sided", Boolean(now.side && chat));
}
async function move() {
  const was = now, had = chat;
  turn++;
  line = Promise.resolve();
  document.querySelector("dialog[open]")?.close();
  column();
  now = placeHere();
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
  if (now.make) {
    chat = null;
    return openMake();
  }
  if (!now.chat) {
    chat = null;
    if (was.chat || was.friend) window.scrollTo(0, 0);
    return openList().then(first);
  }
  if (now.forward || now.report) {
    /* Opened from a chat already on the page; an old address with nothing behind it goes to the chat. */
    if (!same) return location.replace(placeOf({ chat: now.chat, thread: now.thread || now.side }));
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
  const mine = turn;
  await openChat();
  besideIt();
  if (mine !== turn || !chat || !sessionNote) return;
  $("ms-msg").textContent = sessionNote;
  sessionNote = "";
}
/* A wide window has room for a chat beside the list, so the page starts in one: the club's first channel, or the first
   friend you've written with. Only as the page opens, and never over something the list has to say. */
let started = false;
/* A window made wider or narrower, or a tablet turned: only the columns change, and a thread moves between its pane and
   its own page. A form half filled in, an open sheet and where you'd scrolled to all stay (review, 2026-12-23). */
function resized() {
  column();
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
  const c = go && (chats.clubs?.[0]?.channels[0]?.id ?? chats.friends?.find((f) => f.chat)?.chat);
  if (!c) return;
  history.replaceState(history.state, "", placeOf({ chat: c }));
  move();
}
window.addEventListener("hashchange", move);
if (typeof matchMedia === "function") for (const q of [WIDE, ROOMY]) matchMedia(q).addEventListener?.("change", resized);
$("ms-people").addEventListener("click", () => {
  if (!chat || document.querySelector("dialog[open]")) return;
  peopleSheet(chat, $("ms-people"), {
    changed: () => ((names = null), refresh()),
    left: (said) => {
      history.replaceState(null, "", "/messages");
      turn++;
      now = {};
      chat = chats = null;
      openList(said);
    },
  });
});
$("ms-back").addEventListener("click", (e) => {
  e.preventDefault();
  /* Goes back rather than on, so the phone's own Back never opens what was just left. */
  const { hash } = new URL($("ms-back").href);
  if (hash) return location.replace(hash);
  history.replaceState(null, "", "/messages");
  move();
});

/* While a chat is on the screen: "anything new?" every 4 seconds, and every 15 once nobody has touched the page for
   three minutes. The list looks every 30. Nothing at all while the page is hidden. */
let touched = Date.now(), looked = 0, listed = Date.now(), looking = false;
for (const t of ["pointerdown", "keydown", "scroll"]) window.addEventListener(t, () => (touched = Date.now()), { passive: true });
async function look(force = false) {
  if (document.visibilityState === "visible" && !stillMe()) return;
  if (looking || document.visibilityState !== "visible" || (!force && Date.now() - looked < (!now.chat && !now.friend && chats ? 30000 : Date.now() - touched < 180000 ? 4000 : 15000))) return;
  looking = true;
  looked = Date.now();
  const mine = turn;
  try {
    if (now.make) return;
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
        /* A fourth member opens a channel without a word in it, so its number doesn't change. */
        const k = mine === turn && chat && !chat.with && known(chat.id);
        if (k && Boolean(k.can_write) !== Boolean(chat.can_write)) await refresh();
        if (mine !== turn) return;
      }
      markRead();
      /* One that never answers doesn't stop the next look. */
      const s = await inTime(gameCall("chat_stamp", { p_chat: chat.id }), 10000);
      if (mine !== turn || s?.error) return;
      if (s !== stamp) await refresh();
      else if (side.open && !(side.stamp >= s)) await side.refresh(); // the pane missed a read
    } else await openList(null);
  } catch {
    /* No signal: the next look tries again. */
  } finally {
    looking = false;
  }
}
setInterval(look, 1000);
document.addEventListener("visibilitychange", () => look(true));

move();
