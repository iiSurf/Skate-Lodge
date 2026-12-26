/* The wardrobe, and Your look beside it (design/new-look-more-out.jpg and design/skater-look.jpg, the owner's yes
   2026-12-24): your skater big and turning, wearing whatever you tap, and one button to wear it. Ten sets that levels
   unlock, every piece in your own colors, hats, and hair, eyes, makeup, beards and extras. The database checks the level
   when a set is put on (0053), or that they're in a club whose members wear every set (0061), and every other choice
   (0016, 0072); this page only shows it. #picture is Your picture (design/first-faces.jpg): a pose and a color behind,
   saved with the tap. Toys: the stuffed animals your club won (design/club-challenge.jpg, 0083), for your skater to hold. With no account it stays on this device, and sets can be tried but not worn. */
import { gameCall } from "./account/auto.js";
import { turnIn } from "./frame/turn.js";
import { needWhy, explainNeed } from "./account/need.js";
import { icon } from "./frame/icons.js";
import { onlyFor } from "./friends/same.js";
import { todayIn } from "./schedule.js";
import { PIECES, SET, HAIR, SKIN, setFor, nameOf, clean, localOutfit, saveLocal, saveWorn, saveToy, holding, myOutfit } from "./skill/outfit.js";
import { HAIRS, BEARDS, EYES, SHADOWS, LIPS, CHEEKS, MAKEUPS, MAKEUP_KEYS, FACES, BEHINDS, behindOf, withLook, makeupOf } from "./skill/lookbook.js";
import { SETS, setOf } from "./skill/setlist.js";
import { toyOf, nameOfToy, theToy, picOfToy, prizeOn, oneEach } from "./toy/list.js";
import { poseOf } from "./skill/poses.js";
import { skaterView } from "./skill/view.js";
import { portraits } from "./pond/faces.js";
import { drawFace } from "./skill/pictures.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);

for (const s of document.querySelectorAll("[data-ic]")) s.replaceChildren(icon(s.dataset.ic));
let mine = null, level = null, signedIn = false, away = false, blocked = false;
/* What's saved, and what's being tried on: the pieces with the look inside, a set over them, and the week of the stuffed animal
   they hold. */
let saved = null, now = null, view = null, busy = false;
const same = (a, b) => JSON.stringify(clean(a.outfit)) === JSON.stringify(clean(b.outfit)) && a.set === b.set && a.toy === b.toy;
/* Gold blades, level 50's, come from the account and are never sent back (sweep 4, 2026-12-25). */
const worn = (d = now) => dressed(d, inLook() ? null : toyOf(d.toy)); // both hands are free while you do their face
const dressed = (d, toy) => holding({ ...d.outfit, ...(d.set && { set: d.set }), ...(mine?.worn?.blades === "gold" && { blades: "gold" }) }, toy);
const lookOf = () => now.outfit.look || null;
const locked = (id) => Boolean(id) && (!signedIn || !(level >= setOf(id).level || mine.setsFrom));

/* ---------- trying things on ---------- */

const change = (next, drawn) => {
  now = next;
  onToys = false;
  shown();
  if (drawn) later(drawn);
};
const shown = () => {
  $("wd-msg").textContent = "";
  view?.dress(worn());
  sayOn();
  press();
};
const piece = (k, col) => change({ ...now, outfit: { ...now.outfit, [k]: col }, set: k === "jacket" || k === "pants" ? null : now.set }, true); // a set has its own top and pants
const look = (changes, drawn = false) => {
  const { look: _, ...rest } = now.outfit, next = withLook(lookOf(), changes);
  change({ ...now, outfit: next ? { ...rest, look: next } : rest }, drawn);
};
/* Every choice says whether it's on, by one rule each, so a tap never draws the whole page again. */
let rules = [];
const press = () => rules.forEach(([b, on]) => ("checked" in b && b.type === "checkbox" ? (b.checked = on()) : b.setAttribute("aria-pressed", String(on()))));
const ruled = (b, on) => (rules.push([b, on]), b);

