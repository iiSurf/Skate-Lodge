/* Messages (MESSAGES.md; design/messages.jpg and screens 6 to 8 of design/friends-pond-chat.jpg, approved by the owner
   2026-12-22): a club's channels and announcements, and chats between two friends. The database decides who sees and
   writes what (0054_messages.sql). Words and names only ever go on the page as text, and nothing is kept on the phone. */

import { gameCall, signedInAs } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { onWords } from "./account/online.js";
import { headOf } from "./pond/heads.js";
import { ringSweep } from "./coachclip/api.js";
import { ringPush } from "./push.js";
import { ask } from "./messages/api.js";
import { REACTIONS, readPlace, placeOf, time, shortWhen, rowsOf, repliesWords, say } from "./messages/model.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
const hidden = (text, cls = null) => {
  const s = el("span", cls, text);
  s.setAttribute("aria-hidden", "true");
  return s;
};
const VIEWS = ["list", "chat", "forward", "report"];
const EMOJI = Object.fromEntries(REACTIONS.map(([k, e]) => [k, e])), NAMES = Object.fromEntries(REACTIONS.map(([k, , n]) => [k, n]));
const CLOSED = "You can't open this chat. You may have left the club, or you aren't friends any more.";
const OFF = "Messages are switched off for now. Nothing is lost.";
const TROUBLE = "Can't reach your account. This is how it looked a moment ago.";

let chats = null; // my_chats, the newest answer
let now = {}; // where the page is: readPlace's answer
let chat = null; // the open chat: { id, name, with, can_write, … }
let shown = [], root = null, people = {}, more = false, stamp = null, last = 0, read = 0, newIn = []; // what's on the page
let keepY = 0; // where the chat was, for coming back from Forward or Report
let turn = 0; // goes up with every move, so a late answer never lands on another chat

const head = (over, title, back = null) => {
  $("ms-over").textContent = over || "";
  $("ms-h").textContent = title;
  $("ms-back").hidden = !back;
  if (back) $("ms-back").href = back;
};
const show = (view) => {
  $("loading").hidden = Boolean(view);
  $("need").hidden = true;
  for (const v of VIEWS) $(v).hidden = v !== view;
  document.body.classList.toggle("ms-in", view === "chat");
  $("ms-foot").hidden = view !== "list";
};
const channelName = (n) => `# ${n}`;
const chatTitle = (c) => (c.with ? c.with : c.admins_only ? "Announcements" : channelName(c.name));

/* Nothing came: signed out, or no signal, a paused account, no username. */
function cantOpen() {
  $("loading").hidden = true;
  return explainNeed({ failed: Boolean(signedInAs()) });
}

async function loadChats() {
  const r = await gameCall("my_chats").catch(() => ({ error: true }));
  if (r && !r.error) chats = r;
  return r;
}

/* ---------- the list ---------- */

