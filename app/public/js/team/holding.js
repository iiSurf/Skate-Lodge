/* An answer on "Run the club" waits a few seconds before it's sent, so Undo means it never was: nobody is told, and then told
   otherwise (the owner's yes 2026-12-30). One waits at a time. The next one, or leaving the page, sends it at once, and they go
   one after another. No page code, so it can be tested. */
export const WAIT = 6000, REST = 3000;

/* An answer is { words, send(), back() }. changed(answer or null): what the bar shows now. */
export function holder({ wait = WAIT, rest = REST, later = (f, ms) => setTimeout(f, ms), drop = (id) => clearTimeout(id), changed = () => {} } = {}) {
  let held = null, timer = null, going = Promise.resolve(), busy = 0;
  const stop = () => (drop(timer), (timer = null));
  function send() {
    const a = held;
    if (!a) return going;
    stop();
    held = null;
    busy++;
    changed(null);
    going = going.then(() => a.send()).catch(() => {}).then(() => void busy--);
    return going;
  }
  return {
    hold(a) {
      send();
      held = a;
      timer = later(send, wait);
      changed(a);
    },
    undo() {
      const a = held;
      if (!a) return false;
      stop();
      held = null;
      changed(null);
      a.back();
      return true;
    },
    send,
    /* While someone's finger, pointer or keyboard is on the bar, it waits for them. */
    pause(on) {
      if (!held) return;
      stop();
      if (!on) timer = later(send, rest);
    },
    /* Gone, unsent: someone else is signed in now. */
    forget() {
      stop();
      held = null;
      changed(null);
    },
    held: () => Boolean(held),
    busy: () => Boolean(held) || busy > 0,
  };
}

/* ---------- what's on the list, in words ---------- */

/* What the database said about a practice request, in a few words: [good, look or bad, words], or null when it hasn't said. */
export function checks(x) {
  const ice = { yes: "ice", none: "no ice", unknown: "ice times not known" }[x.ice];
  if (x.how === "here") return x.ice === "yes" ? ["good", "Checked in, ice"] : x.ice === "none" ? ["bad", "No ice then"] : ["look", "Ice times not known"];
  if (x.seen === undefined || !ice) return x.ice === "none" ? ["bad", "No ice then"] : null; // before script 0103
  return [x.seen && x.ice === "yes" ? "good" : x.seen || x.ice === "yes" ? "look" : "bad", `${x.seen ? "Checked in" : "No check in"}, ${ice}`];
}
/* How many wait for this person: never their own, as club_life counts them for Home. */
export const toAnswer = (w) => (w.asks?.length || 0) + [w.times, w.off, w.hours?.sent].reduce((n, l) => n + (l || []).filter((x) => !x.me).length, 0) + (w.hours?.fundraisers || []).reduce((n, f) => n + f.n, 0);
/* The list without what was just answered here. */
export function without(w, gone) {
  const left = (kind, l) => (l || []).filter((x) => !gone.has(`${kind}:${x.id ?? x.username}`));
  return { ...w, asks: w.asks && left("ask", w.asks), times: left("time", w.times), off: left("off", w.off), hours: { ...w.hours, sent: left("hour", w.hours?.sent) } };
}
