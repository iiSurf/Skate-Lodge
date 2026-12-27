/* Find (design/desktop, 2026-12-22): the app's own pages, the skills and the rinks, by name. All of it is looked through
   here, on this computer: what's typed is never sent anywhere and never kept. */

import { PAGES } from "./pages.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* Pages with no place of their own in the menu. */
const MORE = [
  ["Messages", "/messages"], ["Programs", "/programs"], ["Journal", "/journal"], ["Skate shops", "/shops"], ["Your pond", "/pond"], ["Learn the app", "/learn"],
  ["Wardrobe", "/wardrobe"], ["Edit profile", "/profile"], ["Themes and app icon", "/account#v=colors"], ["Who can add me as a friend", "/account#v=who"], ["Blocked skaters", "/account#v=blocked"], ["Start a club", "/start"], ["Club calendar", "/team"], ["Fundraisers", "/team#v=fundraisers"], ["Volunteer hours", "/team#v=hours"], ["Team orders", "/team#v=orders"], ["First day setup", "/first-day"],
];
export const places = () => [...PAGES.map((p) => ({ name: p.id === "account" ? "Profile: account and settings" : p.name, kind: "Page", href: p.path })), ...MORE.map(([name, href]) => ({ name, kind: "Page", href }))];

const plain = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-\u2010-\u2015]/g, " ").toLowerCase(); // "one-foot" finds "One foot upright spin"
/* Every word typed has to be in the name. Names that start with it come first. */
export function match(all, typed, most = 9) {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = (n) => (n.startsWith(words[0]) ? 0 : n.includes(` ${words[0]}`) ? 1 : 2);
  return all.map((x) => ({ x, n: plain(x.name) })).filter(({ n }) => words.every((w) => n.includes(w)))
    .sort((a, b) => score(a.n) - score(b.n) || a.n.length - b.n.length).slice(0, most).map(({ x }) => x);
}

let all = null;
async function load() {
  const list = places(), lost = () => ((whole = false), []);
  let whole = true;
  const [skills, rinks] = await Promise.all([
    import("../practice/skills.js").then((m) => m.loadSkills()).then((s) => [...s.skills.values()].map((k) => ({ name: k.name, kind: k.level, href: `/skill#id=${encodeURIComponent(k.id)}` }))).catch(lost),
    import("../passport/checkin.js").then((m) => m.rinkPlaces()).then((l) => l.map((r) => ({ name: r.name, kind: "Rink: its ice times", href: `/#rink=${encodeURIComponent(r.id)}` }))).catch(lost),
  ]);
  /* A part that couldn't load (no signal) is asked for again the next time Find opens (2026-12-26). */
  return { found: [...list, ...rinks, ...skills], whole };
}

export async function openFind(opener) {
  if (document.querySelector("dialog[open]")) return;
  const d = el("dialog", "find-box"), label = el("label", "find-in"), box = el("input"), list = el("ul", "find-list"), said = el("p", "sr"), none = el("p", "note", "Type a page, a skill or a rink.");
  d.setAttribute("aria-label", "Find");
  box.type = "search";
  box.autocomplete = "off";
  box.spellcheck = false;
  box.maxLength = 60;
  box.placeholder = "Find a page, a skill or a rink";
  label.append(el("span", "sr", "Find a page, a skill or a rink"), box);
  said.setAttribute("role", "status");
  d.append(label, list, none, said);
  let found = [];
  const draw = () => {
    found = match(all || places(), box.value);
    list.replaceChildren(...found.map((x) => {
      const li = el("li"), a = el("a");
      a.href = x.href;
      a.append(el("b", null, x.name), el("span", null, x.kind));
      /* A link to a place on this same page doesn't load a new one. */
      a.addEventListener("click", () => d.close());
      li.append(a);
      return li;
    }));
    none.hidden = Boolean(found.length);
    none.textContent = box.value.trim() ? "Nothing by that name." : "Type a page, a skill or a rink.";
    said.textContent = box.value.trim() ? (found.length ? `${found.length} found` : "Nothing by that name.") : "";
  };
  box.addEventListener("input", draw);
  d.addEventListener("keydown", (e) => {
    const links = [...list.querySelectorAll("a")], at = links.indexOf(document.activeElement);
    if (e.key === "Enter" && document.activeElement === box && links.length) {
      e.preventDefault();
      links[0].click();
    } else if (e.key === "ArrowDown" && links.length) {
      e.preventDefault();
      links[Math.min(at + 1, links.length - 1)].focus();
    } else if (e.key === "ArrowUp" && at >= 0) {
      e.preventDefault();
      (links[at - 1] || box).focus();
    }
  });
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    d.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();
  if (!all) {
    const got = await load();
    all = got.found;
    if (d.open) draw();
    /* A part that didn't load is asked for again next time, also when this was closed before the answer came. */
    if (!got.whole && d.open) d.addEventListener("close", () => (all = null), { once: true });
    else if (!got.whole) all = null;
  }
}
