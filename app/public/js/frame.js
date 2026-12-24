/* The frame on every page (the redesign, approved by the owner 2026-12-03, design/looks.html and design/screens.html):
   the slim top bar gets today's date and the You button, and the page gets the floating bottom bar: three pages, the skate button
   and "All", which opens a sheet with every page in groups: glass cards with candy icons (the owner's mix,
   design/all-sheet-mix.html). Built from the fixed list in frame/pages.js as plain text,
   never as HTML; the three pages are kept on this phone only. */

import { page, readFavs, activeTab, grouped, sheetRows, pageForPath, isYouPage, FAVS_KEY } from "./frame/pages.js";
import { barStep, keyboardUp, takesTyping } from "./frame/bar.js";
import { icon } from "./frame/icons.js";
import { sideMenu } from "./frame/side.js";
import { keptFace } from "./frame/face.js";
import { columnsWhenWide } from "./frame/columns.js";
import { storedSession, decide, phoneFacts, lineWords, sheetWords, triedWords, recheckDelay, CHANGED, WAITING_KEY, SYNC_KEY, PRACTICE_KEY, SAID_NO_KEY } from "./frame/cloud.js";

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
    you.setAttribute("aria-label", "Profile: your account and settings");
    if (onId === "account") you.setAttribute("aria-current", "page");
    const look = () => {
      const face = keptFace(), i = el("img");
      if (!face) return you.replaceChildren(icon("user"));
      i.src = face;
      i.alt = "";
      you.replaceChildren(i);
    };
    look();
    addEventListener("skatelodge:face", look); // Home has just drawn it (home/hero.js)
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

/* The bottom bar: two pages, the skate button, one more page, then All. onId is the page you're on, lit in the "All"
   sheet. */
function tabbar(favs, onId) {
  const on = activeTab(location.pathname + location.hash, favs);
  /* Each page's HTML already has an empty bar, so it's on screen from the first moment and stays in place while pages
     change (frame.css, view transitions). A page without one gets one here. */
  let nav = document.querySelector("nav.tabbar");
  if (!nav) {
    nav = el("nav", "tabbar");
    document.body.append(nav);
  }
  nav.replaceChildren();
  nav.setAttribute("aria-label", "Pages");
  /* Where each one sits along the bar (frame.css): the first two left of the skate, the rest right of it. */
  const put = (x, i) => {
    x.style.setProperty("--n", String(i));
    if (i > 1) x.classList.add("is-right");
    nav.append(x);
  };
  favs.forEach((id, i) => {
    const p = page(id);
    const a = el("a", "tab");
    a.href = p.path;
    a.dataset.page = p.id;
    if (on === id) a.setAttribute("aria-current", "page");
    const pill = el("span", "tab-pill");
    pill.append(icon(p.icon));
    a.append(pill, el("span", "tab-name", p.name));
    if (i === 2) nav.append(goButton());
    put(a, i);
  });
  const all = el("button", "tab tab-all");
  all.type = "button";
  all.setAttribute("aria-haspopup", "dialog");
  all.setAttribute("aria-label", "All pages");
  if (on === "all") all.classList.add("is-on");
  const pill = el("span", "tab-pill");
  pill.append(icon("grid"));
  all.append(pill, el("span", "tab-name", "All"));
  all.addEventListener("click", openAll);
  addEventListener("skatelodge:all", openAll); // Home's "All" beside its tools
  put(all, favs.length);
  sideMenu(nav, onId);
  document.body.classList.add("has-tabbar");
  shrinkOnScroll(nav);
  hideForKeyboard(nav);
}
function openAll() {
  if (!sheet) sheet = buildSheet(pageForPath(location.pathname + location.hash));
  sheet.showModal();
}

/* The skate button: start on the ice, warm up, or look back; while you're on the ice, end it (frame/go.js, fetched on the
   first tap). A gold ring says the clock is running. */
const CLOCK_KEY = "skatelodge.clock.v1"; // the same name as in skates/clock.js
function goButton() {
  const b = el("button", "go-btn");
  b.type = "button";
  b.setAttribute("aria-haspopup", "dialog");
  b.append(icon("skate"));
  const look = () => {
    let on = false;
    try {
      on = Boolean(localStorage.getItem(CLOCK_KEY));
    } catch {
      /* nothing kept here */
    }
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-label", on ? "On the ice: end your session" : "Skate: start a session, warm up, past sessions");
  };
  look();
  b.addEventListener("click", () => import("./frame/go.js").then((m) => m.openGo(b)).catch(() => (location.href = "/home")));
  for (const ev of ["skatelodge:clock", "storage", "pageshow"]) window.addEventListener(ev, look);
  return b;
}

