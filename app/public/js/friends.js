/* The Friends page (design/new-look-rest-talk.jpg and -desk.jpg, the owner's yes 2026-12-23): whoever is on is out on the ice,
   everyone is a tile below, and a tap opens a friend's own page (friends/mate.js). Add by username (a request the other
   skater accepts) or by showing your code in person (the other phone's own Camera scans it; 10 minutes, once, friends at
   once). Everything is decided by the database (0013_friends.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { codeFromHash } from "./friends/code.js";
import { lookUp, drawMate, drawOn, forget } from "./friends/mate.js";
import { needWhy, explainNeed } from "./account/need.js";
import { onShort, onRank, tellOnce } from "./account/online.js";
import { headOf } from "./pond/heads.js";
import { inkFor } from "./game/rewards.js";
import { dressedAs, DEFAULT } from "./skill/outfit.js";
import { picturesIn, yourPictures, OUTS } from "./skill/pictures.js";
import { icon } from "./frame/icons.js";
import { isWide, WIDE } from "./frame/side.js";
import { onlyFor } from "./friends/same.js";
import { once } from "./util.js";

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
    a.style.setProperty("color", inkFor(p.colour));
  }
  return a;
};
/* A scanned code arrives after # (never sent to a server). Only an exact code is taken, kept in this tab only, and the
   address is cleaned at once. */
const fromLink = codeFromHash(location.hash);
let mateFor = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash)?.[1] || null; // a friend's page, opened from Home, a pond or Club
/* from: kept with this page, so Back from their pond opens them again, not the list (2026-12-26). */
if (location.hash) history.replaceState(mateFor ? { ...history.state, from: mateFor } : history.state, "", location.pathname + location.search);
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
  shares();
  /* A friend asked for by a link, or the one that was open before a reload or a visit to a pond. */
  mateFor ||= history.state?.mate || history.state?.from || null;
  if (mateFor) openMate(mateFor, false);
  tellOnce($("tell")).catch(() => {});
}

/* The scanned code stays in the tab until use_friend_code answers, yes or a real no: with no answer (the signal
   dropped), it is kept, and the button tries it again (sweep, 2026-12-13). */
let lost = false; // a try whose answer never came may have made you friends (2026-12-26)
async function useCode(code) {
  let r = await gameCall("use_friend_code", { p_code: code });
  if (lost && r && !r.error && !r.ok && r.why === "code") {
    const had = new Set((data?.friends || []).map((f) => f.username)), now = await gameCall("my_friends").catch(() => null), made = now?.friends?.find((f) => !had.has(f.username));
    if (made) r = { ok: true, username: made.username, colour: made.colour };
  }
  lost = !r || Boolean(r.error);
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
    $("result-note").textContent = "Either of you can end it any time, and the other isn't told. Being friends doesn't share where you skate.";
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
  shares();
});

/* ---------- the page: what waits for you, who's out on the ice, and everyone ---------- */

let drawn = "";
function draw() {
  $("page").hidden = !$("mate").hidden; // a refresh never puts the list under an open friend
  const now = JSON.stringify([data.friends, isWide()]);
  drawAsks();
  if (now !== drawn) drawFriends();
  drawn = now;
  $("i-asked").hidden = !data.i_asked.length;
  $("i-asked-list").replaceChildren(...data.i_asked.map((p) => line(p, "Waiting", button("Cancel", "lk-pill lk-pill--soft", async () => {
    const r = await gameCall("cancel_request", { p_username: p.username });
    say(r?.ok ? `Your request to ${p.username} is canceled.` : "That didn't go through. Try again in a minute.");
    refresh();
  }, `Cancel your request to ${p.username}`))));
}
function line(p, sub, ...ends) {
  const row = el("div", "lk-ln"), words = el("span", "lk-words");
  words.append(el("b", null, p.username), el("small", null, sub));
  row.append(headOf(p), words, ...ends);
  return row;
}

