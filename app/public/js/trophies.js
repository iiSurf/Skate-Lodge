/* The Trophies page (design/new-look-rest-play.jpg and -desk.jpg, the owner's yes 2026-12-23): your level as one huge number
   over the night rink, the level road (game/road.js), and the trophy room's lit shelves. A computer shows them on one page.
   Everything here comes from the database (my_progress, my_badges); the page only draws it. The color of your ring and your
   title are picked in Edit profile. */

import { myProgress, gameCall, autoSync } from "./account/auto.js";
import { drawRoad, stops, wordsOf, artOf } from "./game/road.js";
import { xpTo } from "./game/rewards.js";
import { askedFor } from "./game/goes.js";
import { badgeArt, progressText } from "./game/badges.js";
import { html, raw, todayISO, addDays, fmtDate } from "./util.js";
import { explainNeed } from "./account/need.js";
import { yourPictures, picturesIn } from "./skill/pictures.js";
import { localWorn, knowsWorn, myOutfit } from "./skill/outfit.js";
import { WIDE, isWide } from "./frame/side.js";

const $ = (id) => document.getElementById(id);
let prog = null, whole = false;

yourPictures([{ img: $("tr-you"), id: "night-cheer" }]);
start();

async function start() {
  prog = await myProgress();
  $("loading").hidden = true;
  if (!prog || prog.signedIn === false || prog.error) return explainNeed({ failed: Boolean(prog?.error) });
  showLevel();
  $("tabs").hidden = false;
  road();
  drawFresh();
  lay();
  follow();
  addEventListener("hashchange", follow);
  /* A jump landed on another device comes down, and joins its shelf. */
  autoSync({ onChanged: () => badges && shelf() }).catch(() => {});
  matchMedia(WIDE).addEventListener?.("change", () => (road(), lay()));
  /* A new phone hasn't heard what you wear yet: the sets are drawn on you, not on the lodge's colours. */
  if (!knowsWorn()) myOutfit(gameCall).then(road).catch(() => {});
}
function showLevel() {
  $("tr-n").textContent = String(prog.level);
  $("tr-n").dataset.long = String(String(prog.level).length);
  $("tr-into").textContent = `${(prog.need - prog.into).toLocaleString()} XP`;
  $("tr-to").textContent = `to level ${prog.level + 1}`;
  $("tr-fill").style.setProperty("--w", `${Math.min(100, (prog.into / prog.need) * 100)}%`);
  $("tr-lv").hidden = $("tr-xp").hidden = false;
}

/* ---------- the road and the trophy room: two tabs on a phone, one page on a computer ---------- */

let on = location.hash === "#room" ? "room" : "road";
function lay() {
  if (!isWide()) return tab(on);
  document.body.dataset.tab = "road";
  $("road").hidden = $("room").hidden = false;
  drawRoom();
  showYou();
  if (on === "room") $("room").scrollIntoView({ block: "start" });
}
function tab(which) {
  on = which;
  document.body.dataset.tab = which;
  for (const [t, p] of [["t-road", "road"], ["t-room", "room"]]) {
    const is = p === which;
    $(t).setAttribute("aria-selected", String(is));
    $(t).tabIndex = is ? 0 : -1;
    $(p).hidden = !is;
  }
  if (which === "room") drawRoom();
  else showYou();
}
$("t-road").addEventListener("click", () => tab("road"));
$("t-room").addEventListener("click", () => tab("room"));
/* Left and right arrows move between the two tabs. */
$("tabs").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const next = $("t-road").getAttribute("aria-selected") === "true" ? "room" : "road";
  tab(next);
  $(next === "road" ? "t-road" : "t-room").focus();
});

/* ---------- the level road ---------- */

