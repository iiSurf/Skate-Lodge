/* The club's calendar on Home (design/club-calendar.jpg, screens 1 and 3, the owner's yes 2026-12-29): the same calendar as the club's
   own page (team/grid.js), with what's coming up beside it, your own ice in that list. In more than one club, their events together.
   Everyone in the club reads it; the pencil and the bin are the president's alone, and the database decides that. */
import { askOnce } from "../frame/side.js";
import { gameCall } from "../account/auto.js";
import { el } from "../messages/el.js";
import { placeInTime, placeOf, KINDS } from "../team/model.js";
import { makeCalendar, keyOf } from "../team/grid.js";
import { eventSheet } from "../team/event.js";
import { isWide } from "../frame/side.js";
import { asEvent } from "../team/mine.js";

const today = () => placeInTime(Date.now()).day;
let cal = null, shownFor = "", ice = { sessions: [], rinks: new Map() }, can = new Map(), fresh = false;

/* Every club's events for these days, or null when none of them answered; [] with none: true when club life is switched off. */
export async function askAll(clubs, from, to, ms) {
  const all = await Promise.all(clubs.map(({ id }) => askOnce(`cal${id}|${from}|${to}`, () => gameCall("club_calendar", { p_club: id, p_from: from, p_to: to }), ms).catch(() => null)));
  if (!all.some((r) => r?.ok)) return all.every((r) => r && !r.error) ? { none: true } : null;
  all.forEach((r, i) => r?.ok && can.set(clubs[i].id, Boolean(r.can_edit)));
  return { rows: all.flatMap((r, i) => (r?.ok ? r.days.map((d) => ({ ...d, club: clubs[i].id })) : [])) };
}
/* clubs: [{ id, name }]. rows: this month's events, just asked for or as this tab last had them. comingUp: home/club.js. */
export function showCalendar(box, clubs, rows, comingUp) {
  const key = `${clubs.map((c) => c.id).join()} ${today()}`;
  if (cal && shownFor === key) return void cal.load();
  shownFor = key;
  const open = el("a", "cal-pill", "Open"), names = new Map(clubs.map((c) => [c.id, c.name]));
  open.href = `/team${placeOf({ club: clubs[0].id, view: "calendar" })}`;
  open.setAttribute("aria-label", "Open the club's calendar");
  cal = makeCalendar({
    today, tail: open, start: { rows },
    async ask(from, to) {
      const r = await askAll(clubs, from, to, fresh ? { ms: 0 } : {});
      return r?.rows || null;
    },
    open: (d, from) => eventSheet(d, from, {
      can: can.get(d.club), today: today(), club: clubs.length > 1 ? names.get(d.club) : null, href: (view, id) => `/team${placeOf({ club: d.club, view, id })}`,
      changed: () => ((fresh = true), cal.load().finally(() => (fresh = false))),
    }),
    soon: (all) => comingUp({ ice: ice.sessions, rinks: ice.rinks, club: { coming: all }, today: today(), most: isWide() ? 7 : 4 }).map((r) => r.d || asEvent(r.s, r.small)),
  });
  box.replaceChildren(cal.box, keyOf(KINDS.map(([k, name]) => [k, name])));
  box.hidden = false;
}
export function iceIs(sessions, rinks) {
  ice = { sessions, rinks };
  cal?.list();
}
export function gone() {
  [cal, shownFor, can] = [null, "", new Map()];
}