const VIEWS = {
  whole: { cam: [0, 1.0, 4.35], look: [0, 0.98, 0], ry: -0.4, spin: true },
  bust: { cam: [0, 1.68, 2.2], look: [0, 1.605, 0], ry: -0.25 },
  face: { cam: [0, 1.79, 1.5], look: [0, 1.75, 0], ry: 0.1 },
};
const STANCE = { clothes: poseOf("glideL"), look: poseOf("stand") };
const inLook = () => document.body.dataset.view === "look", inPic = () => document.body.dataset.view === "picture";
const wide = matchMedia("(min-width: 1000px)");
const aimed = () => (!inLook() ? VIEWS.whole : wide.matches ? { cam: [0, 1.63, 1.95], look: [0, 1.57, 0], ry: -0.2 } : lookTab === "hair" ? VIEWS.bust : VIEWS.face);

/* The name over them, and the button: of the stuffed animal while you're choosing one, else of the clothes. */
let onToys = false;
/* Dressed here before signing in: the account doesn't have it yet, so friends see the lodge's colors until it's worn (2026-12-26). */
const unsent = () => signedIn && !onToys && !mine.serverOutfit && Boolean(localOutfit());
function sayOn() {
  const s = setOf(now.set), touched = !same(saved, now), changed = touched || unsent(), no = locked(now.set) && now.set !== saved.set, can = !away && (!s || mine.canWear || now.set === saved.set);
  const toy = toyOf(now.toy), clothed = !same(saved, { ...now, toy: saved.toy });
  $("wd-on").hidden = inLook() || inPic();
  $("wd-name").textContent = onToys ? (toy ? nameOfToy(toy) : "") : s ? s.name : "Your colors";
  $("wd-note").textContent = onToys || !s ? "" : mine.setsFrom && level < s.level ? mine.setsFrom : `Level ${s.level}`;
  const b = $("wd-wear"), says = onToys && !clothed ? (changed ? (toy ? "Hold it" : "Put it away") : toy ? "Holding it" : "Nothing held") : changed ? "Wear it" : "Wearing it";
  b.replaceChildren(icon(no ? "lock" : "check"), ` ${no ? `Level ${s.level}` : says}`);
  b.disabled = busy || no || !can || !changed;
  b.dataset.state = no ? "no" : changed ? "new" : "on";
  b.hidden = onToys && !toys.length && !changed;
  $("wd-undo").hidden = !touched;
  $("wd-hat-in").checked = lookOf()?.hat !== "off";
}

/* ---------- the stuffed animals ---------- */

/* Theirs, newest first, and each animal once however often it was won: [{ week }]. */
let toys = [], toysFailed = false;
const hold = (week) => {
  /* A set still locked, only being tried on, goes back: it has nothing to do with the animal. */
  now = { ...now, toy: week, set: locked(now.set) ? saved.set : now.set };
  onToys = true;
  shown();
};
const isHeld = (week) => (toyOf(week) || null) === (toyOf(now.toy) || null);
async function loadToys() {
  const theirs = await gameCall("my_toys").catch(() => null);
  toysFailed = !theirs?.ok;
  toys = oneEach(theirs?.toys);
  const same = toys.find((t) => toyOf(t.week) === toyOf(saved.toy))?.week || saved.toy; // an older one of the same animal
  if (now.toy === saved.toy) now.toy = same;
  saved.toy = same;
}
function drawToys() {
  const pic = (id) => {
    const i = el("img");
    i.src = picOfToy(id);
    i.alt = "";
    i.width = i.height = 420;
    return i;
  };
  if (toysFailed) {
    const box = el("div", "lk-card wd-notoy"), again = el("button", "btn", "Try again");
    again.type = "button";
    again.addEventListener("click", async () => {
      again.disabled = true;
      await loadToys();
      drawToys();
      shown();
    });
    box.append(el("b", null, "Your stuffed animals didn't load"), again);
    return $("toys").replaceChildren(box);
  }
  if (!toys.length) {
    const next = prizeOn(today()), box = el("div", "lk-card wd-notoy"), a = el("a", "btn", "Club challenge");
    a.href = "/club#challenge";
    box.append(pic(next), el("b", null, `Win ${theToy(next)}`), a);
    return $("toys").replaceChildren(box);
  }
  const g = el("div", "wd-tgrid"), one = (name, what, week) => {
    const b = el("button", "wd-toy");
    b.type = "button";
    b.append(what, el("b", null, name));
    b.addEventListener("click", () => hold(week));
    return ruled(b, () => isHeld(week));
  };
  g.append(...toys.map((t) => one(nameOfToy(toyOf(t.week)), pic(toyOf(t.week)), t.week)), one("None", el("i", "wd-notone"), null));
  $("toys").replaceChildren(g);
}

