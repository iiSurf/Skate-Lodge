/* The Trophies page (design/level-road.jpg and trophies-buddies.jpg, the owner's yes 2026-12-24; the top is
   design/new-look-rest-play.jpg's): your level as one huge number over the night rink, then three tabs. Level road
   (game/road.js) with what's next, Double XP (game/double.js) and what you have so far; Trophies (game/cases.js); Buddies
   (buddy/room.js), where a new one hatches (buddy/hatchup.js). Everything here comes from the database (my_progress, my_badges,
   my_extras, my_friends); the page only draws it. DOM calls only. */

import { myProgress, gameCall, autoSync } from "./account/auto.js";
import { turnIn } from "./frame/turn.js";
import { drawRoad, stops, END } from "./game/road.js";
import { wordsOf, artOf, drawMine, trailArt, picture } from "./game/gifts.js";
import { levelXp, xpTo, REWARDS } from "./game/rewards.js";
import { drawDouble, pacificToday } from "./game/double.js";
import { drawCases } from "./game/cases.js";
import { trophyImg, progressText } from "./game/badges.js";
import { askedFor } from "./game/goes.js";
import { drawBuddies, openPicks } from "./buddy/room.js";
import { IDS, NAMES, isBuddy, levelOf, howTo, picOf, EGG_PIC } from "./buddy/list.js";
import { SETS } from "./skill/setlist.js";
import { explainNeed } from "./account/need.js";
import { yourPictures } from "./skill/pictures.js";
import { localWorn, knowsWorn, myOutfit } from "./skill/outfit.js";
import { headOf } from "./pond/heads.js";
import { WIDE, isWide } from "./frame/side.js";
import { el, button } from "./messages/el.js";
import { onNewDay, once } from "./util.js";
import { onlyFor } from "./friends/same.js";

const $ = (id) => document.getElementById(id), num = (n) => Math.round(n).toLocaleString("en-US");
let prog = null, whole = false, extras = null, friends = [];

yourPictures([{ img: $("tr-you"), id: "night-cheer" }]);
start();
/* One skater's level and buddies: gone when they sign out in another tab, and read again after Back (2026-12-26). */
onlyFor("Trophies", () => {});
addEventListener("pageshow", (e) => e.persisted && location.reload());

async function start() {
  /* What's yours comes with it, so nothing on the page moves when it arrives. */
  const more = gameCall("my_extras").catch(() => null), mates = gameCall("my_friends").catch(() => null);
  prog = await myProgress();
  if (!prog || prog.signedIn === false || prog.error) return ($("loading").hidden = true), explainNeed({ failed: Boolean(prog?.error) });
  extras = good(await more);
  $("loading").hidden = true;
  showLevel();
  $("tabs").hidden = false;
  tab(on);
  over();
  const double = () => drawDouble($("double"), { me: () => prog, used: again });
  double();
  follow();
  /* "Double XP today" is over at midnight, by the server's day. Never under an open sheet. */
  onNewDay(async () => !document.querySelector("dialog[open]") && (await again()) && void (await double()), pacificToday);
  addEventListener("hashchange", follow);
  /* A jump landed on another device comes down, and joins its shelf. */
  autoSync({ onChanged: () => badges && shelf() }).catch(() => {});
  matchMedia(WIDE).addEventListener?.("change", () => road());
  addEventListener("resize", () => {
    clearTimeout(resized);
    resized = setTimeout(() => $("lr").clientWidth !== drawnAt && road(), 200);
  });
  /* A new phone hasn't heard what you wear yet: the outfits are drawn on you, not on the lodge's colors. */
  if (!knowsWorn()) myOutfit(gameCall).then(() => (over(), road(), on === "buds" && buddies())).catch(() => {});
  const f = await mates;
  if (Array.isArray(f?.friends)) friends = f.friends.filter((p) => Number.isInteger(p.level));
  if (friends.length) road();
}
let resized = 0, drawnAt = 0;
const good = (x) => (x?.ok && Array.isArray(x.buddies) ? { ...x, buddies: x.buddies.filter((b) => isBuddy(b.id)), buddy: isBuddy(x.buddy) ? x.buddy : null } : null);
/* XP or a buddy may have come: the numbers are asked for again. */
async function again() {
  const [p, x] = await Promise.all([myProgress(), gameCall("my_extras").catch(() => null)]);
  if (p && !p.error && p.level) prog = p;
  extras = good(x) || extras;
  showLevel();
  over();
  road();
  if (on === "buds") buddies();
  return Boolean(p && !p.error && p.level);
}
function showLevel() {
  const { level, total, into, need } = prog;
  $("tr-n").textContent = String(level);
  $("tr-n").dataset.long = String(String(level).length);
  $("tr-into").textContent = `${num(total)} XP`;
  $("tr-to").textContent = `${num(need - into)} to go`;
  $("tr-to").dataset.wide = `${num(need - into)} to level ${level + 1}`;
  $("tr-fill").style.setProperty("--w", `${Math.min(100, (into / need) * 100)}%`);
  $("tr-ends").replaceChildren(...[level, level + 1].map((l) => el("span", null, `Level ${l}, ${num(levelXp(l))} XP`)));
  $("tr-lv").hidden = $("tr-xp").hidden = false;
}