async function openList(said = "") {
  const mine = turn;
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
  head(chats.clubs?.length === 1 ? chats.clubs[0].name : "", "Messages");
  show("list");
  /* A refresh never takes the box a skater is typing in. */
  if (document.activeElement?.closest?.(".ms-new form")) return;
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
    return a;
  };
  const card = (title, ...rows) => {
    const c = el("section", "card ms-card");
    c.append(el("h2", "fr-k", title), ...rows);
    return c;
  };
  for (const c of chats.clubs || []) {
    if (chats.clubs.length > 1) out.push(el("p", "ms-club", c.name));
    const news = c.channels.filter((x) => x.admins_only), rest = c.channels.filter((x) => !x.admins_only);
    if (news.length) out.push(card("From the club", ...news.map((x) => row(placeOf({ chat: x.id }), "Announcements", x.new, hidden("📣")))));
    if (rest.length) out.push(card("Channels", ...rest.map((x) => row(placeOf({ chat: x.id }), channelName(x.name), x.new))));
    if (c.admin) out.push(newChannel(c)); // the same one each time, so a name half typed stays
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
    const about = pick?.value || name;
    const r = await gameCall("report_closed_chat", { p_username: about, p_chat: channel?.id ?? null, p_reason: f.querySelector('input[name="ms-why"]:checked')?.value }).catch(() => null);
    go.disabled = false;
    if (!r?.ok) return (msg.textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
    ringSweep();
    d.close();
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

/* Club admins only: the database checks again. */
const makers = new Map();
function newChannel(club) {
  if (makers.has(club.id)) return makers.get(club.id);
  const box = el("div", "ms-new");
  makers.set(club.id, box);
  const start = () => {
    const f = el("form", "card stack"), label = el("label", "field"), name = el("input"), msg = el("p", "note"), row = el("div", "fr-inrow"), go = el("button", "btn btn--small", "Make it");
    name.type = "text";
    name.maxLength = 24;
    name.required = true;
    name.autocomplete = "off";
    name.setAttribute("autocapitalize", "none");
    name.placeholder = "carpools";
    label.append(el("span", null, "The channel's name"), name);
    msg.setAttribute("role", "status");
    msg.textContent = `Everyone in ${club.name} can read and write in it.`;
    go.type = "submit";
    row.append(go, button("Cancel", "btn btn--plain btn--small", () => {
      box.replaceChildren(open);
      open.focus();
    }));
    f.append(label, msg, row);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      go.disabled = true;
      const r = await gameCall("make_channel", { p_club: club.id, p_name: name.value }).catch(() => null);
      go.disabled = false;
      if (!r?.ok) return (msg.textContent = r?.why ? say(r.why) : "That didn't go through. Try again in a minute.");
      box.replaceChildren(open);
      location.hash = placeOf({ chat: r.chat });
    });
    box.replaceChildren(f);
    name.focus();
  };
  const open = button("+ New channel (president)", "btn btn--plain ms-wide", start);
  box.append(open);
  return box;
}

/* ---------- a chat, or one of its threads ---------- */

async function openFriend(name) {
  const mine = turn;
  const r = await gameCall("chat_with", { p_username: name }).catch(() => ({ error: true }));
  if (mine !== turn) return;
  if (!r || r.error) return cantOpen();
  if (!r.ok) {
    history.replaceState(null, "", "/messages");
    now = {};
    return openList(r.why === "off" ? OFF : r.why === "ages" ? "Messages are only between friends who are both 18 or over, or both under 18." : "You can only message your friends.");
  }
  history.replaceState(null, "", `/messages${placeOf({ chat: r.chat })}`);
  now = readPlace(location.hash);
  openChat();
}

/* What the list already knows about a chat, for its name before it loads. */
function known(id) {
  for (const c of chats?.clubs || []) for (const x of c.channels) if (x.id === id) return { ...x, club: c.name };
  const f = chats?.friends?.find((x) => x.chat === id);
  return f ? { id, with: f.username } : null;
}

async function openChat() {
  const mine = turn;
  chat = null;
  shown = [];
  root = null;
  people = {};
  stamp = null;
  last = read = 0;
  $("ms-log").replaceChildren();
  $("ms-news").hidden = true;
  $("ms-said").textContent = $("ms-msg").textContent = "";
  /* Nothing of the last chat stays while this one loads: words typed then went to the wrong place (review, 2026-12-22). */
  const k = known(now.chat);
  if (now.thread) head(k ? chatTitle(k) : "", "Thread", placeOf({ chat: now.chat }));
  else head(k?.club, k ? chatTitle(k) : "Messages", "/messages");
  show(null);
  useDraft();
  if (!chats) loadChats().then(() => mine === turn && chat && dress());
  await refresh({ first: true });
}

const nearEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
const toEnd = () => window.scrollTo(0, document.documentElement.scrollHeight);

/* One look at a time, in the order asked for. Leaving a chat starts a new line. */
let line = Promise.resolve();
const inLine = (f) => (line = line.then(f, f));
const refresh = (opts) => inLine(() => load(opts));