/* Someone asking to be friends, and a friend asking to share rinks (only while the rink map is switched on). */
let sharing = null;
function drawAsks() {
  const rows = data.asked_me.map((p) => line(p, "Asked you", dots(p, [{ label: "Decline", sub: "They aren't told.", icon: "close", run: async () => ((await gameCall("answer_request", { p_username: p.username, p_yes: false }))?.ok ? `You declined ${p.username}.` : null) }]),
    button("Accept", "lk-pill", async (e) => {
      e.currentTarget.disabled = true;
      const r = await gameCall("answer_request", { p_username: p.username, p_yes: true });
      say(r?.ok ? `You're friends with ${p.username}.` : "That didn't go through. Try again in a minute.");
      refresh();
    }, `Accept ${p.username}`)));
  const sh = sharing?.on === true ? sharing.asked_me || [] : [];
  for (const a of sh) {
    const p = data.friends.find((f) => f.username === a.username);
    if (!p) continue;
    const answer = (yes, said) => async (e) => {
      e.currentTarget.disabled = true;
      const r = await gameCall("answer_rink_share", { p_username: p.username, p_yes: yes });
      say(r?.ok ? said : "That didn't go through. Try again in a minute.");
      shares();
    };
    const no = button(null, "fr-no", answer(false, `You said no to ${p.username}. They aren't told.`), `Don't share rinks with ${p.username}`);
    no.append(icon("close"));
    rows.push(line(p, "Asks to share rinks", no, button("Share", "lk-pill", answer(true, `You and ${p.username} share rinks now.`), `Share rinks with ${p.username}`)));
    /* What a yes means, beside the yes: it's about where someone is. */
    rows.push(el("p", "fr-why", `You and ${p.username} would see each other on the rink map while you're both sharing at a rink. Either of you can end it, and the other isn't told.`));
  }
  $("asked-me").hidden = !rows.length;
  $("asked-me").replaceChildren(...rows);
}
async function shares() {
  const sh = data.friends.length ? await gameCall("my_rink_sharing").catch(() => null) : null;
  if (sh?.error || !data || data.error) return;
  sharing = sh;
  drawAsks();
  drawShares();
}
/* Everyone you share rinks with, in one place, each with a way to end it. Nothing while the rink map is off, or with nobody. */
function drawShares() {
  const both = sharing?.on === true ? (sharing.sharing || []).map((s) => data.friends.find((f) => f.username === s.username)).filter(Boolean) : [];
  $("shares").hidden = !both.length;
  $("shares-n").textContent = String(both.length || "");
  $("shares-list").replaceChildren(...both.map((p) => line(p, "On the rink map, when you both share", button("End", "lk-pill lk-pill--soft", async (e) => {
    e.currentTarget.disabled = true;
    const r = await gameCall("end_rink_share", { p_username: p.username }).catch(() => null);
    say(r?.ok ? `You no longer share rinks with ${p.username}. They aren't told.` : "That didn't go through. Try again in a minute.");
    shares();
  }, `End sharing rinks with ${p.username}`))));
}

/* Out on the ice: up to four who are on now, each doing something else (0052: rough steps, never where they are). The rest of
   the friends are tiles, newest first; in a wide window everyone is. The same friend always does the same thing. */
