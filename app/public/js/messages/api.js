/* Asking /api/messages (server/messages.js), which locks and unlocks the words. Everything without words in it goes
   straight to the database with gameCall. */
import { clipToken } from "../coachclip/api.js";

export async function ask(what, body = {}) {
  try {
    const token = await clipToken();
    if (!token || token.startsWith("local:")) return { ok: false, why: "signin" };
    const r = await fetch("/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...body, do: what }),
      cache: "no-store",
      signal: AbortSignal.timeout(body.photo ? 60000 : 20000),
    });
    const j = await r.json().catch(() => null);
    return j && typeof j === "object" ? j : { ok: false, why: "server" };
  } catch {
    return { ok: false, why: "signal" };
  }
}

/* Everything you wrote, for "Download everything". Throws if any part doesn't come, so a file is never quietly short. */
export async function allMine() {
  const all = [];
  for (let after = 0; ; ) {
    const r = await ask("mine", { after });
    if (!r.ok) throw new Error("messages");
    all.push(...r.messages.map(({ id, seq, ...m }) => m));
    if (r.messages.length < 500) return all;
    after = r.messages.at(-1).seq;
  }
}
