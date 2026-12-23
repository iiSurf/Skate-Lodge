/* The wardrobe (the owner's approved drawings, 2026-12-22): ten sets that levels unlock, every other piece in the skater's
   own colours, and hats. The database checks the level when a set is put on (0053_wardrobe.sql), or that they're in a club whose members wear every set (0061); this page only shows
   it. With no account the colours stay on this phone, and the sets can be looked at but not worn. */
import { gameCall } from "./account/auto.js";
import { needWhy, explainNeed } from "./account/need.js";
import { PIECES, SET, setFor, nameOf, clean, saveLocal, saveWorn, myOutfit } from "./skill/outfit.js";
import { SETS, setOf } from "./skill/setlist.js";
import { skaterView } from "./skill/view.js";
import { portraits } from "./pond/figures.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

let mine = null, level = null, signedIn = false, away = false, blocked = false;
const wear = (o, set = mine.wearing) => (set ? { ...o, set } : { ...o });

/* ---------- sets ---------- */

const stateOf = (s) => {
  if (mine.wearing === s.id) return { on: true, words: "Wearing it" };
  if (!signedIn) return { locked: true, words: `🔒 Level ${s.level}` };
  return level >= s.level || mine.setsFrom ? { words: "Yours" } : { locked: true, words: `🔒 Level ${s.level}` };
};
function drawSets() {
  const list = [];
  $("wd-club").hidden = !mine.setsFrom;
  if (mine.setsFrom) $("wd-club").textContent = `Every set is yours to wear, because you're in ${mine.setsFrom}.`;
  $("sets").replaceChildren(...SETS.map((s) => {
    const st = stateOf(s), b = el("button", `wd-set${st.on ? " is-on" : ""}${st.locked ? " is-locked" : ""}`);
    b.type = "button";
    b.dataset.set = s.id;
    b.setAttribute("aria-label", `${s.name}: ${st.locked ? `unlocks at level ${s.level}` : st.words.toLowerCase()}`);
    const c = el("canvas");
    b.append(c, el("b", null, s.name), el("span", null, st.words));
    b.addEventListener("click", () => tryOn(s.id));
    list.push({ canvas: c, outfit: { ...mine.outfit, set: s.id } });
    return b;
  }));
  portraits(list, "whole").catch(() => {});
}

/* ---------- one set, turning, and Wear it ---------- */

let mirror = null, trying = null;
function tryOn(id) {
  trying = id;
  const s = setOf(id);
  $("try-name").textContent = s.name;
  $("try-c").setAttribute("aria-label", `Your skater in ${s.name}`);
  sayTry();
  $("try").showModal();
  const o = { ...mine.outfit, set: id };
  if (mirror) {
    mirror.fit();
    mirror.dress(o);
  } else mirror = skaterView($("try-c"), o, { spin: true, drag: true });
}
function sayTry() {
  const s = setOf(trying), st = stateOf(s);
  $("try-wear").hidden = Boolean(st.locked) || !mine.canWear;
  $("try-wear").textContent = st.on ? "Take it off" : "Wear it";
  $("try-note").textContent = st.on ? "You're wearing it." : !st.locked ? (mine.canWear ? "It's yours." : "It can't be put on right now. Try again later.")
    : away ? "Your account can't be reached right now. Try again when you have signal."
    : blocked ? `Unlocks at level ${s.level}. Your account has something to sort out first: see your account page.`
    : !signedIn ? `Unlocks at level ${s.level}. Levels come with an account, from the skating you log.`
    : `Unlocks at level ${s.level}. You're level ${level}.`;
}
$("try-wear").addEventListener("click", async () => {
  const id = trying, off = mine.wearing === id;
  $("try-wear").disabled = true;
  const r = await gameCall("wear_set", { p_set: off ? null : id });
  $("try-wear").disabled = false;
  /* The sheet may be closed by now, or showing another set: only this set's own sheet hears about it. */
  const here = trying === id && $("try").open;
  if (!r?.ok) {
    (here ? $("try-note") : $("wd-msg")).textContent = r?.why || "That didn't go through. Try again in a minute.";
    return;
  }
  mine.wearing = off ? null : id;
  saveWorn(mine.wearing);
  drawSets();
  redraw();
  if (here) $("try").close();
  else if ($("try").open) sayTry();
  $("wd-msg").textContent = off ? "Back in your own colours." : `Your skater is wearing ${setOf(id).name}.`;
});
$("try-close").addEventListener("click", () => $("try").close());
$("try").addEventListener("click", (e) => e.target === $("try") && $("try").close());
$("try").addEventListener("close", () => document.querySelector(`.wd-set[data-set="${trying}"]`)?.focus());

/* ---------- your own colours, and hats ---------- */