/* ---------- three tabs ---------- */

const TABS = [["road", "t-road"], ["room", "t-room"], ["buds", "t-buds"]];
let on = location.hash === "#room" ? "room" : /^#(buddies|egg-)/.test(location.hash) ? "buds" : "road";
function tab(which) {
  on = which;
  document.body.dataset.tab = which;
  for (const [p, t] of TABS) {
    const is = p === which;
    $(t).setAttribute("aria-selected", String(is));
    $(t).tabIndex = is ? 0 : -1;
    $(p).hidden = !is;
  }
  if (which === "room") drawRoom();
  else if (which === "buds") buddies();
  else road();
}
for (const [p, t] of TABS) $(t).addEventListener("click", () => {
  if (p === on) return;
  tab(p);
  turnIn($(p));
});
/* Left and right arrows move between the tabs. */
$("tabs").addEventListener("keydown", (e) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!by) return;
  const i = TABS.findIndex(([p]) => p === on), [p, t] = TABS[(i + by + TABS.length) % TABS.length];
  tab(p);
  $(t).focus();
});

/* ---------- what's next, and what you have so far ---------- */

const waiting = () => extras?.buddies.filter((b) => !b.hatched) || [];
function over() {
  const outfit = localWorn(), mine = [], next = stops().find((s) => s.level === prog.level + 1);
  $("next").hidden = !next;
  if (next) {
    const [first, ...rest] = next.gives, w = wordsOf(first), b = el("button", "tr-next"), art = el("span", "tr-next-art"), plus = el("span", "tr-plus");
    b.type = "button";
    art.append(artOf(first, outfit, mine));
    plus.append(...rest.map((r) => {
      const s = el("span", r.kind === "token" ? null : "t"), x = wordsOf(r);
      if (r.kind === "token") s.append(picture("/img/trophies/double.webp"));
      s.append(x.also || x.name);
      return s;
    }));
    b.append(art, el("small", null, `Next, level ${next.level}`), el("b", null, w.name), el("span", "tr-next-kind", w.kind), plus);
    b.addEventListener("click", () => openStop(next, b));
    $("next").replaceChildren(b);
  }
  const eggs = waiting().length;
  $("t-buds").classList.toggle("has-egg", eggs > 0);
  $("buds-new").textContent = eggs ? ", a new one is waiting" : "";
  $("got").hidden = !extras;
  if (extras) {
    const sets = SETS.filter((s) => s.level <= prog.level), trails = extras.trails, moves = extras.moves, tile = (art, have, all, name, go) => {
      const t = typeof go === "string" ? el("a", "tr-tile") : button(null, "tr-tile", () => go(t)), a = el("span", "tr-tile-art");
      if (typeof go === "string") t.href = go;
      a.append(art);
      if (!have) a.classList.add("is-none");
      t.dataset.kind = name;
      t.append(a, el("b", null, `${have} of ${all}`), el("small", null, name));
      return t;
    };
    const buddy = eggs ? EGG_PIC : picOf(extras.buddy || extras.buddies.at(-1)?.id || "penguin"), last = (kind, list) => REWARDS.find((r) => r.kind === kind && (list.length ? r.value === list.at(-1) : true));
    $("got").replaceChildren(
      tile(picture(buddy), extras.buddies.length, IDS.length, "Buddies", () => (tab("buds"), $("t-buds").focus())),
      tile(artOf({ kind: "set", value: (sets.at(-1) || SETS[0]).id }, outfit, mine), sets.length, SETS.length, "Outfits", "/wardrobe"),
      tile(trailArt(extras.trail || trails.at(-1) || "frost"), trails.length, REWARDS.filter((r) => r.kind === "trail").length, "Trails", (t) => openPicks("trail", extras, { outfit, pick, opener: t, again: "Trails" })),
      tile(artOf(extras.move ? { kind: "move", value: extras.move } : last("move", moves), outfit, mine), moves.length, REWARDS.filter((r) => r.kind === "move").length, "Moves", (t) => openPicks("move", extras, { outfit, pick, opener: t, again: "Moves" })));
  }
  drawMine(mine);
}
/* A buddy, a trail or a move to skate with, or none. The server checks it's yours. */
async function pick(kind, id) {
  const r = await gameCall("pick_extra", { p_kind: kind, p_id: id }).catch(() => null);
  if (!r?.ok) return false;
  extras[kind] = id;
  over();
  if (kind === "buddy" && on === "buds") {
    buddies();
    $("buds").querySelector(`[data-id="${id || ""}"]`)?.focus({ preventScroll: true });
  }
  return true;
}

