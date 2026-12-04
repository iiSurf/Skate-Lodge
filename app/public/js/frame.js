/* The frame on every page (the redesign, approved by the owner 2026-12-03, design/looks.html and design/screens.html):
   the slim top bar gets today's date and the You button, and the page gets the floating bottom bar of four favourites
   plus "All", which opens a sheet with every page in groups: glass cards with candy icons (the owner's mix,
   design/all-sheet-mix.html). Built from the fixed list in frame/pages.js as plain text,
   never as HTML; the four favourites are kept on this phone only. */

import { page, readFavs, activeTab, grouped, sheetRows, pageForPath, FAVS_KEY } from "./frame/pages.js";
import { barStep } from "./frame/bar.js";
import { cloudState, phoneFacts, waitingSentence, WORDS, CHANGED, WAITING_KEY, SYNC_KEY, PRACTICE_KEY, SAID_NO_KEY } from "./frame/cloud.js";

const NS = "http://www.w3.org/2000/svg";

/* Our own line icons, drawn on a 24 grid: a string is a path, { r } a rounded box, { c } a circle, { p, fine } a path
   drawn with a thinner line. */
const ICONS = {
  home: ["M4 11 12 4l8 7v9H4z", "M10 20v-5h4v5"],
  cal: [{ r: [3, 5, 18, 16, 3] }, "M3 10h18M8 3v4M16 3v4"],
  book: ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z", "M9 9h6M9 13h6"],
  clip: [{ r: [3, 5, 14, 14, 3] }, "m17 10 4-2v8l-4-2", "M8 9.5v5l4-2.5z"],
  grid: [{ r: [4, 4, 6, 6, 1.5] }, { r: [14, 4, 6, 6, 1.5] }, { r: [4, 14, 6, 6, 1.5] }, { r: [14, 14, 6, 6, 1.5] }],
  pass: [{ r: [5, 3, 14, 18, 2] }, { c: [12, 10, 3] }, "M9 16h6"],
  whistle: [{ c: [9, 14, 5] }, "M12 10h9v4h-5M5 6l2 3"],
  trophy: ["M8 4h8v5a4 4 0 0 1-8 0z", "M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"],
  people: [{ c: [9, 8, 3] }, "M3 19a6 6 0 0 1 12 0", { c: [17, 9, 2.5] }, "M16 14a5 5 0 0 1 5 5"],
  flag: ["M5 21V4M5 4h11l-2 4 2 4H5"],
  user: [{ c: [12, 8, 4] }, "M4 21a8 8 0 0 1 16 0"],
  shield: ["M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"],
  close: ["M6 6l12 12M18 6 6 18"],
  /* The cloud with one snowflake inside it (the owner, 2026-12-03, design/save-cloud.html). */
  snowcloud: [
    "M6.95 18.95h10.12a4.4 4.4 0 0 0 .44-8.78 6.16 6.16 0 0 0-11.88 1.54A3.74 3.74 0 0 0 6.95 18.95z",
    { p: "M12.4 14.2V11.1M12.4 12.34l-.81-.63M12.4 12.34l.81-.63M12.4 14.2 9.72 12.65M10.79 13.27l-.95.38M10.79 13.27l-.14-1.01M12.4 14.2 9.72 15.75M10.79 15.13l-.14 1.01M10.79 15.13l-.95-.38M12.4 14.2v3.1M12.4 16.06l.81.63M12.4 16.06l-.81.63M12.4 14.2l2.68 1.55M14.01 15.13l.95-.38M14.01 15.13l.14 1.01M12.4 14.2l2.68-1.55M14.01 13.27l.14-1.01M14.01 13.27l.95.38", fine: true },
  ],
};

function icon(name) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", "ic");
  for (const part of ICONS[name] || []) {
    let n;
    if (typeof part === "string" || part.p) {
      n = document.createElementNS(NS, "path");
      n.setAttribute("d", part.p || part);
      if (part.fine) n.setAttribute("class", "ic-fine");
    } else if (part.r) {
      const [x, y, w, h, rx] = part.r;
      n = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries({ x, y, width: w, height: h, rx })) n.setAttribute(k, v);
    } else {
      const [cx, cy, r] = part.c;
      n = document.createElementNS(NS, "circle");
      for (const [k, v] of Object.entries({ cx, cy, r })) n.setAttribute(k, v);
    }
    s.append(n);
  }
  return s;
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function storedFavs() {
  try {
    return readFavs(localStorage.getItem(FAVS_KEY));
  } catch {
    return readFavs(null);
  }
}

