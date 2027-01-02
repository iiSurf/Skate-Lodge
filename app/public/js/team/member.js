/* Letting someone in, and changing them later, on one screen (design/practice-leaderboard-4.jpg, the owner's yes 2026-12-30):
   the competition team, practice hours, a position and its jobs, saved together or not at all (save_member, 0102). For the
   president alone, which the database checks. A title is only words: the switches are what give someone a job (0056, 0060). */
import { gameCall } from "../account/auto.js";
import { icon, thing, goIcon } from "../frame/icons.js";
import { isWide } from "../frame/side.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { said, note, words, input, field } from "./parts.js";
import { hoursShort, no } from "./model.js";
import { asked } from "./asked.js";
import { reportOrBlock } from "./more.js";
import { SEATS, OTHER, NO_TITLE } from "./seats.js";

const TITLE_NO = {
  title: "Use 2 to 24 letters, numbers and spaces.",
  kept: "That title is taken: only the club's president can be called President.",
  word: "Choose different words for that title.",
  limit: "That's the most for today. Try again tomorrow.",
  take: "They can't be given that. You can still take a title or a job away.",
  gone: "Something changed while you were looking. Open this page again.",
};
const JOBS = [["board", "heart", "Fundraisers and hours", "On the executive board"], ["purchaser", "wardrobe", "Team orders", null], ["can_lock", "privacy", "Locked channels", null]];
const KEYS = ["title", "on_team", "practice", ...JOBS.map(([k]) => k)];

/* Which tile is theirs: a position's number, a title of their own, or none. */
export const placeNow = (title) => (title ? SEATS.findIndex(([t]) => t === title) + 1 || OTHER : NO_TITLE);
/* What picking a place switches on: the board's own jobs, and that position's. A title of their own, or none, gives and takes nothing. */
export function jobsOf(n) {
  const s = SEATS[n - 1];
  return s ? { board: true, can_lock: true, ...Object.fromEntries(s[2].map((k) => [k, true])) } : {};
}
/* What to save: them as they are this minute, since another device may have changed them, with only what was touched here laid over. */
export function wanted(now, shown, touched) {
  return Object.fromEntries(KEYS.map((k) => [k, k === "title" ? ((touched.has(k) ? shown : now).title || "").replace(/\s+/g, " ").trim() || null : Boolean((touched.has(k) ? shown : now)[k])]));
}

/* The switches for a place: the ones changed by hand stay as they were put, their old place is as it was, and the rest
   are that place's own, so a place tapped on the way to another leaves none of its jobs behind. */
export function jobsAt(base, hand, n) {
  const own = n === placeNow(base.title) ? {} : jobsOf(n);
  return Object.fromEntries(JOBS.map(([k]) => [k, k in hand ? hand[k] : own[k] || base[k]]));
}

