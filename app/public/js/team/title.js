/* Title and jobs, for the president (design/title-menu.jpg, the owner's yes 2026-12-26): a tile for each position with a small face
   for whoever has it, then its jobs as switches. On a phone they are two steps; a computer shows both. A title is only words:
   the switches are what give someone a job (0056, 0060). */
import { gameCall } from "../account/auto.js";
import { icon, thing } from "../frame/icons.js";
import { isWide } from "../frame/side.js";
import { el, button, hidden } from "../messages/el.js";
import { said } from "./parts.js";
import { beams } from "./board.js";
import { SEATS, OTHER, NO_TITLE } from "./seats.js";

const TITLE_NO = {
  title: "Use 2 to 24 letters, numbers and spaces.",
  kept: "That title is taken: only the club's president can be called President.",
  word: "Choose different words for that title.",
  limit: "That's the most for today. Try again tomorrow.",
  take: "They can't be given that. You can still take a title or a job away.",
};
const JOBS = [["board", "heart", "Fundraisers and hours", "On the executive board"], ["purchaser", "wardrobe", "Team orders", "Runs them"], ["can_lock", "privacy", "Locked channels", "Can make them"], ["on_team", "trophies", "Competition team", "Has hours to do each quarter"]];

/* What picking a place switches on, over what they already have: the board's own jobs, and that position's. Picking the one they
   have does it too when their board job is off. asIs: nothing was picked, only their jobs are being looked at. */
export function jobsFor(m, n, asIs = false) {
  const now = Object.fromEntries(JOBS.map(([k]) => [k, Boolean(m[k])])), s = SEATS[n - 1];
  return s && !asIs && (s[0] !== m.title || m.board === false) ? { ...now, board: true, can_lock: true, ...Object.fromEntries(s[2].map((k) => [k, true])) } : now;
}
/* Which tile is theirs now. */
export const placeNow = (m) => (m.title ? SEATS.findIndex(([t]) => t === m.title) + 1 || OTHER : null);

/* What to save. base: them as this page was first drawn; now: them this minute, since another device may have changed them
   meanwhile; title, n and asIs: what the page shows; hand: the switches changed by hand. A title that wasn't changed here, and
   every switch nobody touched, stay as they are by now. away: the title goes, and a place only looked at gives no job. */
export function wanted({ base, now, title, n, asIs, hand, away = false }) {
  const same = !away && (title || null) === (base.title || null), moved = same && (now.title || null) !== (base.title || null);
  return { title: away ? null : same ? now.title || null : title || null, moved, jobs: { ...jobsFor(now, n, asIs || away || moved), ...hand } };
}

/* What is being changed: { key, n, asIs, own, hand, asked, tried, saving, turning, base }. asked: jobs a save that didn't go through still has to
   give; tried: what a save sent that was never answered, so it isn't taken for another device's change; saving: a save on its way, which
   ends with its words, or why not; turning: the page is being drawn again, and the old one can't save any more. Turning a tablet (one page to two steps, or back) draws the page again and
   keeps it; any other visit starts afresh. */