/* ---------- the clothes ---------- */

const tile = (cls, name, words, on, tap) => {
  const b = el("button", cls), c = el("canvas");
  b.type = "button";
  b.append(c, el("b", null, name));
  if (words) b.append(el("small", null, words));
  b.addEventListener("click", tap);
  return { b: ruled(b, on), c };
};
/* What's still locked shows in its own colors, so there's something to skate for, with a small lock in its corner. */
const lockMark = () => {
  const m = el("i", "wd-lock");
  m.append(icon("lock"));
  return m;
};
function drawSets() {
  const list = [], add = (t, outfit) => (list.push({ canvas: t.c, outfit }), t.b);
  const own = tile("wd-set", "Your colors", "", () => !now.set, () => change({ ...now, set: null }));
  $("sets").replaceChildren(add(own, { ...now.outfit }), ...SETS.map((s) => {
    const no = locked(s.id), t = tile(`wd-set${no ? " is-locked" : ""}`, s.name, saved.set === s.id ? "Wearing now" : no ? `Level ${s.level}` : "", () => now.set === s.id, () => change({ ...now, set: s.id }));
    t.b.dataset.set = s.id;
    if (no) t.b.append(lockMark());
    if (no) t.b.setAttribute("aria-label", `${s.name}: unlocks at level ${s.level}`);
    return add(t, { ...now.outfit, set: s.id });
  }));
  portraits(list, "set").catch(() => {});
}
const swatch = (col, name, on, tap) => {
  const b = el("button", "wd-dot");
  b.type = "button";
  if (col) b.style.setProperty("--c", col);
  else b.classList.add("is-none");
  b.setAttribute("aria-label", name);
  b.addEventListener("click", tap);
  return ruled(b, on);
};
const row = (name, kids, cls = "wd-dots") => {
  const r = el("div", "wd-row"), h = el("b", null, name), d = el("div", cls);
  h.id = `wd-r-${name.toLowerCase().replace(/\W/g, "")}`;
  d.setAttribute("role", "group");
  d.setAttribute("aria-labelledby", h.id);
  d.append(...kids);
  r.append(h, d);
  return r;
};
const wideRow = (name, kids) => {
  const r = row(name, kids);
  r.classList.add("wd-full");
  return r;
};
const drawColors = () => $("colors").replaceChildren(...PIECES.filter(([k]) => k !== "toque").map(([k, name]) =>
  wideRow(name, setFor(k).map((col) => swatch(col, nameOf(k, col), () => now.outfit[k] === col, () => piece(k, col))))));
function drawHats() {
  const list = [], bare = mine.canLook ? tile("wd-pic", "No hat", "", () => lookOf()?.hat === "off", () => look({ hat: "off" })) : null;
  const all = SET.map((col) => {
    const name = nameOf("toque", col), t = tile("wd-pic", cap(name), "", () => now.outfit.toque === col && lookOf()?.hat !== "off", () => {
      const { look: _, ...rest } = now.outfit, next = withLook(lookOf(), { hat: null });
      change({ ...now, outfit: { ...rest, toque: col, ...(next && { look: next }) } });
    });
    t.b.setAttribute("aria-label", `${name} hat`);
    const { look: _, ...rest } = now.outfit, on = withLook(lookOf(), { hat: null });
    list.push({ canvas: t.c, outfit: { ...rest, toque: col, ...(on && { look: on }) } });
    return t.b;
  });
  if (bare) list.push({ canvas: bare.c, outfit: { ...now.outfit, look: withLook(lookOf(), { hat: "off" }) } });
  $("hats").replaceChildren(...(bare ? [bare.b] : []), ...all);
  portraits(list, "near").catch(() => {});
}

