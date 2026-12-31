/* Club life's words and sums (0060_club_life.sql, TEAM.md): days, times, hours and minutes, money, and where the page is.
   No page code, so it can be tested. A club's times are the Pacific ones its rink keeps, wherever the phone is. */

export const ZONE = "America/Los_Angeles";
export const KINDS = [
  ["fundraiser", "Fundraisers", "Fundraiser"],
  ["bonding", "Team bonding", "Team bonding"],
  ["registration", "Registration deadlines", "Registration deadline"],
  ["collegiate", "Collegiate", "Collegiate"],
  ["practice", "Team practice", "Practice"],
  ["competition", "Competitions", "Competition"],
  ["other", "Other", "Other"],
];
export const kindWord = (k) => (KINDS.find(([id]) => id === k) || KINDS[6])[2];
export const TERMS = [["autumn", "Autumn"], ["winter", "Winter"], ["spring", "Spring"]];
export const termWord = (t) => (TERMS.find(([id]) => id === t) || ["", ""])[1];

/* ---------- where the page is: #c=club&v=view&id=thing&u=username ---------- */

export const VIEWS = ["calendar", "date", "add-date", "fundraisers", "fundraiser", "make-fundraiser", "came", "hours", "add-hours", "approve", "quarters", "orders", "order", "yours", "run", "build", "attended", "bought", "finish", "board", "person", "board-card", "new-board", "seat", "title", "photo", "letin", "waiting", "people", "club", "history", "practice", "practice-ask", "time-off", "ready", "medal", "leaders", "skater", "look", "ice-check", "practice-goal"];
export function readPlace(hash) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, "")), num = (k) => (/^[1-9][0-9]{0,14}$/.test(q.get(k) || "") ? Number(q.get(k)) : null);
  const m = q.get("m"), u = q.get("u");
  return { club: num("c"), view: VIEWS.includes(q.get("v")) ? q.get("v") : "calendar", id: num("id"), month: /^20\d\d-(0[1-9]|1[0-2])$/.test(m || "") ? m : null, who: /^[a-z0-9_]{3,20}$/.test(u || "") ? u : null };
}
export const placeOf = ({ club, view, id, month, who }) => `#${club ? `c=${club}&` : ""}v=${view}${id ? `&id=${id}` : ""}${month ? `&m=${month}` : ""}${who ? `&u=${who}` : ""}`;

/* ---------- days and times ---------- */

