/* The Trophies page (approved 2026-11-30): the level road, the look your levels unlock, and the trophy room. Everything
   here comes from the database (my_progress, my_badges, set_look); the page only draws it. */

import { myProgress, myProfile, gameCall } from "./account/auto.js";
import { REWARDS, ROAD, LAST_REWARD, inkFor, xpTo, unlocked } from "./game/rewards.js";
import { badgeArt, progressText } from "./game/badges.js";
import { avatarColours } from "./passport/stamps.js";
import { html, raw, todayISO, addDays, fmtDate } from "./util.js";
import { explainNeed } from "./account/need.js";

const $ = (id) => document.getElementById(id);
let prog = null, profile = null;

start();

async function start() {
  [prog, profile] = await Promise.all([myProgress(), myProfile()]);
  $("loading").hidden = true;
  if (!prog || prog.signedIn === false || prog.error || !profile) return explainNeed({ failed: Boolean(prog?.error) || Boolean(prog && prog.signedIn !== false && !profile) });
  $("tr-sub").textContent = `Level ${prog.level} · ${prog.into} of ${prog.need} XP to level ${prog.level + 1}`;
  $("tabs").hidden = false;
  drawRoad();
  drawLook();
  drawFresh();
  tab(location.hash === "#room" ? "room" : "road");
}

/* ---------- tabs ---------- */

