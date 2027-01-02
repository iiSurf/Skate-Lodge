/* The side menu of a wide window (design/desktop/1-home-side-menu.jpg, the owner's pick, 2026-12-22). It fills the same
   <nav> as the bottom bar, which a phone still gets; css/desktop.css shows one or the other. The pages come from the
   fixed list in pages.js. Your name, level, picture and count of new messages are asked for once the page has loaded, and
   kept in this tab for two minutes for that account only, as the bell's inbox is (game/inboxcache.js). */

import { grouped, page, menuPage, CALENDAR } from "./pages.js";
import { icon } from "./icons.js";
import { storedSession } from "./cloud.js";

export const WIDE = "(min-width: 1000px)";
export const isWide = () => typeof matchMedia === "function" && matchMedia(WIDE).matches;
export const SIDE_KEY = "skatelodge.side.v2";
const FRESH_MS = 2 * 60 * 1000;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const readyAs = () => {
  try {
    const s = storedSession();
    return s?.ready ? s.user : null;
  } catch {
    return null;
  }
};

/* What this tab keeps about you, given back only to the same account. fresh says whether it's still new enough. */
export function keptSide(user, { storage = globalThis.sessionStorage, now = Date.now() } = {}) {
  if (!user) return null;
  try {
    const c = JSON.parse(storage.getItem(SIDE_KEY) || "null");
    if (!c || c.user !== user || typeof c.name !== "string" || typeof c.at !== "number") return null;
    return { ...c, picture: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(c.picture || "") ? c.picture : null, fresh: c.at <= now && now - c.at < FRESH_MS };
  } catch {
    return null;
  }
}
export function keepSide(user, facts, { storage = globalThis.sessionStorage, now = Date.now() } = {}) {
  try {
    storage.setItem(SIDE_KEY, JSON.stringify({ ...facts, user, at: now }));
  } catch {
    /* no storage: asked for again on the next page */
  }
}

/* Whether Home has friends to show, so the next Home in this tab holds room for them or doesn't (home/room.js). */
export function keepFriends(any) {
  const user = readyAs(), kept = keptSide(user);
  if (kept && kept.friends !== any) keepSide(user, { ...kept, fresh: undefined, friends: any }, { now: kept.at });
}

/* Whether you're in a club, for the menu's Calendar: only yes or no, for that account and this tab. Said by whichever page has just
   been told your clubs (Home, Club, the club's pages) and by whoAmI below, so it costs no question of its own. */
export const CLUB_KEY = "skatelodge.inclub.v1";
export function inClub(user = readyAs(), tab = null) {
  if (!user) return false;
  try {
    const c = JSON.parse((tab || sessionStorage).getItem(CLUB_KEY) || "null");
    return c?.user === user && c.any === true;
  } catch {
    return false;
  }
}
export function keepClub(any) {
  const user = readyAs();
  if (!user) return;
  try {
    sessionStorage.setItem(CLUB_KEY, JSON.stringify({ user, any: Boolean(any) }));
  } catch {
    /* no storage: the menu goes without Calendar */
  }
  lightSide();
}

/* How many messages are new, from my_chats' answer: channels and friends. */
export function newMessages(chats) {
  if (!chats || chats.on === false) return 0;
  let n = 0;
  for (const c of chats.clubs || []) for (const x of c.channels || []) n += x.new || 0;
  for (const f of chats.friends || []) n += f.new || 0;
  return n;
}

/* One answer shared by everything on the page that asks the account the same thing (this menu, Home's cards), for up to a
   minute and for that account only. No answer is never kept. */
const asked = new Map();
export function askOnce(name, ask, { ms = 60000, now = Date.now() } = {}) {
  const key = `${readyAs()}|${name}`, had = asked.get(key);
  /* An answer from the future is from before the clock was put back: asked again (2027-01-01). */
  if (had && now >= had.at && now - had.at < ms) return had.answer;
  const answer = Promise.resolve().then(ask), one = { at: now, answer };
  const drop = () => asked.get(key) === one && asked.delete(key);
  asked.set(key, one);
  answer.then((v) => (!v || v.error) && drop(), drop);
  return answer;
}

const BESIDE_HOME = ["home", "messages"];
/* The menu's groups: Home and Messages on their own at the top, then the All sheet's groups without "You", which is the
   card at the bottom. */