let you = null;
function road() {
  const across = isWide(), r = drawRoad($("lr"), prog, { whole, across, pick: openStop, outfit: localWorn() });
  you = r.you;
  $("lr-whole").hidden = across;
  $("lr-whole").textContent = whole ? "Just what's next" : "See the whole road";
  $("lr-whole").setAttribute("aria-expanded", String(whole));
  /* Across a computer the whole road is here, wider than the window: a mouse, a trackpad and the arrow keys all move it. */
  if (across) for (const [k, v] of Object.entries({ tabindex: "0", role: "region", "aria-label": "Level road" })) $("lr").firstChild.setAttribute(k, v);
  showYou();
}
/* You, in sight once the road can be seen: scrolled while it was still hidden, it never moved (bug hunt, 2026-12-04). */
function showYou() {
  if (!you || $("road").hidden) return;
  if (isWide()) $("lr").firstChild.scrollLeft = you.offsetLeft - 186 * 1.4;
  else if (whole) you.scrollIntoView({ block: "center" });
}
$("lr-whole").addEventListener("click", () => {
  whole = !whole;
  road();
  if (!whole) $("tabs").scrollIntoView({ block: "center" });
});

/* Come from the inbox (game/goes.js): the level reached, on the road with what it unlocked open, or the badge won. A level
   with nothing to give shows where you are. Asked once: the address is plain again after. */
async function follow() {
  const want = askedFor(location.hash);
  if (location.hash === "#room" && !isWide()) tab("room");
  if (!want) return;
  history.replaceState(history.state, "", location.pathname);
  if ($("badge-sheet").open) $("badge-sheet").close();
  if (want.badge) {
    if (!isWide()) tab("room");
    await drawRoom();
    const from = [...document.querySelectorAll(".tr-badge")].find((b) => b.dataset.id === want.badge);
    from?.scrollIntoView({ block: "center" });
    return badges && openBadge(want.badge, from);
  }
  if (!isWide()) tab("road");
  if (!whole) {
    whole = true;
    road();
  }
  const s = stops().find((x) => x.level === want.level), from = $("lr").querySelector(`[data-level="${want.level}"]`);
  (from || you)?.scrollIntoView({ block: "center", inline: "center" });
  if (s && from) openStop(s, from);
}

/* One level's rewards, closer. */
function openStop(s, from) {
  const mine = s.level <= prog.level, w = s.gives.map(wordsOf), outfit = localWorn(), sets = [];
  $("bs-art").replaceChildren(...s.gives.map((r) => artOf(r, outfit, sets)));
  $("bs-art").className = "tr-sheet-art is-gift";
  if (sets.length) picturesIn("sets-one", sets).catch(() => {});
  $("bs-name").textContent = w.map((x) => x.name).join(" and ");
  $("bs-text").textContent = w.map((x) => x.what).join(". ").replace(/\.\./g, ".") + (w.at(-1).what.endsWith(".") ? "" : ".");
  $("bs-when").textContent = mine ? `Yours since level ${s.level}` : `Level ${s.level}, ${xpTo(s.level, prog).toLocaleString()} XP to go`;
  const kinds = s.gives.map((r) => r.kind), go = !mine ? null : kinds.includes("set") ? ["Open the wardrobe", "/wardrobe"] : kinds.some((k) => k === "colour" || k === "title") ? ["Edit profile", "/profile"] : kinds.includes("foil") ? ["Open your passport", "/passport"] : null;
  openSheet(go, from);
}
function openSheet(go, from) {
  opener = from;
  $("bs-go").hidden = !go;
  if (go) [$("bs-go").textContent, $("bs-go").href] = go;
  $("bs-done").classList.toggle("btn--plain", Boolean(go));
  $("badge-sheet").showModal();
  (go ? $("bs-go") : $("bs-done")).focus();
}

/* ---------- Fresh Ice tokens (phase 5, design/ice-moves.html screen 4) ----------
   Earned on the server when a change you suggested goes live through someone else's confirmation (up to 2 a week, hold 3).
   Spent on a day you choose, today or up to a week ahead: that day's practice counts twice, up to 600 XP. */

const FLAKE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2" fill="none" stroke="#1d659f" stroke-width="1.8" stroke-linecap="round"/></svg>';
let fresh = null, freshDay = null, freshMsg = "";
/* The server counts Fresh Ice days in Pacific time (use_fresh_ice takes la_today to 7 days on), so the chips do too:
   the phone's own date would call tomorrow "Today" in the east after 9 pm Pacific, and offer an 8th day the server
   refuses (sweep, 2026-12-13). */
const pacificToday = () => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return todayISO();
  }
};

