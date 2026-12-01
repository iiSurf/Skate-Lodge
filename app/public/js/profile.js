/* Profiles (the owner's choices and approved drawing, 2026-11-30): /profile is your own, to edit; /profile#u=name is a
   friend's. The username goes after #, so it never reaches a server log. The database decides who may look and what's
   unlocked (0014_profiles.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { PICTURES, CHARMS, artNode } from "./profile/art.js";
import { inkFor } from "./game/rewards.js";
import { badgeArt } from "./game/badges.js";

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

function drawCard(p, { mine }) {
  $("card").hidden = false;
  const banner = $("banner");
  for (const n of [...banner.children]) if (n.id !== "top") n.remove();
  if (PICTURES[p.picture]) banner.prepend(artNode(PICTURES[p.picture].svg, PICTURES[p.picture].name));
  const top = $("top");
  top.replaceChildren();
  if (!mine) {
    const back = el("a", "pr-chip", "← Friends");
    back.href = "/friends";
    const dots = el("button", "pr-chip", "⋯");
    dots.type = "button";
    dots.setAttribute("aria-label", `More for ${p.username}`);
    dots.addEventListener("click", () => openPersonMenu(p.username, dots, [{
      label: "Remove friend", sub: "They aren't told.", icon: "−",
      run: async () => ((await gameCall("remove_friend", { p_username: p.username }))?.ok ? `${p.username} is no longer your friend.` : null),
    }]));
    top.append(back, dots);
  }
  const ring = $("ring");
  if (hex(p.ring)) ring.style.setProperty("--ring", p.ring);
  else ring.style.removeProperty("--ring");
  const face = $("face");
  face.textContent = String(p.username || "?").slice(0, 1).toUpperCase();
  if (hex(p.colour)) {
    face.style.setProperty("--c", p.colour);
    face.style.setProperty("--ink", inkFor(p.colour));
  }
  $("charm").replaceChildren(...(CHARMS[p.charm] ? [artNode(CHARMS[p.charm].svg, `Charm: ${CHARMS[p.charm].name}`)] : []));
  $("name").textContent = p.username;
  $("title").textContent = p.title || "";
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
  if (!p || p.error) return ($("need").hidden = false);
  if (!p.ok) return ($("nope").hidden = false);
  document.title = `Skate Lodge: ${p.username}`;
  drawCard(p, { mine: false });
}

let look = null;
async function showMine() {
  $("pr-h").textContent = "Your profile";
  look = await gameCall("my_look");
  $("loading").hidden = true;
  if (!look || look.error) return ($("need").hidden = false);
  drawCard(look, { mine: true });
  drawEdit();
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
    drawCard(look, { mine: true });
    drawEdit();
  }
}

if (friendName) showFriend();
else showMine();

/* Safari can bring this page back from its cache, or change only the part after #, without running it again: then
   whose profile shows could be out of date, so it loads afresh. */
addEventListener("hashchange", () => location.reload());
addEventListener("pageshow", (e) => e.persisted && location.reload());