/* ---------- your look ---------- */

const TABS = [["hair", "Hair"], ["eyes", "Eyes"], ["makeup", "Makeup"], ["beard", "Beard"], ["extras", "Extras"]];
let lookTab = "hair";
const pic = (name, on, changes, list, how = {}) => {
  const t = tile("wd-pic", name, "", on, () => look(changes));
  list.push({ canvas: t.c, outfit: { ...now.outfit, look: withLook(lookOf(), { hat: "off", ...how, ...changes }) } });
  return t.b;
};
const toggle = (name, key, on = "on") => {
  const l = el("label", "wd-row wd-switch"), i = el("input", "lk-switch");
  i.type = "checkbox";
  i.addEventListener("change", () => look({ [key]: i.checked ? on : null }));
  l.append(el("b", null, name), ruled(i, () => lookOf()?.[key] === on));
  return l;
};
const dots = (key, list) => [swatch(null, "none", () => !lookOf()?.[key], () => look({ [key]: null })), ...list.map(([c, n]) => swatch(c, n, () => lookOf()?.[key] === c, () => look({ [key]: c })))];
const card = (...kids) => {
  const c = el("div", "lk-card wd-card");
  c.append(...kids);
  return c;
};
const SECTIONS = {
  hair: (list) => {
    const g = el("div", "wd-pics wd-hairs"), d = el("div", "wd-dots wd-haircol");
    g.append(...HAIRS.map(([id, name]) => pic(name, () => lookOf()?.hair === id, { hair: id }, list)));
    d.setAttribute("role", "group");
    d.setAttribute("aria-label", "Hair color");
    d.append(...HAIR.map((c) => swatch(c, nameOf("hair", c), () => now.outfit.hair === c, () => piece("hair", c))));
    return [d, g];
  },
  eyes: () => {
    const g = el("div", "wd-eyes"), seg = el("div", "seg"), lash = () => (lookOf()?.lashes ? "long" : lookOf()?.lids ? "none" : "short");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", "Eye color");
    g.append(...EYES.map(([c, n], i) => {
      const b = el("button", "wd-eye");
      b.type = "button";
      b.style.setProperty("--c", c);
      b.setAttribute("aria-label", n);
      b.addEventListener("click", () => look({ eyes: c }));
      return ruled(b, () => (i ? lookOf()?.eyes === c : !lookOf()?.eyes));
    }));
    seg.append(...[["none", "None", { lids: "soft", lashes: null }], ["short", "Short", { lids: null, lashes: null }], ["long", "Long", { lids: null, lashes: "on" }]].map(([id, name, to]) => {
      const b = el("button", null, name);
      b.type = "button";
      b.addEventListener("click", () => look(to));
      return ruled(b, () => lash() === id);
    }));
    const r = row("Lashes", [], "wd-slot");
    r.lastChild.append(seg);
    return [g, card(r, toggle("Eyeliner", "liner"), toggle("Fuller brows", "brows"))];
  },
  makeup: (list) => {
    const g = el("div", "wd-pics wd-five");
    g.append(...MAKEUPS.map(([id, name, m]) => {
      const all = Object.fromEntries(MAKEUP_KEYS.map((k) => [k, m[k] || null])), t = tile("wd-pic", name, "", () => makeupOf(lookOf()) === id, () => look(makeupOf(lookOf()) === id ? Object.fromEntries(MAKEUP_KEYS.map((k) => [k, null])) : all));
      list.push({ canvas: t.c, how: "close", outfit: { ...now.outfit, look: withLook(lookOf(), { hat: "off", ...all }) } });
      return t.b;
    }));
    return [g, card(row("Eyes", dots("shadow", SHADOWS)), row("Lips", dots("lips", LIPS)), row("Cheeks", dots("cheeks", CHEEKS)), toggle("Rhinestones", "gems"))];
  },
  beard: (list) => {
    const g = el("div", "wd-pics wd-three");
    g.append(...[["", "None"], ...BEARDS].map(([id, name]) => pic(name, () => (lookOf()?.beard || "") === id, { beard: id || null }, list)));
    list.forEach((x) => (x.how = "close"));
    return [g];
  },
  extras: () => [card(wideRow("Skin", SKIN.map((c) => swatch(c, nameOf("skin", c), () => now.outfit.skin === c, () => piece("skin", c)))), toggle("Freckles", "freckles"), toggle("Glasses", "glasses"), toggle("Hoops", "hoops"))],
};
function drawLook() {
  $("look-tabs").replaceChildren(...TABS.map(([id, name]) => {
    const b = el("button", null, name);
    b.type = "button";
    b.addEventListener("click", () => {
      const was = lookTab === id;
      lookTab = id;
      showLook();
      if (!was) turnIn($(`l-${id}`));
    });
    return ruled(b, () => lookTab === id);
  }));
  $("look").replaceChildren(...TABS.map(([id, name]) => {
    const s = el("section", "wd-sec"), h = el("h2", "lk-h", name), list = [];
    s.id = `l-${id}`;
    s.setAttribute("aria-label", name);
    s.append(h, ...SECTIONS[id](list));
    s.pics = list;
    return s;
  }));
  showLook();
}
/* A tab's pictures are drawn when it's first looked at; on a computer, where every tab shows, one after another. */
const drawPics = (s) => {
  if (!s.pics?.length) return;
  for (const how of ["near", "close"]) portraits(s.pics.filter((x) => (x.how || "near") === how), how).catch(() => {});
  s.pics = null;
};
function showLook() {
  for (const s of $("look").children) {
    s.classList.toggle("is-on", s.id === `l-${lookTab}`);
    if (wide.matches || s.id === `l-${lookTab}`) drawPics(s);
  }
  $("wd-hat").hidden = !inLook() || (lookTab !== "hair" && !wide.matches);
  press();
  view?.aim(aimed());
}

