/* The outfit editor's colours (the owner approved the drawing and its three suggestions, 2026-12-01, design/outfit.html):
   one set of 16 for every piece, 8 skin tones and 8 hair colours, every one free. The same lists are in
   supabase/migrations/0016_outfit.sql, which keeps only these (a test checks the two match). Signed in, the outfit is
   saved with the profile; with no account it stays on this phone. No three.js here, so tests can read it. */

import { setOf } from "./setlist.js";
import { cleanLook } from "./lookbook.js";
import { storedSession } from "../frame/cloud.js";
import { toyOf } from "../toy/list.js";

export const SET = ["#c8402f", "#e8833a", "#f4c04e", "#f2e3b3", "#1f7a4f", "#127a73", "#9fd3f5", "#2a7fc1",
  "#22355a", "#7b4fc8", "#c9b8ff", "#e98fb5", "#f4f4f0", "#8a939c", "#3a3f47", "#1b1d22"];
export const SKIN = ["#f6d8c4", "#f0c7a8", "#e4b08c", "#d9a37e", "#c08a63", "#a46b47", "#7c4e33", "#55342a"];
export const HAIR = ["#f1dc9a", "#d7a35a", "#a0662c", "#7a3e22", "#3b2a20", "#1e1611", "#9aa3ad", "#c8402f"];
export const PIECES = [["toque", "Toque"], ["jacket", "Jacket"], ["pants", "Pants"], ["gloves", "Gloves"], ["skates", "Skates"], ["skin", "Skin"], ["hair", "Hair"]];

// Plain names for screen readers, in the order of each set.
export const NAMES = {
  set: ["red", "orange", "gold", "cream", "green", "teal", "sky blue", "blue", "navy", "purple", "lilac", "pink", "white", "gray", "charcoal", "black"],
  skin: ["skin tone 1, lightest", "skin tone 2", "skin tone 3", "skin tone 4", "skin tone 5", "skin tone 6", "skin tone 7", "skin tone 8, deepest"],
  hair: ["blond", "golden", "light brown", "auburn", "brown", "black", "gray", "red"],
};

// The lodge's own colours, until a skater chooses.
export const DEFAULT = { toque: "#c8402f", jacket: "#127a73", pants: "#22355a", gloves: "#f4c04e", skates: "#f4f4f0", skin: "#d9a37e", hair: "#3b2a20" };

export const setFor = (piece) => (piece === "skin" ? SKIN : piece === "hair" ? HAIR : SET);
export const nameOf = (piece, colour) => {
  const i = setFor(piece).indexOf(colour);
  return (piece === "skin" ? NAMES.skin : piece === "hair" ? NAMES.hair : NAMES.set)[i] || colour;
};

/* A copy with only the seven pieces, each from its set, and the look if there is one (lookbook.js); anything else gives null. */
export function clean(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const out = {};
  for (const [k] of PIECES) {
    if (typeof o[k] !== "string" || !setFor(k).includes(o[k])) return null;
    out[k] = o[k];
  }
  if ("look" in o) {
    const look = cleanLook(o.look);
    if (!look) return null;
    out.look = look;
  }
  return Object.keys(o).length === Object.keys(out).length ? out : null;
}

/* Kept with whose it is, or nobody's when it was made with no account: the next person to sign in on a shared phone wore the
   last one's clothes and hair (2026-12-26). Signed out, the last one stays, as the log does. */
const KEY = "skatelodge.outfit.v1", OF_KEY = "skatelodge.outfitof.v1";
export function localOutfit() {
  try {
    const of = localStorage.getItem(OF_KEY), me = whose();
    if (of && me && of !== me) return null;
    return clean(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return null;
  }
}
export function saveLocal(o) {
  try {
    const me = whose();
    localStorage.setItem(KEY, JSON.stringify(clean(o)));
    if (me) localStorage.setItem(OF_KEY, me);
    else localStorage.removeItem(OF_KEY);
    return true;
  } catch {
    return false;
  }
}

/* What you call your skater (the owner, 2026-12-22): letters, with single spaces, hyphens or apostrophes inside, 16 at
   most. The database has the same rule and the word check (0051_skater_names.sql). Gives the tidied name ("" for none),
   or null when it can't be one. */
const LETTERS = "[A-Za-z\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u017e]+";
const NAME = new RegExp(`^${LETTERS}(?:[ '-]${LETTERS})*$`);
export const NAME_RULE = "A name is up to 16 letters. Spaces, hyphens and apostrophes are fine inside it. No numbers.";
export function tidyName(text) {
  const t = String(text ?? "").normalize("NFC").replace(/\u2019/g, "'").replace(/\s+/g, " ").trim();
  return t === "" ? "" : t.length <= 16 && NAME.test(t) ? t : null;
}
const NAME_KEY = "skatelodge.skatername.v1";
export function localName() {
  try {
    return tidyName(localStorage.getItem(NAME_KEY)) || "";
  } catch {
    return "";
  }
}
export function saveLocalName(name) {
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
    return true;
  } catch {
    return false;
  }
}