export function sideGroups() {
  const groups = grouped().filter((g) => g.id !== "you").map((g) => ({ ...g, pages: g.pages.filter((p) => !BESIDE_HOME.includes(p.id)) }));
  const lodge = groups.find((g) => g.id === "lodge").pages;
  lodge.splice(lodge.findIndex((p) => p.id === "club") + 1, 0, CALENDAR); // hidden until you're known to be in a club (lightSide)
  return [{ id: "top", name: "", pages: [page("home"), { id: "messages", name: "Messages", path: "/messages", icon: "bubble" }] }, ...groups];
}

/* What you wear, as this browser keeps it: the picture is drawn again once it changes (sweep 3, 2026-12-23). */
const wornNow = () => {
  try {
    return `${localStorage.getItem("skatelodge.outfit.v1") || ""}|${localStorage.getItem("skatelodge.wearing.v1") || ""}`;
  } catch {
    return "";
  }
};

let built = null, shownFor = null;
/* Signed in or out while a page stays open: the menu follows at once, and what was kept goes with the account (review,
   2026-12-23). */
export function resetSide() {
  const user = readyAs();
  if (!user || (shownFor && shownFor !== user)) {
    try {
      sessionStorage.removeItem(SIDE_KEY);
      sessionStorage.removeItem(CLUB_KEY);
    } catch {
      /* no storage: nothing was kept */
    }
  }
  if (!built || user === shownFor) return;
  shownFor = user;
  showMe(built, user, null);
  if (user) ask(built, user, null);
}
globalThis.window?.addEventListener?.("pageshow", (e) => e.persisted && resetSide());

/* Calendar shows for someone in a club, and the page you're on is lit: the club's pages change without a new page (team.js). */
export function lightSide() {
  if (!built) return;
  const { links, onId } = built, any = inClub(), here = location.pathname.replace(/\.html$/, "");
  links.get("calendar").parentNode.hidden = !any;
  const on = here === "/messages" ? "messages" : here === "/team" && any ? menuPage(here + location.hash) : onId;
  for (const [id, a] of links) id === on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
}

export function sideMenu(nav, onId) {
  const wide = matchMedia(WIDE);
  const go = () => {
    if (!wide.matches || built) return;
    built = build(nav, onId);
    lightSide();
  };
  go();
  wide.addEventListener?.("change", go);
}

function build(nav, onId) {
  const box = el("div", "side");
  const home = el("a", "side-brand");
  home.href = "/home";
  const mark = el("img");
  mark.src = "/icons/skate.webp";
  mark.alt = "";
  mark.width = mark.height = 38;
  home.append(mark, el("span", null, "Skate Lodge"));
  const links = new Map();
  let count = null;
  const list = el("div", "side-list");
  for (const g of sideGroups()) {
    const ul = el("ul");
    if (g.name) {
      const h = el("p", "side-h", g.name);
      h.id = `side-${g.id}`;
      ul.setAttribute("aria-labelledby", h.id);
      list.append(h);
    }
    for (const p of g.pages) {
      const li = el("li"), a = el("a", "side-a");
      a.href = p.path;
      a.dataset.page = p.id;
      links.set(p.id, a);
      a.append(icon(p.icon), el("span", null, p.name));
      if (p.id === "messages") {
        count = el("span", "side-n");
        count.hidden = true;
        a.append(count);
      }
      li.append(a);
      ul.append(li);
    }
    list.append(ul);
  }
  const me = el("a", "side-me");
  me.href = "/account";
  if (onId === "account") me.setAttribute("aria-current", "page");
  box.append(home, list, me);
  nav.append(box);
  addFind();
  const mine = { me, count, links, onId };
  const user = readyAs(), kept = keptSide(user), same = !kept?.picture || kept.worn === wornNow();
  if (!same) kept.picture = null;
  shownFor = user;
  showMe(mine, user, kept);
  if (user) whenLoaded(() => (kept?.fresh && same && !kept.part ? null : ask(mine, user, kept)));
  return mine;
}

const whenLoaded = (f) => {
  const later = () => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 400));
  if (document.readyState === "complete") later();
  else window.addEventListener("load", later, { once: true });
};