/* The little pictures follow a change of color or skin once the tapping stops. */
let wait = 0;
const later = () => {
  clearTimeout(wait);
  wait = setTimeout(fresh, 700);
};
function fresh() {
  const at = document.activeElement, held = at?.closest?.("main") && [at.closest("section")?.id, at.getAttribute("aria-label") || at.textContent];
  rules = [];
  if (inPic()) drawPicture();
  else if (inLook()) drawLook();
  else {
    drawSets();
    drawColors();
    drawHats();
    if (mine.canHold) drawToys();
  }
  press();
  /* Drawn again: the focus stays on the choice just made (the screen-reader pass, 2026-12-13). */
  if (held) [...(document.getElementById(held[0])?.querySelectorAll("button") || [])].find((b) => (b.getAttribute("aria-label") || b.textContent) === held[1])?.focus({ preventScroll: true });
}

/* ---------- your picture ---------- */

function drawBig() {
  $("wd-big").style.setProperty("--b", behindOf(now.outfit));
  portraits([{ canvas: $("wd-bigc"), outfit: worn() }], "big").catch(() => {});
}
function drawPicture() {
  const list = [];
  $("poses").replaceChildren(...FACES.map(([id, name]) => {
    const t = tile("wd-pic", name, "", () => (lookOf()?.pose || "hello") === id, () => wearPicture({ pose: id }));
    const { look: _, ...rest } = worn(), l = withLook(lookOf(), { pose: id });
    list.push({ canvas: t.c, outfit: l ? { ...rest, look: l } : rest });
    return t.b;
  }));
  $("behinds").replaceChildren(...BEHINDS.map(([c, name]) => swatch(c, name, () => behindOf(now.outfit) === c, () => wearPicture({ behind: c }))));
  $("picture").style.setProperty("--b", behindOf(now.outfit));
  portraits(list).catch(() => {});
  drawBig();
}
/* One tap and it's yours: the picture changes at once and is saved behind it, one save after another. */
let saving = Promise.resolve(), unsaved = 0;
function wearPicture(changes) {
  if (away) return;
  const put = (d) => {
    const { look: l, ...rest } = d.outfit, next = withLook(l, changes);
    return { ...d, outfit: next ? { ...rest, look: next } : rest };
  };
  now = put(now);
  unsaved++;
  $("wd-msg").textContent = "";
  $("picture").style.setProperty("--b", behindOf(now.outfit));
  drawBig();
  press();
  saving = saving.then(async () => {
    const want = put(saved), r = signedIn ? await gameCall("set_outfit", { p_outfit: want.outfit }).catch(() => null) : { ok: true };
    unsaved--;
    if (r?.ok && (saveLocal(want.outfit) || signedIn)) {
      saved = want;
      mine.serverOutfit = want.outfit;
      $("wd-said").textContent = "Saved.";
      drawFace(worn(saved)).catch(() => {});
    } else $("wd-msg").textContent = r?.why || "That didn't save. Try again in a minute.";
    /* The last of them: the picture is what was kept, whichever of the taps didn't save (bug hunt, 2026-12-26). */
    const { look: kept } = saved.outfit, { look: shown, ...rest } = now.outfit;
    if (unsaved || JSON.stringify(kept) === JSON.stringify(shown)) return;
    now = { ...now, outfit: kept ? { ...rest, look: kept } : rest };
    $("picture").style.setProperty("--b", behindOf(now.outfit));
    drawBig();
    press();
  });
}