/* The top bar: today's date above the page name, and the You button beside the bell. */
function topbar(onId) {
  const eyebrow = document.querySelector(".top-eyebrow[data-today]");
  if (eyebrow && !eyebrow.textContent.trim()) {
    eyebrow.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  }
  const acts = document.querySelector(".top-acts");
  if (acts && !acts.querySelector(".you-btn")) {
    cloudBtn = el("button", "top-btn wait-btn");
    cloudBtn.type = "button";
    cloudBtn.hidden = true;
    cloudBtn.setAttribute("aria-haspopup", "dialog");
    cloudBtn.append(icon("snowcloud"));
    cloudBtn.addEventListener("click", openCloud);
    acts.append(cloudBtn);
    const you = el("a", "top-btn you-btn");
    you.href = "/account";
    you.setAttribute("aria-label", "You: your account and settings");
    if (onId === "account") you.setAttribute("aria-current", "page");
    you.append(icon("user"));
    acts.append(you);
  }
}

let sheet = null;

function buildSheet(onId) {
  const d = el("dialog", "all-sheet");
  d.setAttribute("aria-labelledby", "all-h");
  const inner = el("div", "all-in");
  const head = el("div", "all-head");
  const h = el("h2", null, "All pages");
  h.id = "all-h";
  const close = el("button", "top-btn all-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.append(icon("close"));
  close.addEventListener("click", () => d.close());
  head.append(h, close);
  inner.append(el("div", "all-grab"), head);
  /* Each group is a card; two small groups share a row. */
  for (const row of sheetRows(grouped())) {
    const r = el("div", row.length === 2 ? "all-row all-row--pair" : "all-row");
    for (const g of row) {
      const sec = el("section", "all-group");
      sec.dataset.group = g.id;
      const gh = el("h3", null, g.name);
      const ul = el("ul", "all-list");
      for (const p of g.pages) {
        const li = el("li");
        const a = el("a", "all-tile");
        a.href = p.path;
        a.dataset.page = p.id;
        if (p.id === onId) a.setAttribute("aria-current", "page");
        const ic = el("span", "all-ic");
        ic.append(icon(p.icon));
        a.append(ic, el("span", "all-name", p.name));
        li.append(a);
        ul.append(li);
      }
      sec.append(gh, ul);
      r.append(sec);
    }
    inner.append(r);
  }
  d.append(inner);
  /* A tap outside the sheet closes it. */
  d.addEventListener("click", (e) => {
    if (e.target === d) d.close();
  });
  document.body.append(d);
  return d;
}

/* The bottom bar: your four, then All. onId is the page you're on, lit in the "All" sheet. */
function tabbar(favs, onId) {
  const on = activeTab(location.pathname, favs);
  /* Each page's HTML already has an empty bar, so it's on screen from the first moment and stays in place while pages
     change (frame.css, view transitions). A page without one gets one here. */
  let nav = document.querySelector("nav.tabbar");
  if (!nav) {
    nav = el("nav", "tabbar");
    document.body.append(nav);
  }
  nav.replaceChildren();
  nav.setAttribute("aria-label", "Pages");
  for (const id of favs) {
    const p = page(id);
    const a = el("a", "tab");
    a.href = p.path;
    a.dataset.page = p.id;
    if (on === id) a.setAttribute("aria-current", "page");
    const pill = el("span", "tab-pill");
    pill.append(icon(p.icon));
    a.append(pill, el("span", "tab-name", p.name));
    nav.append(a);
  }
  const all = el("button", "tab tab-all");
  all.type = "button";
  all.setAttribute("aria-haspopup", "dialog");
  all.setAttribute("aria-label", "All pages");
  if (on === "all") all.classList.add("is-on");
  const pill = el("span", "tab-pill");
  pill.append(icon("grid"));
  all.append(pill, el("span", "tab-name", "All"));
  all.addEventListener("click", () => {
    if (!sheet) sheet = buildSheet(onId);
    sheet.showModal();
  });
  nav.append(all);
  document.body.classList.add("has-tabbar");
  shrinkOnScroll(nav);
}

/* The bar shrinks to its icons while you scroll down, and is full size again at the top or when you scroll back up
   (frame/bar.js). A tap on the small bar goes where you tapped, and the bar grows as you go; the page you arrive at
   starts with the full bar and its names, so if it was the wrong page the right one is easy to find. */
function shrinkOnScroll(nav) {
  let state;
  const show = (small) => nav.classList.toggle("is-small", small);
  const full = () => {
    state = { small: false, last: window.scrollY, travel: 0 };
    show(false);
  };
  full();
  let queued = false;
  window.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        state = barStep(state, window.scrollY, document.documentElement.scrollHeight - window.innerHeight);
        show(state.small);
      });
    },
    { passive: true },
  );
  nav.addEventListener("click", full);
  nav.addEventListener("focusin", full);
  /* A reload can put you back partway down the page, and Back can show a page as you left it: both arrive full size. */
  window.addEventListener("load", full);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) full();
  });
}

