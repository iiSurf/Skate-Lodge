/* Edit profile (design/new-look-rest-you.jpg, the owner's yes 2026-12-23): the picture behind you, the ring, the charm, the
   title and your skater's name. The database decides what's unlocked (0014_profiles.sql, 0010_game.sql); this page only
   offers it. A friend's page is on Friends since the new look, and an old link (/profile#u=name) goes there. */

import { gameCall } from "./account/auto.js";
import { PICTURES, CHARMS, artNode } from "./profile/art.js";
import { REWARDS } from "./game/rewards.js";
import { myOutfit, tidyName, localName, saveLocalName, NAME_RULE } from "./skill/outfit.js";
import { yourPictures, yourFace } from "./skill/pictures.js";
import { explainNeed } from "./account/need.js";
import { icon } from "./frame/icons.js";
import { onlyFor } from "./friends/same.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const friendName = (() => {
  const m = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash);
  return m ? m[1] : null;
})();

/* look: what the page shows. kept: what the account has, for a choice that wasn't saved. */
let look = null, kept = null, mine = null;

async function start() {
  for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
  $("back").append(icon("back"));
  yourPictures([{ img: $("you"), id: "night-stand" }]).catch(() => {});
  yourFace($("face-pic")).catch(() => {});
  [look, mine] = await Promise.all([gameCall("my_look"), myOutfit(gameCall)]);
  $("loading").hidden = true;
  const signedIn = !!look && !look.error;
  const why = signedIn ? null : await explainNeed({ failed: Boolean(look?.error) });
  if (signedIn) {
    kept = { ...look };
    drawEdit();
  } else look = null;
  $("mypic").hidden = signedIn && !mine.canLook;
  nameIt(signedIn, why === "away");
}

/* ---------- your skater's name ---------- */

/* Signed in, the database checks the words and friends see it. With no account it stays on this phone, seen by no one
   else. Out of signal, or before the database knows about names, it isn't offered. */
function nameIt(signedIn, away) {
  if (away || (signedIn && !mine.canName)) return;
  let saved = signedIn ? mine.name : localName();
  const box = $("os-name-in"), msg = $("os-name-msg"), button = $("os-name-save"), open = $("name-open");
  if (!signedIn) $("os-name-note").textContent = "With no account, the name stays on this device.";
  /* A name typed here with no account is never offered to whoever signs in next, nor an account's name kept on the phone:
     on a shared phone it would be someone else's (the separate review, 2026-12-22). */
  const show = () => {
    box.value = saved;
    $("name-now").textContent = saved || "Give them a name";
    same();
  };
  const same = () => (button.disabled = tidyName(box.value) === saved);
  const opened = (on) => {
    $("os-name").hidden = !on;
    open.hidden = on;
    open.setAttribute("aria-expanded", String(on));
    if (on) box.focus();
  };
  open.addEventListener("click", () => opened(true));
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    show();
    opened(false);
    open.focus();
  });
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
    msg.textContent = "";
    show();
    opened(false);
    open.focus();
    $("edit-msg").textContent = !saved ? "Name removed." : signedIn ? "Saved." : "Saved on this device.";
  });
  show();
  $("skater").hidden = false;
}

/* ---------- the choices ---------- */