/* ---------- the page ---------- */

const today = () => todayIn("America/Los_Angeles"); // the clubs' own day (0083)
function tab(which) {
  onToys = which === "toys";
  if (now) sayOn();
  for (const b of $("tabs").children) b.setAttribute("aria-pressed", String(b.dataset.tab === which));
  for (const s of $("clothes").querySelectorAll(".wd-sec")) s.classList.toggle("is-on", s.id === `t-${which}`);
}
for (const b of $("tabs").children) b.addEventListener("click", () => {
  const was = b.getAttribute("aria-pressed") === "true";
  tab(b.dataset.tab);
  if (!was) turnIn($(`t-${b.dataset.tab}`));
});

function show() {
  const on = mine.canLook !== false && location.hash === "#look", face = mine.canLook !== false && location.hash === "#picture";
  document.body.dataset.view = on ? "look" : face ? "picture" : "clothes";
  $("wd-h").textContent = on ? "Your look" : face ? "Your picture" : "Wardrobe";
  $("look-tabs").hidden = $("look").hidden = !on;
  $("wd-back").hidden = !on && !face;
  $("wd-back").setAttribute("aria-label", face ? "Back" : "Back to your clothes");
  $("wd-big").hidden = $("picture").hidden = !face;
  $("wd-c").hidden = $("wd-go").hidden = face;
  $("clothes").hidden = on || face;
  $("wd-to").hidden = on || face || !mine.canLook;
  $("wd-hat").hidden = !on;
  fresh();
  sayOn();
  if (now.toy) view?.dress(worn());
  view?.fit();
  view?.show(STANCE[on ? "look" : "clothes"]);
  view?.aim(aimed());
}
/* Your look opened from this page is one page further on, so the arrow goes back over it; the phone's Back needed two
   presses (2026-12-26). */
