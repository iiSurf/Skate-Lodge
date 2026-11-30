/* The Trophies page (approved 2026-11-30): the level road, the look your levels unlock, and the trophy room. Everything
   here comes from the database (my_progress, my_badges, set_look); the page only draws it. */

import { myProgress, myProfile, gameCall } from "./account/auto.js";
import { REWARDS, inkFor, xpTo, unlocked } from "./game/rewards.js";
import { badgeArt, progressText } from "./game/badges.js";
import { avatarColours } from "./passport/stamps.js";
import { html } from "./util.js";

const $ = (id) => document.getElementById(id);
let prog = null, profile = null;

start();

async function start() {
  [prog, profile] = await Promise.all([myProgress(), myProfile()]);
  $("loading").hidden = true;
  if (!prog || prog.signedIn === false || prog.error || !profile) return ($("need").hidden = false);
  $("tr-sub").textContent = `Level ${prog.level} · ${prog.into} of ${prog.need} XP to level ${prog.level + 1}`;
  $("tabs").hidden = false;
  drawRoad();
  drawLook();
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
  stickers: () => html`<svg viewBox="0 0 40 40" width="40" aria-hidden="true"><g stroke="#2a7fc1" stroke-width="3" stroke-linecap="round"><path d="M20 6v28M8 13l24 14M32 13 8 27"/></g></svg>`,
};

function drawRoad() {
  const lv = prog.level;
  const rows = REWARDS.map((r) => {
    const state = r.level <= lv ? "done" : "";
    const to = xpTo(r.level, prog);
    const what = r.kind === "stickers" ? `${r.name} (for your pond, when it opens)` : r.name;
    return html`<li class="${state}"><span class="lr-lv">${r.level}</span><div class="lr-what"><b>${what}</b><span>${state ? "Reached" : `${to.toLocaleString()} XP to go`}</span></div><span class="lr-art">${ART[r.kind](r)}</span></li>`;
  });
  /* You are here, between the last reached and the next. */
  const here = html`<li class="here"><span class="lr-lv">${lv}</span><div class="lr-what"><b>You are here</b><span>${prog.into} of ${prog.need} XP</span><div class="lr-bar"><i id="lr-fill"></i></div></div><span class="lr-art"></span></li>`;
  const at = REWARDS.findIndex((r) => r.level > lv);
  const list = at === -1 ? [...rows, here] : [...rows.slice(0, at), here, ...rows.slice(at)];
  if (lv >= 20) list.push(html`<li><span class="lr-lv">21</span><div class="lr-what"><b>More to come</b><span>Every level from here unlocks something too.</span></div><span class="lr-art"></span></li>`);
  $("lr").innerHTML = String(html`${list}`);
  $("lr-fill").style.setProperty("--w", `${Math.min(100, (prog.into / prog.need) * 100)}%`);
  /* Colours set from code: style="" attributes are refused by the security policy. Only real colours get through. */
  for (const sw of document.querySelectorAll(".lr-swatch[data-c]")) if (/^#[0-9a-f]{6}$/.test(sw.dataset.c)) sw.style.setProperty("--c", sw.dataset.c);
  document.querySelector("#lr li.here")?.scrollIntoView({ block: "center" });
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
