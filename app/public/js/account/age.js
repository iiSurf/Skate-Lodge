/* The age at sign-up, asked as a month and year (accounts from 13, the owner, 2026-11-30). The database's sign-up check
   (0011_ages.sql) uses the same rule and is the one that counts; this only answers on the phone first. */

/* A month (1 to 12) and a four-digit year not in the future, or null. */
export function bornFrom(month, year, now = new Date()) {
  const m = Number(month), y = Number(year);
  if (!/^\d{4}$/.test(String(year).trim()) || !Number.isInteger(m) || m < 1 || m > 12 || y < 1900) return null;
  if (y * 12 + m > now.getFullYear() * 12 + now.getMonth() + 1) return null;
  return { y, m };
}
/* 13 from the month after the 13th birthday month (the day isn't asked), the same rule as the database. */
export const thirteen = ({ y, m }, now = new Date()) => now.getFullYear() * 12 + now.getMonth() + 1 > (y + 13) * 12 + m;
