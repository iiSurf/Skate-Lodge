/* Every page a skater can reach, for the bottom bar and the "All" sheet (the redesign, approved by the owner 2026-12-03:
   design/looks.html and design/screens.html). Pure, with no page code, so it can be tested.

   Which three pages sit in the bar is kept on this phone only. Whatever is read back is checked against this list: an
   unknown page is dropped and a bad list becomes the default, so a changed value can never add a link. */

export const GROUPS = [
  ["rink", "At the rink"],
  ["training", "Training"],
  ["lodge", "The lodge"],
  ["you", "Your account"],
];

export const PAGES = [
  /* In the order the All sheet shows them, group by group (the owner, 2026-12-13, design/layout-before-after.html). */
  { id: "ice", name: "Ice", path: "/", icon: "cal", group: "rink" },
  /* Beside Ice: it's about rinks, and you look for it when you're going to one. */
  { id: "map", name: "Rink map", path: "/map", icon: "rinkmap", group: "rink" },
  { id: "passport", name: "Passport", path: "/passport", icon: "pass", group: "rink" },
  { id: "practice", name: "Practice", path: "/practice", icon: "book", group: "training" },
  /* The two daily pages that had no place of their own in the sheet, right after Practice. */
  { id: "sessions", name: "Sessions", path: "/sessions", icon: "sessions", group: "training" },
  { id: "warmup", name: "Warm up", path: "/warmup", icon: "warm", group: "training" },
  { id: "jumplab", name: "Jump Lab", path: "/jumplab", icon: "clip", group: "training" },
  { id: "music", name: "Music room", path: "/music", icon: "note", group: "training" },
  { id: "coach", name: "Coach", path: "/coach", icon: "whistle", group: "training" },
  { id: "skates", name: "My skates", path: "/skates", icon: "skate", group: "training" },
  { id: "home", name: "Home", path: "/home", icon: "home", group: "lodge" },
  { id: "friends", name: "Friends", path: "/friends", icon: "people", group: "lodge" },
  { id: "club", name: "Club", path: "/club", icon: "flag", group: "lodge" },
  { id: "trophies", name: "Trophies", path: "/trophies", icon: "trophy", group: "lodge" },
  /* Every page, lit once you've been, and the tour (design/first-tour.jpg, the owner's yes 2026-12-24). */
  { id: "explore", name: "Explore", path: "/explore", icon: "explore", group: "lodge" },
  { id: "account", name: "Profile", path: "/account", icon: "user", group: "you" },
  { id: "privacy", name: "Privacy", path: "/privacy", icon: "shield", group: "you" },
];

/* Three and All, with the skate button between them (the new look, the owner, 2026-12-23, design/new-look-mix-home.jpg).
   Jump Lab, the old fourth, is in the All sheet, on Home's tools, on Practice and on every skill. */
export const DEFAULT_FAVS = ["home", "ice", "practice"];
export const FAV_COUNT = 3;
export const FAVS_KEY = "skatelodge.menu.v1";

const byId = new Map(PAGES.map((p) => [p.id, p]));
export const page = (id) => byId.get(id) || null;

/* The favourites from what this phone stored: a JSON list of known, different page ids, exactly three of them. Anything
   else (the four of before, too) gives the default three. */
export function readFavs(raw) {
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    return [...DEFAULT_FAVS];
  }
  if (!Array.isArray(list)) return [...DEFAULT_FAVS];
  const ids = [];
  for (const id of list) if (typeof id === "string" && byId.has(id) && !ids.includes(id)) ids.push(id);
  return ids.length === FAV_COUNT ? ids : [...DEFAULT_FAVS];
}

/* Pages without a place of their own in the menu count as the page they belong to. */
const BELONGS = { "/skill": "practice", "/programs": "practice", "/journal": "practice", "/profile": "account", "/review": "account", "/shops": "skates", "/pond": "friends", "/messages": "friends", "/wardrobe": "account", "/start": "club", "/team": "club" };

/* Which page a path is: "/practice", "/practice.html" and "/practice/" are all Practice. Unknown paths give null. A
   friend's or clubmate's profile ("/profile#u=name") belongs to Friends, your own to You: a friend's lit You, as if
   it were your own page (bug hunt, 2026-12-04). */
export function pageForPath(path) {
  const whole = String(path || "/");
  let p = whole.split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (p === "/index") p = "/";
  if (p === "/profile" && /#(?:.*&)?u=/.test(whole)) return "friends";
  if (BELONGS[p]) return BELONGS[p];
  const hit = PAGES.find((x) => x.path === p);
  return hit ? hit.id : null;
}

/* Whether this is the You page itself, the only page that asks the move-in question (account.js). Profile and Reports
   light You in the menu but don't ask it, so the asking cloud must still show there (second look, 2026-12-05). */
export function isYouPage(path) {
  return String(path || "/").split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "") === "/account";
}

/* The bar lights the page you're on when it's one of your three, and "All" for any other page. */
export function activeTab(path, favs) {
  const id = pageForPath(path);
  return id && favs.includes(id) ? id : "all";
}

/* The "All" sheet: every page in its group, in the order above. */
export function grouped() {
  return GROUPS.map(([id, name]) => ({ id, name, pages: PAGES.filter((p) => p.group === id) })).filter((g) => g.pages.length);
}

/* The sheet's rows follow how many pages each group has (the owner, 2026-12-03: "should be fluid"). A group of one or
   two pages is a half-width card that pairs with the next small group after it, wherever that is; a bigger group, or a
   small one with no partner left, gets the whole row. Groups with no pages are left out. */
export const SMALL_GROUP = 2;
export function sheetRows(groups) {
  const list = groups.filter((g) => g.pages.length);
  const small = (g) => g.pages.length <= SMALL_GROUP;
  const used = new Set();
  const rows = [];
  list.forEach((g, i) => {
    if (used.has(i)) return;
    used.add(i);
    const j = small(g) ? list.findIndex((h, k) => k > i && !used.has(k) && small(h)) : -1;
    if (j === -1) {
      rows.push([g]);
    } else {
      used.add(j);
      rows.push([g, list[j]]);
    }
  });
  return rows;
}
