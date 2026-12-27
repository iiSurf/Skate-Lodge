/* The names in a club (0064; design/club-names.jpg, the owner, 2026-12-23): everyone in it knows who is who. The database
   alone decides who is told what: only the club's members, and only a first name for someone under 18 unless the reader is
   the president or on the executive board. These pages lay the names over the usernames they already have, so one that
   couldn't ask shows a username. Held while the page is open, never kept on the device, and never used outside the club's
   own pages. */
import { gameCall } from "../account/auto.js";
import { storedSession } from "../frame/cloud.js";

/* photos: whose own photo shows here (club/faces.js), null while photos are off. mine: my own name here, null when the club still has to ask me for one, undefined when it couldn't be asked. */
export const NO_NAMES = Object.freeze({ names: new Map(), asks: new Map(), mine: undefined, photos: null });
const FRESH = 5 * 60 * 1000, MISSING = 60 * 1000, PATIENCE = 5000;
const kept = new Map(); // account and club: { at, held, asking }
const me = () => storedSession()?.user || "";

/* wanted: usernames on the page. One with no name yet is asked about again after a minute, the rest after five. Never waits
   more than a few seconds: without an answer the page shows usernames. What one account was told is never given to the
   next one on the same device, not even an answer that was on its way (the separate review, 2026-12-23). */
export async function clubNames(club, { fresh = false, wanted = [] } = {}) {
  if (!Number.isSafeInteger(club)) return NO_NAMES;
  const who = me(), key = `${who}:${club}`, k = kept.get(key) || { at: 0, held: NO_NAMES, asking: null, missed: false };
  kept.set(key, k);
  if (!k.asking) {
    const age = Date.now() - k.at;
    if (!fresh && k.at && age < (k.missed || wanted.some((n) => n && !k.held.names.has(n)) ? MISSING : FRESH)) return k.held;
    k.missed = true; // until an answer comes, so no answer is asked about again after a minute
    const asked = gameCall("club_names", { p_club: club }).catch(() => null).then((r) => {
      if (r && !r.error) k.missed = false;
      if (r?.ok) k.held = { names: new Map(Object.entries(r.names || {})), asks: new Map(Object.entries(r.asks || {})), mine: r.mine ?? null,
        photos: r.photos ? { can: Boolean(r.photos.can), waiting: Boolean(r.photos.waiting), hidden: Boolean(r.photos.hidden), ids: new Map(Object.entries(r.photos.ids || {})) } : null };
      else if (r?.ok === false) k.held = NO_NAMES; // not in the club any more
    });
    let timer;
    k.asking = Promise.race([asked, new Promise((r) => (timer = setTimeout(r, PATIENCE)))]).then(() => {
      clearTimeout(timer);
      k.asking = null;
      k.at = Date.now();
    });
  }
  await k.asking;
  return me() === who ? k.held : NO_NAMES;
}
/* Someone else, or nobody, is signed in now: nothing the last account was told stays. */
export const forgetNames = () => kept.clear();

/* What to call someone, and the username to put small beside it, or null when that is all there is. */
export const called = (held, username, other = username) => held.names.get(username) || other;
export const beside = (held, username) => (held.names.has(username) ? username : null);
/* Both, for words that must not be mistaken: "Maya Ramos (mossy_axel)". */
export const inFull = (held, username) => (held.names.has(username) ? `${held.names.get(username)} (${username})` : username);

/* ---------- the box a name is typed in ---------- */

export const NAME_NOTE = "Type the name the club knows you by. Only people in this club see it, beside your username. Nobody else on Skate Lodge does.";
export const YOUNG_NOTE = "Until you're 18, the club sees only the first word you type, so put your first name first. Its president and executive board see all of it.";
/* The first word, as public.first_word has it (0064): up to a space, a hyphen, a full stop or a bracket. */
export const firstWord = (name) => /[^\s.()\-\u2010-\u2015]+/.exec(String(name || ""))?.[0] || "";
export const NAME_NO = {
  empty: "Type the name the club knows you by.",
  name: "That can't be used here. Use letters, spaces, hyphens and periods, up to 40. No numbers, links or the club's own name.",
  limit: "That's the most changes for today. Try again tomorrow.",
};
