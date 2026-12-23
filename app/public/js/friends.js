/* The Friends page (the owner's choices and drawing, 2026-11-30, design/friends.html): add by username (a request the
   other skater accepts) or by showing your code in person (the other phone's own Camera scans it; 10 minutes, once,
   friends at once). Everything is decided by the database (0013_friends.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { codeFromHash } from "./friends/code.js";
import { needWhy, explainNeed } from "./account/need.js";
import { onWords, onRank, tellOnce } from "./account/online.js";
import { headOf } from "./pond/heads.js";
import { dressedAs, DEFAULT } from "./skill/outfit.js";
import { onlyFor } from "./friends/same.js";
import { inTime } from "./push.js";

const $ = (id) => document.getElementById(id);
const PENDING = "skatelodge.friendcode.v1";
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
const avatar = (p) => {
  const a = el("span", "sf-av", String(p.username || "?").slice(0, 1).toUpperCase());
  if (/^#[0-9a-f]{6}$/.test(p.colour || "")) {
    a.style.setProperty("--c", p.colour);
    if (["#9fd3f5", "#c9b8ff", "#f4c04e", "#ffb3a7"].includes(p.colour)) a.style.setProperty("color", "#0e2347");
  }
  return a;
};
const day = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/* A scanned code arrives after # (never sent to a server). Only an exact code is taken, kept in this tab only, and the
   address is cleaned at once. */
const fromLink = codeFromHash(location.hash);
let cardFor = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash)?.[1] || null; // a friend's card, opened from Home or a pond
if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
try {
  if (fromLink) sessionStorage.setItem(PENDING, fromLink);
} catch {}
const pending = () => {
  try {
    return codeFromHash(`#add=${sessionStorage.getItem(PENDING) || ""}`);
  } catch {
    return null;
  }
};

let data = null;

async function start() {
  data = await gameCall("my_friends");
  $("loading").hidden = true;
  if (!data || data.error) {
    /* A scanned code waiting, and signed in with no signal: "Can't reach your account", not "Sign in" (bug hunt,
       2026-12-04). The code stays in the tab for Try again. */
    const why = needWhy({ failed: Boolean(data?.error) });
    if (pending() && why !== "away") return ($("signin").hidden = false);
    return explainNeed({ failed: Boolean(data?.error) });
  }
  const code = pending();
  if (code) return useCode(code);
  draw();
  /* A card asked for by a link, or the one that was open before a reload or a visit to a pond. */
  cardFor ||= history.state?.card || null;
  if (cardFor) openCard(cardFor, false);
  tellOnce($("tell")).catch(() => {});
}

/* The scanned code stays in the tab until use_friend_code answers, yes or a real no: with no answer (the signal
   dropped), it is kept, and the button tries it again (sweep, 2026-12-13). */
async function useCode(code) {
  const r = await gameCall("use_friend_code", { p_code: code });
  $("result").hidden = false;
  if (!r || r.error) {
    $("result-av").replaceWith(Object.assign(avatar({ username: "?" }), { id: "result-av" }));
    $("result-av").classList.add("fr-big");
    $("result-title").textContent = "Can't reach your account";
    $("result-note").textContent = "Your friend's code is kept on this page. When you have signal, tap Try again.";
    $("result-ok").textContent = "Try again";
    return $("result-ok").focus();
  }
  try {
    sessionStorage.removeItem(PENDING);
  } catch {}
  $("result-ok").textContent = "See your friends";
  $("result-av").replaceWith(Object.assign(avatar(r?.ok ? { username: r.username, colour: r.colour } : { username: "?" }), { id: "result-av" }));
  $("result-av").classList.add("fr-big");
  if (r?.ok) {
    $("result-title").textContent = `You're friends with ${r.username}`;
    $("result-note").textContent = "You can remove each other any time, and the other isn't told. Being friends doesn't share where you skate.";
  } else {
    $("result-title").textContent = r?.why === "own" ? "That's your own code" : "That code didn't work";
    $("result-note").textContent = r?.why === "limit" ? "That's the most tries for today. Try again tomorrow."
      : r?.why === "own" ? "Show it to a friend so they can scan it with their phone's Camera."
      : "Codes work once, for 10 minutes. Ask your friend to show a new one.";
  }
  $("result-ok").focus();
}
$("result-ok").addEventListener("click", async () => {
  $("result").hidden = true;
  const waiting = pending();
  if (waiting) return useCode(waiting);
  data = await gameCall("my_friends");
  /* The signal dropped after the code was used: say so, not an empty page and an error (bug hunt, 2026-12-04). */
  if (!data || data.error) return explainNeed({ failed: Boolean(data?.error) });
  draw();
});

