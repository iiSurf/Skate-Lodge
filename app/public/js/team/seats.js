/* The executive board's positions (the owner, 2026-12-26), voted in each year, and where each stands on the ice
   (design/our-board-2.jpg). Every club is offered the same ones, and any other title can be typed. Plain facts only. */

/* [title, its small object (css/frame.css, data-pic), the jobs picking it switches on besides the board's own, how many]. */
export const SEATS = [
  ["VP of Internal Affairs", "friends", [], 1],
  ["VP of Operations", "practice", [], 1],
  ["Treasurer", "skill", [], 1],
  ["Co-Fundraiser", "bake", ["purchaser"], 2],
  ["Social Media Chair", "jumplab", [], 1],
  ["Activities Chair", "ice", [], 1],
  ["Recreational Team Chair", "skates", [], 1],
];
export const POSITIONS = Object.fromEntries(SEATS.map(([t, , jobs]) => [t, jobs]));
/* Past the positions, in the title menu's address: a title of their own, and no title at all. */
export const OTHER = SEATS.length + 1;
export const NO_TITLE = SEATS.length + 2;
export const picOf = (p) => (p.president ? "star" : SEATS.find(([t]) => t === p.title)?.[1] || "heart");
export const titleOf = (p) => (p.president ? "President" : p.title || "Executive board");
/* 2026: "2026 to 2027". */
export const yearsOf = (y) => (y ? `${y} to ${y + 1}` : null);

/* My own place on a club's executive board: the first club that says so. */
export function seatOf(clubs, lives) {
  const i = clubs.findIndex((_, k) => lives[k]?.ok && lives[k].seat);
  return i < 0 ? null : { ...lives[i].seat, club: clubs[i].id };
}

export const YEARS = [["freshman", "Freshman"], ["sophomore", "Sophomore"], ["junior", "Junior"], ["senior", "Senior"], ["masters", "Master's"], ["phd", "PhD"]];
export const yearWord = (y) => YEARS.find(([k]) => k === y)?.[1] || null;
export const kindWords = (k) => (k === "memory" ? "Favorite team memory" : "Fun fact");

const isVP = (p) => /^(vp|vice president)\b/i.test(p.title || "");
const rank = (p) => {
  const i = SEATS.findIndex(([t]) => t === p.title);
  return i < 0 ? SEATS.length + (p.title ? 0 : 1) : i;
};
/* Who has none yet, for the president: one for each place still open. */
export function openSeats(people) {
  return SEATS.flatMap(([title, , , most], i) => Array(Math.max(0, most - people.filter((p) => p.title === title).length)).fill({ open: i + 1, title }));
}
/* Steps of ice: the president in the middle with a vice president on each side, then everyone else. mid: the first three below
   are the Treasurer and two of one other title, so a phone puts the Treasurer between the two (they stand on one level). */
export function stepsOf(people, open = []) {
  const all = [...people, ...open], boss = all.filter((p) => p.president).slice(0, 1), rest = all.filter((p) => !p.president);
  const vps = rest.filter(isVP).sort((a, b) => rank(a) - rank(b)).slice(0, 2);
  const below = rest.filter((p) => !vps.includes(p)).map((p, i) => [p, i]).sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([p]) => p);
  return { top: [vps[0] || null, boss[0] || null, vps[1] || null], below, mid: below.length > 2 && below[0].title === "Treasurer" && below[1].title === below[2].title };
}

/* ---------- a new board ---------- */

/* The rows of the list: the president, every place, then anyone else on the board with a title of their own. who: a username or null. */
export function draftOf(people, members = []) {
  /* Someone with a place's title whose board job is off still has that place when nobody else does, or it said "Open" (the sweep,
     2026-12-26). They are never one more row: Start would have given them the board's jobs with nobody asked. */
  const spare = members.filter((m) => m.role !== "admin" && !people.some((p) => p.username === m.username));
  const left = people.filter((p) => !p.president), rows = [{ title: "President", president: true, who: people.find((p) => p.president)?.username || null }];
  for (const [title, , jobs, most] of SEATS) {
    for (let i = 0; i < most; i++) {
      const from = left.some((p) => p.title === title) ? left : spare, at = from.findIndex((p) => p.title === title), p = at < 0 ? null : from.splice(at, 1)[0];
      rows.push({ title, who: p?.username || null, purchaser: p ? Boolean(p.purchaser) : jobs.includes("purchaser") });
    }
  }
  return [...rows, ...left.filter((p) => p.title).map((p) => ({ title: p.title, who: p.username, purchaser: Boolean(p.purchaser), extra: true }))];
}
/* Someone has one place: picked for another, they leave the first. A place someone new takes gets that position's usual jobs. */
export function seat(rows, i, who) {
  return rows.map((r, k) => (k === i ? { ...r, who, ...(who !== r.who && !r.president ? { purchaser: (POSITIONS[r.title] || []).includes("purchaser") } : {}) } : who && r.who === who ? { ...r, who: null } : r));
}
export const listOf = (rows) => rows.filter((r) => r.who).map((r) => (r.president ? { username: r.who, president: true } : { username: r.who, title: r.title, purchaser: Boolean(r.purchaser) }));
