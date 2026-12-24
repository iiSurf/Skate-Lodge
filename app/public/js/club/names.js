/* The names in a club (0064; design/club-names.jpg, the owner, 2026-12-23): everyone in it knows who is who. The database
   alone decides who is told what: only the club's members, and only a first name for someone under 18 unless the reader is
   the president or on the executive board. These pages lay the names over the usernames they already have, so one that
   couldn't ask shows a username. Held while the page is open, never kept on the device, and never used outside the club's
   own pages. */
import { gameCall } from "../account/auto.js";

/* mine: my own name here, null when the club still has to ask me for one, undefined when it couldn't be asked. */
export const NO_NAMES = Object.freeze({ names: new Map(), asks: new Map(), mine: undefined });
const FRESH = 5 * 60 * 1000, MISSING = 60 * 1000;
const kept = new Map(); // club: { at, held, asking }

/* wanted: usernames on the page. One with no name yet is asked about again after a minute, the rest after five. */
export async function clubNames(club, { fresh = false, wanted = [] } = {}) {
  if (!Number.isSafeInteger(club)) return NO_NAMES;
  const k = kept.get(club) || { at: 0, held: NO_NAMES, asking: null };
  kept.set(club, k);
  if (k.asking) return k.asking;
  const age = Date.now() - k.at;
  if (!fresh && k.at && age < (wanted.some((n) => n && !k.held.names.has(n)) ? MISSING : FRESH)) return k.held;
  k.asking = gameCall("club_names", { p_club: club }).catch(() => null).then((r) => {
    k.asking = null;
    k.at = Date.now();
    if (r?.ok) k.held = { names: new Map(Object.entries(r.names || {})), asks: new Map(Object.entries(r.asks || {})), mine: r.mine ?? null };
    else if (r?.ok === false) k.held = NO_NAMES; // not in the club any more
    return k.held;
  });
  return k.asking;
}

/* What to call someone, and the username to put small beside it, or null when that is all there is. */
export const called = (held, username, other = username) => held.names.get(username) || other;
export const beside = (held, username) => (held.names.has(username) ? username : null);
/* Both, for words that must not be mistaken: "Maya Ramos (mossy_axel)". */
export const inFull = (held, username) => (held.names.has(username) ? `${held.names.get(username)} (${username})` : username);

/* ---------- the box a name is typed in ---------- */

export const NAME_NOTE = "Type the name the club knows you by. Only people in this club see it, beside your username. Nobody else on Skate Lodge does.";
export const YOUNG_NOTE = "Until you're 18, the club sees only your first name. Its president and executive board see all of it.";
export const NAME_NO = {
  empty: "Type the name the club knows you by.",
  name: "Use letters, spaces, hyphens and full stops, up to 40. No numbers or links.",
  limit: "That's the most changes for today. Try again tomorrow.",
};