function tab(which) {
  for (const [t, p] of [["t-road", "road"], ["t-room", "room"]]) {
    const on = p === which;
    $(t).setAttribute("aria-selected", String(on));
    $(t).tabIndex = on ? 0 : -1;
    $(p).hidden = !on;
  }
  if (which === "room" && !$("room").childElementCount) drawRoom();
  /* "You are here" in the middle, once the road can be seen: scrolled while it was still hidden, it never moved (bug
     hunt, 2026-12-04). */
  if (which === "road") document.querySelector("#lr li.here")?.scrollIntoView({ block: "center" });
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

const ART = {
  colour: (r) => html`<i class="lr-swatch" data-c="${r.value}"></i>`,
  foil: () => html`<svg viewBox="0 0 40 40" width="40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#1d659f"/><path d="M6 26 L28 4 L34 10 L12 32Z" fill="#fff" opacity="0.6"/></svg>`,
  title: (r) => html`<span class="lr-title">${r.value}</span>`,
  set: () => html`<svg viewBox="0 0 40 40" width="40" aria-hidden="true"><path d="M14 7 5 12l3 9 4-1v13h16V20l4 1 3-9-9-5c-2 4-10 4-12 0z" fill="#4b2e83"/><path d="M16 21h8M16 25h8" stroke="#f5db8b" stroke-width="2.4"/></svg>`,
  stickers: () => html`<svg viewBox="0 0 40 40" width="40" aria-hidden="true"><g stroke="#2a7fc1" stroke-width="3" stroke-linecap="round"><path d="M20 6v28M8 13l24 14M32 13 8 27"/></g></svg>`,
};

function drawRoad() {
  const lv = prog.level;
  const rows = ROAD.map((r) => {
    const state = r.level <= lv ? "done" : "";
    const to = xpTo(r.level, prog);
    const what = r.kind === "stickers" ? `${r.name} (for your pond, later)` : r.name;
    return html`<li class="${state}"><span class="lr-lv">${r.level}</span><div class="lr-what"><b>${what}</b><span>${state ? "Reached" : `${to.toLocaleString()} XP to go`}</span></div><span class="lr-art">${ART[r.kind](r)}</span></li>`;
  });
  /* You are here, between the last reached and the next. */
  const here = html`<li class="here"><span class="lr-lv">${lv}</span><div class="lr-what"><b>You are here</b><span>${prog.into} of ${prog.need} XP</span><div class="lr-bar"><i id="lr-fill"></i></div></div><span class="lr-art"></span></li>`;
  const at = ROAD.findIndex((r) => r.level > lv);
  const list = at === -1 ? [...rows, here] : [...rows.slice(0, at), here, ...rows.slice(at)];
  /* Rewards are set up to level 25. Past it, nothing is unlocked yet, so the road says so: it promised something at every
     level (bug hunt, 2026-12-04). */
  if (lv >= LAST_REWARD) list.push(html`<li><span class="lr-lv">${lv + 1}</span><div class="lr-what"><b>More to come</b><span>Rewards stop at level ${LAST_REWARD} for now. New ones will come.</span></div><span class="lr-art"></span></li>`);
  $("lr").innerHTML = String(html`${list}`);
  $("lr-fill").style.setProperty("--w", `${Math.min(100, (prog.into / prog.need) * 100)}%`);
  /* Colours set from code: style="" attributes are refused by the security policy. Only real colours get through. */
  for (const sw of document.querySelectorAll(".lr-swatch[data-c]")) if (/^#[0-9a-f]{6}$/.test(sw.dataset.c)) sw.style.setProperty("--c", sw.dataset.c);
}

/* ---------- your look ---------- */

function paintAvatar() {
  const auto = avatarColours(profile.username);
  const c = profile.avatar_colour || auto.c, ink = profile.avatar_colour ? inkFor(profile.avatar_colour) : auto.ink;
  $("look-av").style.setProperty("--c", c);
  $("look-av").style.setProperty("--ink", ink);
  $("look-av").textContent = profile.username[0].toUpperCase();
  $("look-name").textContent = profile.username;
  $("look-title").textContent = profile.title || "No title";
}

function drawLook() {
  paintAvatar();
  const colours = [{ value: null, name: "Starting colour" }, ...unlocked(prog.level, "colour")];
  $("look-colours").replaceChildren(...colours.map((r) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lr-pick";
    b.setAttribute("aria-pressed", String((profile.avatar_colour || null) === r.value));
    b.setAttribute("aria-label", r.value ? r.name.replace("Avatar colour: ", "") : "Starting colour");
    const auto = avatarColours(profile.username);
    b.style.setProperty("--c", r.value || auto.c);
    b.addEventListener("click", () => save(r.value, profile.title || null));
    return b;
  }));
  const locked = REWARDS.filter((r) => r.kind === "colour" && r.level > prog.level).length;
  if (locked) $("look-colours").append(Object.assign(document.createElement("span"), { className: "note", textContent: `${locked} more on the level road` }));
  const titles = [{ value: "", name: "No title" }, ...unlocked(prog.level, "title")];
  $("look-titles").replaceChildren(...titles.map((r) => new Option(r.value || "No title", r.value)));
  $("look-titles").value = profile.title || "";
  $("look-titles").disabled = titles.length < 2;
}
$("look-titles").addEventListener("change", () => save(profile.avatar_colour || null, $("look-titles").value || null));

async function save(colour, title) {
  $("look-msg").textContent = "Saving…";
  const r = await gameCall("set_look", { p_colour: colour, p_title: title });
  if (!r || r.error || !r.ok) return ($("look-msg").textContent = r?.why || "That couldn't be saved right now.");
  profile = { ...profile, avatar_colour: colour, title };
  $("look-msg").textContent = "Saved.";
  drawLook();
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
  const pick = days.find((x) => x.d === freshDay);
  $("fresh").hidden = false;
  $("fresh").innerHTML = String(html`<h2 id="fresh-h" tabindex="-1">Fresh Ice tokens</h2>
    ${prog.fresh_today ? html`<p class="banner">Today is a Fresh Ice day: your practice counts twice, up to 600 XP.</p>` : ""}
    <div class="tr-tokens" role="img" aria-label="${fresh.held} of 3 tokens">${[0, 1, 2].map((i) => html`<span class="tr-tok${i < fresh.held ? "" : " empty"}">${i < fresh.held ? raw(FLAKE) : ""}</span>`)}</div>
    <p class="note">${fresh.held} of 3. Earned when a change you suggested on Rink schedules is confirmed by someone else, up to 2 a week.${fresh.kept ? ` ${fresh.kept === 1 ? "1 change" : `${fresh.kept} changes`} of yours went live.` : ""}</p>
    ${used.size ? html`<p class="note">Fresh Ice on: ${[...used].sort().map((d) => fmtDate(d, { weekday: "short", month: "short", day: "numeric" })).join(", ")}</p>` : ""}
    ${fresh.held > 0 && pick ? html`
      <span class="label" id="fresh-l">Use one on</span>
      <div class="cluster" role="group" aria-labelledby="fresh-l">${days.map((x) => html`<button type="button" class="chip" data-fd="${x.d}" aria-pressed="${x.d === freshDay}" ${x.used ? "disabled" : ""}>${x.label}${x.used ? " ✓" : ""}</button>`)}</div>
      <div class="cluster"><button type="button" class="btn" id="fresh-use">Use a token on ${pick.label === "Today" || pick.label === "Tomorrow" ? pick.label.toLowerCase() : pick.label}</button></div>
      <p class="note">That day's practice counts twice, up to 600 XP.</p>` : ""}
    <p class="note" aria-live="polite">${freshMsg}</p>`);
  for (const b of $("fresh").querySelectorAll("[data-fd]")) b.addEventListener("click", () => ((freshDay = b.dataset.fd), (freshMsg = ""), drawFresh().then(() => $("fresh").querySelector(`[data-fd="${freshDay}"]`)?.focus())));
  $("fresh-use")?.addEventListener("click", useFresh);
}

async function useFresh() {
  const day = freshDay;
  $("fresh-use").disabled = true;
  const r = await gameCall("use_fresh_ice", { p_day: day });
  freshMsg = !r || r.error ? "That didn't go through. Check your connection and try again." : !r.ok ? r.why || "That didn't go through." : `Done. ${fmtDate(day, { weekday: "long", month: "long", day: "numeric" })} is a Fresh Ice day.`;
  if (r && r.ok) {
    fresh = null;
    if (day === pacificToday()) prog = (await myProgress()) || prog;
  }
  await drawFresh();
  $("fresh-h")?.focus?.();
}

/* ---------- the trophy room ---------- */

let badges = [];
async function drawRoom() {
  $("room").textContent = "Loading…";
  const b = await gameCall("my_badges");
  if (!Array.isArray(b)) return ($("room").textContent = "Your badges couldn't be loaded right now.");
  badges = b;
  const groups = [...new Set(b.map((x) => x.group))];
  const earned = b.filter((x) => x.earned).length;
  $("tr-sub").textContent = `Level ${prog.level} · ${earned} of ${b.length} badges`;
  const fresh = (day) => day && Date.now() - new Date(`${day}T12:00:00`).getTime() < 3 * 86400000;
  $("room").innerHTML = String(html`<div class="tr-room">${groups.map((g) => {
    const list = b.filter((x) => x.group === g);
    return html`<div><div class="tr-shelf-h"><b>${g}</b><span>${list.filter((x) => x.earned).length} of ${list.length}</span></div>
      <div class="tr-shelf">${list.map((x) => html`<button type="button" class="tr-badge${x.earned ? "" : " locked"}${fresh(x.earned) ? " fresh" : ""}" data-id="${x.id}">
        ${badgeArt(x.id, x.name)}<span class="tr-nm">${x.name}</span>
        ${x.earned ? "" : html`<span class="tr-pr"><i data-p="${Math.round((x.progress / x.goal) * 100)}"></i></span><span class="tr-of">${progressText(x.id, x.progress, x.goal)}</span>`}
      </button>`)}</div></div>`;
  })}</div>`);
  for (const i of document.querySelectorAll(".tr-pr i[data-p]")) i.style.setProperty("--w", `${Math.max(0, Math.min(100, Number(i.dataset.p) || 0))}%`);
  for (const btn of document.querySelectorAll(".tr-badge")) btn.addEventListener("click", () => openBadge(btn.dataset.id));
}

let opener = null;
function openBadge(id) {
  const x = badges.find((b) => b.id === id);
  if (!x) return;
  opener = document.activeElement;
  $("bs-art").innerHTML = String(badgeArt(x.id, x.name));
  $("bs-art").classList.toggle("locked", !x.earned);
  $("bs-name").textContent = x.name;
  $("bs-text").textContent = x.text;
  $("bs-when").textContent = x.earned
    ? `Earned ${new Date(`${x.earned}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`
    : `So far: ${progressText(x.id, x.progress, x.goal)}`;
  $("badge-sheet").showModal();
  $("bs-done").focus();
}
$("bs-done").addEventListener("click", () => $("badge-sheet").close());
$("badge-sheet").addEventListener("close", () => opener?.focus?.());
$("badge-sheet").addEventListener("click", (e) => { if (e.target === $("badge-sheet")) $("badge-sheet").close(); });
