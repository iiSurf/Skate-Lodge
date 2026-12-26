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

/* What is being changed, so turning a tablet (one page to two steps, or back) keeps it: nothing else brings it back. */
let draft = null;
/* What to save: what was changed here, over how things are by now, since they may have changed on another device meanwhile.
   was: as this page loaded; now: as it is; title and jobs: what the page shows. */
export function newest(was, now, title, jobs) {
  return { title: (title || null) === (was.title || null) ? now.title || null : title || null, jobs: Object.fromEntries(JOBS.map(([k]) => [k, Boolean(jobs[k]) === Boolean(was[k]) ? Boolean(now[k]) : Boolean(jobs[k])])) };
}

export async function titleMenu(t) {
  const r = await t.call("club_roster");
  if (!r) return;
  const m = r.members.find((x) => x.username === t.at.who);
  if (r.role !== "admin" || !m || m.me) return t.away();
  const full = t.who(m.username), name = t.first(full) || m.username, theirs = `${name}'s`, life = "board" in m;
  let n = t.at.id >= 1 && t.at.id <= NO_TITLE ? t.at.id : null, own = placeNow(m) === OTHER ? m.title : "", jobs, asIs = false;
  const wide = isWide(), key = `${t.club}:${m.username}`, boxes = {};
  /* "Only their jobs", and a computer's page before a tile is tapped: the title they have by now, and their jobs as they are. */
  if (n === NO_TITLE || (wide && !n)) (n = placeNow(m) || NO_TITLE), (asIs = true);
  const title = () => (n === NO_TITLE ? "" : n === OTHER ? own.replace(/\s+/g, " ").trim() : SEATS[n - 1]?.[0] || "");
  const rib = el("span", "bd-rib"), tiles = el("div", "bd-tiles"), side = el("div", "stack bd-jobs"), msg = said(), save = button("", "btn sf-wide", () => send(title(), save));
  const pick = (k) => {
    if (!wide) return t.go("title", k, null, null, m.username);
    asIs = k === n; // tapped again: back to how it was
    n = asIs ? placeNow(m) || NO_TITLE : k;
    history.replaceState(null, "", t.href("title", asIs ? null : k, null, m.username));
    drawTiles();
    drawJobs();
    if (k === OTHER) side.querySelector("input")?.focus();
  };
  const tile = (k, pic, text) => {
    const on = k === n || (!n && k === placeNow(m)), b = button(null, "bd-tile", () => pick(k)), has = k <= SEATS.length ? r.members.filter((x) => x.title === text && x.username !== m.username) : [];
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
    rib.classList.toggle("is-none", !(now || (n !== NO_TITLE && m.title)));
    save.textContent = now && now !== m.title ? `Make ${name} ${now}` : "Save";
  };
  function drawJobs() {
    const keep = draft?.key === key && draft.n === n && draft.wide !== wide;
    jobs = keep ? draft.jobs : jobsFor(m, n, asIs);
    if (keep) own = draft.own;
    draft = { key, n, wide, own, jobs };
    const list = el("section", "lk-card bd-switches"), typed = el("label", "field"), box = el("input");
    for (const [k, pic, text, sub] of JOBS) {
      if (!life && k !== "can_lock") continue;
      const l = el("label", "bd-switch"), i = el("input"), w = el("span", "lk-words");
      i.type = "checkbox";
      i.setAttribute("role", "switch");
      i.checked = jobs[k];
      boxes[k] = i;
      i.addEventListener("change", () => (jobs[k] = i.checked));
      w.append(el("b", null, text), el("small", null, sub));
      l.append(thing(pic, { small: true }), w, i);
      list.append(l);
    }
    box.type = "text";
    box.maxLength = 24;
    box.autocomplete = "off";
    box.value = own;
    box.addEventListener("input", () => ((own = draft.own = box.value), words()));
    box.addEventListener("keydown", (e) => e.key === "Enter" && !e.isComposing && save.click());
    typed.append(el("span", null, "Their title"), box);
    msg.textContent = "";
    side.replaceChildren(...(n === OTHER ? [typed] : []), el("h2", "bd-h", `${theirs} jobs`), list, msg, save, ...(m.title ? [button("Take the title away", "btn btn--plain sf-wide", (e) => {
      if (n !== placeNow(m) || (!asIs && m.board === false)) (n = placeNow(m)), (asIs = true), drawTiles(), drawJobs(); // a place only looked at gives no job
      return send("", e.currentTarget);
    })] : []), el("p", "note bd-mid", "Change these any time."));
    words();
  }
  /* Two saves, the title then the jobs: if the second doesn't go through, trying again sends only that. */
  async function send(now, from) {
    if (from.disabled) return;
    if (n === OTHER && !now && from === save) return (msg.textContent = TITLE_NO.title), side.querySelector("input")?.focus();
    from.disabled = true;
    msg.textContent = "";
    const by = await gameCall("club_roster", { p_club: t.club }).catch(() => null), them = by?.ok && by.role === "admin" ? by.members.find((x) => x.username === m.username) : null;
    if (!them) {
      from.disabled = false;
      return (msg.textContent = by?.ok ? "Something changed while you were looking. Open this page again." : "That didn't go through. Try again in a minute.");
    }
    const want = newest(m, them, now, jobs), mine = want.jobs, same = (now || "") === (m.title || "");
    Object.assign(m, them);
    Object.assign(jobs, mine);
    for (const k in boxes) boxes[k].checked = jobs[k];
    if (same) now = want.title || "";
    let a = (now || null) === (m.title || null) && mine.can_lock === Boolean(m.can_lock) ? { ok: true } : await gameCall("set_title", { p_club: t.club, p_username: m.username, p_title: now, p_can_lock: mine.can_lock }).catch(() => null);
    if (a?.ok) [m.title, m.can_lock] = [now || null, mine.can_lock];
    if (a?.ok && life && ["board", "purchaser", "on_team"].some((k) => mine[k] !== Boolean(m[k]))) a = await gameCall("set_jobs", { p_club: t.club, p_username: m.username, p_board: mine.board, p_purchaser: mine.purchaser, p_team: mine.on_team }).catch(() => null);
    from.disabled = false;
    if (!a?.ok) {
      /* The title went and the jobs didn't: Save sends only the jobs now, and never gives the title back. */
      if (from !== save && !m.title) {
        (n = NO_TITLE), (asIs = true), (own = "");
        drawTiles();
        words();
        from.remove();
        save.focus({ preventScroll: true });
      }
      return (msg.textContent = TITLE_NO[a?.why] || "That didn't go through. Try again in a minute.");
    }
    draft = null;
    if (!life) return location.assign("/club#roster"); // the board's page is part of club life, which is switched off
    t.go("board", null, now ? `${full} is ${now}.` : `${full}: saved.`);
  }
  const face = el("div", "bd-face is-small"), first = !wide && !n;
  face.append(t.head(m), rib);
  words();
  if (!first) drawJobs();
  drawTiles();
  const jobsOnly = button("Only their jobs", "btn btn--plain sf-wide", () => pick(NO_TITLE));
  const both = el("div", "bd-title"), me = el("div", "bd-left");
  if (wide) {
    me.append(face, el("b", null, full));
    me.append(rib);
    both.append(me, tiles, side);
  }
  t.draw({ title: `${theirs} position`, scene: "show", back: first || wide ? "/club#roster" : ["title", null, null, m.username], hero: [beams(), ...(wide ? [] : [face])], left: wide ? [both] : first ? [tiles, jobsOnly] : [side] });
}