/* What a skater has on: their colours, and the set over them if they wear one ("set" is its id in setlist.js). null when
   they have neither. For anyone's skater: only known colours and sets get through. */
export function dressedAs(outfit, wearing) {
  const o = clean(outfit), set = setOf(wearing);
  return o || set ? { ...(o || DEFAULT), ...(set && { set: set.id }) } : null;
}
/* Kept on this phone with the account it belongs to, and shown only while that account is signed in: a set is the
   account's, and the next person on a shared phone can't take it off (the separate review, 2026-12-22). */
const WORN_KEY = "skatelodge.wearing.v1";
const whose = () => {
  try {
    return storedSession()?.user || null;
  } catch {
    return null;
  }
};
const wornKept = () => {
  try {
    const [set, owner, gold] = (localStorage.getItem(WORN_KEY) || "").split("|");
    return owner && owner === whose() ? { set, gold: gold === "gold" } : { set: null, gold: false };
  } catch {
    return { set: null, gold: false };
  }
};
/* Gold blades, from level 50, which the server says. */
const shined = (o, gold) => (gold ? { ...o, blades: "gold" } : o);
export function localWorn() {
  const { set, gold } = wornKept();
  return shined(dressedAs(localOutfit(), set) || { ...DEFAULT }, gold);
}
/* Has this device heard what the account that's signed in wears? A new phone hasn't, until something asks (myOutfit). */
export function knowsWorn() {
  try {
    return !whose() || Boolean(localOutfit()) || (localStorage.getItem(WORN_KEY) || "").split("|")[1] === whose();
  } catch {
    return true;
  }
}
export function saveWorn(id, gold = wornKept().gold) {
  try {
    const owner = whose(), set = setOf(id) ? id : "";
    if ((set || gold) && owner) localStorage.setItem(WORN_KEY, `${set}|${owner}${gold ? "|gold" : ""}`);
    else localStorage.removeItem(WORN_KEY);
  } catch {}
}

/* The stuffed animal their skater holds (0083_club_challenge.sql): the Monday of the week it was won for, kept with whose it is, as the
   set is. Only the pages where a skater holds one put it on the outfit: Home, the pond and the Wardrobe. */
const TOY_KEY = "skatelodge.toy.v1";
export function localToy() {
  try {
    const [week, owner] = (localStorage.getItem(TOY_KEY) || "").split("|");
    return owner && owner === whose() ? toyOf(week) : null;
  } catch {
    return null;
  }
}
export function saveToy(week) {
  try {
    const owner = whose();
    if (toyOf(week) && owner) localStorage.setItem(TOY_KEY, `${week}|${owner}`);
    else localStorage.removeItem(TOY_KEY);
  } catch {}
}
export const holding = (outfit, toy = localToy()) => (toy ? { ...outfit, toy } : outfit);

/* This skater's outfit: the account's when signed in and saved there, else this phone's, else the lodge's colours.
   worn is the same with their set on, for drawing. gameCall is passed in (from account/auto.js), so this file never
   reaches the network itself. */
export async function myOutfit(gameCall) {
  const r = gameCall ? await gameCall("my_outfit").catch(() => null) : null;
  const mine = clean(r?.outfit), here = Boolean(r) && typeof r === "object" && !r.error;
  if (mine) saveLocal(mine);
  /* canName, canWear, canLook, canStand and canHold: false until the database knows about names (0051), sets (0053), looks (0072),
     how they stand on the pond (0076) and stuffed animals (0083), so the page never offers what can't be saved. */
  const canName = here && "name" in r, canWear = here && "wearing" in r, canLook = here && r.looks === true, canStand = here && r.stands === true, canHold = here && r.toys === true;
  if (here && "toy" in r) saveToy(r.toy);
  if (canWear) saveWorn(r.wearing, r.gold === true);
  const outfit = mine || localOutfit() || { ...DEFAULT }, wearing = canWear ? setOf(r.wearing)?.id || null : null;
  return { outfit, worn: canWear ? shined(dressedAs(outfit, wearing), r.gold === true) : localWorn(), wearing, canWear, canLook, canStand, canHold, toy: here && "toy" in r ? toyOf(r.toy) : localToy(), holding: canHold && toyOf(r.toy) ? r.toy : null, signedIn: here, setsFrom: (canWear && r.sets_from) || null, serverOutfit: mine, canName, name: canName ? tidyName(r.name) || "" : "" };
}