let further = false;
$("wd-to").addEventListener("click", () => {
  further = true;
  location.hash = "look";
  scrollTo(0, 0);
  $("wd-h").focus({ preventScroll: true });
});
$("wd-back").addEventListener("click", () => {
  if (inPic()) return void saving.then(() => (history.length > 1 && document.referrer.startsWith(location.origin) ? history.back() : (location.href = "/profile")));
  if (further) return history.back();
  history.replaceState(null, "", location.pathname);
  show();
  $("wd-h").focus({ preventScroll: true });
});
addEventListener("hashchange", () => {
  const back = further && location.hash !== "#look";
  if (back) further = false;
  if (mine) show();
  if (back) $("wd-h").focus({ preventScroll: true });
});
wide.addEventListener("change", () => mine && show());
$("wd-hat-in").addEventListener("change", (e) => look({ hat: e.target.checked ? null : "off" }));
$("wd-undo").addEventListener("click", () => {
  const toys = onToys;
  change({ outfit: { ...saved.outfit }, set: saved.set, toy: saved.toy }, true);
  onToys = toys;
  sayOn();
  $("wd-wear").focus();
});

/* Wear it: the clothes and the look first, then the set over them. Each is the account's own answer. */
$("wd-wear").addEventListener("click", async () => {
  const want = { outfit: clean(now.outfit), set: now.set, toy: now.toy };
  if (busy || !want.outfit || away) return;
  busy = true;
  sayOn();
  const failed = (r) => {
    busy = false;
    sayOn();
    $("wd-msg").textContent = r?.why || "That didn't save. Try again in a minute.";
  };
  if (JSON.stringify(want.outfit) !== JSON.stringify(clean(saved.outfit)) || (signedIn && !mine.serverOutfit)) {
    if (signedIn) {
      const r = await gameCall("set_outfit", { p_outfit: want.outfit });
      if (!r?.ok) return failed(r);
      mine.serverOutfit = want.outfit;
    }
    if (!saveLocal(want.outfit) && !signedIn) return failed({ why: "This device couldn't save it. Try again." });
    saved = { ...saved, outfit: want.outfit };
  }
  if (want.set !== saved.set && signedIn) {
    const r = await gameCall("wear_set", { p_set: want.set });
    if (!r?.ok) return failed(r);
    saved = { ...saved, set: want.set };
    saveWorn(want.set);
  }
  if (want.toy !== saved.toy && signedIn) {
    const r = await gameCall("hold_toy", { p_week: want.toy });
    if (!r?.ok) return failed(r);
    saved = { ...saved, toy: want.toy };
    saveToy(want.toy);
  }
  busy = false;
  $("wd-msg").textContent = "";
  if (!inLook()) fresh();
  sayOn();
  $("wd-said").textContent = signedIn ? "Saved. Friends and clubmates see it." : "Saved on this device.";
});

async function start() {
  let got;
  [got, mine] = await Promise.all([gameCall("my_look"), myOutfit(gameCall)]);
  signedIn = Boolean(got) && !got.error;
  if (!signedIn && needWhy({ failed: Boolean(got?.error) }) === "away") {
    /* No signal, or refused for a reason of the account's own (no username yet, paused): the card says which. */
    const why = await explainNeed({ failed: Boolean(got?.error) });
    away = why === "away";
    blocked = !away;
  }
  level = signedIn ? got.level : null;
  if (!signedIn) mine.canLook = true; // nothing to save to but this device
  saved = { outfit: clean(mine.outfit), set: mine.wearing, toy: mine.holding || null };
  now = { ...saved };
  $("tab-toys").hidden = $("t-toys").hidden = !mine.canHold;
  if (mine.canHold) await loadToys();
  $("loading").hidden = true;
  view = skaterView($("wd-c"), worn(), { ...aimed(), stance: STANCE.clothes, spin: true, drag: true, ice: false, night: true });
  show();
  if (mine.canHold && location.hash === "#toys") tab("toys");
  $("wd-msg").textContent = away ? "Your account can't be reached right now. Try again when you have signal." : blocked ? "Your account can't keep this yet, so it stays on this device." : "";
}
start();
/* Someone else signed in in another tab: one tap here changed the new skater's account (2026-12-26). */
onlyFor("Wardrobe", () => {});
/* Back to a page the phone kept whole: asked again, as on the profile. */
addEventListener("pageshow", (e) => e.persisted && location.reload());
