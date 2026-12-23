/* Profiles (the owner's choices and approved drawing, 2026-11-30): /profile is your own, to edit; /profile#u=name is a
   friend's. The username goes after #, so it never reaches a server log. The database decides who may look and what's
   unlocked (0014_profiles.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { PICTURES, CHARMS, artNode } from "./profile/art.js";
import { inkFor } from "./game/rewards.js";
import { badgeArt } from "./game/badges.js";
import { PIECES, setFor, nameOf, clean, saveLocal, myOutfit, tidyName, localName, saveLocalName, NAME_RULE } from "./skill/outfit.js";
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
  const outfit = clean(p.outfit);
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
  $("pr-h").textContent = "Your profile";
  [look, mine] = await Promise.all([gameCall("my_look"), myOutfit(gameCall)]);
  $("loading").hidden = true;
  const signedIn = !!look && !look.error;
  const why = signedIn ? null : await explainNeed({ failed: Boolean(look?.error) });
  if (signedIn) {
    drawCard({ ...look, outfit: mine.serverOutfit, skater_name: mine.name }, { mine: true });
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
  const label = () => $("os-c").setAttribute("aria-label", `${saved ? `${saved}, your skater` : "Your skater"}, in the colours you chose`);
  if (!signedIn) $("os-name-note").textContent = "With no account, the name stays on this phone.";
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
      drawCard({ ...look, outfit: mine.serverOutfit, skater_name: saved }, { mine: true });
    }
    box.value = saved;
    msg.textContent = !saved ? "Name taken away." : signedIn ? `Saved. Friends see ${saved} on your profile.` : "Saved on this phone.";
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

async function save(args) {
  $("edit-msg").textContent = "Saving…";
  const r = await gameCall("set_profile", args);
  if (!r?.ok) return ($("edit-msg").textContent = r?.why || "That didn't save. Try again in a minute.");
  $("edit-msg").textContent = "Saved.";
  look = await gameCall("my_look");
  if (look && !look.error) {
    drawCard({ ...look, outfit: mine?.serverOutfit, skater_name: mine?.name }, { mine: true });
    drawEdit();
  }
}

/* ---------- My skater: the outfit editor ---------- */

/* away: signed in, but the account can't be reached. A skater saved then was kept on the phone only, told "With no
   account…", and replaced by the account's older one at the next signal (bug hunt, 2026-12-04). Now it waits. */
function dressUp(signedIn, away = false) {
  $("dress").hidden = false;
  if (away) {
    $("os-note").textContent = "Your account can't be reached right now, so changes can't be saved to it. Try again when you have signal.";
  } else if (!signedIn) {
    $("os-note").textContent = "With no account, your skater stays on this phone and plays in every skill card here.";
  }
  let saved = { ...mine.outfit }, now = { ...mine.outfit }, piece = "jacket";
  const view = skaterView($("os-c"), now, { spin: true, drag: true });
  const same = () => PIECES.every(([k]) => saved[k] === now[k]);
  const buttons = () => {
    $("os-undo").disabled = same();
    $("os-save").disabled = away || (same() && (!signedIn || !!mine.serverOutfit));
  };
  const show = () => {
    $("os-tabs").replaceChildren(...PIECES.map(([k, name]) => {
      const b = el("button", "os-tab");
      b.type = "button";
      b.setAttribute("aria-pressed", String(k === piece));
      const dot = el("i");
      dot.style.setProperty("--c", now[k]);
      b.append(dot, document.createTextNode(name));
      b.addEventListener("click", () => {
        piece = k;
        show();
        /* Drawn again: the focus stays on the piece just chosen (the screen-reader pass, 2026-12-13). */
        $("os-tabs").querySelector(`[aria-pressed="true"]`)?.focus();
      });
      return b;
    }));
    const set = setFor(piece);
    const label = PIECES.find(([k]) => k === piece)[1];
    const h = el("p", null, `${label}: ${set.length} ${piece === "skin" ? "tones" : "colours"}`);
    h.id = "os-swh";
    $("os-sw").replaceChildren(h, ...set.map((col) => {
      const b = el("button");
      b.type = "button";
      b.style.setProperty("--c", col);
      b.setAttribute("aria-label", nameOf(piece, col));
      b.setAttribute("aria-pressed", String(col === now[piece]));
      b.addEventListener("click", () => {
        now[piece] = col;
        view.dress(now);
        $("os-msg").textContent = "";
        show();
        $("os-sw").querySelector(`[aria-pressed="true"]`)?.focus();
      });
      return b;
    }));
    buttons();
  };
  $("os-undo").addEventListener("click", () => {
    now = { ...saved };
    view.dress(now);
    $("os-msg").textContent = "Back to what you had.";
    show();
  });
  $("os-save").addEventListener("click", async () => {
    const o = clean(now);
    if (!o || away) return;
    if (!signedIn) {
      $("os-msg").textContent = saveLocal(o) ? "Saved on this phone." : "This phone wouldn't keep it. Try again.";
      saved = { ...o };
      return show();
    }
    $("os-msg").textContent = "Saving…";
    const r = await gameCall("set_outfit", { p_outfit: o });
    if (!r?.ok) return ($("os-msg").textContent = r?.why || "That didn't save. Try again in a minute.");
    saveLocal(o);
    saved = { ...o };
    mine.serverOutfit = { ...o };
    $("os-msg").textContent = "Saved. Your friends and clubmates see it on your profile.";
    drawCard({ ...look, outfit: o, skater_name: mine.name }, { mine: true });
    show();
  });
  show();
}

if (friendName) showFriend();
else showMine();

/* Safari can bring this page back from its cache, or change only the part after #, without running it again: then
   whose profile shows could be out of date, so it loads afresh. */
addEventListener("hashchange", () => location.reload());
addEventListener("pageshow", (e) => e.persisted && location.reload());