const PAGES = 5; // of 50, the most read again when something changes
async function load({ first = !chat } = {}) {
  const mine = turn, place = { chat: now.chat, thread: now.thread || null }, r = await ask("read", place);
  if (mine !== turn) return false;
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
  /* Everything on the page is read again, back to its oldest message, so nothing deleted stays and nothing is skipped. */
  const oldest = shown[0]?.seq ?? Infinity;
  let list = r.messages, rest = r.more;
  for (let n = 1; n < PAGES && rest && list[0].seq > oldest; n++) {
    const older = await ask("read", { ...place, before: list[0].seq });
    if (mine !== turn || !older.ok) return false;
    list = [...older.messages, ...list];
    rest = older.more;
    Object.assign(people, older.people);
  }
  const end = first || nearEnd();
  chat = r.chat;
  stamp = r.stamp;
  root = r.root;
  shown = list;
  more = rest;
  last = r.last;
  newIn = r.threads || [];
  Object.assign(people, r.people);
  if (now.forward || now.report) return true;
  show("chat");
  draw();
  if (end) toEnd();
  markRead();
  if (first) news();
  return true;
}

/* Said to the server once it has really been on the screen; asked again if it didn't get through. */
async function markRead() {
  if (!chat || document.visibilityState !== "visible" || last <= read || now.forward || now.report) return;
  const mine = turn, n = last, r = await gameCall("mark_chat_read", { p_chat: chat.id, p_seq: n, p_thread: now.thread || null }).catch(() => null);
  if (mine === turn && r?.ok) read = Math.max(read, n);
}

