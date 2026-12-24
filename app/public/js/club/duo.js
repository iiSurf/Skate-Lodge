/* The night rink as the top of a club's page (design/new-look-more-club.jpg, the owner's yes 2026-12-24): the beams, the white
   line on the ice, and two of the club's skaters: you, and someone else who is in it, as the club's list of members already
   shows them to you. Alone in a club, it's you. Nothing about anyone is kept on the device but the drawn picture. */
import { el, hidden } from "../messages/el.js";
import { storedSession } from "../frame/cloud.js";
import { gameCall } from "../account/auto.js";
import { dressedAs, DEFAULT } from "../skill/outfit.js";
import { rink } from "./rink.js";

const who = () => storedSession()?.user || "", pictures = () => import("../skill/pictures.js");
const NS = "http://www.w3.org/2000/svg";
function edge() {
  const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({ class: "hm-edge", viewBox: "0 0 390 60", preserveAspectRatio: "none", "aria-hidden": "true" })) s.setAttribute(k, v);
  p.setAttribute("d", "M0 50C90 8 210-2 300 24s70 8 90 4");
  s.append(p);
  return s;
}
const mates = new Map(); // for this page: who is asking and which club -> the other skater's look, or null
function mateOf(club) {
  const key = `${who()}:${club}`;
  if (!mates.has(key)) mates.set(key, gameCall("club_roster", { p_club: club }).then((r) => {
    const m = r?.ok && r.members.find((x) => !x.me && x.outfit) || r?.ok && r.members.find((x) => !x.me);
    return m ? dressedAs(m.outfit, m.wearing) || { ...DEFAULT } : null;
  }).catch(() => (mates.delete(key), null)));
  return mates.get(key);
}
const figure = (cls) => {
  const s = hidden("", `rk-you ${cls}`), img = el("img");
  img.alt = "";
  img.decoding = "async";
  s.append(img);
  return [s, img];
};
/* pose: the other skater's; yours stands. */
export function duo(club, pose = "out-2") {
  const [me, mine] = figure("tm-me"), [them, theirs] = figure("tm-mate"), r = rink();
  r.append(edge());
  pictures().then((m) => m.yourPictures([{ img: mine, id: "night-stand" }])).catch(() => {});
  mateOf(club).then((outfit) => outfit && them.isConnected && pictures().then((m) => m.picturesIn(`club-${pose}`, [{ img: theirs, id: pose, outfit }]))).catch(() => {});
  return [r, them, me];
}
