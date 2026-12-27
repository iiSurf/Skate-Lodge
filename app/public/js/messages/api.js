/* Asking /api/messages (server/messages.js), which locks and unlocks the words. Everything without words in it goes
   straight to the database with gameCall. */
import { clipToken } from "../coachclip/api.js";
import { inTime } from "../push.js";

export async function ask(what, body = {}) {
  try {
    const token = await inTime(clipToken(), 10000);
    if (!token || token.startsWith("local:")) return { ok: false, why: "signin" };
    const r = await fetch("/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...body, do: what }),
      cache: "no-store",
      signal: AbortSignal.timeout(body.photo || body.picture ? 60000 : 20000),
    });
    const j = await r.json().catch(() => null);
    return j && typeof j === "object" ? j : { ok: false, why: "server" };
  } catch {
    return { ok: false, why: "signal" };
  }
}

/* The newest messages, and every older one already on the page read again, so a deleted or hidden one goes and none is
   dropped (sweep, 2026-12-23). The older reads start from places already known, so they run side by side; where they don't
   meet, the gap is read too. The stamp is the oldest of them all: a change that lands in the middle is looked at again. */
export async function readBack(place, shown = []) {
  const n = shown.length, oldest = shown[0]?.seq ?? Infinity, from = [];
  /* Every 40, so ten new messages still leave no gap. */
  for (let i = n; n > 50 && i > 50; ) from.push(shown[(i -= 40)].seq);
  const pages = [];
  const older = async (before) => {
    const r = await ask("read", { ...place, before });
    pages.push({ before, r });
    return r;
  };
  const newest = ask("read", place), queue = from;
  const rest = Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) if (!(await older(queue.shift())).ok) queue.length = 0;
  }));
  const r = await newest;
  if (!r.ok) return r;
  await rest;
  const bad = pages.find((p) => !p.r.ok);
  if (bad) return bad.r;
  let list = r.messages, low = list[0]?.seq ?? 0, more = r.more;
  const first = low, reach = (p) => (p.r.more ? p.r.messages[0].seq : -Infinity);
  while (more && low > oldest) {
    const p = pages.filter((x) => x.before >= low && reach(x) < low).sort((a, b) => reach(a) - reach(b))[0]?.r ?? (await older(low));
    if (!p.ok) return p;
    list = [...p.messages.filter((m) => m.seq < low), ...list];
    low = p.messages[0]?.seq ?? low;
    more = p.more;
  }
  /* Only as far back as the page already was. */
  const keep = Math.min(oldest, first), messages = list.filter((m) => m.seq >= keep);
  return { ...r, messages, more: more || messages.length < list.length, stamp: Math.min(r.stamp, ...pages.map((p) => p.r.stamp)), people: Object.assign({}, ...pages.map((p) => p.r.people), r.people) };
}

/* Everything you wrote, for "Download everything". Throws if any part doesn't come, so a file is never quietly short. */
export async function allMine() {
  const all = [];
  for (let after = 0; ; ) {
    const r = await ask("mine", { after });
    if (!r.ok) throw new Error("messages");
    /* The photos you posted, the pictures themselves. One you can't open any more, as after leaving its club, keeps its line. */
    const pics = new Map(), ids = r.messages.filter((m) => m.had_a_photo).map((m) => m.id);
    for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map(async (id) => {
      const p = await ask("photo", { id });
      if (!p.ok && p.why) throw new Error("photos");
      pics.set(id, p.jpeg ? { photo_jpeg_base64: p.jpeg } : { photo_note: "This photo can't be opened from your account any more." });
    }));
    all.push(...r.messages.map(({ id, seq, ...m }) => ({ ...m, ...pics.get(id) })));
    if (r.messages.length < 500) return all;
    after = r.messages.at(-1).seq;
  }
}
