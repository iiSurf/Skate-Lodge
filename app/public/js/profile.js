/* Profiles (the owner's choices and approved drawing, 2026-11-30): /profile is your own, to edit; /profile#u=name is a
   friend's. The username goes after #, so it never reaches a server log. The database decides who may look and what's
   unlocked (0014_profiles.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { PICTURES, CHARMS, artNode } from "./profile/art.js";
import { inkFor } from "./game/rewards.js";
import { badgeArt } from "./game/badges.js";
import { dressedAs, myOutfit, tidyName, localName, saveLocalName, NAME_RULE } from "./skill/outfit.js";
import { skaterView, headView } from "./skill/view.js";
import { explainNeed } from "./account/need.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hex = (c) => (/^#[0-9a-f]{6}$/.test(c || "") ? c : null);
const friendName = (() => {
  const m = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash);
  return m ? m[1] : null;
})();

/* The page this one was opened from, when it's on this site. */
function cameFrom() {
  try {
    const r = new URL(document.referrer);
    return r.origin === location.origin ? r.pathname.replace(/\.html$/, "") : "";
  } catch {
    return "";
  }
}

let head = null;
function drawCard(p, { mine }) {
  $("card").hidden = false;
  const banner = $("banner");
  for (const n of [...banner.children]) if (n.id !== "top") n.remove();
  if (PICTURES[p.picture]) banner.prepend(artNode(PICTURES[p.picture].svg, PICTURES[p.picture].name));
  const top = $("top");
  top.replaceChildren();
  if (!mine) {
    /* Back to where the skater came from: a clubmate opened from Club went "← Friends" (bug hunt, 2026-12-04). */
    const fromClub = cameFrom() === "/club";
    const back = el("a", "pr-chip", fromClub ? "← Club" : "← Friends");
    back.href = fromClub ? "/club" : "/friends";
    const dots = el("button", "pr-chip", "⋯");
    dots.type = "button";
    dots.setAttribute("aria-label", `More for ${p.username}`);
    /* Remove friend only for a friend (friend_profile gives "since" only then): a clubmate was offered it, and told
       "…is no longer your friend" though they never were (bug hunt, 2026-12-04). Blocked: the profile goes at once. */
    const extras = p.since ? [{
      label: "Remove friend", sub: "They aren't told.", icon: "−",
      run: async () => ((await gameCall("remove_friend", { p_username: p.username }))?.ok ? `${p.username} is no longer your friend.` : null),
    }] : [];
    dots.addEventListener("click", () => openPersonMenu(p.username, dots, extras, { onDone: (what) => {
      if (what === "block") location.replace(back.href);
      /* No longer a friend (Remove friend, "extra"): the profile isn't a friend's to show any more, so the page goes
         back to where it was opened from, as it does after a block (sweep, 2026-12-13). */
      if (what === "extra") location.replace(back.href);
    }, skaterName: p.skater_name }));
    top.append(back, dots);
  }
  const ring = $("ring");
  if (hex(p.ring)) ring.style.setProperty("--ring", p.ring);
  else ring.style.removeProperty("--ring");
  const face = $("face");
  const outfit = dressedAs(p.outfit, p.wearing);
  face.classList.toggle("is-3d", !!outfit);
  if (outfit) {
    // Their skater in their colours (one drawing surface, kept for the page's life).
    if (!head) {
      const c = el("canvas");
      c.setAttribute("role", "img");
      head = { c, v: null };
    }
    head.c.setAttribute("aria-label", p.skater_name ? `${p.skater_name}, ${p.username}'s skater` : `${p.username}'s skater`);
    face.replaceChildren(head.c);
    if (head.v) head.v.dress(outfit);
    else head.v = headView(head.c, outfit);
  } else face.textContent = String(p.username || "?").slice(0, 1).toUpperCase();
  if (hex(p.colour)) {
    face.style.setProperty("--c", p.colour);
    face.style.setProperty("--ink", inkFor(p.colour));
  }
  $("charm").replaceChildren(...(CHARMS[p.charm] ? [artNode(CHARMS[p.charm].svg, `Charm: ${CHARMS[p.charm].name}`)] : []));
  $("name").textContent = p.username;
  $("title").textContent = p.title || "";
  $("skater").hidden = !p.skater_name;
  $("skater").textContent = p.skater_name ? `Skater: ${p.skater_name}` : "";
  const stat = (b, s) => {
    const d = el("div", "pr-stat");
    d.append(el("b", null, b), el("span", null, s));
    return d;
  };
  $("stats").replaceChildren(
    stat(`Level ${p.level}`, "on the level road"),
    ...(mine ? [] : [stat(String(p.badge_count ?? 0), p.badge_count === 1 ? "badge" : "badges"), stat(String(p.stamps ?? 0), p.stamps === 1 ? "rink stamp" : "rink stamps")])
  );
  $("badges").replaceChildren(...(p.badges || []).map((id) => artNode(String(badgeArt(id, "")), "")));
  $("since").textContent = p.since ? `Friends since ${new Date(p.since).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "";
}

async function showFriend() {
  $("pr-h").textContent = "Profile";
  const p = await gameCall("friend_profile", { p_username: friendName });
  $("loading").hidden = true;
  if (!p || p.error) return explainNeed({ failed: Boolean(p?.error) });
  if (!p.ok) return ($("nope").hidden = false);
  document.title = `Skate Lodge: ${p.username}`;
  drawCard(p, { mine: false });
}

let look = null, mine = null;
async function showMine() {
  $("pr-h").textContent = "Edit profile";
  [look, mine] = await Promise.all([gameCall("my_look"), myOutfit(gameCall)]);
  $("loading").hidden = true;
  const signedIn = !!look && !look.error;
  const why = signedIn ? null : await explainNeed({ failed: Boolean(look?.error) });
  if (signedIn) {
    drawCard({ ...look, outfit: mine.serverOutfit, wearing: mine.wearing, skater_name: mine.name }, { mine: true });
    drawEdit();
  }
  dressUp(signedIn, why === "away");
  nameIt(signedIn, why === "away");
}

/* ---------- My skater: its name ---------- */

/* Signed in, the database checks the words and friends see it. With no account it stays on this phone, seen by no one
   else. Out of signal, or before the database knows about names, it isn't offered. */
function nameIt(signedIn, away) {
  if (away || (signedIn && !mine.canName)) return;
  let saved = signedIn ? mine.name : localName();
  const box = $("os-name-in"), msg = $("os-name-msg"), button = $("os-name-save");
  const label = () => $("os-c").setAttribute("aria-label", `${saved ? `${saved}, your skater` : "Your skater"}, in the clothes you chose`);
  if (!signedIn) $("os-name-note").textContent = "With no account, the name stays on this device.";
  /* A name typed here with no account is never offered to whoever signs in next, nor an account's name kept on the phone:
     on a shared phone it would be someone else's (the separate review, 2026-12-22). */
  box.value = saved;
  const same = () => (button.disabled = tidyName(box.value) === saved);
  box.addEventListener("input", () => {
    msg.textContent = "";
    same();
  });
  $("os-name").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const name = tidyName(box.value);
    if (name == null) return (msg.textContent = NAME_RULE);
    button.disabled = true;
    msg.textContent = "Saving…";
    const r = signedIn ? await gameCall("set_skater_name", { p_name: name }) : { ok: saveLocalName(name), name };
    if (!r?.ok) {
      button.disabled = false;
      return (msg.textContent = r?.why || "That didn't save. Try again in a minute.");
    }
    saved = mine.name = r.name || "";
    if (signedIn) {
      drawCard({ ...look, outfit: mine.serverOutfit, wearing: mine.wearing, skater_name: saved }, { mine: true });
    }
    box.value = saved;
    msg.textContent = !saved ? "Name taken away." : signedIn ? `Saved. Friends see ${saved} on your profile.` : "Saved on this device.";
    label();
    same();
  });
  label();
  same();
  $("os-name").hidden = false;
}

function drawEdit() {
  $("edit").hidden = false;
  const pressed = (b, on) => b.setAttribute("aria-pressed", String(on));
  $("pics").replaceChildren(...Object.entries(PICTURES).map(([id, pic]) => {
    const b = el("button", "pr-pick");
    b.type = "button";
    b.setAttribute("aria-label", pic.name);
    pressed(b, look.picture === id);
    b.append(artNode(pic.svg, ""));
    b.addEventListener("click", () => save({ p_picture: look.picture === id ? "none" : id }));
    return b;
  }));
  $("rings").replaceChildren(...(look.rings || []).filter(hex).map((c) => {
    const b = el("button", "pr-sw");
    b.type = "button";
    b.style.setProperty("--c", c);
    b.setAttribute("aria-label", `Ring colour ${c}`);
    pressed(b, look.ring === c);
    b.addEventListener("click", () => save({ p_ring: look.ring === c ? "none" : c }));
    return b;
  }));
  if (!look.rings?.length) $("rings").append(el("span", "note", "Colours unlock on the level road, from level 2."));
  $("charms").replaceChildren(...Object.entries(CHARMS).map(([id, ch]) => {
    const open = (look.charms || []).includes(id);
    const b = el("button", "pr-ch");
    b.type = "button";
    b.disabled = !open;
    pressed(b, look.charm === id);
    b.setAttribute("aria-label", open ? ch.name : `${ch.name}, earned at ${ch.unlock}`);
    b.append(artNode(ch.svg, ""), document.createTextNode(open ? ch.name : ch.unlock.replace(/ badge$/, "")));
    if (open) b.addEventListener("click", () => save({ p_charm: look.charm === id ? "none" : id }));
    return b;
  }));
}

/* One save at a time, in the order tapped: two quick taps could arrive the other way round and leave the older choice
   saved (sweep 3, 2026-12-23). The page is drawn again after the last one. */
let saves = Promise.resolve(), tapped = 0;
function save(args) {
  const turn = ++tapped;
  $("edit-msg").textContent = "Saving…";
  return (saves = saves.then(() => saveOne(args, turn)).catch(() => {}));
}
async function saveOne(args, turn) {
  const r = await gameCall("set_profile", args).catch(() => null);
  if (!r?.ok) $("edit-msg").textContent = r?.why || "That didn't save. Try again in a minute.";
  else if (turn === tapped) $("edit-msg").textContent = "Saved.";
  if (turn !== tapped) return;
  const now = await gameCall("my_look").catch(() => null);
  if (!now || now.error || turn !== tapped) return;
  look = now;
  if (look && !look.error) {
    drawCard({ ...look, outfit: mine?.serverOutfit, wearing: mine?.wearing, skater_name: mine?.name }, { mine: true });
    drawEdit();
  }
}

/* ---------- My skater: turning, in what they have on. The clothes are chosen in the wardrobe (/wardrobe). ---------- */

function dressUp(signedIn, away = false) {
  $("dress").hidden = false;
  if (away) $("os-note").textContent = "Your account can't be reached right now, so this is the skater kept on this device.";
  else if (!signedIn) $("os-note").textContent = "With no account, your skater stays on this device and plays in every skill card here.";
  skaterView($("os-c"), mine.worn, { spin: true, drag: true });
}

if (friendName) showFriend();
else showMine();

/* Safari can bring this page back from its cache, or change only the part after #, without running it again: then
   whose profile shows could be out of date, so it loads afresh. */
addEventListener("hashchange", () => location.reload());
addEventListener("pageshow", (e) => e.persisted && location.reload());