const poseOf = (name) => [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % OUTS;
const SPOTS = { 1: [2], 2: [0, 3], 3: [0, 2, 3], 4: [0, 1, 2, 3] };
function drawFriends() {
  const all = [...data.friends].sort((a, b) => onRank(a.on) - onRank(b.on) || a.username.localeCompare(b.username));
  const on = all.filter((p) => p.on?.step === "now"), out = on.slice(0, 4), list = [];
  const outfit = (p) => dressedAs(p.outfit, p.wearing) || { ...DEFAULT };
  const pic = (id, p) => {
    const img = el("img");
    img.alt = "";
    img.decoding = "async";
    list.push({ img, id, outfit: outfit(p) });
    return img;
  };
  $("fr-ice").dataset.n = String(out.length);
  $("fr-ice").replaceChildren(...out.map((p, i) => {
    const b = button(null, "fr-on", () => openMate(p.username), `${p.username}, online now`);
    b.dataset.at = String(SPOTS[out.length][i]);
    const tag = el("span", "fr-tag is-on");
    tag.append(el("span", null, p.username)); // a long name ends in dots; the button says it whole
    b.append(pic(`out-${b.dataset.at}`, p), tag);
    return b;
  }));
  const many = on.length || all.length;
  $("fr-count").hidden = !many;
  $("fr-n").textContent = String(many);
  $("fr-n-words").textContent = on.length ? "online now" : many === 1 ? "friend" : "friends";
  document.body.classList.toggle("is-quiet", !on.length);

  const wide = isWide(), tiles = wide ? all : all.filter((p) => !out.includes(p));
  $("friends").hidden = Boolean(all.length) && !tiles.length;
  $("friends-n").textContent = all.length ? String(all.length) : "";
  $("friends-list").replaceChildren(...tiles.map((p) => {
    const b = button(null, "fr-tile", () => openMate(p.username)), box = el("span", "fr-pic"), now = p.on?.step === "now", said = onShort(p.on);
    b.dataset.name = p.username;
    box.append(pic(`tile-${poseOf(p.username)}`, p));
    b.append(box, el("b", null, p.username));
    if (said) b.append(el("small", now ? "is-on" : null, said));
    return b;
  }));
  if (!all.length) $("friends-list").replaceChildren(el("p", "note", "No friends yet. Add a skater you know."));
  picturesIn("friends", list).catch(() => {});
  you();
}
/* With no one on, your own skater is out there. */
function you() {
  if (!$("mate").hidden) return;
  const alone = !$("fr-ice").firstChild, img = $("fr-you-pic");
  $("fr-you").hidden = !alone;
  if (alone) yourPictures([{ img, id: "night-stroke" }]);
}
$("tell").addEventListener("changed", () => refresh());

if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", () => {
  if (data && !data.error) drawFriends();
});

/* ---------- a friend's page ---------- */

let asked = 0, opening = false;
const fromClub = (() => {
  try {
    const r = new URL(document.referrer);
    return Boolean(mateFor) && r.origin === location.origin && r.pathname.replace(/\.html$/, "") === "/club";
  } catch {
    return false;
  }
})();
async function openMate(name, push = true) {
  if (push && opening) return; // a second tap while the first is on its way
  const mine = ++asked;
  opening = true;
  const m = await lookUp(name);
  if (mine !== asked) return; // another friend, or Back, came after
  opening = false;
  if (!m.ok) {
    if (history.state?.mate || history.state?.from) history.replaceState(null, "");
    closeMate(true);
    return say(m.gone ? `${name} isn't a friend or a clubmate any more.` : m.limit ? "That's the most profiles for today. Try again tomorrow." : "That didn't open. Try again in a minute.");
  }
  mateFor = m.c.username;
  if (push) history.pushState({ mate: mateFor }, "");
  $("page").hidden = true;
  $("mate").hidden = false;
  document.body.dataset.mate = "1";
  $("fr-count").hidden = $("fr-back").hidden = $("fr-more").hidden = false;
  $("fr-you").hidden = false;
  document.title = `Skate Lodge: ${mateFor}`;
  drawMate(m, { still: () => mine === asked && !$("mate").hidden, gone: (what) => {
    if (fromClub && what === "block") return location.replace("/club");
    closeMate();
    refresh();
  } });
  scrollTo(0, 0);
  $("fr-h").focus({ preventScroll: true });
}
$("fr-back").append(icon("back"));
$("fr-back").addEventListener("click", () => closeMate());
function closeMate(fromBack = false) {
  if ($("mate").hidden) return;
  if (!fromBack && history.state?.mate) return history.back(); // popstate closes it
  if (!fromBack && fromClub) return location.assign("/club"); // back to where this page was opened from
  const name = mateFor;
  if (history.state?.from) history.replaceState(null, "");
  mateFor = null;
  asked++;
  delete document.body.dataset.mate;
  delete $("fr-h").dataset.long;
  for (const id of ["mate", "fr-back", "fr-more", "fr-sub", "fr-tag"]) $(id).hidden = true;
  $("fr-you-pic").classList.remove("is-in");
  $("page").hidden = false;
  $("fr-h").textContent = "Friends";
  document.title = "Skate Lodge: friends";
  if (data && !data.error) {
    drawn = "";
    draw();
  }
  (document.querySelector(`.fr-tile[data-name="${name}"]`) || $("fr-h")).focus({ preventScroll: true });
}
addEventListener("popstate", (e) => {
  if (e.state?.mate) return openMate(e.state.mate, false);
  asked++;
  opening = false;
  closeMate(true);
});
/* Back to a page the phone kept whole: asked again, so someone who signed out leaves nothing behind. */
addEventListener("pageshow", (e) => e.persisted && location.reload());

