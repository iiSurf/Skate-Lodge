/* The "All" sheet (design/all-menu.jpg and design/all-glass.jpg, the owner's yes 2026-12-24): you at the top, with Home, Learn
   the app and Privacy beside your name (Home since 2027-01-01), then every page in three groups, four across, with nothing to scroll for. Frosted
   glass, and each page's own small object (css/frame.css). Built from the fixed list in pages.js as plain text, never as HTML. Your name and
   level are the ones the side menu keeps for this tab (side.js), asked for the first time the sheet opens. */

import { sheetGroups, sheetPage } from "./pages.js";
import { icon, thing } from "./icons.js";
import { keptFace } from "./face.js";
import { keptSide, whoAmI, inClub } from "./side.js";
import { storedSession } from "./cloud.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const me = () => {
  try {
    const s = storedSession();
    return s?.ready ? s.user : null;
  } catch {
    return null;
  }
};
const link = (href, cls, label) => {
  const a = el("a", cls);
  a.href = href;
  if (label) a.setAttribute("aria-label", label);
  return a;
};

let sheet = null;
export function openAll() {
  if (!sheet) sheet = build();
  if (sheet.box.open) return;
  showPages();
  sheet.box.showModal();
  const user = me(), kept = keptSide(user);
  showYou(user, kept);
  if (user && !kept?.fresh) whoAmI(user, kept).then((facts) => facts && me() === user && (showPages(), showYou(user, facts))).catch(() => {});
}

function build() {
  const box = el("dialog", "all-sheet"), inner = el("div", "all-in");
  box.setAttribute("aria-label", "All pages");
  const grab = el("button", "all-grab");
  grab.type = "button";
  grab.setAttribute("aria-label", "Close");
  grab.addEventListener("click", () => box.close());
  const top = el("div", "all-me"), you = link("/account", "all-you"), pic = el("span", "all-face"), words = el("span", "all-who");
  you.append(pic, words);
  const home = link("/home", "all-rd", "Home"), learn = link("/learn", "all-rd", "Learn the app"), privacy = link("/privacy", "all-rd", "Privacy");
  home.append(icon("home"));
  learn.append(icon("cap"));
  privacy.append(icon("shield"));
  for (const [a, path] of [[you, "/account"], [home, "/home"], [learn, "/learn"], [privacy, "/privacy"]]) if (location.pathname.replace(/\.html$/, "") === path) a.setAttribute("aria-current", "page");
  top.append(you, home, learn, privacy);
  inner.append(grab, top);
  box.append(inner);
  /* A tap outside closes it, and so does a swipe down from its top. */
  box.addEventListener("click", (e) => e.target === box && box.close());
  let from = null;
  inner.addEventListener("touchstart", (e) => (from = e.touches.length === 1 && inner.scrollTop <= 0 ? [e.touches[0].clientX, e.touches[0].clientY] : null), { passive: true });
  inner.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    if (from && t.clientY - from[1] > 70 && Math.abs(t.clientX - from[0]) < 60 && inner.scrollTop <= 0) box.close();
    from = null;
  }, { passive: true });
  document.body.append(box);
  return { box, inner, pic, words, count: null, sign: null };
}

/* The three groups. Drawn again only when the page you're on, or being in a club, has changed since. */
function showPages() {
  const any = inClub(), on = sheetPage(location.pathname + location.hash, any), sign = `${any}|${on}`;
  if (sheet.sign === sign) return;
  sheet.sign = sign;
  let count = null;
  const groups = sheetGroups(any).map((g) => {
    const sec = el("section", "all-group"), h = el("h2", null, g.name), list = el("ul", "all-list");
    sec.dataset.group = g.id;
    for (const p of g.pages) {
      const li = el("li"), a = link(p.path, "all-tile"), ic = thing(p.id === "calendar" ? "ice" : p.id, { color: p.id, cls: "all-ic" });
      a.dataset.page = p.id;
      a.addEventListener("click", () => a.href === location.href && sheet.box.close()); // already here: with a # in it, nothing would happen
      if (p.id === on) a.setAttribute("aria-current", "page");
      a.append(ic, el("span", "all-name", p.name));
      if (p.id === "messages") {
        count = el("span", "all-n");
        count.hidden = true;
        a.append(count);
      }
      li.append(a);
      list.append(li);
    }
    sec.append(h, list);
    return sec;
  });
  for (const old of sheet.inner.querySelectorAll(".all-group")) old.remove();
  sheet.inner.append(...groups);
  sheet.count = count;
}

function showYou(user, facts) {
  const { pic, words, count } = sheet, face = user && keptFace();
  if (face) {
    const i = el("img");
    i.src = face;
    i.alt = "";
    pic.replaceChildren(i);
  } else pic.replaceChildren(facts?.name ? facts.name.slice(0, 1).toUpperCase() : icon("user"));
  words.replaceChildren(el("b", null, facts?.name || (user ? "Profile" : "Sign in")), el("small", null, facts?.level ? `Level ${facts.level}` : user ? "Account" : "Or sign up"));
  const n = (user && facts?.unread) || 0;
  count.hidden = !n;
  count.replaceChildren(n > 99 ? "99+" : String(n), el("span", "sr", " new"));
}