let draft = null; // { key, base, v, touched, hand, n, open }: kept while a tablet is turned, and forgotten on any other visit
let going = null, drawn = 0; // a save on its way, which a turned tablet waits for; and which drawing of the screen may save
export const letIn = (t) => screen(t, true);
export const member = (t) => screen(t, false);
async function screen(t, fresh) {
  const again = t.turned || t.same, mine = ++drawn;
  if (!again) draft = null;
  const ended = again && going ? await going : null;
  if (ended?.done) return ended.done(t);
  const [r, p] = await Promise.all([t.call("club_roster"), gameCall("practice_board", { p_club: t.club }).catch(() => null)]);
  if (!r) return;
  const m = (fresh ? r.asks : r.members)?.find((x) => x.username === t.at.who);
  if (r.role !== "admin" || !m || m.me) return t.away();
  const wide = isWide() && !t.sheet, key = `${t.club}:${fresh}:${m.username}`, full = t.who(m.username, t.held.asks?.get(m.username) || m.username), name = t.first(full) || m.username, life = fresh || "board" in m, hours = p?.ok ? p : null;
  const v0 = Object.fromEntries(KEYS.map((k) => [k, m[k] ?? (k === "title" ? null : false)]));
  if (draft?.key !== key) draft = { key, base: { ...v0 }, v: v0, touched: new Set(), hand: {}, n: placeNow(v0.title), open: Boolean(v0.title || JOBS.some(([k]) => v0[k])) };
  const d = draft, msg = said();
  let busy = false;
  const set = (more) => {
    for (const k in more) d.touched.add(k);
    Object.assign(d.v, more);
  };
  const lists = { skating: el("section", "lk-card bd-switches"), jobs: el("section", "lk-card bd-switches") };
  const line = (pic, text, sub, on, run) => {
    const l = el("label", "bd-switch"), i = el("input"), w = el("span", "lk-words");
    i.type = "checkbox";
    i.setAttribute("role", "switch");
    i.checked = on;
    i.disabled = busy;
    i.addEventListener("change", () => (run(i.checked), draw(text)));
    w.append(el("b", null, text), ...(sub ? [el("small", null, sub)] : []));
    l.append(thing(pic, { small: true }), w, i);
    return l;
  };
  const pick = (n) => {
    if (n === d.n) return;
    d.n = n;
    d.open = true;
    const jobs = jobsAt(d.base, d.hand, n);
    for (const k in jobs) if (jobs[k] === d.base[k] && !(k in d.hand)) d.touched.delete(k), (d.v[k] = jobs[k]), delete jobs[k];
    set({ title: n === OTHER ? (placeNow(d.base.title) === OTHER ? d.base.title : "") : SEATS[n - 1]?.[0] || null, ...jobs });
  };
  /* A tile for each position, with a small face for whoever has it. */
  const tiles = (after = () => {}) => {
    const box = el("div", "bd-tiles is-place");
    const tile = (n, pic, text) => {
      const on = n === d.n, b = button(null, "bd-tile", () => busy || (pick(n), after(n), draw(`tile-${n}`))), has = n <= SEATS.length ? r.members.filter((x) => x.title === text && x.username !== m.username) : [];
      b.dataset.k = `tile-${n}`;
      b.disabled = busy;
      b.setAttribute("aria-pressed", String(on));
      b.append(pic ? thing(pic, { cls: "bd-obj" }) : hidden("–", "bd-dash"), el("b", null, text));
      if (on) {
        const ok = hidden("", "bd-ok");
        ok.append(icon("check"));
        b.append(ok);
      } else if (has.length) {
        const f = el("span", "bd-has");
        f.append(...has.slice(0, 2).map((x) => t.head(x)), el("span", "sr", ` ${has.map((x) => t.who(x.username)).join(" and ")} ${has.length === 1 ? "has" : "have"} it now`));
        b.append(f);
      }
      return b;
    };
    box.append(tile(NO_TITLE, null, "None"), ...SEATS.map(([text, pic], i) => tile(i + 1, pic, text)), tile(OTHER, "journal", "Another title"));
    return box;
  };
  const place = el("div", "stack");
  const ownTitle = () => {
    const box = input("text", d.v.title || "", { max: 24 });
    box.addEventListener("input", () => set({ title: box.value }));
    return field("Their title", box);
  };
  function draw(focus = null) {
    lists.skating.replaceChildren(...(life ? [line("trophies", "Competition team", "Volunteer hours too", d.v.on_team, (on) => set({ on_team: on, ...(on && hours && !d.v.practice ? { practice: true } : {}) }))] : []),
      ...(hours ? [line("warmup", "Practice hours", hours.quarter?.practice ? `${hoursShort(hours.quarter.practice)} this ${hours.term}` : "Once the board sets a goal", d.v.practice, (on) => set({ practice: on }))] : []));
    lists.skating.hidden = !(life || hours);
    const jobs = JOBS.filter(([k]) => life || k === "can_lock").map(([k, pic, text, sub]) => line(pic, text, sub, d.v[k], (on) => ((d.hand[k] = on), set({ [k]: on }))));
    if (wide) {
      lists.jobs.replaceChildren(...jobs);
      place.replaceChildren(tiles(), ...(d.n === OTHER ? [ownTitle()] : []));
    } else {
      const at = button(null, "bd-place", () => {
        const s = sheetOf(at, "Position");
        s.fill(el("h2", "ms-more", "Position"), tiles(() => s.close()));
      });
      at.append(el("span", null, "Position"), el("b", null, d.n === OTHER ? "Another title" : d.v.title || "None"), goIcon());
      at.disabled = busy;
      lists.jobs.replaceChildren(line("friends", "Position and jobs", "For the executive board", d.open, (on) => {
        d.open = on;
        d.hand = {};
        if (on) return;
        d.n = NO_TITLE;
        d.hand = { board: false, purchaser: false, can_lock: false };
        set({ title: null, ...d.hand });
      }), ...(d.open ? [at, ...(d.n === OTHER ? [ownTitle()] : []), ...jobs] : []));
    }
    if (focus) (document.querySelector(`${t.sheet ? "dialog" : "#view"} [data-k="${focus}"]`) || [...lists.skating.querySelectorAll("label"), ...lists.jobs.querySelectorAll("label")].find((l) => l.textContent.startsWith(focus))?.querySelector("input"))?.focus({ preventScroll: true });
  }
  const rest = (on) => {
    busy = on;
    for (const b of [yes, nope]) if (b) b.disabled = on;
    draw();
  };
  const done = (text) => (to) => (fresh ? to.go("waiting", null, text) : to.leave(`/club#roster=${to.club}`));
  /* Said on the screen that is showing when it ends: the tablet may have been turned meanwhile. */
  const finish = async (run) => {
    if (busy || going || mine !== drawn) return;
    msg.textContent = "";
    rest(true);
    going = run();
    const end = await going.catch(() => ({ words: no() }));
    going = null;
    if (end.done) return (draft = null), end.done(t);
    rest(false);
    msg.textContent = end.words;
  };
  /* Everything rests while it goes, so what is saved is what was on the page when it was asked for. */
  async function send() {
    if (d.n === OTHER && !(d.v.title || "").trim()) return void (msg.textContent = TITLE_NO.title);
    await finish(save);
    if (yes.isConnected) yes.focus({ preventScroll: true });
  }
  async function save() {
    const by = fresh ? r : await gameCall("club_roster", { p_club: t.club }).catch(() => null), now = fresh ? {} : by?.ok && by.role === "admin" ? by.members.find((x) => x.username === m.username) : null;
    const w = now && wanted(now, d.v, d.touched);
    const a = !by?.ok ? null : !now ? { ok: false, why: "gone" } : await gameCall("save_member", { p_club: t.club, p_username: m.username, p_new: fresh, p_team: w.on_team, p_practice: w.practice, p_title: w.title, p_board: w.board, p_purchaser: w.purchaser, p_lock: w.can_lock }).catch(() => null);
    /* An answer that was lost on the way: trying again finds them in the club already. */
    const inNow = fresh && d.lost && a?.why === "gone" && (await gameCall("club_roster", { p_club: t.club }).catch(() => null))?.members?.some((x) => x.username === m.username);
    if (a?.ok || inNow) return await t.fresh(), { done: done(`${full} is in the club now.`) };
    d.lost ||= !a || Boolean(a.error);
    return { words: TITLE_NO[a?.why] || no(a?.why) };
  }
  const yes = button(fresh ? "Let in" : "Save", "btn", send);
  const nope = fresh && button("Say no", "btn btn--plain", () => finish(async () => {
    const a = await gameCall("decide_asks", { p_club: t.club, p_yes: [], p_no: [m.username] }).catch(() => null);
    return a?.ok ? { done: done("Done. They aren't told.") } : { words: no(a?.why) };
  }));
  const sure = el("div", "mb-sure"), who = el("div", "mb-who"), names = el("div");
  sure.append(...(nope ? [nope] : []), yes);
  names.append(el("h2", null, full), el("small", null, fresh ? [full === m.username ? "No name given" : m.username, asked(m.at, t.today())].join(", ") : full === m.username ? "" : m.username));
  who.append(t.head(m), names);
  draw();
  if (ended) msg.textContent = ended.words;
  /* A yes or a no waiting to be tapped is for someone who may be gone from the list now, so it goes back to it. */
  const report = reportOrBlock(t, m, { president: true, done: (what) => (what !== "block" ? null : fresh || t.sheet ? t.go("waiting") : t.leave(`/club#roster=${t.club}`)), down: () => who.querySelector(".pd-photo")?.remove() });
  const under = note(fresh ? "Only let in people you know. They aren't told if you say no. Change these any time." : "Change these any time.");
  if (wide) {
    const all = el("div", "bd-title is-member"), left = el("div", "mb-left"), side = el("div", "stack bd-jobs"), mid = el("div");
    left.append(who, sure, msg, under, report);
    mid.append(el("h2", "bd-h", "Position"), place);
    side.append(...(lists.skating.hidden ? [] : [el("h2", "bd-h", "Skating"), lists.skating]), el("h2", "bd-h", "Jobs"), lists.jobs);
    all.append(left, mid, side);
    return t.draw({ title: fresh ? "Let in" : `${name}'s place in the club`, scene: "member", back: fresh ? "waiting" : null, left: [all] });
  }
  t.draw({ title: fresh ? "Let in" : `${name}'s place`, scene: "member", back: fresh ? "waiting" : null, left: [who, lists.skating, lists.jobs, sure, msg, under, report] });
}
