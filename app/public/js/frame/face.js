/* Your own skater's face for the round button at the top of every page (the new look, the owner, 2026-12-23). Home draws it
   (home/hero.js) and keeps it here with what the skater wore and whose it is, so no other page has to draw anything. A
   change of clothes or of account, and it isn't shown until Home has drawn the new one. */

import { storedSession } from "./cloud.js";

export const FACE_KEY = "skatelodge.face.v1";
const PICTURE = /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/;

export const wornNow = (store = globalThis.localStorage) => {
  try {
    return `${store.getItem("skatelodge.outfit.v1") || ""}|${store.getItem("skatelodge.wearing.v1") || ""}`;
  } catch {
    return "";
  }
};
export const whoNow = () => {
  try {
    return storedSession()?.user || "";
  } catch {
    return "";
  }
};
export function keptFace({ store = globalThis.localStorage, worn = wornNow(store), user = whoNow() } = {}) {
  try {
    const f = JSON.parse(store.getItem(FACE_KEY) || "null");
    return f && f.worn === worn && f.user === user && PICTURE.test(f.picture || "") ? f.picture : null;
  } catch {
    return null;
  }
}
export function keepFace(picture, { store = globalThis.localStorage, worn = wornNow(store), user = whoNow() } = {}) {
  try {
    if (PICTURE.test(picture)) store.setItem(FACE_KEY, JSON.stringify({ worn, user, picture }));
  } catch {
    /* full, or nothing is kept here: drawn again next time */
  }
}
