/* Block and Report for anyone the board's lists name (the owner, 2027-01-01): the ⋯ at the end of their row, or a button
   where someone has a screen of their own. Never beside yourself. */
import { myName } from "../account/auto.js";
import { storedSession } from "../frame/cloud.js";
import { photoActs } from "../club/faces.js";
import { inTime } from "../push.js";
import { button } from "../messages/el.js";
import { openPersonMenu, personDots } from "../safety/menu.js";

/* done(what): after anything went through; without one, the screen is read again. down(): only their photo went.
   president: the reader runs the club, so they can take the photo down too. */
const given = (t, username, { done = () => t.redraw(), down, president = false } = {}) =>
  [photoActs({ club: t.club, who: username, held: t.held, president, ...(down ? { down } : {}) }), { onDone: done }];

export const openMore = (t, p, from, more) => openPersonMenu(p.username, from, ...given(t, p.username, more));
export const moreFor = (t, p, more) => (p.me ? null : personDots(p.username, t.full(p.username), () => given(t, p.username, more)));
/* The same as a button with words, at the foot of someone's own screen. */
export function reportOrBlock(t, p, more) {
  if (p.me) return null;
  const b = button("Report or block", "btn btn--plain sf-wide", () => openMore(t, p, b, more));
  return b;
}

/* My own username, for a list that doesn't say which row is mine. Null when it couldn't be asked: every row has its ⋯ then. */
let asked = { user: null, name: null };
export async function myself() {
  const user = storedSession()?.user || null;
  if (asked.user !== user) asked = { user, name: null };
  if (!asked.name) {
    const name = (await inTime(myName(), 4000).catch(() => null))?.username || null;
    if ((storedSession()?.user || null) !== user) return null;
    asked.name = name;
  }
  return asked.name;
}
