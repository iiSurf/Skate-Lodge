/* What the messages page works out for itself, with no page code, so it can be tested: the address, the days and times,
   and which messages sit together (design/messages.jpg, approved by the owner 2026-12-22). */

export const REACTIONS = [["up", "👍", "thumbs up"], ["heart", "❤️", "heart"], ["laugh", "😂", "laughing"], ["party", "🎉", "party"], ["skate", "⛸️", "skate"], ["fire", "🔥", "fire"]];
export const LONGEST = 2000;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/* Where the address points. Only exact shapes are read; anything else is the list.
   #n=3 a new channel in that club · #m=3 who's in it · #u=name a friend or a clubmate · #c=12 a chat · &t= its thread · &f= forward this message · &r= report this message */
export function readPlace(hash) {
  const h = String(hash || "");
  const u = /^#u=([A-Za-z0-9_]{3,20})$/.exec(h);
  if (u) return { friend: u[1] };
  const n = /^#n=([1-9][0-9]{0,14})$/.exec(h);
  if (n) return { make: Number(n[1]) };
  const p = /^#m=([1-9][0-9]{0,14})$/.exec(h);
  if (p) return { people: Number(p[1]) };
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
/* "Dec 26th", today too (the owner, 2026-12-26); the year when it isn't this one. */
export function dayWords(t, now = new Date()) {
  const d = new Date(t), n = d.getDate(), end = n > 10 && n < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
  return `${d.toLocaleDateString("en-US", { month: "short" })} ${n}${end}${d.getFullYear() === new Date(now).getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}
/* Beside "2 replies": "Last reply today at 1:09 pm". */
export function lastReply(t, now = new Date(), lang) {
  const n = new Date(now), before = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
  return `Last reply ${dayKey(t) === dayKey(n) ? "today" : dayKey(t) === dayKey(before) ? "yesterday" : dayWords(t, n)} at ${time(t, lang)}`;
}
/* For the list: the time today, "Tue" this week, "Dec 14" before that. */
export function listWhen(t, now = new Date(), lang) {
  const d = new Date(t), n = new Date(now), noon = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate(), 12), days = Math.round((noon(n) - noon(d)) / 86400000);
  return days <= 0 ? time(t, lang) : days < 7 ? d.toLocaleDateString(lang, { weekday: "short" }) : d.toLocaleDateString(lang, { month: "short", day: "numeric", ...(d.getFullYear() === n.getFullYear() ? {} : { year: "numeric" }) });
}
/* A chat's newest message in one line, from the server's answer: "mossy: 8:15 tonight!", "You: On my way". Between two
   friends only your own is marked. The club's own post has no name here: the list marks it "Official", so a member named like
   the club never passes for it (the separate review, 2026-12-24). */
export function lineWords(l, { name = (n) => n, dm = false } = {}) {
  const what = l.broken ? "A message that can't be opened" : l.words || (l.photo ? "A photo" : l.forwarded ? "A forwarded message" : "A fundraiser");
  const who = l.mine ? "You" : dm || !l.from || l.official ? "" : name(l.from);
  return who ? `${who}: ${what}` : what;
}
/* The same for a chat that is open, from the messages already on the page, so the list beside it never waits. */
export function lineFrom(chat, messages) {
  const m = messages.findLast((x) => !x.gone);
  return m ? { chat: chat.id, id: m.id, at: m.at, mine: Boolean(m.mine && !m.official), official: Boolean(m.official), from: m.official ? chat.sign?.name || "" : m.from, photo: Boolean(m.photo), forwarded: Boolean(m.forwarded), ...(m.broken ? { broken: true } : { words: String(m.words || "").replace(/\s+/g, " ").trim().slice(0, 90) }) } : null;
}

/* A channel's picture and color: what its name is about, a lock on a locked one, a # on the rest. */
const LOOKS = [[/comp|trophy|medal|test/, "trophy", "club"], [/gear|skates|boots|blades|swap|equip/, "skate", "map"], [/photo|pic|video|film/, "photo", "journal"], [/news|announce/, "horn", "coach"], [/ice|practice|session/, "cal", "sessions"],
  [/music|program/, "note", "programs"], [/cloth|jacket|dress|merch/, "shirt", "coach"], [/fund|bake|volunteer|help/, "heart", "jumplab"]];
export function lookOf({ name, locked } = {}) {
  if (locked) return ["lock", "music"];
  const n = String(name || "").toLowerCase(), hit = LOOKS.find(([re]) => re.test(n));
  return hit ? [hit[1], hit[2]] : ["hash", "ice"];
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
    const next = !newDay && !m.official && !m.gone && !last.gone && last.from === m.from && !m.forwarded && new Date(m.at) - new Date(last.at) < 5 * 60000;
    rows.push({ m, next });
    last = m;
  }
  return rows;
}

export const repliesWords = (n) => `${n} ${n === 1 ? "reply" : "replies"}`;

/* ---------- the words, as they're drawn ---------- */

/* A web address, or null: https only, on a real site name, and never with a name hidden before an @
   ("https://bank.example@elsewhere.example" opens elsewhere). */
export function linkOf(text) {
  let u;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  return u.protocol === "https:" && !u.username && !u.password && !u.port && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(u.hostname) && u.href.length <= 1000 ? u : null;
}
/* What a link shows in a message: where it really goes, shortened. Look-alike letters show as xn--. */
export function linkWords(u) {
  const rest = (u.pathname === "/" ? "" : u.pathname) + (u.search ? "?…" : ""), room = Math.max(8, 42 - u.host.length);
  return u.host + (rest.length > room ? `${rest.slice(0, room - 1)}…` : rest); // the site's name is never cut: its end is what counts
}
/* One line in pieces: { text }, { at, you } or { link }. Only names the server says were really reached are marked. */
export function piecesOf(line, names = [], me = "") {
  const out = [], text = (t) => t && (out.at(-1)?.text != null ? (out.at(-1).text += t) : out.push({ text: t }));
  let from = 0;
  for (const m of String(line).matchAll(/https:\/\/[^\s<>"]+|@[A-Za-z0-9_]{3,20}(?![A-Za-z0-9_])/g)) {
    text(line.slice(from, m.index));
    from = m.index + m[0].length;
    if (m[0][0] === "@") {
      const n = m[0].slice(1).toLowerCase();
      if (names.includes(n) && !/[A-Za-z0-9_.@/-]/.test(line[m.index - 1] || " ")) out.push({ at: n, you: n === String(me).toLowerCase() });
      else text(m[0]);
      continue;
    }
    let tail = /[.,;:!?'")\]}]+$/.exec(m[0])?.[0] || "";
    /* "…/Axel_(jump)" keeps its bracket. */
    const count = (x, c) => x.split(c).length - 1;
    while (tail[0] === ")" && count(m[0].slice(0, m[0].length - tail.length), "(") > count(m[0].slice(0, m[0].length - tail.length), ")")) tail = tail.slice(1);
    const u = linkOf(m[0].slice(0, m[0].length - tail.length));
    if (u) out.push({ link: u }), text(tail);
    else text(m[0]);
  }
  text(line.slice(from));
  return out;
}
/* Lines that start with a bullet or a dash are a list; the rest stay as they were typed. */
const BULLET = /^\s*[•*-]\s+(?=\S)/;
export function blocksOf(words) {
  const out = [];
  for (const line of String(words ?? "").split("\n")) {
    const list = BULLET.test(line), last = out.at(-1);
    if (last && last.list === list) last.lines.push(list ? line.replace(BULLET, "") : line);
    else out.push({ list, lines: [list ? line.replace(BULLET, "") : line] });
  }
  return out;
}

/* ---------- the box's buttons: each takes the words and where the cursor is, and gives both back ---------- */

const lineAt = (t, at) => [at ? t.lastIndexOf("\n", at - 1) + 1 : 0, (t.indexOf("\n", at) + 1 || t.length + 1) - 1];
export const inList = (t, at) => t.slice(...lineAt(t, at)).startsWith("• ");
/* ☰ makes the chosen lines a list, or makes them plain again. */
export function toggleList(t, from, to = from) {
  const a = lineAt(t, from)[0], b = lineAt(t, Math.max(to, from))[1], lines = t.slice(a, b).split("\n"), on = lines.every((l) => l.startsWith("• "));
  const now = lines.map((l) => (on ? l.slice(2) : l.startsWith("• ") ? l : `• ${l}`)).join("\n");
  return { text: t.slice(0, a) + now + t.slice(b), at: Math.max(a, to + now.length - (b - a)) };
}
/* Return inside a list starts the next line of it; on an empty one, it ends the list. */
export function nextLine(t, at) {
  if (!inList(t, at)) return null;
  const [a, b] = lineAt(t, at);
  if (at < a + 2) return null;
  if (t.slice(a, b).trim() === "•") return { text: t.slice(0, a) + t.slice(b), at: a };
  return { text: `${t.slice(0, at)}\n• ${t.slice(at)}`, at: at + 3 };
}
/* Words put in the box where the cursor is, with a space before them if they need one. */
export function putIn(t, from, to, words) {
  const gap = from && !/\s/.test(t[from - 1]) && !t.slice(0, from).endsWith("(") ? " " : "";
  return { text: t.slice(0, from) + gap + words + t.slice(to), at: from + gap.length + words.length };
}

/* Words for what the server said no to. */
const SAY = {
  emojis: "No more emoji fit on this message.",
  slow: "That's a lot of messages at once. Wait a minute, then send again.",
  limit: "That's the most for today. Try again tomorrow.",
  long: `Messages can be up to ${LONGEST} characters.`,
  full: "This thread is full. Start a new message instead.",
  forward: "That message can't be forwarded.",
  signin: "Sign in with your code first.",
  off: "Messages are switched off for now. Your words are still here.",
  signal: "No signal. Your words are still here: try again when you have one.",
  server: "That didn't go through. Your words are still here: try again in a minute.",
  name: "Use 2 to 24 letters, numbers and dashes.",
  taken: "There's already a channel with that name.",
  many: "A club can have up to 50 channels.",
  manylocked: "You can make up to 20 locked channels.",
  word: "Choose a different name for it.",
  mention: "That's a lot of @s for one day. Send it without one, or try tomorrow.",
  official: "The club can post 10 times a day. Send this one as yourself, or try tomorrow.",
  photo: "That picture couldn't be used. Try another one.",
  photos: "Photos aren't switched on.",
  age: "Only members of 18 or over can add a photo.",
  photolimit: "That's the most photos for today. Try again tomorrow.",
  space: "There's no room for more photos right now. You can still send your words.",
};
export const say = (why) => SAY[why] || "You can't write in this chat any more.";
/* The same, for words that were short enough until each @name became a username. */
export const sayTo = (why, typed, sent) => (why === "long" && typed.length <= LONGEST && sent.length > LONGEST ? `That's a little too long with the @ names in it. Take out about ${sent.length - LONGEST} characters.` : say(why));
