/* The age at sign-up, asked as a month and year (accounts from 13, the owner, 2026-11-30). The database's sign-up check
   (0011_ages.sql) uses the same rule and is the one that counts; this only answers on the phone first. */

/* This month, as year * 12 + month, in Pacific time, as the database's check takes it, whatever the phone's own time
   zone: around midnight at the turn of a month the two disagreed, so the page could refuse someone the database would
   take, or the other way round (bug hunt, 2026-12-04). */
function thisMonth(now) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "numeric" }).formatToParts(now);
    const y = Number(parts.find((p) => p.type === "year")?.value), m = Number(parts.find((p) => p.type === "month")?.value);
    if (Number.isInteger(y) && Number.isInteger(m) && m >= 1 && m <= 12) return y * 12 + m;
  } catch {
    /* no time zones here: the phone's own month */
  }
  return now.getFullYear() * 12 + now.getMonth() + 1;
}

/* A month (1 to 12) and a four-digit year not in the future, or null. */
export function bornFrom(month, year, now = new Date()) {
  const m = Number(month), y = Number(year);
  if (!/^\d{4}$/.test(String(year).trim()) || !Number.isInteger(m) || m < 1 || m > 12 || y < 1900) return null;
  if (y * 12 + m > thisMonth(now)) return null;
  return { y, m };
}
/* 13 from the month after the 13th birthday month (the day isn't asked), the same rule as the database. */
export const thirteen = ({ y, m }, now = new Date()) => thisMonth(now) > (y + 13) * 12 + m;
