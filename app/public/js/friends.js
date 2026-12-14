/* The Friends page (the owner's choices and drawing, 2026-11-30, design/friends.html): add by username (a request the
   other skater accepts) or by showing your code in person (the other phone's own Camera scans it; 10 minutes, once,
   friends at once). Everything is decided by the database (0013_friends.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { codeFromHash } from "./friends/code.js";
import { needWhy, explainNeed } from "./account/need.js";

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
  $("page").hidden = false;
  list("asked-me", data.asked_me, (p) => [
    button("Accept", "btn btn--small", async (e) => {
      e.currentTarget.disabled = true;
      const r = await gameCall("answer_request", { p_username: p.username, p_yes: true });
      say(r?.ok ? `You're friends with ${p.username}.` : "That didn't go through. Try again in a minute.");
      refresh();
    }, `Accept ${p.username}`),
    dots(p, [{ label: "Decline", sub: "They aren't told.", icon: "×", run: async () => ((await gameCall("answer_request", { p_username: p.username, p_yes: false }))?.ok ? (refresh(), `You declined ${p.username}.`) : null) }]),
  ], (p) => p.title || "");
  list("friends", data.friends, (p) => [dots(p, [{ label: "Remove friend", sub: "They aren't told.", icon: "−", run: async () => ((await gameCall("remove_friend", { p_username: p.username }))?.ok ? (refresh(), `${p.username} is no longer your friend.`) : null) }])], (p) => p.title || `Friends since ${day(p.since)}`, true);
  list("i-asked", data.i_asked, (p) => [button("Cancel", "btn btn--plain btn--small", async () => {
    const r = await gameCall("cancel_request", { p_username: p.username });
    say(r?.ok ? `Your request to ${p.username} is cancelled.` : "That didn't go through. Try again in a minute.");
    refresh();
  }, `Cancel your request to ${p.username}`)], () => "Waiting");

  /* Under 18, "Anyone" is never what the database does (may_ask), so it is never shown chosen; and clubs are here
     (bug hunt, 2026-12-04). */
  const who = !data.adult && data.who_may_ask === "anyone" ? "fof" : data.who_may_ask;
  for (const r of document.querySelectorAll('input[name="who"]')) {
    r.checked = r.value === who;
    r.disabled = !data.adult && r.value === "anyone";
  }
  $("who-note").textContent = data.adult
    ? "Your QR code works whatever you choose here: showing it is your yes."
    : "Under 18, requests come only from friends of friends and clubmates. Your QR code still works: showing it is your yes.";
  drawSharing();
}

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

function list(id, people, actions, sub, always = false) {
  $(id).hidden = !always && !people.length;
  $(`${id}-n`).textContent = people.length ? `· ${people.length}` : "";
  $(`${id}-list`).replaceChildren(...(people.length ? people.map((p) => {
    const row = el("div", "sf-person");
    /* A friend's name opens their profile (the username after #, never sent to a server). */
    const who = el(id === "friends" ? "a" : "span", "sf-who", p.username);
    if (id === "friends") {
      who.href = `/profile#u=${encodeURIComponent(p.username)}`;
      who.classList.add("fr-link");
    }
    who.append(el("span", null, sub(p)));
    row.append(avatar(p), who, ...actions(p));
    return row;
  }) : [el("p", "note", "No friends yet. Show your code to a skater you know, or ask by username.")]));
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
  data = await gameCall("my_friends");
  if (data && !data.error) draw();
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

for (const r of document.querySelectorAll('input[name="who"]')) {
  r.addEventListener("change", async () => {
    await gameCall("set_who_may_ask", { p_choice: r.value });
    refresh();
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

start();