/* Hidden while the phone's keyboard is up (frame/bar.js says when). It comes back as soon as the keyboard goes, or the
   box is left, whichever the phone tells first. */
function hideForKeyboard(nav) {
  const view = window.visualViewport;
  if (!view) return;
  const look = () => nav.classList.toggle("is-away", keyboardUp({ typing: takesTyping(document.activeElement), seen: view.height * view.scale, full: document.documentElement.clientHeight }));
  view.addEventListener("resize", look);
  document.addEventListener("focusin", look);
  document.addEventListener("focusout", () => setTimeout(look, 0)); // the next box has the focus by then, if there is one
  window.addEventListener("pageshow", look);
}

/* The bar closes to two circles while you scroll down, the page you're on and the skate, and is whole again at the top or
   when you scroll back up (frame/bar.js; the owner's screen recording, 2026-12-23). A tap on the left circle opens the
   bar, and so does reaching a hidden page with a keyboard or a screen reader. */
function shrinkOnScroll(nav) {
  let state;
  const show = (small) => nav.classList.toggle("is-small", small);
  const full = () => {
    state = { small: false, last: window.scrollY, travel: 0 };
    show(false);
  };
  full();
  /* Safari paints its own edges in the page's base colour: the night at the top, the page's floor once you've left it. */
  const down = () => document.documentElement.classList.toggle("is-down", window.scrollY > 60);
  down();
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
        down();
      });
    },
    { passive: true },
  );
  nav.addEventListener("click", (e) => {
    if (!nav.classList.contains("is-small") || !e.target.closest(".tab")) return;
    e.preventDefault();
    e.stopPropagation();
    full();
  }, true);
  nav.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && !e.target.matches(".go-btn") && full());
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
    /* Only a text "at", as account/waiting.js reads it: an array's built-in .at isn't a save (second look, 2026-12-05). */
    const w = JSON.parse(localStorage.getItem(WAITING_KEY) || "null");
    return Boolean(w && typeof w === "object" && !Array.isArray(w) && typeof w.at === "string" && w.at);
  } catch {
    return false;
  }
}
/* The phone renewed its push address (sw.js notes it; the worker can't sign in). A signed-in page saves the new one, so
   lock-screen alerts don't stop without a word. Costs one look at this phone's storage when nothing was renewed
   (second look, 2026-12-05). */
const RENEWED = "push-renewed-v1"; // the same name as in sw.js and push.js
function renewAlertsWhenNoted() {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  const go = () => caches.has(RENEWED).then((noted) => {
    if (noted) return import("./push.js").then((m) => m.renewAlerts());
  }).catch(() => {});
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data && e.data.type === "push-renewed") go();
  });
  navigator.serviceWorker.startMessages?.();
}