function dress() {
  const f = chat.with && chats?.friends?.find((x) => x.username === chat.with);
  if (now.thread) head(chatTitle(chat), "Thread", placeOf({ chat: chat.id }));
  else head(chat.with ? onWords(f?.on) || "Friend" : chat.club, chatTitle(chat), "/messages");
  $("ms-over").classList.toggle("ms-on", !now.thread && f?.on?.step === "now");
}
function draw() {
  dress();
  const where = chat.with ? chat.with : chatTitle(chat);
  $("ms-lock").hidden = Boolean(now.thread) || more;
  $("ms-lock").textContent = "";
  $("ms-lock").append(hidden(chat.with ? "🔒 " : "👥 "), chat.with
    ? `Only you and ${chat.with} see this chat. Skate Lodge opens a message only if one of you reports it.`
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
    : shown.length ? "Hold a message to react, reply or do more." : chat.can_write ? "No messages yet. Say hello!" : "Nothing yet.";
  $("ms-write").hidden = !chat.can_write;
  const shut = chat.with && !chat.can_write ? "One of you is 18 or over and the other is under 18, so this chat is closed to new messages. You can still read it."
    : chat.small ? "A club's channels take new messages once it has four members." : "";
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
  const one = (m, next) => put(m.id, JSON.stringify([m, next, chat.with, chat.admins_only, people[m.from], m.replies && m.replies.who?.map((w) => people[w])]), () => row(m, next));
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
const wordsOf = (m) => el("p", "ms-words", m.broken ? "This message can't be opened." : m.words);
const when = (m) => {
  const t = el("time", null, time(m.at));
  t.dateTime = m.at;
  return t;
};
function quote(f, label = "Forwarded") {
  const q = el("div", "ms-fwd");
  if (f.gone) q.append(el("p", "note", "The forwarded message was deleted."));
  else q.append(el("p", "ms-fwd-from", [label, f.from && `${f.from} in ${channelName(f.channel)}`, f.at && shortWhen(f.at)].filter(Boolean).join(" · ")), wordsOf(f));
  return q;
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
function threadLink(m) {
  if (!m.replies || now.thread) return null;
  const a = el("a", "ms-thread");
  a.href = placeOf({ chat: chat.id, thread: m.id });
  for (const w of m.replies.who || []) a.append(headOf(personOf(w)));
  a.append(el("b", null, repliesWords(m.replies.n)), el("span", "ms-last", `Last ${shortWhen(m.replies.last)}`));
  return a;
}

function row(m, next) {
  const mine = m.mine, dm = Boolean(chat.with);
  const r = el("div", `ms-m${dm ? " ms-dm" : ""}${dm && mine ? " is-mine" : ""}${next ? " is-next" : ""}`);
  const name = mine ? "You" : m.from;
  if (m.gone) {
    const w = el("div", "ms-w ms-gone");
    w.append(el("p", "note", m.gone === "hidden" ? "A message you don't see" : m.can_report ? `${m.from} deleted a message` : "This message was deleted"), ...[threadLink(m)].filter(Boolean));
    if (!dm) r.append(el("span", "ms-nohead"));
    r.append(w);
    /* Deleting it doesn't stop a report (0054): the same hold, straight to the quiet choices. */
    const admins = m.gone === "hidden" && chat.admin;
    if (m.can_report || admins) {
      const more = button(null, "ms-opt", () => sheet(m, more), admins ? `Delete a message you don't see, ${time(m.at)}` : `Report or block: ${m.from} deleted a message`);
      more.append(hidden("⋯"));
      w.append(more);
      holdable(r, w, () => sheet(m, more));
    }
    return r;
  }
  const w = el("div", "ms-w");
  const options = button(null, "ms-opt", () => sheet(m, options), `React, reply and more: ${name}, ${time(m.at)}`);
  options.append(hidden("☺"));
  const body = [m.words != null || m.broken ? wordsOf(m) : null, m.forwarded ? quote(m.forwarded) : null];
  if (dm) {
    const bubble = el("div", "ms-bub");
    bubble.append(el("span", "sr", `${name}:`), ...body.filter(Boolean));
    w.append(bubble, ...[reactions(m), threadLink(m)].filter(Boolean), when(m), options);
  } else if (chat.admins_only && !now.thread) {
    r.classList.add("is-news");
    const k = el("p", "ms-k");
    k.append(hidden("📣 "), `Announcement · ${name} · `, when(m));
    w.append(k, ...[...body, reactions(m), threadLink(m)].filter(Boolean), options);
  } else {
    if (next) w.append(el("span", "sr", `${name}, `), when(m));
    else {
      const top = el("p", "ms-who");
      top.append(el("b", null, name), " ", when(m));
      w.append(top);
    }
    w.append(...[...body, reactions(m), threadLink(m)].filter(Boolean), options);
    r.append(next ? el("span", "ms-nohead") : headOf(personOf(m.from)));
  }
  r.append(w);
  holdable(r, w, () => sheet(m, options));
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
  if (!r?.ok) return ($("ms-msg").textContent = r?.why === "limit" ? say("limit") : "That didn't go through. Try again in a minute.");
  await refresh();
}

/* ---------- hold a message ---------- */

function sheet(m, opener) {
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
    if (!now.thread && (chat.can_write || m.replies)) acts.push(act("💬", chat.can_write ? "Reply in thread" : "Open the thread", () => go({ chat: chat.id, thread: m.id })));
    if (!chat.with && !m.forwarded) acts.push(act("➡️", "Forward", () => go({ ...now, forward: m.id })));
    if (m.words) acts.push(act("📋", "Copy the words", async () => {
      d.close();
      const ok = await navigator.clipboard?.writeText(m.words).then(() => true, () => false);
      $("ms-msg").textContent = ok ? "Copied." : "This phone didn't let the page copy.";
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
    box.replaceChildren(el("div", "bell-grab"), el("h2", "ms-more", "More"), act("‹", m.gone ? "Close" : "Back", m.gone ? () => d.close() : main), act("⚐", "Report this message", () => go({ ...now, report: m.id })),
      act("⊘", `Block ${m.from}`, () => sure(`Block ${m.from}?`, "Neither of you sees the other's messages, and you're no longer friends. They aren't told. You can unblock them on your account page.", "Block", () => gameCall("block_user", { p_username: m.from }), () => {
        ringSweep();
        if (!chat?.with) return refresh();
        history.replaceState(null, "", "/messages");
        turn++;
        now = {};
        chat = chats = null;
        openList(`${m.from} is blocked. You can unblock them on your account page.`);
      })), ...(isAdmin && !m.gone ? [act("🗑️", "Delete, as president", () => remove(`Delete ${m.from}'s message for everyone?`))] : []));
    box.classList.add("ms-quiet");
    box.querySelector(".ms-act").focus();
  };
  const remove = (words) => sure(words, "It goes at once, here and anywhere it was forwarded. Its words are wiped 14 days later, in case someone reports it.", "Delete", () => gameCall("delete_message", { p_id: m.id }), () => refresh());
  const sure = (words, note, label, run, then) => {
    const msg = el("p", "note", note);
    msg.setAttribute("role", "status");
    const yes = button(label, "btn", async () => {
      yes.disabled = true;
      const r = await run().catch(() => null);
      if (!r?.ok) {
        yes.disabled = false;
        return (msg.textContent = "That didn't go through. Try again in a minute.");
      }
      to = $("ms-h");
      d.close();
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
const box = $("ms-words");
function useDraft() {
  const key = `${now.chat} ${now.thread || ""}`;
  if (!drafts.has(key)) drafts.set(key, { words: "", id: null, for: null, sending: false });
  draft = drafts.get(key);
  fillBox();
}
function fillBox() {
  if (box.value !== draft.words) box.value = draft.words;
  $("ms-send").disabled = Boolean(draft.sending);
  box.style.setProperty("height", "auto");
  if (box.value) box.style.setProperty("height", `${Math.min(box.scrollHeight, 160)}px`);
}
box.addEventListener("input", () => {
  draft.words = box.value;
  fillBox();
});
/* A real keyboard sends with Enter (Shift and Enter for a new line); a phone's Return is a new line. */
box.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  e.preventDefault();
  $("ms-write").requestSubmit();
});
$("ms-write").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = draft, words = d.words.trim(), place = { chat: now.chat, thread: now.thread || null };
  if (!chat || !words || d.sending) return;
  const name = chatTitle(chat);
  if (d.for !== words) (d.id = crypto.randomUUID()), (d.for = words);
  d.sending = true;
  fillBox();
  $("ms-msg").textContent = "";
  const r = await ask("send", { ...place, id: d.id, words });
  d.sending = false;
  if (r.ok) {
    d.for = null;
    if (d.words.trim() === words) d.words = ""; // words typed while it was on its way stay
  }
  const here = d === draft && !$("chat").hidden;
  if (d === draft) fillBox();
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
    if (mine !== turn) return;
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

/* The club's newest announcement stands above its channels for two weeks. */
async function news() {
  const mine = turn;
  if (chat.with || chat.admins_only || now.thread) return;
  if (!chats) await loadChats();
  const c = chats?.clubs?.find((x) => x.channels.some((y) => y.id === chat?.id)), a = c?.channels.find((x) => x.admins_only);
  if (!a || mine !== turn) return;
  const r = await ask("read", { chat: a.id }), m = r.ok && r.messages.findLast((x) => x.words);
  if (!m || mine !== turn || Date.now() - new Date(m.at) > 14 * 86400000) return;
  const end = nearEnd(), n = $("ms-news"), k = el("span", "ms-k");
  k.append(hidden("📣 "), "Announcement · club president");
  n.href = placeOf({ chat: a.id });
  n.replaceChildren(k, el("span", "ms-news-words", m.words));
  n.hidden = false;
  if (end) toEnd();
}

/* ---------- forward ---------- */

const found = (id) => (root?.id === id ? root : shown.find((m) => m.id === id));

async function openForward() {
  const mine = turn, m = found(now.forward), f = $("forward"), { chat: from, thread } = now, back = placeOf({ chat: from, thread });
  if (!chats) await loadChats();
  if (mine !== turn) return;
  if (!m || m.gone || chat.with) return location.replace(back);
  head(chatTitle(chat), "Forward", back);
  const what = el("section", "card"), to = el("fieldset", "card ms-to"), line = el("input"), msg = el("p", "note"), go = el("button", "btn ms-wide", "Forward");
  what.append(quote({ ...m, from: m.mine ? "You" : m.from, channel: chat.name }, null));
  to.append(el("legend", "fr-k", "Send to"));
  const places = [
    ...(chats?.clubs || []).flatMap((c) => c.channels.filter((x) => x.can_write && x.id !== from).map((x) => ({ chat: x.id, name: x.admins_only ? "Announcements" : channelName(x.name), under: chats.clubs.length > 1 ? c.name : null }))),
    ...(chats?.friends || []).filter((x) => x.can_write).map((x) => ({ chat: x.chat, friend: x.username, name: x.username, head: x })),
  ];
  const picked = () => places.filter((p) => p.box.checked);
  const title = () => {
    const n = picked();
    go.textContent = !n.length ? "Forward" : n.length === 1 ? `Forward to ${n[0].name}` : `Forward to ${n.length} chats`;
    go.disabled = !n.length;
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
    const n = picked();
    if (!n.length || go.disabled) return;
    go.disabled = true;
    let failed = null;
    for (const p of n) {
      if (!p.chat) p.chat = (await gameCall("chat_with", { p_username: p.friend }).catch(() => null))?.chat;
      const r = p.chat ? await ask("send", { chat: p.chat, id: p.id, words: line.value.trim(), forward: m.id }) : { ok: false, why: "server" };
      if (r.ok) {
        p.box.checked = false;
        p.box.disabled = true;
      } else failed = r.why || "forward";
    }
    ringPush();
    if (mine !== turn) return;
    title();
    if (failed) return (msg.textContent = failed === "signal" || failed === "server" ? "That didn't reach every chat. The ones still ticked are left: try again in a minute." : say(failed));
    sessionNote = n.length === 1 ? `Forwarded to ${n[0].name}.` : `Forwarded to ${n.length} chats.`;
    location.replace(back);
  };
  f.replaceChildren(what, to, el("p", "note", "Only chats you can already write in are listed. Announcements isn't, unless you're the club's president."), line, msg, go);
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
  const m = found(now.report), f = $("report"), back = placeOf({ chat: now.chat, thread: now.thread });
  if (!m || (m.gone && !m.can_report) || m.mine) return location.replace(back);
  const mine = turn, dm = Boolean(chat.with);
  head("Messages", "Report a message", back);
  const what = el("section", "card ms-to"), why = el("fieldset", "card ms-to"), p = el("div", "ms-reported");
  p.append(el("b", null, `${m.from} · ${shortWhen(m.at)}`), ...[m.gone ? el("p", "note", "The message they deleted.") : null, m.words != null || m.broken ? wordsOf(m) : null, m.forwarded ? quote(m.forwarded) : null].filter(Boolean));
  const [five, before] = tick("checkbox", "And the 5 messages before it"), [also, block] = tick("checkbox", `Also block ${m.from}`);
  block.checked = true;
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
    if (mine !== turn) return;
    const said = `Thank you. Your report went to Skate Lodge${block.checked ? `, and ${m.from} is blocked. You can unblock them on your account page.` : "."}`;
    if (block.checked && dm) {
      history.replaceState(null, "", "/messages");
      turn++;
      now = {};
      chat = chats = null;
      return openList(said);
    }
    sessionNote = said;
    location.replace(back);
  };
  f.replaceChildren(what, why, msg, also, row);
  show("report");
  window.scrollTo(0, 0);
}

/* ---------- moving about ---------- */

async function move() {
  const was = now, had = chat;
  turn++;
  line = Promise.resolve();
  document.querySelector("dialog[open]")?.close();
  now = readPlace(location.hash);
  const same = had && was.chat === now.chat && was.thread === now.thread;
  if (now.friend) return openFriend(now.friend);
  if (!now.chat) {
    chat = null;
    if (was.chat || was.friend) window.scrollTo(0, 0);
    return openList();
  }
  if (now.forward || now.report) {
    /* Opened from a chat already on the page; an old address with nothing behind it goes to the chat. */
    if (!same) return location.replace(placeOf({ chat: now.chat, thread: now.thread }));
    if (!was.forward && !was.report) keepY = window.scrollY;
    return now.forward ? openForward() : openReport();
  }
  if (same) {
    show("chat");
    draw();
    fillBox();
    window.scrollTo(0, keepY);
    $("ms-msg").textContent = sessionNote;
    sessionNote = "";
    return refresh();
  }
  await openChat();
}
window.addEventListener("hashchange", move);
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
  if (looking || document.visibilityState !== "visible" || (!force && Date.now() - looked < (!now.chat && !now.friend && chats ? 30000 : Date.now() - touched < 180000 ? 4000 : 15000))) return;
  looking = true;
  looked = Date.now();
  const mine = turn;
  try {
    if (now.friend) await openFriend(now.friend);
    else if (now.chat && !chat) await refresh(); // it didn't open: try again
    else if (chat) {
      if (Date.now() - listed > 60000) {
        listed = Date.now();
        await loadChats();
        if (mine === turn && chat && !$("chat").hidden) dress();
      }
      markRead();
      const s = await gameCall("chat_stamp", { p_chat: chat.id });
      if (mine === turn && !s?.error && s !== stamp) await refresh();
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