let view = null, redraw = () => {};
function editor() {
  if (away) {
    $("os-note").textContent = "Your account can't be reached right now, so changes can't be saved to it. Try again when you have signal.";
  } else if (blocked) {
    $("os-note").textContent = "Your account can't keep this yet, so your skater stays on this device for now.";
  } else if (!signedIn) {
    $("os-note").textContent = "With no account, your skater stays on this device and plays in every skill card here.";
  }
  let saved = { ...mine.outfit }, now = { ...mine.outfit }, piece = "jacket";
  
  const same = () => PIECES.every(([k]) => saved[k] === now[k]);
  const buttons = () => {
    $("os-undo").disabled = same();
    $("os-save").disabled = away || (same() && (!signedIn || !!mine.serverOutfit));
  };
  const show = () => {
    $("os-tabs").replaceChildren(...PIECES.filter(([k]) => k !== "toque").map(([k, name]) => {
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
        redraw();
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
    redraw();
    $("os-msg").textContent = "Back to what you had.";
    show();
    if (!$("hats").hidden) hats();
  });
  $("os-save").addEventListener("click", async () => {
    const o = clean(now);
    if (!o || away) return;
    if (!signedIn) {
      $("os-msg").textContent = saveLocal(o) ? "Saved on this device." : "This device wouldn't keep it. Try again.";
      saved = { ...o };
      mine.outfit = { ...o };
      drawSets();
      return show();
    }
    $("os-msg").textContent = "Saving…";
    const r = await gameCall("set_outfit", { p_outfit: o });
    if (!r?.ok) return ($("os-msg").textContent = r?.why || "That didn't save. Try again in a minute.");
    saveLocal(o);
    saved = { ...o };
    mine.serverOutfit = { ...o };
    mine.outfit = { ...o };
    $("os-msg").textContent = "Saved. Your friends and clubmates see it on your profile.";
    drawSets();
    show();
  });
  show();
  /* Sixteen hats, on this skater's own head. */
  const hats = () => {
    const list = [];
    $("hats").replaceChildren(...SET.map((col) => {
      const b = el("button", "wd-hat"), c = el("canvas"), name = nameOf("toque", col);
      b.type = "button";
      b.setAttribute("aria-label", `${name} hat`);
      b.setAttribute("aria-pressed", String(now.toque === col));
      b.append(c, el("span", null, name[0].toUpperCase() + name.slice(1)));
      b.addEventListener("click", () => {
        now.toque = col;
        redraw();
        $("os-msg").textContent = "";
        buttons();
        for (const x of $("hats").children) x.setAttribute("aria-pressed", String(x === b));
      });
      list.push({ canvas: c, outfit: { ...wear(now), toque: col } });
      return b;
    }));
    portraits(list).catch(() => {});
  };
  redraw = () => {
    const s = setOf(mine.wearing);
    $("wd-over-set").hidden = !s;
    if (s) $("wd-over-set").textContent = `You're wearing ${s.name}, so the jacket and pants are the set's. Take it off under Sets to see your own.`;
    view?.dress(wear(now));
  };
  redraw();
  tab = (which) => {
    for (const b of $("tabs").children) b.setAttribute("aria-pressed", String(b.dataset.tab === which));
    $("t-sets").hidden = which !== "sets";
    $("t-own").hidden = which === "sets";
    $("t-colours").hidden = which !== "colours";
    $("hats").hidden = which !== "hats";
    document.querySelector(".os-later").hidden = which !== "colours";
    $("wd-msg").textContent = "";
    if (which === "sets") return;
    if (which === "hats") hats();
    else show();
    if (view) view.fit();
    else view = skaterView($("os-c"), wear(now), { spin: true, drag: true });
    redraw();
  };
}
let tab = () => {};
for (const b of $("tabs").children) b.addEventListener("click", () => tab(b.dataset.tab));

async function start() {
  let look;
  [look, mine] = await Promise.all([gameCall("my_look"), myOutfit(gameCall)]);
  signedIn = Boolean(look) && !look.error;
  if (!signedIn && needWhy({ failed: Boolean(look?.error) }) === "away") {
    /* No signal, or refused for a reason of the account's own (no username yet, paused): the card says which. */
    const why = await explainNeed({ failed: Boolean(look?.error) });
    away = why === "away";
    blocked = !away;
  }
  level = signedIn ? look.level : null;
  $("loading").hidden = true;
  $("page").hidden = false;
  $("wd-over").textContent = signedIn ? `Profile · level ${level}` : "Profile";
  if (!signedIn && !away && !blocked) $("wd-msg").textContent = "Sets unlock with levels, and levels need an account. Colours and hats are free here.";
  drawSets();
  editor();
}
start();
/* Back to a page the phone kept whole: asked again, as on the profile. */
addEventListener("pageshow", (e) => e.persisted && location.reload());