/* The phone keeps the app's own files (sw.js), so the next page opens at once and the app opens with no signal. Signed up
   after this page has loaded, so it never slows this page down. The same worker shows lock-screen alerts (push.js). */
function keepFiles() {
  if (!("serviceWorker" in navigator)) return;
  const go = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

/* Saves that haven't reached the account yet go out at every chance (the owner, 2026-12-03): once this page has loaded,
   when the signal comes back, and when the app comes back on screen. Only while something is waiting
   (account/waiting.js keeps it under WAITING_KEY), so on every other page this costs one read of one stored value. */
function waiting() {
  try {
    return Boolean(JSON.parse(localStorage.getItem(WAITING_KEY) || "null")?.at);
  } catch {
    return false;
  }
}
function sendWhenYouCan() {
  const go = (force) => {
    if (waiting()) import("./account/auto.js").then((m) => m.sendWaiting({ force })).catch(() => {});
  };
  if (document.readyState === "complete") go(false);
  else window.addEventListener("load", () => go(false), { once: true });
  window.addEventListener("online", () => go(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") go(false);
  });
}

/* ---------- The cloud beside You (the owner, 2026-12-03: "Snowflake in the cloud", design/save-cloud.html) ----------
   Shown only while something on this phone hasn't reached the skater's account (frame/cloud.js decides). It stays still.
   A tap says what's waiting. The same words go in any [data-save-line] spot: above Your sessions and Your jumps. */
let cloudBtn = null;
let cloudNow = null;
let recheck = 0;
let asked = 0;
let jumpsHere = null; // whether Jump Lab keeps jumps on this phone: counted once a page, and only when it's all that's left to know

async function refreshCloud() {
  const mine = ++asked;
  clearTimeout(recheck);
  let facts;
  try {
    facts = phoneFacts(localStorage);
  } catch {
    return;
  }
  let { state, recheckAt } = cloudState(facts);
  /* Jumps count as this phone's own log too. Jump Lab's store is opened for this only after the page has loaded. */
  if (!state && facts.user && facts.lastUser !== facts.user && !facts.hasLog && facts.saidNo !== facts.user && document.readyState === "complete") {
    if (jumpsHere === null) {
      try {
        jumpsHere = (await (await import("./jump/history.js")).countJumps()) > 0;
      } catch {
        jumpsHere = false;
      }
    }
    if (mine !== asked) return;
    state = cloudState({ ...facts, hasLog: jumpsHere }).state;
  }
  /* On the You page the question itself is on screen. */
  if (state === "ask" && pageForPath(location.pathname) === "account") state = null;
  showCloud(state);
  if (recheckAt) recheck = setTimeout(refreshCloud, Math.max(0, recheckAt - Date.now()) + 50);
}

function showCloud(state) {
  cloudNow = state;
  if (cloudBtn) {
    cloudBtn.hidden = !state;
    cloudBtn.setAttribute("aria-label", state === "ask" ? "On this phone for now: not in your account yet" : "On this phone for now: waiting for signal");
  }
  for (const spot of document.querySelectorAll("[data-save-line]")) {
    if ((spot.dataset.state || "") === (state || "")) continue;
    spot.dataset.state = state || "";
    spot.hidden = !state;
    if (!state) {
      spot.replaceChildren();
      continue;
    }
    const words = el("span");
    words.append(el("b", null, WORDS[state].title), el("span", null, WORDS[state].line));
    spot.replaceChildren(icon("snowcloud"), words);
  }
  if (sheetParts?.dialog.open) fillCloudSheet();
}

let sheetParts = null;

function cloudSheet() {
  const dialog = el("dialog", "all-sheet cloud-sheet");
  dialog.setAttribute("aria-labelledby", "cloud-h");
  const inner = el("div", "all-in");
  const head = el("div", "all-head cloud-head");
  const mark = el("span", "top-btn wait-btn cloud-mark");
  mark.append(icon("snowcloud"));
  const h = el("h2", null, WORDS.waiting.title);
  h.id = "cloud-h";
  const close = el("button", "top-btn all-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.append(icon("close"));
  close.addEventListener("click", () => dialog.close());
  head.append(mark, h, close);
  const text = el("p", "cloud-text");
  const said = el("p", "note");
  said.setAttribute("role", "status");
  const acts = el("div", "cluster");
  const tryNow = el("button", "btn", "Try now");
  tryNow.type = "button";
  tryNow.addEventListener("click", tryAgain);
  const goYou = el("a", "btn", "Go to You");
  goYou.href = "/account";
  const done = el("button", "btn btn--plain", "Close");
  done.type = "button";
  done.addEventListener("click", () => dialog.close());
  acts.append(tryNow, goYou, done);
  inner.append(el("div", "all-grab"), head, text, said, acts);
  dialog.append(inner);
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  return { dialog, text, said, tryNow, goYou };
}

/* What's waiting, counted on this phone: sessions saved since the last sync began, and jumps not yet sent. */
async function waitingCounts() {
  let sessions = 0, jumps = 0;
  try {
    const from = JSON.parse(localStorage.getItem(SYNC_KEY) || "null")?.from || "";
    const log = JSON.parse(localStorage.getItem(PRACTICE_KEY) || "null");
    sessions = (Array.isArray(log?.sessions) ? log.sessions : []).filter((s) => !from || String(s?.savedAt || "") >= from).length;
  } catch {}
  try {
    const user = phoneFacts(localStorage).user;
    jumps = (await (await import("./jump/history.js")).listJumps()).filter((j) => j.sentTo !== user).length;
  } catch {}
  return [sessions, jumps];
}

async function fillCloudSheet() {
  const s = sheetParts;
  s.tryNow.hidden = cloudNow !== "waiting";
  s.goYou.hidden = cloudNow !== "ask";
  if (cloudNow === "ask") s.text.textContent = "This phone's practice log and Jump Lab results aren't in your account yet. To keep them in your account too, say yes on the You page.";
  else if (cloudNow === "waiting") {
    const [sessions, jumps] = await waitingCounts();
    if (cloudNow === "waiting") s.text.textContent = `${waitingSentence(sessions, jumps)} They go by themselves when you have signal. Closing the app doesn't lose them.`;
  } else {
    s.text.textContent = "Everything is in your account now.";
    s.said.textContent = "";
  }
}

async function openCloud() {
  if (!sheetParts) sheetParts = cloudSheet();
  sheetParts.said.textContent = "";
  await fillCloudSheet();
  sheetParts.dialog.showModal();
}

async function tryAgain() {
  const s = sheetParts;
  s.tryNow.disabled = true;
  s.said.textContent = "Trying…";
  try {
    await (await import("./account/auto.js")).sendWaiting({ force: true });
  } catch {}
  await refreshCloud();
  s.tryNow.disabled = false;
  s.said.textContent = cloudNow ? "It couldn't reach your account just now. It goes by itself when it can." : "";
}

function watchCloud() {
  refreshCloud();
  window.addEventListener(CHANGED, refreshCloud);
  /* Another tab saved, synced, or signed in or out. */
  window.addEventListener("storage", (e) => {
    if (!e.key || [WAITING_KEY, SYNC_KEY, PRACTICE_KEY, SAID_NO_KEY].includes(e.key) || e.key.startsWith("sb-")) refreshCloud();
  });
  if (document.readyState !== "complete") window.addEventListener("load", refreshCloud, { once: true });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refreshCloud();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshCloud();
  });
}

function start() {
  keepFiles();
  sendWhenYouCan();
  if (!document.querySelector("header.top")) return;
  const current = pageForPath(location.pathname);
  topbar(current);
  tabbar(storedFavs(), current);
  watchCloud();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