/* ---------- the level road ---------- */

let you = null;
/* How many stand side by side on a computer: five where there's room, fewer in a narrow window. */
const across = (w) => (isWide() ? Math.max(3, Math.min(5, Math.floor((w - 40) / 178))) : 0);
function road() {
  if ($("road").hidden) return;
  drawnAt = $("lr").clientWidth;
  const cols = across(drawnAt), r = drawRoad($("lr"), { xp: prog.total, level: prog.level, into: prog.into, need: prog.need }, { friends, whole, cols, width: cols ? drawnAt : Math.min(430, innerWidth), outfit: localWorn(), pick: openStop, meet, face: (f) => headOf(f) });
  you = r.you;
  $("fold").hidden = r.from < 2;
  $("fold").replaceChildren(...foldOf(r.from - 1));
  $("lr-whole").textContent = whole ? "Just what's next" : `All ${END} levels`;
  $("lr-whole").setAttribute("aria-expanded", String(whole));
}
/* The levels behind you, folded into one row: the last few buddies from them. */
function foldOf(to) {
  const pics = el("span", "tr-fold-pics"), got = REWARDS.filter((r) => r.kind === "buddy" && r.level <= to).slice(-4);
  pics.setAttribute("aria-hidden", "true");
  pics.append(...got.map((r) => {
    const s = el("span");
    s.append(picture(picOf(r.value)));
    return s;
  }));
  return [...(got.length ? [pics] : []), to > 1 ? `Levels 1 to ${to}` : "Level 1"];
}
function open(all) {
  whole = all;
  road();
}
$("fold").addEventListener("click", () => {
  open(true);
  $("lr").querySelector("[data-level='1']")?.focus({ preventScroll: true });
  $("lr").scrollIntoView({ block: "start" });
});
$("lr-whole").addEventListener("click", () => {
  open(!whole);
  if (whole) you?.scrollIntoView({ block: "center" });
  else $("tabs").scrollIntoView({ block: "center" });
});

