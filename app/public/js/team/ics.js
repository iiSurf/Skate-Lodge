/* A club's dates as a calendar file (.ics), for the link a phone's calendar follows (api/club-dates.js) and for one date added by
   itself. What, when and where, and nothing else: never the details, who signed up, or a reminder. No page code. */
import { icsText, fold } from "../ice.js";
import { momentOf, placeInTime, plusDays, clock } from "./model.js";

/* A time as the club's own clock, so a phone doesn't show it a second time in GMT. The hour that happens twice in November is
   given as an exact moment instead, since the clock alone can't say which one. */
const when = (name, day, time) => {
  const [d, t] = /^24:/.test(time) ? [plusDays(day, 1), "00:00"] : [day, time]; // a fundraiser may end at midnight
  const at = momentOf(d, t), p = placeInTime(at), before = placeInTime(Date.parse(at) - 3600000);
  if (before.day === p.day && before.time === p.time) return `${name}:${at.replace(/[-:]|\.\d+/g, "")}`;
  return `${name};TZID=America/Los_Angeles:${plain(p.day)}T${p.time.replace(":", "")}00`;
};
const plain = (iso) => iso.replaceAll("-", "");

/* The club's time zone. It is there even when the calendar has nothing on it, since a calendar file must hold at least one
   thing: so an ended link reads as empty and not as broken. */
const PACIFIC = ["BEGIN:VTIMEZONE", "TZID:America/Los_Angeles", "BEGIN:DAYLIGHT", "DTSTART:20070311T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "TZOFFSETFROM:-0800", "TZOFFSETTO:-0700", "TZNAME:PDT", "END:DAYLIGHT",
  "BEGIN:STANDARD", "DTSTART:20071104T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "TZOFFSETFROM:-0700", "TZOFFSETTO:-0800", "TZNAME:PST", "END:STANDARD", "END:VTIMEZONE"];

/* rows: as club_days gives them. now is only for the stamp every event carries. */
export function clubIcs(name, rows, { now = new Date() } = {}) {
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Skate Lodge//Club calendar//EN", "CALSCALE:GREGORIAN", ...(name ? [`X-WR-CALNAME:${icsText(name)}`, `NAME:${icsText(name)}`] : []),
    "REFRESH-INTERVAL;VALUE=DURATION:PT4H", "X-PUBLISHED-TTL:PT4H", ...PACIFIC], stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  for (const d of rows) {
    const e = ["BEGIN:VEVENT", `UID:${d.what}-${d.ref}@skate-lodge`, `DTSTAMP:${stamp}`];
    /* More than one day, or no time: whole days, whose end is the day after. A start time goes in the title. */
    if (d.last_day || !d.at) e.push(`DTSTART;VALUE=DATE:${plain(d.day)}`, `DTEND;VALUE=DATE:${plain(plusDays(d.last_day || d.day, 1))}`, "TRANSP:TRANSPARENT");
    else e.push(when("DTSTART", d.day, d.at), ...(d.until ? [when("DTEND", d.day, d.until)] : []));
    e.push(`SUMMARY:${icsText(d.last_day && d.at ? `${d.title} (starts ${clock(d.at)})` : d.title)}`, ...(d.place ? [`LOCATION:${icsText(d.place)}`] : []), "END:VEVENT");
    out.push(...e);
  }
  out.push("END:VCALENDAR");
  return `${out.map(fold).join("\r\n")}\r\n`;
}