let draft = null;
const AGAIN = "That didn't go through. Try again in a minute.";
export async function titleMenu(t) {
  if (!t.turned) draft = null; // what was left without saving is gone
  if (draft) draft.turning = true;
  /* Turned while a save was on its way: how it ended is said here, since the page that asked is gone. */
  const ended = t.turned && draft?.key === `${t.club}:${t.at.who}` ? await draft.saving : null;
  if (ended && !ended.why) return ended.go(t);
  const r = await t.call("club_roster");
  if (!r) return;
  let m = r.members.find((x) => x.username === t.at.who);
  if (r.role !== "admin" || !m || m.me) return t.away();
  const full = t.who(m.username), name = t.first(full) || m.username, theirs = `${name}'s`, life = "board" in m, wide = isWide(), key = `${t.club}:${m.username}`, boxes = {};
  const atNow = () => placeNow(m) || NO_TITLE, theirOwn = () => (placeNow(m) === OTHER ? m.title : "");
  let d = t.turned && draft?.key === key ? draft : null;
  /* No place picked, or only looked at and back on a phone's first step: nothing to keep. */
  const still = () => d.asIs && !d.asked && !Object.keys(d.hand).length && d.own === (placeNow(d.base) === OTHER ? d.base.title : "");
  if (d && (!d.n || (!wide && !t.at.id && still()))) d = null;
  if (!d) {
    d = { key, n: t.at.id >= 1 && t.at.id <= NO_TITLE ? t.at.id : null, asIs: false, own: theirOwn(), hand: {}, asked: null, tried: null, saving: null, turning: false, base: { ...m } };
    /* "Only their jobs", and a computer's page before a tile is tapped: the title they have by now, and their jobs as they are. */
    if (d.n === NO_TITLE || (wide && !d.n)) (d.n = atNow()), (d.asIs = true);
  }
  /* Kept, with their own title and nothing typed: the title they have by now. */
  else if (d.asIs && d.own === (placeNow(d.base) === OTHER ? d.base.title : "")) (d.n = atNow()), (d.own = theirOwn()), (d.base = { ...d.base, title: m.title });
  draft = d;
  d.turning = false;
  let busy = false;
  const title = () => (d.n === NO_TITLE ? "" : d.n === OTHER ? d.own.replace(/\s+/g, " ").trim() : SEATS[d.n - 1]?.[0] || "");
  const rib = el("span", "bd-rib"), tiles = el("div", "bd-tiles"), side = el("div", "stack bd-jobs"), msg = said(), save = button("", "btn sf-wide", () => send(save));
  const pick = (k) => {
    if (busy) return; // what was asked for is on its way
    if (!wide) return t.go("title", k, null, null, m.username);
    d.asked = null; // another place has its own jobs
    d.asIs = k === d.n && !d.asIs; // tapped again: back to how it was
    d.n = d.asIs ? atNow() : k;
    if (d.asIs) d.own = theirOwn();
    history.replaceState(null, "", t.href("title", d.asIs ? null : k, null, m.username));
    drawTiles();
    drawJobs();
    if (d.n === OTHER && !d.asIs) side.querySelector("input")?.focus();
  };
  const tile = (k, pic, text) => {
    const on = k === d.n || (!d.n && k === placeNow(m)), b = button(null, "bd-tile", () => pick(k)), has = k <= SEATS.length ? r.members.filter((x) => x.title === text && x.username !== m.username) : [];
    b.dataset.k = k;
    b.setAttribute("aria-pressed", String(on));
    b.append(thing(pic, { cls: "bd-obj" }), el("b", null, text));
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
  function drawTiles() {
    const at = tiles.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    tiles.replaceChildren(...SEATS.map(([text, pic], i) => tile(i + 1, pic, text)), tile(OTHER, "journal", "Another title"));
    tiles.querySelector(`[data-k="${at}"]`)?.focus({ preventScroll: true });
  }
  const words = () => {
    const now = title();
    rib.textContent = now || m.title || "Member";
    rib.classList.toggle("is-none", !(now || (d.n !== NO_TITLE && m.title)));
    save.textContent = now && now !== m.title ? `Make ${name} ${now}` : "Save";
  };
  function drawJobs() {
    const jobs = { ...jobsFor(m, d.n, d.asIs), ...d.asked, ...d.hand }, list = el("section", "lk-card bd-switches"), typed = el("label", "field"), box = el("input");
    for (const [k, pic, text, sub] of JOBS) {
      if (!life && k !== "can_lock") continue;
      const l = el("label", "bd-switch"), i = el("input"), w = el("span", "lk-words");
      i.type = "checkbox";
      i.setAttribute("role", "switch");
      i.checked = jobs[k];
      boxes[k] = i;
      i.addEventListener("change", () => (d.hand[k] = i.checked));
      w.append(el("b", null, text), el("small", null, sub));
      l.append(thing(pic, { small: true }), w, i);
      list.append(l);
    }
    box.type = "text";
    box.maxLength = 24;
    box.autocomplete = "off";
    box.value = d.own;
    box.addEventListener("input", () => ((d.own = box.value), words()));
    box.addEventListener("keydown", (e) => e.key === "Enter" && !e.isComposing && save.click());
    typed.append(el("span", null, "Their title"), box);
    msg.textContent = "";
    side.replaceChildren(...(d.n === OTHER ? [typed] : []), el("h2", "bd-h", `${theirs} jobs`), list, msg, save, ...(m.title ? [button("Take the title away", "btn btn--plain sf-wide", (e) => send(e.currentTarget, true))] : []), el("p", "note bd-mid", "Change these any time."));
    words();
  }
  /* Two saves, the title then the jobs: if the second doesn't go through, trying again sends only that. Everything rests while they go,
     so what is saved is what was on the page when it was asked for. */
  async function send(from, away = false) {
    if (busy || d.turning) return;
    const now = title(), rest = (on) => {
      busy = on;
      for (const x of side.querySelectorAll("input, button")) x.disabled = on;
    };
    if (d.n === OTHER && !now && !away) return (msg.textContent = TITLE_NO.title), side.querySelector("input")?.focus();
    msg.textContent = "";
    rest(true);
    let end;
    d.saving = new Promise((done) => (end = (how) => ((d.saving = null), done(how))));
    const by = await gameCall("club_roster", { p_club: t.club }).catch(() => null), them = by?.ok && by.role === "admin" ? by.members.find((x) => x.username === m.username) : null;
    const no = (why) => {
      rest(false);
      (from.isConnected ? from : save).focus({ preventScroll: true });
      msg.textContent = why;
      end({ why });
    };
    if (!them) return no(by?.ok ? "Something changed while you were looking. Open this page again." : AGAIN);
    /* A save that was never answered may have gone through: what it changed is this page's own, and a changed mind changes it back. */
    const seen = { ...jobsFor(m, d.n, d.asIs), ...d.asked, ...d.hand }, own = {};
    if (d.tried && !away) {
      if ((them.title || null) === d.tried.title) d.base = { ...d.base, title: them.title };
      for (const k in boxes) if (Boolean(them[k]) === d.tried.jobs[k]) own[k] = seen[k];
    }
    const want = wanted({ base: d.base, now: them, title: now, n: d.n, asIs: d.asIs, hand: away ? d.hand : { ...own, ...d.asked, ...d.hand }, away }), { jobs } = want;
    m = { ...them };
    let a = want.title === (m.title || null) && jobs.can_lock === Boolean(m.can_lock) ? { ok: true } : await gameCall("set_title", { p_club: t.club, p_username: m.username, p_title: want.title || "", p_can_lock: jobs.can_lock }).catch(() => null);
    if (a?.ok) [m.title, m.can_lock] = [want.title, jobs.can_lock];
    if (a?.ok && life && ["board", "purchaser", "on_team"].some((k) => jobs[k] !== Boolean(m[k]))) a = await gameCall("set_jobs", { p_club: t.club, p_username: m.username, p_board: jobs.board, p_purchaser: jobs.purchaser, p_team: jobs.on_team }).catch(() => null);
    if (!a?.ok) {
      if (!a || a.error) d.tried = { title: want.title, jobs };
      const settled = (m.title || null) === want.title;
      /* The jobs asked for are kept, so trying again gives every one that was shown, also when the title was saved and only its answer lost. */
      if (settled || !away) d.asked = { ...(away ? null : d.asked), ...Object.fromEntries(Object.keys(boxes).filter((k) => jobs[k] !== Boolean(them[k])).map((k) => [k, jobs[k]])) };
      /* The title is settled, here or on another device: Save sends only the jobs, and never an older title. */
      if (settled) d.base = { ...m };
      if (settled && (away || want.moved)) {
        (d.n = atNow()), (d.asIs = true), (d.own = theirOwn());
        drawTiles();
        drawJobs();
      }
      return no(TITLE_NO[a?.why] || AGAIN);
    }
    if (draft === d) draft = null;
    /* The board's page is part of club life, which may be switched off. */
    const go = (x) => (life ? x.go("board", null, want.title ? `${full} is ${want.title}.` : `${full}: saved.`) : x.leave(`/club#roster=${x.club}`));
    end({ go });
    go(t);
  }
  const face = el("div", "bd-face is-small"), first = !wide && !d.n;
  face.append(t.head(m), rib);
  words();
  if (!first) drawJobs();
  drawTiles();
  const jobsOnly = button("Only their jobs", "btn btn--plain sf-wide", () => pick(NO_TITLE)), both = el("div", "bd-title"), me = el("div", "bd-left");
  if (wide) {
    me.append(face, el("b", null, full));
    me.append(rib);
    both.append(me, tiles, side);
  }
  t.draw({ title: `${theirs} position`, scene: "show", back: first || wide ? `/club#roster=${t.club}` : ["title", null, null, m.username], hero: [beams(), ...(wide ? [] : [face])], left: wide ? [both] : first ? [tiles, jobsOnly] : [side] });
  if (ended?.why) first ? t.say(ended.why) : (msg.textContent = ended.why);
}
