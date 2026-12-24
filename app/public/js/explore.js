/* Explore (design/first-tour.jpg, the owner's yes 2026-12-24): every page that counts, lit once this account has opened it,
   with the 10 XP still waiting on the others, and the tour. What's been opened comes from the skater's own account
   (my_pages_opened, 0070), or from today's note of it on this device; nobody else can see it. */

import { OPENED, OPENED_KEY, cleanOpened } from "./frame/opened.js";
import { storedSession } from "./frame/cloud.js";
import { dayHere } from "./frame/visits.js";
import { WIDE, isWide } from "./frame/side.js";
import { icon } from "./frame/icons.js";
import { rings } from "./frame/ring.js";
import { yourPictures } from "./skill/pictures.js";
import { startTour } from "./tour/plan.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* Each page's icon and its jelly's color (css/frame.css), where the short name is another, that too. */
const LOOK = {
  home: ["home", "club"], ice: ["cal", "ice"], practice: ["book", "coach"], messages: ["bubble", "sessions"], club: ["flag", "music"], trophies: ["trophy", "club"], jumplab: ["clip", "jumplab"], skill: ["star", "programs"],
  warmup: ["warm", "warmup"], sessions: ["sessions", "sessions"], friends: ["people", "map"], passport: ["pass", "passport"], map: ["rinkmap", "map"], music: ["note", "music", "Music"], programs: ["path", "journal"], journal: ["page", "journal"],
  coach: ["whistle", "map"], skates: ["skate", "ice"], shops: ["shop", "club"], pond: ["flake", "passport", "Your pond"], wardrobe: ["shirt", "music"], account: ["user", "ice"], privacy: ["shield", "quiet"],
};
const WIDE_GROUPS = [["At the rink", ["ice", "map", "passport", "skates", "shops"]], ["Your team", ["messages", "club", "friends", "coach", "home"]], ["Training", ["practice", "skill", "jumplab", "warmup", "sessions", "music", "programs", "journal"]], ["You", ["account", "trophies", "wardrobe", "pond", "privacy"]]];
const BY = new Map(OPENED.map((p) => [p[0], p]));

const user = () => {
  const s = storedSession();
  return s?.ready ? s.user : null;
};
let been = null; // null until known
function known() {
  try {
    return cleanOpened(JSON.parse(localStorage.getItem(OPENED_KEY)), { user: user(), day: dayHere() });
  } catch {
    return null;
  }
}

function tile(id) {
  const [, name, path] = BY.get(id), [ic, c, short] = LOOK[id], on = !been || been.has(id), li = el("li"), a = el("a", `ex-tile${on ? "" : " is-new"}`), j = el("span", "jelly");
  a.href = path;
  j.dataset.c = c;
  j.append(icon(ic));
  a.append(j, el("span", null, short || name));
  if (!on) {
    a.append(el("span", "ex-ten", "+10"));
    a.setAttribute("aria-label", `${short || name}: not opened yet, 10 XP`);
  }
  li.append(a);
  return li;
}
const list = (ids) => {
  const u = el("ul", "lk-card lk-tools");
  u.append(...ids.map(tile));
  return u;
};
function draw() {
  const all = OPENED.length, n = been ? been.size : 0;
  $("ex-n").replaceChildren(...(been ? [el("b", null, String(n)), el("span", null, `of ${all}`)] : [el("b", null, String(all)), el("span", null, "pages")]));
  $("ex-ring").hidden = !been;
  $("ex-ring").replaceChildren(rings(100, [{ r: 42, w: 13, c: "gold", v: n / all }]).svg);
  $("ex-all").replaceChildren(...(isWide() ? WIDE_GROUPS.map(([name, ids]) => {
    const s = el("section");
    s.append(el("h2", null, name), list(ids));
    return s;
  }) : [list(OPENED.map(([id]) => id))]));
  $("ex-out").hidden = Boolean(user());
}

for (const b of document.querySelectorAll("[data-tour]")) b.addEventListener("click", startTour);
const seen = known();
if (seen) been = new Set(seen);
draw();
matchMedia(WIDE).addEventListener?.("change", draw);
if (user()) import("./account/auto.js").then((m) => m.gameCall("my_pages_opened")).then((r) => {
  if (!r?.ok || !r.pages) return;
  been = new Set(Object.keys(r.pages).filter((p) => BY.has(p)));
  draw();
}).catch(() => {});
yourPictures([{ img: $("ex-you"), id: "night-cheer" }]);
