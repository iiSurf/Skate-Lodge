/* One of the club's screens in a sheet over "Run the club", so an answer never leaves the page. The screen is the one its own
   address opens; only where it's drawn, and where it goes when it's done, are different. */
import { gameCall } from "../account/auto.js";
import { el, sheetOf } from "../messages/el.js";
import { note } from "./parts.js";
import { no } from "./model.js";

/* done(words): the sheet has closed, with something to say, or null. */
export function openIn(t, opener, label, at, screen, done) {
  const s = sheetOf(opener, label), end = (words) => {
    if (!s.open()) return;
    s.close();
    done(words);
  };
  const u = Object.assign(Object.create(t), {
    at: { ...t.at, ...at }, sheet: true, same: false, turned: false,
    async call(what, args = {}) {
      const r = await gameCall(what, { p_club: t.club, ...args }).catch(() => null);
      if (!s.open()) return null;
      if (r?.ok) return r;
      end(no(r && !r.error ? "gone" : null));
      return null;
    },
    draw({ title, left = [], right = [] }) {
      if (!s.open()) return;
      const box = el("div", "stack rc-in");
      box.append(...left.filter(Boolean), ...right.filter(Boolean));
      s.fill(el("h2", "ms-more", title), box);
    },
    go: (view, id, words) => end(words || null),
    leave: () => end("Saved."),
    away: () => end(no("gone")),
    redraw: () => screen(u),
  });
  s.fill(el("h2", "ms-more", label), note("Loading…"));
  screen(u);
}