async function drawFresh() {
  fresh = fresh || (await gameCall("my_fresh_ice"));
  if (!fresh || fresh.error || typeof fresh.held !== "number") return;
  const today = pacificToday();
  const used = new Set(fresh.days || []);
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i)).map((d, i) => ({ d, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmtDate(d, { weekday: "short", day: "numeric" }), used: used.has(d) }));
  if (!freshDay || used.has(freshDay)) freshDay = (days.find((x) => !x.used) || {}).d || null;
  const pick = days.find((x) => x.d === freshDay), can = fresh.held > 0 && pick;
  const tokens = html`<span class="tr-tokens" role="img" aria-label="${fresh.held} of 3 tokens">${[0, 1, 2].map((i) => html`<span class="tr-tok${i < fresh.held ? "" : " is-out"}">${raw(FLAKE)}</span>`)}</span>`;
  $("fresh").hidden = false;
  $("fresh").innerHTML = String(html`<div class="lk-ln">${tokens}<span class="lk-words"><b>Fresh Ice</b><small>${prog.fresh_today ? "Double XP today" : "Double XP"}</small></span><button type="button" class="${can ? "lk-pill" : "lk-pill lk-pill--soft"}" id="fresh-open" aria-haspopup="dialog" aria-label="${can ? "Use a Fresh Ice token" : "How Fresh Ice works"}">${can ? "Use" : "How?"}</button></div>`);
  $("fresh-in").innerHTML = String(html`<h2 id="fresh-h" tabindex="-1">Fresh Ice</h2>
    ${tokens}
    <p>${prog.fresh_today ? "Today counts twice, up to 600 XP." : "A token makes one day's practice count twice, up to 600 XP."}</p>
    <p class="note">You earn one when a change you suggested in Ice is confirmed by someone else. Up to 2 a week, and you can hold 3.${fresh.kept ? ` ${fresh.kept === 1 ? "1 change" : `${fresh.kept} changes`} of yours went live.` : ""}</p>
    ${used.size ? html`<p class="note">On: ${[...used].sort().map((d) => fmtDate(d, { weekday: "short", month: "short", day: "numeric" })).join(", ")}</p>` : ""}
    ${can ? html`
      <div class="tr-days" role="group" aria-label="Use one on">${days.map((x) => html`<button type="button" class="chip" data-fd="${x.d}" aria-pressed="${x.d === freshDay}" ${x.used ? "disabled" : ""}>${x.label}${x.used ? " ✓" : ""}</button>`)}</div>
      <button type="button" class="btn" id="fresh-use">Use it ${pick.label === "Today" || pick.label === "Tomorrow" ? pick.label.toLowerCase() : `on ${pick.label}`}</button>` : ""}
    <p class="note" aria-live="polite">${freshMsg}</p>
    <button type="button" class="btn btn--plain" id="fresh-done">Done</button>`);
  for (const b of $("fresh-in").querySelectorAll("[data-fd]")) b.addEventListener("click", () => ((freshDay = b.dataset.fd), (freshMsg = ""), drawFresh().then(() => $("fresh-in").querySelector(`[data-fd="${freshDay}"]`)?.focus())));
  $("fresh-use")?.addEventListener("click", useFresh);
  $("fresh-done").addEventListener("click", () => $("fresh-sheet").close());
  $("fresh-open").addEventListener("click", () => {
    freshMsg = "";
    $("fresh-sheet").showModal();
    $("fresh-h").focus();
  });
}
$("fresh-sheet").addEventListener("close", () => $("fresh-open")?.focus({ preventScroll: true }));
$("fresh-sheet").addEventListener("click", (e) => e.target === $("fresh-sheet") && $("fresh-sheet").close());

async function useFresh() {
  const day = freshDay;
  $("fresh-use").disabled = true;
  const r = await gameCall("use_fresh_ice", { p_day: day });
  freshMsg = !r || r.error ? "That didn't go through. Check your connection and try again." : !r.ok ? r.why || "That didn't go through." : `Done. ${fmtDate(day, { weekday: "long", month: "long", day: "numeric" })} is a Fresh Ice day.`;
  if (r && r.ok) {
    fresh = null;
    if (day === pacificToday()) {
      const p = await myProgress();
      if (p && !p.error && p.level) prog = p;
    }
  }
  await drawFresh();
  $("fresh-h")?.focus?.();
}