/* Who's on changes while the page is open: asked again each minute, and when you come back to it, never under a finger
   (not while a tile has the focus). */
const again = () => {
  if (document.visibilityState !== "visible" || !data || data.error) return;
  if (!$("mate").hidden) stillOn();
  else if (!$("page").hidden && !document.activeElement?.closest?.(".fr-tile, .fr-on, input, #asked-me, #i-asked, #shares")) refresh();
};
/* On a friend's own page only that line changes: "Online now" stayed all night (the sweep, 2026-12-25). */
async function stillOn() {
  const name = mateFor, d = await gameCall("my_friends").catch(() => null), p = d?.friends?.find((f) => f.username === name);
  if (d?.friends && !d.error) data = d; // the list says the same when they go back to it
  if (p && name === mateFor && !$("mate").hidden) drawOn(p.on);
}
setInterval(again, 60000);
document.addEventListener("visibilitychange", again);

/* The × on a request: decline it, or block or report whoever sent it. */
function dots(p, extras) {
  const b = button(null, "fr-no", () => openPersonMenu(p.username, b, extras, { onDone: refresh }), `Decline ${p.username}, or block or report`);
  b.append(icon("close"));
  return b;
}

/* One line above the friends, read out by screen readers too. */
function say(text) {
  $("list-msg").textContent = text;
}

async function refresh() {
  const d = await gameCall("my_friends");
  if (d?.error) return; // no signal: what's here stays
  if (!d) {
    /* Signed out since: nothing of theirs stays on the screen. */
    data = null;
    drawn = "";
    forget();
    asked++;
    for (const id of ["page", "mate", "tell", "fr-count", "fr-sub", "fr-tag", "fr-back", "fr-more"]) $(id).hidden = true;
    delete document.body.dataset.mate;
    $("fr-h").textContent = "Friends";
    $("fr-ice").replaceChildren();
    $("fr-you").hidden = true;
    return explainNeed();
  }
  data = d;
  draw();
  shares();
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

/* On a phone the field opens under the button; a wide window always shows it. */
for (const [id, kind] of [["add", "plus"], ["show-code", "qr"]]) $(id).prepend(icon(kind));
$("add").addEventListener("click", () => {
  const open = isWide() || !$("ask").classList.contains("is-open");
  $("ask").classList.toggle("is-open", open);
  $("add").setAttribute("aria-expanded", String(open));
  if (open) $("ask-name").focus();
});

/* ---------- my code ---------- */

const askCode = once(async (from) => {
  try {
    await showCode(from);
  } catch {
    say("Your code couldn't be opened. Check your signal and try again.");
  }
});
$("show-code").addEventListener("click", () => askCode($("show-code")));
{
  const j = el("span", "jelly"), w = el("span", "lk-words");
  j.dataset.c = "ice";
  j.append(icon("qr"));
  w.append(el("b", null, "My code"), el("small", null, "A friend scans it"));
  $("code-card").replaceChildren(j, w);
  $("code-card").addEventListener("click", () => askCode($("code-card")));
}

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
    left.textContent = s ? `Works once · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left` : "This code has run out. Make a new one.";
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
  forget();
  try {
    sessionStorage.removeItem(PENDING);
  } catch {}
});

start();