function draw() {
  $("page").hidden = !$("card").hidden; // a refresh never puts the list under an open card
  list("asked-me", data.asked_me, (p) => [
    button("Accept", "btn btn--small", async (e) => {
      e.currentTarget.disabled = true;
      const r = await gameCall("answer_request", { p_username: p.username, p_yes: true });
      say(r?.ok ? `You're friends with ${p.username}.` : "That didn't go through. Try again in a minute.");
      refresh();
    }, `Accept ${p.username}`),
    dots(p, [{ label: "Decline", sub: "They aren't told.", icon: "×", run: async () => ((await gameCall("answer_request", { p_username: p.username, p_yes: false }))?.ok ? (refresh(), `You declined ${p.username}.`) : null) }]),
  ], (p) => p.title || "");
  drawFriends();
  list("i-asked", data.i_asked, (p) => [button("Cancel", "btn btn--plain btn--small", async () => {
    const r = await gameCall("cancel_request", { p_username: p.username });
    say(r?.ok ? `Your request to ${p.username} is cancelled.` : "That didn't go through. Try again in a minute.");
    refresh();
  }, `Cancel your request to ${p.username}`)], () => "Waiting");

  /* Under 18, "Anyone" is never what the database does (may_ask), so it is never shown chosen; and clubs are here
     (bug hunt, 2026-12-04). */
  drawWho();
  drawSharing();
}
function drawWho() {
  const who = !data.adult && data.who_may_ask === "anyone" ? "fof" : data.who_may_ask;
  for (const r of document.querySelectorAll('input[name="who"]')) {
    r.checked = r.value === who;
    r.disabled = !data.adult && r.value === "anyone";
  }
  $("who-note").textContent = data.adult
    ? "Your QR code works whatever you choose here: showing it is your yes."
    : "Under 18, requests come only from friends of friends and clubmates. Your QR code still works: showing it is your yes.";
}

/* ---------- who's on, newest first (0052): a tap opens their card ---------- */

function drawFriends() {
  const all = [...data.friends].sort((a, b) => onRank(a.on) - onRank(b.on) || a.username.localeCompare(b.username));
  const now = all.filter((p) => p.on?.step === "now"), recent = all.filter((p) => p.on?.step !== "now" && onWords(p.on)), rest = all.filter((p) => !onWords(p.on));
  const fill = (id, people) => {
    $(id).hidden = !people.length;
    $(`${id}-list`).replaceChildren(...people.map((p) => {
      const on = p.on?.step === "now", row = button(null, "fr-row", () => openCard(p.username));
      row.dataset.name = p.username;
      const who = el("span", "sf-who", p.username), go = el("span", "fr-go", "›");
      who.append(el("span", on ? "is-on" : null, onWords(p.on) || p.title || `Friends since ${day(p.since)}`));
      go.setAttribute("aria-hidden", "true");
      row.append(headOf(p, on), who, go);
      return row;
    }));
  };
  fill("on-now", now);
  $("on-now-n").textContent = `· ${now.length}`;
  fill("recent", recent);
  fill("friends", rest);
  $("friends-n").textContent = rest.length ? `· ${rest.length}` : "";
  if (!all.length) {
    $("friends").hidden = false;
    $("friends-list").replaceChildren(el("p", "note", "No friends yet. Show your code to a skater you know, or ask by username."));
  }
  drawShown();
}