function showMe({ me, count }, user, facts) {
  const words = el("span", "side-words"), pic = el("span", "side-pic");
  if (facts?.picture) {
    const i = el("img");
    i.src = facts.picture;
    i.alt = "";
    pic.append(i);
  } else if (facts) pic.textContent = facts.name.slice(0, 1).toUpperCase();
  else pic.append(icon("user"));
  words.append(el("b", null, facts ? facts.name : user ? "Profile" : "Sign in"), el("small", null, facts?.level ? `Level ${facts.level}` : user ? "Your account" : "Or make an account"));
  me.replaceChildren(pic, words);
  if (!count) return;
  lightSide();
  const n = facts?.unread || 0;
  count.hidden = !n;
  count.replaceChildren(n > 99 ? "99+" : String(n), el("span", "sr", " new"));
}

/* Your name, level and new messages, kept for this tab. The All sheet on a phone asks too (sheet.js): what it keeps is
   marked part, since your picture isn't drawn there. */
export async function whoAmI(user, kept, part = true) {
  const { gameCall, myName, myProgress } = await import("../account/auto.js");
  const [name, chats, progress] = await Promise.all([askOnce("name", myName), askOnce("chats", () => gameCall("my_chats")).catch(() => null), askOnce("progress", myProgress).catch(() => null)]);
  if (readyAs() === user && Array.isArray(chats?.clubs)) keepClub(chats.clubs.length); // with Messages off there are no clubs in it
  if (!name?.username || readyAs() !== user) return null;
  const { levelFrom } = await import("../game/xp.js"), level = Number.isFinite(progress?.total) ? levelFrom(progress.total).level : kept?.level ?? null;
  const facts = { name: name.username, level, unread: chats && !chats.error ? newMessages(chats) : kept?.unread || 0, picture: kept?.picture || null, worn: kept?.worn, friends: keptSide(user)?.friends, part: part && !kept?.picture };
  keepSide(user, facts);
  return facts;
}

/* Asked once the page is done with its own work. Signed out, nothing here runs. */
async function ask(parts, user, kept) {
  try {
    const facts = await whoAmI(user, kept, false);
    if (!facts) return;
    showMe(parts, user, facts);
    if (facts.picture) return;
    const { gameCall } = await import("../account/auto.js");
    /* Your skater's head, drawn once for this tab, then kept as a small picture. */
    const [{ myOutfit }, { portraits }, { behindOf }] = await Promise.all([import("../skill/outfit.js"), import("../pond/faces.js"), import("../skill/lookbook.js")]);
    const mine = await myOutfit(gameCall), canvas = document.createElement("canvas");
    if (!mine?.worn) return;
    await portraits([{ canvas, outfit: mine.worn }]);
    if (readyAs() !== user || !canvas.width) return;
    const c = canvas.getContext("2d");
    c.globalCompositeOperation = "destination-over";
    c.fillStyle = behindOf(mine.worn);
    c.fillRect(0, 0, canvas.width, canvas.height);
    facts.picture = canvas.toDataURL("image/png");
    facts.worn = wornNow();
    facts.friends = keptSide(user)?.friends;
    keepSide(user, facts);
    showMe(parts, user, facts);
  } catch {
    /* No signal: the menu works without it. */
  }
}

/* The messages page says how many are left as you read (messages.js). */
export function sayUnread(chats) {
  const user = readyAs(), kept = keptSide(user);
  if (!kept) return;
  /* Kept on a phone too, which has no side menu: the All sheet shows this number (the sweep, 2026-12-25). As old as it was, so
     your name and level are still asked for again in time. */
  const facts = { ...kept, fresh: undefined, unread: newMessages(chats) };
  if (facts.unread !== kept.unread) keepSide(user, facts, { now: kept.at });
  if (built) showMe(built, user, facts);
}

/* Find, in the top bar and with Ctrl or Command and K. */
function addFind() {
  const acts = document.querySelector(".top-acts");
  if (!acts) return;
  const b = el("button", "top-btn find-btn");
  b.type = "button";
  b.setAttribute("aria-label", "Find a page, a skill or a rink");
  b.setAttribute("aria-haspopup", "dialog");
  b.setAttribute("aria-keyshortcuts", "Control+K Meta+K");
  b.append(icon("find"));
  const open = () => import("./find.js").then((m) => m.openFind(b)).catch(() => {});
  b.addEventListener("click", open);
  /* After the bell, whichever came first: an iPad turned on its side had them swapped (2027-01-01). */
  const bell = acts.querySelector(".bell-btn");
  bell ? bell.after(b) : acts.prepend(b);
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || !matchMedia(WIDE).matches || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    open();
  });
}