/* Friends on the ice: one opens their page, a few open a short list. */
function meet(list, level, opener) {
  if (list.length === 1) return void (location.href = `/friends#u=${encodeURIComponent(list[0].username)}`);
  const d = el("dialog", "tr-sheet"), in_ = el("div", "tr-sheet-in"), h = el("h2", null, `At level ${level}`), ul = el("ul", "tr-mates");
  d.setAttribute("aria-label", `Friends at level ${level}`);
  h.tabIndex = -1;
  ul.append(...list.map((f) => {
    const li = el("li"), a = el("a", "lk-ln");
    a.href = `/friends#u=${encodeURIComponent(f.username)}`;
    a.append(headOf(f), el("b", null, f.username));
    li.append(a);
    return li;
  }));
  in_.append(h, ul, button("Done", "btn btn--plain", () => d.close()));
  d.append(in_);
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => (d.remove(), opener.isConnected && opener.focus({ preventScroll: true })));
  document.body.append(d);
  d.showModal();
  h.focus();
}

/* Come from the inbox (game/goes.js): the level reached, on the road with what it unlocked open; the trophy won; or the egg
   that's waiting. Asked once: the address is plain again after. */
async function follow() {
  const want = askedFor(location.hash);
  if (location.hash === "#room" && on !== "room") tab("room");
  if (location.hash === "#buddies" && on !== "buds") tab("buds");
  if (!want) return;
  history.replaceState(history.state, "", location.pathname);
  if ($("badge-sheet").open) $("badge-sheet").close();
  if (want.egg) {
    tab("buds");
    return waiting().some((b) => b.id === want.egg) ? egg(want.egg, $("t-buds")) : undefined;
  }
  if (want.badge) {
    tab("room");
    await drawRoom();
    const from = [...document.querySelectorAll(".tr-badge")].find((b) => b.dataset.id === want.badge);
    from?.scrollIntoView({ block: "center" });
    return badges && openBadge(want.badge, from);
  }
  tab("road");
  const find = () => $("lr").querySelector(`[data-level="${want.level}"]`);
  if (!find()) open(true);
  const s = stops().find((x) => x.level === want.level), from = find();
  (from || you)?.scrollIntoView({ block: "center" });
  if (s && from) openStop(s, from);
}

/* One level's gifts, closer. */
function openStop(s, from) {
  const has = s.level <= prog.level, w = s.gives.map(wordsOf), outfit = localWorn(), mine = [], kinds = s.gives.map((r) => r.kind);
  $("bs-art").replaceChildren(...s.gives.map((r) => artOf(r, outfit, mine)));
  $("bs-art").className = "tr-sheet-art is-gift";
  drawMine(mine, "gifts-one");
  $("bs-name").textContent = w.map((x) => x.name).join(" and ");
  $("bs-text").textContent = `${w.map((x) => x.what).join(". ")}.`;
  $("bs-when").textContent = s.level === 1 ? "" : has ? `Yours since level ${s.level}` : `Level ${s.level}, ${num(xpTo(s.level, prog))} XP to go`;
  const bud = s.gives.find((r) => r.kind === "buddy")?.value, closed = has && waiting().some((b) => b.id === bud);
  const go = !has ? null : closed ? ["Meet your buddy", () => egg(bud, from)] : kinds.includes("buddy") ? ["Your buddies", () => (tab("buds"), $("t-buds").focus())] : kinds.includes("set") ? ["Open the wardrobe", "/wardrobe"]
    : kinds.includes("trail") || kinds.includes("move") ? [kinds.includes("trail") ? "Ice trails" : "Moves", () => extras && openPicks(kinds.includes("trail") ? "trail" : "move", extras, { outfit, pick, opener: from })]
    : kinds.some((k) => k === "colour" || k === "title") ? ["Edit profile", "/profile"] : kinds.includes("foil") ? ["Open your passport", "/passport"] : null;
  openSheet(go, from);
}
let opener = null, then = null;
function openSheet(go, from) {
  opener = from;
  then = typeof go?.[1] === "function" ? go[1] : null;
  const a = $("bs-go"), b = $("bs-do");
  a.hidden = !go || Boolean(then);
  b.hidden = !then;
  if (go) (then ? b : a).textContent = go[0];
  if (go && !then) a.href = go[1];
  $("bs-done").classList.toggle("btn--plain", Boolean(go));
  $("badge-sheet").showModal();
  (then ? b : go ? a : $("bs-done")).focus();
}

