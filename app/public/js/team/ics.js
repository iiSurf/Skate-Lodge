/* A club's dates as a calendar file (.ics), for the link a phone's calendar follows (api/club-dates.js) and for one date added by
   itself. What, when and where, and nothing else: never the details, who signed up, or a reminder. No page code. */
import { icsText, fold } from "../ice.js";
import { momentOf, plusDays } from "./model.js";

const utc = (day, time) => {
  const [d, t] = /^24:/.test(time) ? [plusDays(day, 1), "00:00"] : [day, time]; // a fundraiser may end at midnight
  return momentOf(d, t).replace(/[-:]|\.\d+/g, "");
};
const plain = (iso) => iso.replaceAll("-", "");

/* rows: as club_days gives them. now is only for the stamp every event carries. */
export function clubIcs(name, rows, { now = new Date() } = {}) {
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Skate Lodge//Club calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...(name ? [`X-WR-CALNAME:${icsText(name)}`, `NAME:${icsText(name)}`] : []),
    "REFRESH-INTERVAL;VALUE=DURATION:PT4H", "X-PUBLISHED-TTL:PT4H"], stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  for (const d of rows) {
    const e = ["BEGIN:VEVENT", `UID:${d.what}-${d.ref}@skate-lodge`, `DTSTAMP:${stamp}`];
    /* More than one day, or no time: whole days, whose end is the day after. */
    if (d.last_day || !d.at) e.push(`DTSTART;VALUE=DATE:${plain(d.day)}`, `DTEND;VALUE=DATE:${plain(plusDays(d.last_day || d.day, 1))}`, "TRANSP:TRANSPARENT");
    else e.push(`DTSTART:${utc(d.day, d.at)}`, ...(d.until ? [`DTEND:${utc(d.day, d.until)}`] : []));
    e.push(`SUMMARY:${icsText(d.title)}`, ...(d.place ? [`LOCATION:${icsText(d.place)}`] : []), "END:VEVENT");
    out.push(...e);
  }
  out.push("END:VCALENDAR");
  return `${out.map(fold).join("\r\n")}\r\n`;
}