/* "Change this" turns it the other way at once, and says so. Not there while it's switched off for everyone. */
function drawShown() {
  const has = typeof data.show_online === "boolean";
  $("shown").hidden = !has;
  if (!has) return;
  $("shown-words").textContent = data.show_online ? "Friends see when you're on, never where you are." : "Friends don't see when you're on.";
  $("shown-change").textContent = data.show_online ? "Hide me" : "Show me";
}
$("shown-change").addEventListener("click", async () => {
  const r = await gameCall("set_show_online", { p_show: !data.show_online });
  if (!r?.ok) return ($("shown-words").textContent = "That didn't go through. Try again in a minute.");
  data.show_online = r.shown;
  $("tell").hidden = true;
  drawShown();
});
$("tell").addEventListener("changed", () => refresh());

/* ---------- a friend's card ---------- */

let fig = null, wearing = null, asked = 0, opening = false;
async function openCard(name, push = true) {
  if (push && opening) return; // a second tap while the first is on its way
  const mine = ++asked;
  opening = true;
  const c = await gameCall("friend_card", { p_username: name });
  if (mine !== asked) return; // another card, or Back, came after
  opening = false;
  if (!c || c.error || !c.ok) {
    /* No longer a friend: the list, with a line. No answer: their profile, which also has Remove, Block and Report. */
    if (push && c?.ok !== false) return location.assign(`/profile#u=${encodeURIComponent(name)}`);
    if (history.state?.card) history.replaceState(null, "");
    closeCard(true);
    return say(c?.ok === false ? `${name} isn't in your friends any more.` : "That didn't open. Try again in a minute.");
  }
  cardFor = c.username;
  if (push) history.pushState({ card: c.username }, "");
  $("page").hidden = true;
  $("card").hidden = false;
  $("fr-over").textContent = "Friends";
  $("fr-h").textContent = c.username;
  const back = button("← Friends", "btn btn--plain btn--small", () => closeCard());
  const menu = () => openPersonMenu(c.username, more, [{ label: "Remove friend", sub: "They aren't told.", icon: "−",
    run: async () => ((await gameCall("remove_friend", { p_username: c.username }))?.ok ? `${c.username} is no longer your friend.` : null) }], {
    skaterName: c.skater_name,
    onDone: (what) => {
      if (what === "report") return;
      closeCard();
      refresh();
    } });
  const more = button("⋯", "btn btn--plain btn--small", menu, `More for ${c.username}`);
  $("card-top").replaceChildren(back, more);
  $("card-name").textContent = c.username;
  $("card-skater").textContent = c.skater_name ? `Skater: ${c.skater_name}` : "";
  $("card-skater").hidden = !c.skater_name;
  const on = onWords(c.on), facts = $("card-facts");
  facts.replaceChildren(...[on && el("span", c.on.step === "now" ? "is-on" : null, c.on.step === "now" ? `● ${on}` : on), c.level && el("span", null, `Level ${c.level}`), c.since && el("span", null, `Friends since ${day(c.since)}`)]
    .filter(Boolean).flatMap((n, i) => (i ? [" · ", n] : [n])));
  $("card-pond").href = `/pond#u=${encodeURIComponent(c.username)}`;
  $("card-message").href = `/messages#u=${encodeURIComponent(c.username)}`;
  $("card-profile").href = `/profile#u=${encodeURIComponent(c.username)}`;
  $("card-msg").textContent = "";
  $("card-fig").setAttribute("aria-label", c.skater_name ? `${c.skater_name}, ${c.username}'s skater` : `${c.username}'s skater`);
  scrollTo(0, 0);
  $("card-name").focus({ preventScroll: true });
  wearing = dressedAs(c.outfit, c.wearing) || { ...DEFAULT };
  if (fig) {
    fig.fit();
    fig.dress(wearing);
  } else import("./skill/view.js").then((m) => { if (fig) fig.dress(wearing); else fig = m.skaterView($("card-fig"), wearing, { cam: [0, 1.05, 4.0], look: [0, 0.98, 0], ry: 0.45, drag: true, ice: false }); }).catch(() => ($("card-fig").hidden = true));
}
function closeCard(fromBack = false) {
  if ($("card").hidden) return;
  if (!fromBack && history.state?.card) return history.back(); // popstate closes it
  const name = cardFor;
  cardFor = null;
  $("card").hidden = true;
  $("page").hidden = false;
  $("fr-over").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  $("fr-h").textContent = "Friends";
  document.querySelector(`.fr-row[data-name="${name}"]`)?.focus();
}
addEventListener("popstate", (e) => {
  if (e.state?.card) return openCard(e.state.card, false);
  asked++;
  opening = false;
  closeCard(true);
});
/* Back to a page the phone kept whole: asked again, so someone who signed out leaves nothing behind. */
addEventListener("pageshow", (e) => e.persisted && location.reload());

