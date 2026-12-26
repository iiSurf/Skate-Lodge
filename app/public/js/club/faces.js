/* A member's own photo, inside their club (design/club-photos.jpg; the owner, 2026-12-26). The database alone says whose photo
   the reader may see: only people in the same club now, never across a block, and only while photos are switched on. The
   pictures come through our own server, a few at a time, and live only while the page is open: nothing here is ever kept on
   the phone. Anyone with no photo, or when one can't be fetched, shows as their skater. */
import { headOf } from "../pond/heads.js";
import { gameCall } from "../account/auto.js";
import { clubNames } from "./names.js";
import { ask } from "../messages/api.js";
import { pictureUrl } from "../messages/pictures.js";
import { storedSession } from "../frame/cloud.js";

const AT_ONCE = 12;
const me = () => storedSession()?.user || "";
let urls = new Map(), whose = "", waiting = new Map(); // photo id -> its picture on this page
function mine() {
  if (whose === me()) return;
  for (const u of urls.values()) Promise.resolve(u).then((x) => x && URL.revokeObjectURL(x));
  [urls, whose, waiting] = [new Map(), me(), new Map()];
}
/* The picture as an address on this page, or null. Asked for once, and again only if it didn't come. */
export function photoUrl(id) {
  mine();
  if (!urls.has(id)) {
    if (!waiting.size) setTimeout(fetchThem);
    urls.set(id, new Promise((done) => waiting.set(id, done)));
  }
  return urls.get(id);
}
async function fetchThem() {
  const all = [...waiting], from = whose;
  waiting = new Map();
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const some = all.slice(i, i + AT_ONCE), r = await ask("faces", { ids: some.map(([id]) => id) }).catch(() => null);
    for (const [id, done] of some) {
      const b = from === me() && r?.ok ? r.photos?.[id] : null;
      if (!b && from === whose) urls.delete(id);
      done(b ? pictureUrl(b) : null);
    }
  }
}
/* A person's picture inside a club. held: what clubNames() gave (names.js). A photo is asked for once its place comes on the
   screen: the Club page asked for all sixty to show ten rows (the sweep, 2026-12-26). */
export function clubHead(p, held, on = false) {
  const a = headOf(p, on), id = held?.photos?.ids?.get(p.username);
  if (id) onceSeen(a, () => photoUrl(id).then((u) => u && layPhoto(a, u)).catch(() => {}));
  return a;
}
const seen = new WeakMap(), watch = typeof IntersectionObserver === "function" ? new IntersectionObserver((all) => {
  for (const { target, isIntersecting } of all) if (isIntersecting) watch.unobserve(target), seen.get(target)?.();
}, { rootMargin: "300px" }) : null;
const onceSeen = (a, run) => (watch ? (seen.set(a, run), watch.observe(a)) : run());

/* What the menu of anyone in the club offers about their photo (openPersonMenu's extras): anyone can report it, and the
   president can take it down. down(): called once it's off. Every member's menu has these, not only the board's (the
   sweep, 2026-12-26). */
export function photoActs({ club, who, held, president = false, down = () => {} }) {
  const id = held?.photos?.ids?.get(who);
  if (!id) return [];
  const gone = async () => {
    down();
    await clubNames(club, { fresh: true });
  };
  return [{ label: "Report this photo", sub: "It's hidden right away, until Skate Lodge has looked.", icon: "flag",
    sure: { title: "Report this photo?", words: "It's hidden from the club until Skate Lodge has looked. They aren't told who reported it.", yes: "Report it" },
    run: async () => {
      const r = await gameCall("report_club_photo", { p_id: id }).catch(() => null);
      if (r?.ok && r.hidden !== false) await gone();
      if (r?.why === "photo") return await gone(), "That photo isn't shown any more."; // someone was quicker, or it was changed
      return !r?.ok ? (r?.why === "limit" ? "That's the most for today. Try again tomorrow." : null) : r.hidden === false ? "Your report went to Skate Lodge. They looked at this photo before and left it up. You can block them, and you won't see it." : "The photo is hidden, and your report went to Skate Lodge.";
    } },
  ...(president ? [{ label: "Take down their photo", sub: "They show as their skater again.", icon: "minus",
    sure: { title: "Take down this photo?", words: "They show as their skater again. They can put up another one.", yes: "Take it down" },
    run: async () => {
      const r = await gameCall("drop_club_photo", { p_club: club, p_username: who }).catch(() => null);
      if (r?.ok) await gone();
      return r?.ok ? "Their photo is down." : null;
    } }] : [])];
}
export function layPhoto(head, url) {
  const i = new Image();
  i.alt = "";
  i.className = "pd-photo";
  i.src = url;
  head.append(i);
}
