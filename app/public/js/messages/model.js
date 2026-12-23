/* What the messages page works out for itself, with no page code, so it can be tested: the address, the days and times,
   and which messages sit together (design/messages.jpg, approved by the owner 2026-12-22). */

export const REACTIONS = [["up", "👍", "thumbs up"], ["heart", "❤️", "heart"], ["laugh", "😂", "laughing"], ["party", "🎉", "party"], ["skate", "⛸️", "skate"], ["fire", "🔥", "fire"]];
export const LONGEST = 2000;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/* Where the address points. Only exact shapes are read; anything else is the list.
   #u=name a friend · #c=12 a chat · &t= its thread · &f= forward this message · &r= report this message */
export function readPlace(hash) {
  const h = String(hash || "");
  const u = /^#u=([A-Za-z0-9_]{3,20})$/.exec(h);
  if (u) return { friend: u[1] };
  const m = new RegExp(`^#c=([1-9][0-9]{0,14})(?:&t=(${UUID}))?(?:&([fr])=(${UUID}))?$`).exec(h);
  if (!m) return {};
  return { chat: Number(m[1]), thread: m[2] || null, ...(m[3] === "f" ? { forward: m[4] } : m[3] === "r" ? { report: m[4] } : {}) };
}
export const placeOf = ({ chat, thread, forward, report }) => `#c=${chat}${thread ? `&t=${thread}` : ""}${forward ? `&f=${forward}` : report ? `&r=${report}` : ""}`;

/* The server's clock, in this phone's own time zone. */
export const time = (t, lang) => new Date(t).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`);
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
/* "Today · Tuesday, December 22"; the year too when it isn't this one. */
export function dayWords(t, now = new Date(), lang) {
  const d = new Date(t), n = new Date(now);
  const words = d.toLocaleDateString(lang, { weekday: "long", month: "long", day: "numeric", ...(d.getFullYear() === n.getFullYear() ? {} : { year: "numeric" }) });
  const before = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
  return dayKey(d) === dayKey(n) ? `Today · ${words}` : dayKey(d) === dayKey(before) ? `Yesterday · ${words}` : words;
}
/* "5:02 pm" today, "Dec 20, 5:02 pm" before that. */
export const shortWhen = (t, now = new Date(), lang) => `${dayKey(t) === dayKey(now) ? "" : `${new Date(t).toLocaleDateString(lang, { month: "short", day: "numeric" })}, `}${time(t, lang)}`;

/* The rows to draw: a day before each day's first message, and "next" on a message that follows its writer's last one
   within five minutes, so the picture and name show once. */
export function rowsOf(messages, now = new Date()) {
  const rows = [];
  let last = null;
  for (const m of messages) {
    const newDay = !last || dayKey(last.at) !== dayKey(m.at);
    if (newDay) rows.push({ day: dayWords(m.at, now), key: dayKey(m.at) });
    const next = !newDay && !m.gone && !last.gone && last.from === m.from && !m.forwarded && new Date(m.at) - new Date(last.at) < 5 * 60000;
    rows.push({ m, next });
    last = m;
  }
  return rows;
}

/* What the page has, with the newest page of the chat laid over it: what the server no longer sends in that stretch is
   gone (deleted), and older messages already shown stay. */
export function laidOver(have, fresh, more) {
  if (!fresh.length) return more ? have : [];
  const from = fresh[0].seq;
  return [...(more ? have.filter((m) => m.seq < from) : []), ...fresh];
}

export const repliesWords = (n) => `${n} ${n === 1 ? "reply" : "replies"}`;

/* Words for what the server said no to. */
const SAY = {
  slow: "That's a lot of messages at once. Wait a minute, then send again.",
  limit: "That's the most for today. Try again tomorrow.",
  long: `Messages can be up to ${LONGEST} characters.`,
  forward: "That message can't be forwarded.",
  signin: "Sign in with your code first.",
  signal: "No signal. Your words are still here: try again when you have one.",
  server: "That didn't go through. Your words are still here: try again in a minute.",
  name: "Use 2 to 24 letters, numbers and dashes.",
  taken: "There's already a channel with that name.",
  many: "A club can have 30 channels.",
};
export const say = (why) => SAY[why] || "You can't write in this chat any more.";