/* Who's on changes while the page is open: asked again each minute, and when you come back to it, never under a finger
   (not while a row has the focus). */
const again = () => document.visibilityState === "visible" && data && !data.error && !$("page").hidden && !document.activeElement?.closest?.(".fr-row, input, #share") && refresh();
setInterval(again, 60000);
document.addEventListener("visibilitychange", again);

/* ---------- sharing rinks (0036): a second yes, both ways, ended by either without the other being told ---------- */

async function drawSharing() {
  const sh = await gameCall("my_rink_sharing");
  /* Only while the rink map is switched on, and only for friends: everything else is decided by the database. */
  if (!sh || sh.error || sh.on !== true || !data?.friends?.length) return ($("share").hidden = true);
  $("share").hidden = false;
  const names = (k) => new Set((sh[k] || []).map((p) => p.username));
  const sharing = names("sharing"), askedMe = names("asked_me"), iAsked = names("i_asked");
  $("share-n").textContent = sharing.size ? `· ${sharing.size}` : "";
  const act = (fn, args, said) => async (e) => {
    e.currentTarget.disabled = true;
    const r = await gameCall(fn, args);
    $("share-msg").textContent = r?.ok ? said : r?.why === "limit" ? "That's the most asks for today. Try again tomorrow." : "That didn't go through. Try again in a minute.";
    drawSharing();
  };
  $("share-list").replaceChildren(...data.friends.map((p) => {
    const row = el("div", "sf-person");
    const n = p.username;
    const state = sharing.has(n) ? "Sharing rinks" : askedMe.has(n) ? "Asks to share rinks" : iAsked.has(n) ? "Waiting for their yes" : "Not sharing";
    const who = el("span", "sf-who", n);
    who.append(el("span", null, state));
    row.append(avatar(p), who);
    if (sharing.has(n)) row.append(button("End", "btn btn--plain btn--small", act("end_rink_share", { p_username: n }, `You no longer share rinks with ${n}. They aren't told.`), `End sharing rinks with ${n}`));
    else if (askedMe.has(n)) {
      row.append(button("Share", "btn btn--small", act("answer_rink_share", { p_username: n, p_yes: true }, `You and ${n} share rinks now.`), `Share rinks with ${n}`),
        button("No", "btn btn--plain btn--small", act("answer_rink_share", { p_username: n, p_yes: false }, `You said no to ${n}. They aren't told.`), `Don't share rinks with ${n}`));
    } else if (iAsked.has(n)) row.append(button("Cancel", "btn btn--plain btn--small", act("end_rink_share", { p_username: n }, `Your ask to ${n} is cancelled.`), `Cancel asking ${n} to share rinks`));
    else row.append(button("Ask", "btn btn--plain btn--small", act("ask_rink_share", { p_username: n }, `${n} will see your ask. Sharing starts when they say yes.`), `Ask ${n} to share rinks`));
    return row;
  }));
}

function list(id, people, actions, sub) {
  $(id).hidden = !people.length;
  $(`${id}-n`).textContent = people.length ? `· ${people.length}` : "";
  $(`${id}-list`).replaceChildren(...people.map((p) => {
    const row = el("div", "sf-person");
    const who = el("span", "sf-who", p.username);
    who.append(el("span", null, sub(p)));
    row.append(avatar(p), who, ...actions(p));
    return row;
  }));
}

function dots(p, extras) {
  const b = button("⋯", "btn btn--plain btn--small", () => openPersonMenu(p.username, b, extras, { onDone: refresh }), `More for ${p.username}`);
  return b;
}