const SHORT = { star: "Star", bunny: "Bunny", heart: "Heart" };
/* What's open, and the next two to come. */
const offered = (kind) => {
  const all = REWARDS.filter((r) => r.kind === kind);
  return [...all.filter((r) => r.level <= look.level), ...all.filter((r) => r.level > look.level).slice(0, 2)];
};
function drawEdit() {
  const pick = (cls, key, value, label, open = true) => {
    const b = el("button", cls);
    b.type = "button";
    b.dataset.pick = key;
    b.dataset.value = value;
    b.disabled = !open;
    if (label) b.setAttribute("aria-label", label);
    if (open) b.addEventListener("click", () => choose(key, value));
    return b;
  };
  $("pics").replaceChildren(...Object.entries(PICTURES).map(([id, pic]) => {
    const b = pick("pr-pick", "picture", id, pic.name);
    b.append(artNode(pic.svg, ""));
    return b;
  }));
  $("rings").replaceChildren(...offered("colour").map((r) => {
    const open = (look.rings || []).includes(r.value), name = r.name.replace(/^.*: /, "");
    const b = pick("pr-sw", "ring", r.value, open ? name : `${name}, at level ${r.level}`, open);
    b.style.setProperty("--c", r.value);
    if (!open) b.append(el("span", null, r.level));
    return b;
  }));
  $("charms").replaceChildren(...Object.entries(CHARMS).map(([id, ch]) => {
    const open = (look.charms || []).includes(id), pic = el("span", "pr-chm");
    const b = pick("pr-ch", "charm", id, open ? ch.name : `${ch.name}, earned at ${ch.unlock}`, open);
    pic.append(artNode(ch.svg, ""));
    b.append(pic, el("span", null, open ? SHORT[id] || ch.name : ch.unlock.replace(/ trophy$/, "").replace("10 sessions", "10 skates")));
    return b;
  }));
  const titles = offered("title"), open = titles.filter((r) => r.level <= look.level);
  $("titles").replaceChildren(...open.map((r) => pick("pr-tt", "title", r.value)), pick("pr-tt", "title", ""), ...titles.filter((r) => !open.includes(r)).map((r) => pick("pr-tt", "title", r.value, `${r.value}, at level ${r.level}`, false)));
  for (const b of $("titles").children) b.textContent = b.disabled ? `${b.dataset.value} · ${titles.find((r) => r.value === b.dataset.value).level}` : b.dataset.value || "No title";
  $("edit").hidden = false;
  mark();
}
/* One color is both the ring and what's behind the letter where there's no skater to show. */
const ringNow = () => look.ring || look.colour || "";
function mark() {
  const now = { picture: look.picture || "", ring: ringNow(), charm: look.charm || "", title: look.title || "" };
  for (const b of $("edit").querySelectorAll("[data-pick]")) if (!b.disabled) b.setAttribute("aria-pressed", String(now[b.dataset.pick] === b.dataset.value));
  $("pic").replaceChildren(...(PICTURES[look.picture] ? [artNode(PICTURES[look.picture].svg, "")] : []));
  if (now.ring) $("face").style.setProperty("--ring", now.ring);
  else $("face").style.removeProperty("--ring");
}
/* A tap shows at once. A second tap on what's chosen takes it off; a title has "No title" for that. */
function choose(key, value) {
  const off = key !== "title" && (key === "ring" ? ringNow() : look[key]) === value ? null : value || null;
  if (key === "ring") look.ring = look.colour = off;
  else look[key] = off;
  mark();
  return save(key);
}

/* One save at a time, in the order tapped: two quick taps could arrive the other way round and leave the older choice
   saved (sweep 3, 2026-12-23). Each sends what's chosen by the time its turn comes. */
/* unsaved: what a lost save was for, until a later one gets it through. "Saved." was said over it (2026-12-26). */
let saves = Promise.resolve(), tapped = 0;
const unsaved = new Set();
function save(key) {
  const turn = ++tapped;
  $("edit-msg").textContent = "";
  return (saves = saves.then(() => saveOne(key, turn)).catch(() => {}));
}
async function saveOne(key, turn) {
  const want = { ...look }, steps = [];
  if (key === "ring" || key === "title") steps.push(["set_look", { p_colour: want.colour || null, p_title: want.title || null }, ["colour", "title"]]);
  if (key !== "title") steps.push(["set_profile", { [`p_${key}`]: want[key] || "none" }, [key]]);
  let why = "";
  for (const [name, args, keys] of steps) {
    const r = await gameCall(name, args).catch(() => null);
    if (!r?.ok) {
      why = r?.why || "That didn't save. Try again in a minute.";
      for (const k of keys) unsaved.add(k);
      break;
    }
    for (const k of keys) (kept[k] = want[k] || null), unsaved.delete(k);
  }
  if (turn !== tapped) return;
  if (!why && !unsaved.size) return ($("edit-msg").textContent = "Saved.");
  if (!why) why = "One of those didn't save. Try it again.";
  unsaved.clear();
  /* Back to what the account has. */
  const now = await gameCall("my_look").catch(() => null);
  if (turn !== tapped) return;
  if (now && !now.error) kept = now;
  look = { ...kept };
  mark();
  $("edit-msg").textContent = why;
}

if (friendName) location.replace(`/friends#u=${friendName}`);
else start();
/* Someone else signed in in another tab: one tap here changed the new skater's account (2026-12-26). */
onlyFor("Edit profile", () => {});

/* Safari can bring this page back from its cache, or change only the part after #, without running it again. */
addEventListener("hashchange", () => location.reload());
addEventListener("pageshow", (e) => e.persisted && location.reload());
