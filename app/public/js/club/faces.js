/* A member's own photo, inside their club (design/club-photos.jpg; the owner, 2026-12-26). The database alone says whose photo
   the reader may see: only people in the same club now, never across a block, and only while photos are switched on. The
   pictures come through our own server, a few at a time, and live only while the page is open: nothing here is ever kept on
   the phone. Anyone with no photo, or when one can't be fetched, shows as their skater. */
import { headOf } from "../pond/heads.js";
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
/* A person's picture inside a club. held: what clubNames() gave (names.js). */
export function clubHead(p, held, on = false) {
  const a = headOf(p, on), id = held?.photos?.ids?.get(p.username);
  if (id) photoUrl(id).then((u) => u && layPhoto(a, u)).catch(() => {});
  return a;
}
export function layPhoto(head, url) {
  const i = new Image();
  i.alt = "";
  i.className = "pd-photo";
  i.src = url;
  head.append(i);
}
