/* Whether this device's skater counts practice for a club (0102), so Home asks at the end of a skate without asking the account at
   every visit. Only that it's on, and for which clubs: never a rink or a time. */
const FLAG = "skatelodge.clubhours.v1";
const read = () => {
  try {
    const l = JSON.parse(localStorage.getItem(FLAG) || "[]");
    return Array.isArray(l) ? l.filter(Number.isSafeInteger) : [];
  } catch {
    return [];
  }
};
export const countsPractice = () => read().length > 0;
/* True when that changed whether any club counts practice, so a page that is open can follow. */
export function keepPractice(on, club) {
  const now = read(), next = on ? [...new Set([...now, club])] : now.filter((c) => c !== club);
  if (now.length === next.length) return false;
  try {
    next.length ? localStorage.setItem(FLAG, JSON.stringify(next)) : localStorage.removeItem(FLAG);
  } catch {
    /* asked for by the Club page again */
  }
  return now.length > 0 !== next.length > 0;
}
/* Someone else is signed in here now, or no club asks any more. */
export function noPractice() {
  try {
    localStorage.removeItem(FLAG);
  } catch {
    /* asked again next time */
  }
}
/* The medal your skater wears on Home: { term, medal }, or nothing. */
const WORN = "skatelodge.medal.v1";
export const wornMedal = () => {
  try {
    const m = JSON.parse(localStorage.getItem(WORN) || "null");
    return m && ["autumn", "winter", "spring"].includes(m.term) && ["bronze", "silver", "gold"].includes(m.medal) ? { term: m.term, medal: m.medal } : null;
  } catch {
    return null;
  }
};
export const wearMedal = (m) => {
  try {
    m ? localStorage.setItem(WORN, JSON.stringify(m)) : localStorage.removeItem(WORN);
    return true;
  } catch {
    return false;
  }
};