/* One line under the page's top, read out by screen readers too. */
function say(text) {
  $("list-msg").textContent = text;
}

async function refresh() {
  const d = await gameCall("my_friends");
  if (d?.error) return; // no signal: what's here stays
  if (!d) {
    /* Signed out since: nothing of theirs stays on the screen. */
    data = null;
    for (const id of ["page", "card", "tell"]) $(id).hidden = true;
    return explainNeed();
  }
  data = d;
  draw();
}

/* ---------- asking by username: the same words whatever happened ---------- */

$("ask").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("ask-name").value.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return ($("ask-msg").textContent = "Usernames are 3 to 20 letters, numbers or _.");
  const r = await gameCall("ask_friend", { p_username: name });
  if (r?.why === "limit") return ($("ask-msg").textContent = "That's the most requests for today. Try again tomorrow.");
  if (!r?.ok) return ($("ask-msg").textContent = "That didn't go through. Try again in a minute.");
  $("ask-name").value = "";
  $("ask-msg").textContent = `If ${name} is on Skate Lodge and takes requests, they'll see yours. You'll see them in your friends when they say yes.`;
  refresh();
});

/* ---------- who may ask ---------- */

/* One at a time, in the order tapped. One that wasn't saved goes back to what the account has, and says so (sweep,
   2026-12-23). */
let saving = Promise.resolve(), picks = 0;
for (const r of document.querySelectorAll('input[name="who"]')) {
  r.addEventListener("change", () => {
    const mine = ++picks;
    saving = saving.then(async () => {
      const a = await inTime(gameCall("set_who_may_ask", { p_choice: r.value }), 15000).catch(() => null), ok = Boolean(a?.ok);
      if (ok && data) data.who_may_ask = r.value;
      if (mine !== picks) return;
      if (ok || !data) return refresh();
      drawWho();
      say("That didn't go through. Try again in a minute.");
      $("who-note").textContent = "That wasn't saved. Try again in a minute.";
    });
  });
}

/* ---------- my code ---------- */

$("show-code").addEventListener("click", () => showCode($("show-code")));

async function showCode(opener) {
  const { drawCode } = await import("./friends/qr.js");
  const dialog = el("dialog", "bell-sheet");
  dialog.setAttribute("aria-labelledby", "fr-code-title");
  const sheet = el("div", "bell-in fr-code");
  const h = el("h2", "sf-title sf-center", "Your friend code");
  h.id = "fr-code-title";
  const canvas = el("canvas", "fr-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Your friend code as a QR code");
  const left = el("p", "fr-left", "");
  left.setAttribute("aria-live", "polite");
  let timer = 0, until = 0;
  const tick = () => {
    const s = Math.max(0, Math.round((until - Date.now()) / 1000));
    left.textContent = s ? `Works for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} more · once` : "This code has run out. Make a new one.";
    if (!s) {
      canvas.classList.add("is-old");
      clearInterval(timer);
    }
  };
  const fresh = async () => {
    const r = await gameCall("make_friend_code");
    if (!r?.code) return (left.textContent = "A code couldn't be made right now. Try again in a minute.");
    drawCode(canvas, r.code);
    canvas.classList.remove("is-old");
    until = new Date(r.expires_at).getTime();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    tick();
  };
  const row = el("div", "sf-btns");
  row.append(button("New code", "btn btn--plain", fresh), button("Done", "btn", () => dialog.close()));
  sheet.append(el("div", "bell-grab"), h, el("p", "note sf-center", "Let a friend point their phone's Camera at it."), canvas, left,
    el("p", "note sf-center", "Whoever scans it becomes your friend. Only show it to people you know."), row);
  dialog.append(sheet);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  dialog.addEventListener("close", () => {
    clearInterval(timer);
    dialog.remove();
    opener?.focus();
    refresh();
  });
  document.body.append(dialog);
  dialog.showModal();
  await fresh();
}

onlyFor("Friends", () => {
  try {
    sessionStorage.removeItem(PENDING);
  } catch {}
});

start();