/* Friends see when you're on (account/online.js): only signed in, after the page has loaded. */
function sayImOn() {
  const go = () => {
    if (storedSession()?.ready) import("./account/online.js").then((m) => m.keepOn()).catch(() => {});
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

/* One more opening in the owner's counts: how many, never who (frame/visits.js). */
function countThis() {
  const go = () => import("./frame/visits.js").then((m) => m.countThisPage()).catch(() => {});
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

/* 10 XP the first time a signed-in skater opens this page (frame/opened.js). */
function thankThem() {
  const go = () => {
    if (storedSession()?.ready) import("./frame/opened.js").then((m) => m.thankForOpening()).catch(() => {});
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

/* The tour goes on where it was when it turned to this page (tour.js); on every other page this is one read. */
function keepTouring() {
  const go = () => {
    try {
      if (sessionStorage.getItem("skatelodge.tour.at") != null) import("./tour.js").then((m) => m.goOn()).catch(() => {});
    } catch {
      /* no storage: no tour */
    }
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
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
   Shown only while something on this phone hasn't reached the skater's account; frame/cloud.js decides, from this
   phone's storage alone. It stays still. A tap says what's waiting. Any [data-save-line] spot (above Your sessions and
   Your jumps) says the same, or "Kept on this phone only" when it stays here. */
let cloudBtn = null;
let shown = { cloud: null, line: null, why: null };
let recheck = 0;
let asked = 0;
let jumpsHere = null; // whether Jump Lab keeps jumps on this phone: counted only when it's the one thing left to know

async function refreshCloud() {
  const mine = ++asked;
  clearTimeout(recheck);
  let facts;
  try {
    facts = phoneFacts(localStorage);
  } catch {
    return;
  }
  const onYouPage = isYouPage(location.pathname); // only the You page asks; Profile and Reports don't (second look, 2026-12-05)
  let now = decide({ ...facts, onYouPage });
  /* Jumps count as this phone's own log too. Jump Lab's store is opened for this only after the page has loaded. */
  if (facts.user && facts.lastUser !== facts.user && !facts.hasLog && document.readyState === "complete") {
    if (jumpsHere === null) {
      try {
        jumpsHere = (await (await import("./jump/history.js")).countJumps()) > 0;
      } catch {
        jumpsHere = false;
      }
      if (mine !== asked) return;
    }
    if (jumpsHere) now = decide({ ...facts, hasLog: true, onYouPage });
  }
  showCloud(now);
  if (now.recheckAt) recheck = setTimeout(refreshCloud, recheckDelay(now.recheckAt));
}

function showCloud(now) {
  shown = now;
  if (cloudBtn) {
    cloudBtn.hidden = !now.cloud;
    cloudBtn.setAttribute("aria-label", now.cloud === "ask" ? "This device's log isn't in your account yet" : "Some saves haven't reached your account yet");
  }
  for (const spot of document.querySelectorAll("[data-save-line]")) {
    const words = lineWords(now.line, now.why, spot.dataset.phoneNote || "");
    const key = words ? `${now.line}/${now.why}` : "";
    if ((spot.dataset.state || "") === key) continue;
    spot.dataset.state = key;
    spot.hidden = !words;
    if (!words) {
      spot.replaceChildren();
      continue;
    }
    spot.classList.toggle("save-line--phone", words.look === "phone");
    const text = el("span");
    text.append(el("b", null, words.title));
    if (words.text) text.append(el("span", null, words.text));
    spot.replaceChildren(icon(words.look === "phone" ? "phone" : "snowcloud"), text);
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
  const title = el("h2");
  title.id = "cloud-h";
  const close = el("button", "top-btn all-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.append(icon("close"));
  close.addEventListener("click", () => dialog.close());
  head.append(mark, title, close);
  const text = el("p", "cloud-text");
  const said = el("p", "note");
  said.setAttribute("role", "status");
  const acts = el("div", "cluster");
  const tryNow = el("button", "btn", "Try now");
  tryNow.type = "button";
  tryNow.addEventListener("click", tryAgain);
  const goYou = el("a", "btn", "Go to Profile");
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
  return { dialog, mark, title, text, said, tryNow, goYou, done, trying: false };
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
  const counts = shown.cloud === "waiting" ? await waitingCounts() : [0, 0];
  const w = sheetWords(shown.cloud, shown.why, ...counts);
  /* Asked before Try now is hidden: hiding it drops the focus to the page behind the sheet. */
  const onTryNow = document.activeElement === s.tryNow;
  s.mark.hidden = !w.mark;
  s.title.textContent = w.title;
  s.text.textContent = w.text;
  s.text.hidden = !w.text;
  s.tryNow.hidden = !w.tryNow;
  s.goYou.hidden = !w.goYou;
  /* Everything went while the sheet was open: say so where it's heard, and keep the focus on a button that's there. */
  if (!shown.cloud) {
    s.said.textContent = triedWords(null);
    if (s.dialog.open && onTryNow) s.done.focus();
  }
}

async function openCloud() {
  if (!sheetParts) sheetParts = cloudSheet();
  sheetParts.said.textContent = "";
  await fillCloudSheet();
  sheetParts.dialog.showModal();
}

/* The button stays usable (disabling it would drop the focus behind the sheet); a second tap while trying does nothing. */
async function tryAgain() {
  const s = sheetParts;
  if (s.trying) return;
  s.trying = true;
  s.said.textContent = "Trying…";
  try {
    await (await import("./account/auto.js")).sendWaiting({ force: true });
  } catch {}
  await refreshCloud();
  s.trying = false;
  s.said.textContent = triedWords(shown.cloud, shown.why);
}

function watchCloud() {
  refreshCloud();
  window.addEventListener(CHANGED, () => {
    jumpsHere = null;
    refreshCloud();
  });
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
  /* A sheet you left a page through (All, the cloud, the bell) stayed open over it when Back brought the page back from
     the browser's cache (bug hunt, 2026-12-04). */
  addEventListener("pagehide", () => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  keepFiles();
  sendWhenYouCan();
  sayImOn();
  renewAlertsWhenNoted();
  countThis();
  thankThem();
  keepTouring();
  if (!document.querySelector("header.top")) return;
  const current = pageForPath(location.pathname + location.hash);
  topbar(current);
  columnsWhenWide();
  tabbar(storedFavs(), current);
  watchCloud();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
