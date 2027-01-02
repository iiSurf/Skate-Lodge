/* The bell, on every page (approved by the owner, 2026-11-30, from design/trophies.html): top right of the band, a count of
   what's new, and an inbox of only what the skater earned (stamps, levels, badges, goal rings, challenges), worked out by
   the server. It rings twice when the count has grown since this phone last saw it; not with Reduce Motion. Signed out,
   there's no bell. */

import { myInbox, markInboxRead, signedInAs } from "../account/auto.js";
import { cachedInbox, rememberInbox } from "./inboxcache.js";
import { storedSession } from "../frame/cloud.js";
import { goesTo } from "./goes.js";
import { kindName } from "../ice.js";
import { barParts, isOffBar } from "../ice/bar.js";

const SEEN = "skatelodge.bell.v1";
/* The count is kept for 2 minutes in this tab, for the account signed in now only (inboxcache.js). Opening the inbox
   always asks afresh. */
/* Only once the sign-in is finished (the 6-digit code too): someone with the password alone, in the same tab, saw the
   inbox kept for the account (the separate review, 2026-12-04). */
const readyAs = () => {
  const s = storedSession();
  return s?.ready ? s.user : null;
};
const cached = () => cachedInbox(readyAs());
const remember = (data) => rememberInbox(readyAs(), data);
const NS = "http://www.w3.org/2000/svg";
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
function svg(paths, { size = 24, stroke = null, fill = "none", width = 2.2 } = {}) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", size);
  s.setAttribute("height", size);
  s.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", fill);
    if (stroke) {
      p.setAttribute("stroke", stroke);
      p.setAttribute("stroke-width", width);
      p.setAttribute("stroke-linecap", "round");
      p.setAttribute("stroke-linejoin", "round");
    }
    s.append(p);
  }
  return s;
}
const ICONS = {
  stamp: { bg: "#cfe6f7", paths: ["M12 2 L21 5 V11 C21 17 17 20 12 22 C7 20 3 17 3 11 V5 Z"], fill: "#1d659f" },
  level: { bg: "#fbf0d6", paths: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z"], fill: "#f4c04e" },
  /* A reminder set on a club's calendar (0060): a small calendar. */
  remind: { bg: "#e9f6ef", paths: ["M4 6h16v14H4z M4 10.5h16 M8.5 3.5v4 M15.5 3.5v4"], stroke: "#1f7a4f", width: 2.2 },
  /* A club event you came to (0061): three heads. */
  came: { bg: "#e1effa", paths: ["M12 5.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M6 20c0-4 2.5-6 6-6s6 2 6 6 M5 9.5a2 2 0 1 0 0 .1 M19 9.5a2 2 0 1 0 0 .1"], stroke: "#1d659f", width: 2 },
  club: { bg: "#e9f6ef", paths: ["M6 21V4M6 5h11l-2.5 3.5L17 12H6"], stroke: "#1f7a4f", width: 2.4 },
  password: { bg: "#fdeeee", paths: ["M6 11 h12 v9 h-12 z M8.5 11 V8 a3.5 3.5 0 0 1 7 0 v3"], stroke: "#c8402f", width: 2.2 },
  /* Double XP, and an egg waiting to hatch (0080). */
  double: { bg: "#dbe7ff", paths: ["M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19z M7 10.2a2.1 2.1 0 1 1 3.8 1.2L7 15.5h4.2 M14 11.5l3.6 4 M17.6 11.5l-3.6 4"], stroke: "#1f49d6", width: 1.9 },
  egg: { bg: "#fbf0d6", paths: ["M12 3c3.6 0 6.5 5.4 6.5 10a6.5 6.5 0 0 1-13 0c0-4.6 2.9-10 6.5-10z M7 13l2.5-2 2.5 2.5 2.5-2.5 2.5 2"], stroke: "#8a5a00", width: 2 },
  badge: { bg: "#e9f6ef", paths: ["M12 3 l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6-4.6-4.1 6.1-.6z"], fill: "#1f7a4f" },
  ring: { bg: "#fde8e4", paths: ["M12 2 C13 7 18 9 18 15 A6 6 0 0 1 6 15 C6 11 9 10 9 6 C11 8 11 10 12 11 C13 8 12 5 12 2 Z"], fill: "#c8402f" },
  challenge: { bg: "#e1effa", paths: ["M4 12 l5 5 L20 6"], stroke: "#1d659f", width: 3 },
  /* Phase 5: a picked session changed (a clock), was cancelled (a cross), and your own change went live (a snowflake). */
  ice: { bg: "#e1effa", paths: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 7v5l3.5 2"], stroke: "#1d659f", width: 2.2 },
  cancel: { bg: "#fde8e4", paths: ["M6 6 L18 18 M18 6 L6 18"], stroke: "#c8402f", width: 3 },
  kept: { bg: "#fbf0d6", paths: ["M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"], stroke: "#8a5a00", width: 1.8 },
};
const when = (day) => {
  const d = new Date(`${day}T12:00:00`), today = new Date();
  const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
  return days === 0 ? "today" : days === 1 ? "yesterday" : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};

let box = null;

async function start() {
  /* The redesign's top bar (beside You), or the old navy band on a page that still has one. */
  const band = document.querySelector(".top-acts") || document.querySelector(".band-in");
  if (!band) return;
  const inbox = cached() || (await myInbox());
  if (!inbox) return;
  remember(inbox);
  const btn = el("button", "bell-btn");
  btn.type = "button";
  btn.append(svg(["M6 17h12l-1.5-2.5V10a4.5 4.5 0 0 0-9 0v4.5z", "M10 20.5h4"], { stroke: band.classList.contains("top-acts") ? "currentColor" : "#fff" }));
  const dot = el("span", "bell-dot");
  btn.append(dot);
  /* After the page's own button (Start, Choose My Ice), whichever of the two came first: they swapped places from one
     visit to the next (the night of 2026-12-26). */
  const own = band.querySelector(".top-go, .iw-choose, .ss-stats-btn");
  if (own) own.after(btn);
  else band.prepend(btn);
  /* The account whose inbox the bell holds now. */
  let shownFor = readyAs();
  const show = (data) => {
    box = data;
    shownFor = readyAs();
    const n = data.unread || 0;
    dot.textContent = n > 9 ? "9+" : String(n);
    dot.hidden = !n;
    btn.setAttribute("aria-label", n ? `Inbox, ${n} new` : "Inbox");
  };
  show(inbox);
  /* Ring when there's more new than this phone last saw. */
  let seen = 0;
  try {
    seen = Number(localStorage.getItem(SEEN)) || 0;
  } catch {}
  if ((inbox.unread || 0) > seen && !matchMedia("(prefers-reduced-motion: reduce)").matches) btn.classList.add("ring");
  try {
    localStorage.setItem(SEEN, String(inbox.unread || 0));
  } catch {}
  /* One sheet per tap: a second tap while the inbox was being asked for opened a second sheet under the first (bug hunt,
     2026-12-04). */
  let opening = false;
  btn.addEventListener("click", async () => {
    if (opening || document.querySelector(".bell-sheet[open]")) return;
    opening = true;
    try {
      const fresh = await myInbox();
      if (fresh) {
        remember(fresh);
        show(fresh);
      } else if (!signedInAs()) {
        /* Signed out since this page opened (in another tab): there's no bell, and nothing of the last account's to show. */
        rememberInbox(null, null);
        return btn.remove();
      } else if (readyAs() !== shownFor) {
        /* Another account signed in (in another tab) and its inbox couldn't be fetched: the last account's isn't shown to
           it (the separate review, 2026-12-04). */
        return;
      }
      open(show, btn);
    } finally {
      opening = false;
    }
  });
}

function open(show, opener) {
  const dialog = el("dialog", "bell-sheet");
  dialog.setAttribute("aria-labelledby", "bell-title");
  const sheet = el("div", "bell-in");
  const head = el("div", "bell-head");
  const h = el("h2", null, "Inbox");
  h.id = "bell-title";
  const mark = el("button", "bell-mark", "Mark all read");
  mark.type = "button";
  mark.hidden = !box.unread;
  head.append(h, mark);
  const list = el("ul", "bell-list");
  const draw = () => {
    list.replaceChildren(...(box.items.length ? box.items.map((it) => {
      const li = el("li", it.new ? "is-new" : "");
      const bar = it.kind === "ice" ? barParts(it.ice) : null;
      const ic = it.kind === "ice" && (bar ? isOffBar(it.ice) : /^(Cancell?ed|Off the calendar)/.test(it.title)) ? ICONS.cancel : ICONS[it.kind] || ICONS.badge;
      const art = el("span", "bell-ic");
      art.style.setProperty("--bg", ic.bg);
      art.append(svg(ic.paths, { fill: ic.stroke ? "none" : ic.fill, stroke: ic.stroke || null, width: ic.width }));
      const words = el("span", "bell-words");
      const t = el("b", null, bar ? kindName(it.ice.kind) : it.title);
      if (it.new) t.append(el("span", "sr-only", " (new)"));
      words.append(t, el("span", null, bar ? [it.ice.rink, it.ice.by].filter(Boolean).join(" · ") : `${it.detail} · ${when(it.day)}`));
      const to = goesTo(it), row = el(to ? "a" : "div", "bell-row");
      row.append(art, words);
      if (to) {
        row.href = to;
        row.append(svg(["M9 5l7 7-7 7"], { size: 18, stroke: "currentColor" }));
        row.addEventListener("click", leave);
      }
      /* Ice that changed: the old time and the new in one bar, across the whole line. */
      if (bar) {
        const whole = el("span", "mvd");
        for (const p of bar) {
          const part = el("span", p.cls), big = el("b");
          big.append(...p.big.flatMap((x) => [el("i", null, x), " "]));
          part.append(el("small", null, p.small), " ", big);
          whole.append(part, " ");
        }
        row.classList.add("has-bar");
        row.append(whole);
      }
      li.append(row);
      return li;
    }) : [el("li", "bell-empty", "Nothing yet. Stamps, levels and trophies you earn show up here.")]));
  };
  draw();
  const foot = el("div", "bell-foot");
  const link = el("a", "btn btn--plain btn--small", "Your trophies");
  link.href = "/trophies";
  const done = el("button", "btn btn--small", "Done");
  done.type = "button";
  foot.append(link, done);
  const note = el("p", "note", "Only things you earned, or asked to be told about. Never \"come back\" reminders.");
  sheet.append(el("div", "bell-grab"), head, list, note, foot);
  dialog.append(sheet);
  document.body.append(dialog);
  /* Marks what was shown as read: with "Mark all read", or on closing, since the skater has now seen it. */
  const markShown = async () => {
    const keys = box.items.filter((x) => x.new).map((x) => x.key);
    if (!keys.length || !(await markInboxRead(keys))) return false;
    box = { ...box, unread: Math.max(0, (box.unread || 0) - keys.length), items: box.items.map((x) => ({ ...x, new: false })) };
    show(box);
    remember(box);
    try {
      localStorage.setItem(SEEN, String(box.unread));
    } catch {}
    return true;
  };
  mark.addEventListener("click", async () => {
    mark.disabled = true;
    if (await markShown()) {
      draw();
      mark.hidden = true;
    }
    mark.disabled = false;
  });
  /* Leaving through a row or "Your trophies" has seen the items too, but leaving never closes the sheet: they stayed new (bug hunt,
     2026-12-04). Marked first, for at most a second and a half, then on to Trophies. */
  async function leave(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const to = new URL(e.currentTarget.href);
    await Promise.race([markShown(), new Promise((r) => setTimeout(r, 1500))]);
    /* Already on that page: only the part after # changes, so nothing loads and the sheet would stay up. */
    if (to.pathname === location.pathname.replace(/\.html$/, "")) dialog.close();
    location.href = to.href;
  }
  link.addEventListener("click", leave);
  done.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => {
    dialog.remove();
    opener?.focus();
    markShown();
  });
  dialog.showModal();
  done.focus();
}

start();