/* ---------- the trophy room ---------- */

let badges = null, asking = null;
async function drawRoom() {
  if (badges || asking) return asking;
  $("room").textContent = "Loading…";
  asking = gameCall("my_badges");
  const b = await asking;
  asking = null;
  if (!Array.isArray(b)) {
    const none = el("p", "note", "Your trophies couldn't be loaded right now."), jumps = el("div");
    jumps.dataset.jumps = "";
    return $("room").replaceChildren(none, jumps), shelf();
  }
  badges = b;
  drawCases($("room"), badges, openBadge);
  shelf();
}
/* The jumps landed on film (game/jumpshelf.js). */
const shelf = () => import("./game/jumpshelf.js").then((m) => m.jumpShelf($("room"))).catch(() => {});

function openBadge(id, from) {
  const x = badges.find((b) => b.id === id);
  if (!x) return;
  $("bs-art").replaceChildren(trophyImg(x.id, x.name));
  $("bs-art").className = `tr-sheet-art${x.earned ? "" : " locked"}`;
  $("bs-name").textContent = x.name;
  $("bs-text").textContent = x.text;
  const day = x.earned && new Date(`${x.earned}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  $("bs-when").textContent = !x.earned ? (x.goal > 1 ? `So far: ${progressText(x.id, x.progress, x.goal)}` : "Not yet") : x.times > 1 ? `Earned ${num(x.times)} times, first on ${day}` : `Earned ${day}`;
  openSheet(null, from);
}
$("bs-done").addEventListener("click", () => $("badge-sheet").close());
$("bs-do").addEventListener("click", () => {
  const go = then;
  opener = null;
  $("badge-sheet").close();
  go?.();
});
$("badge-sheet").addEventListener("close", () => opener?.focus?.());
$("badge-sheet").addEventListener("click", (e) => { if (e.target === $("badge-sheet")) $("badge-sheet").close(); });

/* ---------- the buddies ---------- */

function buddies() {
  if (!extras) return $("buds").replaceChildren(el("p", "note", "Your buddies couldn't be loaded right now."));
  drawBuddies($("buds"), extras, { outfit: localWorn(), egg, pick, locked });
}
/* A new one hatches, once. */
const egg = once(async (id, from) => {
  const { hatchUp } = await import("./buddy/hatchup.js"), r = await hatchUp(id, from);
  if (!r.met) return;
  extras = good(await gameCall("my_extras").catch(() => null)) || { ...extras, buddy: r.picked ? id : extras.buddy, buddies: extras.buddies.map((b) => (b.id === id ? { ...b, hatched: true } : b)) };
  over();
  tab("buds");
  $("buds").querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
});
function locked(id, from) {
  const l = levelOf(id);
  $("bs-art").replaceChildren(picture(picOf(id)));
  $("bs-art").className = "tr-sheet-art is-shadow";
  $("bs-name").textContent = NAMES[id];
  $("bs-text").textContent = l ? `Hatches at level ${l}.` : `${howTo(id)}, and this one hatches.`;
  $("bs-when").textContent = l ? `${num(xpTo(l, prog))} XP to go` : "";
  openSheet(null, from);
}
