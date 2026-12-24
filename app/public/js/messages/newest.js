/* The newest message in a channel, in one line, for Home and the Club page. The messages server unlocks it for someone in the
   channel; it is only ever on the page, and never kept in the browser. */
import { askOnce } from "../frame/side.js";

/* The newest one you can still read, in a few words, from the server's answer. */
export function newest(d) {
  const m = (d?.messages || []).filter((x) => !x.gone && (x.words || x.photo || x.forwarded)).at(-1);
  return m ? { text: m.words ? String(m.words).replace(/\s+/g, " ").trim().slice(0, 90) : m.photo ? "A photo" : "A forwarded message", at: m.at } : null;
}
export async function newestIn(channel) {
  const { ask } = await import("./api.js");
  return newest(await askOnce(`last${channel}`, async () => {
    const r = await ask("read", { chat: channel });
    return r.ok ? r : { error: true };
  }).catch(() => null));
}