const noon = (iso) => new Date(`${iso}T12:00:00Z`);
const said = (iso, o) => noon(iso).toLocaleDateString("en-US", { timeZone: "UTC", ...o });
export const dayLong = (iso) => said(iso, { weekday: "long", month: "long", day: "numeric" });
export const dayBrief = (iso) => said(iso, { weekday: "short", month: "short", day: "numeric" });
export const dayShort = (iso) => said(iso, { month: "short", day: "numeric" });
export const dayMonth = (iso) => said(iso, { month: "long", day: "numeric" });
export const weekday = (iso) => said(iso, { weekday: "long" });
export const monthWord = (month, today) => said(`${month}-01`, { month: "long", ...(month.slice(0, 4) === String(today).slice(0, 4) ? {} : { year: "numeric" }) });
export function plusDays(iso, n) {
  const d = noon(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysTo = (from, to) => Math.round((noon(to) - noon(from)) / 86400000);
export const plusMonths = (month, n) => {
  const d = noon(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
/* "10 am", "6:30 pm" from the database's "10:00:00"; full keeps the minutes: "10:00". */
export function clock(t, { full = false, half = true } = {}) {
  const [h, m] = String(t).split(":").map(Number);
  return `${h % 12 || 12}${m || full ? `:${String(m).padStart(2, "0")}` : ""}${half ? (h % 24 < 12 ? " am" : " pm") : ""}`;
}
/* "10:00 to 11:00": the short way a list of times is written. */
export const span = (a, b) => `${clock(a, { full: true, half: false })} to ${clock(b, { full: true, half: false })}`;
export const minutesIn = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
/* The days of one thing on the calendar, in words. */
export function whenWords(d) {
  if (d.last_day) return `${daysTo(d.day, d.last_day) === 1 ? `${weekday(d.day)} and ${weekday(d.last_day)}` : `${weekday(d.day)} to ${weekday(d.last_day)}`}, ${dayMonth(d.day)} to ${d.day.slice(0, 7) === d.last_day.slice(0, 7) ? Number(d.last_day.slice(8)) : dayMonth(d.last_day)}`;
  return `${dayLong(d.day)}${d.at ? ` · ${clock(d.at)}${d.until ? ` to ${clock(d.until)}` : ""}` : ""}`;
}

/* A moment as the club's own day and time, and back. The hour that happens twice in November is the second one, as
   in the database (la_at). */
export function placeInTime(moment) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(moment)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export function momentOf(day, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "") || !/^\d{2}:\d{2}/.test(time || "")) return null;
  const want = Date.parse(`${day}T${time.slice(0, 5)}:00Z`);
  if (Number.isNaN(want)) return null;
  for (const off of [8, 7]) {
    const at = want + off * 3600000, p = placeInTime(at);
    if (p.day === day && p.time === time.slice(0, 5)) return new Date(at).toISOString();
  }
  return new Date(want + 8 * 3600000).toISOString(); // the hour March skips: an hour later on the clock
}
export const closesWords = (moment) => {
  const p = placeInTime(moment);
  return `${dayLong(p.day)}, ${clock(p.time)}`;
};
/* "am" never on a line of its own. */
const together = (time) => clock(time).replace(" ", "\u00a0");
/* The same, short enough for one line of the header on a phone. */
export const closesBrief = (moment) => {
  const p = placeInTime(moment);
  return `${dayBrief(p.day)}, ${together(p.time)}`;
};
export const closesShort = (moment, now = Date.now()) => {
  const p = placeInTime(moment);
  return `${daysTo(placeInTime(now).day, p.day) < 7 ? weekday(p.day) : dayLong(p.day)}, ${together(p.time)}`;
};

/* July 1, the day a date's school year starts. */
export const yearStart = (day) => `${day.slice(5, 7) < "07" ? day.slice(0, 4) - 1 : day.slice(0, 4)}-07-01`;
/* The first day volunteer hours can be sent in for: 200 days ago, or the start of the oldest school year still kept. A year's
   hours are kept two months past its end, so late June's can be sent in during July and August (add_hours, 0089). */
export const firstHoursDay = (today) => {
  const july = yearStart(plusDays(today, -60)), back = plusDays(today, -200);
  return july > back ? july : back;
};
/* When each kind of reminder rings (lead_at in the database): 7 in the morning, or on the day itself an hour before
   something that starts before 8. */
export const LEADS = [["week", "A week before", 7], ["day", "The day before", 1], ["morning", "That morning", 0]];
export const morningOf = (day, at) => (at && at.slice(0, 5) < "08:00" ? new Date(Date.parse(momentOf(day, at)) - 3600000).toISOString() : momentOf(day, "07:00"));

/* ---------- a month as six rows at most, Sunday first ---------- */

export function monthDays(month) {
  const first = `${month}-01`, start = plusDays(first, -noon(first).getUTCDay()), last = plusDays(`${plusMonths(month, 1)}-01`, -1), n = Math.ceil((daysTo(start, last) + 1) / 7) * 7;
  return Array.from({ length: n }, (_, i) => plusDays(start, i));
}
export const onDay = (list, day) => list.filter((d) => d.day <= day && (d.last_day || d.day) >= day);

/* ---------- hours and minutes, and money ---------- */

export const hm = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
/* The big number and its word: ["2½", "hours"], ["45", "minutes"], ["1:20", "hours"]. */
const PARTS = { 0: "", 15: "¼", 30: "½", 45: "¾" };
export function hoursBig(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (min > 0 && min < 60) return [String(min), min === 1 ? "minute" : "minutes"];
  return [m in PARTS ? `${h}${PARTS[m]}` : `${h}:${String(m).padStart(2, "0")}`, min === 60 ? "hour" : "hours"];
}
/* The same, short: "2½ h", "45 min", "1:20 h". */
export const hoursShort = (min) => (min > 0 && min < 60 ? `${min} min` : `${hoursBig(min)[0]} h`);
/* "Today", "Tomorrow", "Sat", "Jan 9": a day as short as it can be. */
export function dayNear(day, today) {
  const n = daysTo(today, day);
  return n <= 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? said(day, { weekday: "short" }) : dayShort(day);
}
/* What's typed in the hours and minutes boxes, as minutes, or null. */
export function typedMinutes(h, m) {
  const a = String(h ?? "").trim() || "0", b = String(m ?? "").trim() || "0";
  return /^\d{1,3}$/.test(a) && /^\d{1,2}$/.test(b) && Number(b) < 60 ? Number(a) * 60 + Number(b) : null;
}
export const money = (cents) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
export function typedCents(v) {
  const m = /^\$?\s*(\d{1,4})(?:\.(\d{1,2}))?$/.exec(String(v ?? "").trim());
  return m ? Number(m[1]) * 100 + Number((m[2] || "0").padEnd(2, "0")) : null;
}
export const typedSizes = (v) => [...new Set(String(v ?? "").split(/[,\n]+/).map((s) => s.trim()).filter(Boolean))];

/* How many times and places a new fundraiser makes, or null when its times don't fit. */
export function slotsOf(from, until, each, people) {
  const n = (minutesIn(until) - minutesIn(from)) / each;
  return Number.isInteger(n) && n > 0 && n <= 48 && people > 0 ? { times: n, places: n * people } : null;
}
export const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/* A payment beside what the order comes to now: it may have changed since. */
export const owes = (p) => Math.max(0, p.total - (p.paid || 0));
export const paidWord = (p) => (!owes(p) ? "Yes" : p.paid ? "Part" : "No");
/* The two sums at the top of the purchaser's list. */
export function paidSums(people) {
  const some = people.filter((p) => p.paid), short = people.filter((p) => owes(p));
  return { paid: some.length, paidCents: some.reduce((n, p) => n + p.paid, 0), unpaid: short.length, unpaidCents: short.reduce((n, p) => n + owes(p), 0) };
}
/* Rows as a spreadsheet. A cell that starts like a sum is kept as words, so opening it never runs anything. */
export const csvOf = (rows) => rows.map((r) => r.map((v) => {
  const t = String(v), s = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}).join(",")).join("\r\n");
/* The purchaser's list. */
export function sheetOfOrders(list, people = [], names = new Map()) {
  const paid = new Map(people.map((p) => [p.username, paidWord(p)]));
  return csvOf([["Name", "Skater", "Page", "Item", "Size", "Price", "Paid"], ...list.map((x) => [names.get(x.username) || "", x.username, x.side === "women" ? "Women's" : "Men's", x.name, x.size, (x.cents / 100).toFixed(2), paid.get(x.username) || "No"])]);
}

/* ---------- words for what the database said no to ---------- */

const NO = {
  rink: "That rink isn't on the list any more. Pick another.",
  words: "Choose different words there.", word: "Choose different words there.", long: "Use 120 letters or fewer.", year: "That year's board can't be started now. Open this page again.", kind: "Choose what kind of event it is.", day: "Check the day.", limit: "That's the most for today. Try again tomorrow.",
  past: "That time has passed. Pick a later one.", many: "That's a lot of reminders. Take some off first.", people: "Check how many people, and how long each time is.",
  times: "Those times don't divide evenly. Change when it ends, or how long each time is.", taken: "Someone has already signed up, so the day and times can't change.",
  started: "That time has already started.", name: "Use a name, up to 30 letters.", full: "Someone just took the last spot. Pick another time.",
  minutes: "Check the hours and minutes.", own: "Someone else on the board, or the president, has to approve your own time.", reason: "Give a reason for adding extra time.",
  gone: "Something changed while you were looking. Here it is again.", overlap: "Those days are already in another quarter.", closed: "This order has closed.",
  changed: "The order changed while you were choosing. Look it over again.", empty: "Add at least one item first.", price: "Type a price, like 42 or 42.50.",
  sizes: "Type up to 12 sizes, with commas between them: S, M, L.", ordered: "Someone has already chosen this, so it stays as it is.", pay: "Choose different words for how to pay.",
  photo: "That picture couldn't be used. Try another one.", space: "There's no room for more pictures right now.", age: "Only members of 18 or over can add a picture.", unchecked: "Pictures wait until Skate Lodge has checked your club.",
  waiting: "You have a lot waiting already. Ask the board to look at it first.", busy: "You're already signed up for another fundraiser then.",
  early: "Mark who came once it's over.", late: "It's been more than 14 days, so the list has closed.", small: "Club trophies start once your club has four members.",
  themself: "Someone else on the board has to mark you as there.", ticked: "Someone is already marked as there, so its day and kind can't change.",
  until: "It has to end after it starts.", colour: "Pick one of the colors.", weekly: "An event can come back every week for up to a year, and has to end before the next one starts.",
  signal: "No signal. Try again when you have one.", signin: "Sign in with your code first.",
};
/* An open channel takes messages from four members on (0056). */
export const SMALL_CLUB = "Your club's channels take messages once it has four members.";
export const no = (why) => NO[why] || "That didn't go through. Try again in a minute.";