/* ---------- the trophy room ---------- */

let badges = null, asking = null, opener = null;
const isNew = (day) => day && Date.now() - new Date(`${day}T12:00:00`).getTime() < 3 * 86400000;
const monthDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" });
async function drawRoom() {
  if (badges || asking) return asking;
  $("room").textContent = "Loading…";
  asking = gameCall("my_badges");
  const b = await asking;
  asking = null;
  if (!Array.isArray(b)) return ($("room").textContent = "Your badges couldn't be loaded right now."), shelf();
  badges = b;
  drawNewest();
  const FIRST = ["On the ice", "Jumps and skills", "Rinks and habits"], place = (g) => (FIRST.indexOf(g) + 1 || 9);
  const groups = [...new Set(b.map((x) => x.group))].sort((x, y) => place(x) - place(y));
  /* Four to a shelf; the ones you have stand first. */
  const four = (list) => Array.from({ length: Math.ceil(list.length / 4) }, (_, i) => list.slice(i * 4, i * 4 + 4));
  $("room").innerHTML = String(html`${groups.map((g) => {
    const list = b.filter((x) => x.group === g), got = list.filter((x) => x.earned), left = list.filter((x) => !x.earned).sort((x, y) => y.progress / y.goal - x.progress / x.goal);
    return html`<section class="tr-cab"><div class="tr-cab-h"><h2>${g}</h2><span>${got.length} of ${list.length}</span></div>
      ${four([...got, ...left]).map((row) => html`<div class="tr-shelf">${row.map((x) => html`<button type="button" class="tr-badge${x.earned ? "" : " locked"}${isNew(x.earned) ? " fresh" : ""}" data-id="${x.id}">
        ${badgeArt(x.id, "")}<span class="tr-nm">${x.name}</span>${x.earned ? "" : html`<span class="tr-of">${progressText(x.id, x.progress, x.goal)}</span>`}
      </button>`)}</div>`)}</section>`;
  })}`);
  for (const btn of document.querySelectorAll(".tr-badge")) btn.addEventListener("click", () => openBadge(btn.dataset.id, btn));
  shelf();
}
/* The jumps landed on film (game/jumpshelf.js), first in the room. */
const shelf = () => import("./game/jumpshelf.js").then((m) => m.jumpShelf($("room"))).catch(() => {});
/* The newest one stands lit at the top of the room; before the first, the one that's nearest. */
function drawNewest() {
  const got = badges.filter((x) => x.earned).sort((x, y) => (x.earned < y.earned ? 1 : x.earned > y.earned ? -1 : 0)), x = got[0] || [...badges].sort((x, y) => y.progress / y.goal - x.progress / x.goal)[0];
  if (!x) return;
  $("tr-new").innerHTML = String(html`${badgeArt(x.id, "")}<b>${x.name}</b><span>${x.earned ? `${isNew(x.earned) ? "New, " : ""}${monthDay(x.earned)}` : `Next: ${progressText(x.id, x.progress, x.goal)}`}</span>`);
  $("tr-new").classList.toggle("locked", !x.earned);
  $("tr-new").onclick = () => openBadge(x.id, $("tr-new"));
  $("tr-new").hidden = false;
}

function openBadge(id, from) {
  const x = badges.find((b) => b.id === id);
  if (!x) return;
  $("bs-art").innerHTML = String(badgeArt(x.id, x.name));
  $("bs-art").className = `tr-sheet-art${x.earned ? "" : " locked"}`;
  $("bs-name").textContent = x.name;
  $("bs-text").textContent = x.text;
  $("bs-when").textContent = x.earned
    ? `Earned ${new Date(`${x.earned}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`
    : `So far: ${progressText(x.id, x.progress, x.goal)}`;
  openSheet(null, from);
}
$("bs-done").addEventListener("click", () => $("badge-sheet").close());
$("badge-sheet").addEventListener("close", () => opener?.focus?.());
$("badge-sheet").addEventListener("click", (e) => { if (e.target === $("badge-sheet")) $("badge-sheet").close(); });
