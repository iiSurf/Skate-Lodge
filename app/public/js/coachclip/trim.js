/* The strip that trims a video before it's sent (design/coach-shows.jpg, screen 2): small pictures along the video, a gold
   window over the chosen part, and a handle at each end, moved by a finger, a mouse or the arrow keys. Never under a second
   or over 20. A long video shows a minute at a time, with a slider to move along it. */

export const LONGEST = 20, SHORTEST = 1, SPAN = 60;
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x) => Math.round(x * 100) / 100;

/* The part after one end was moved to t: the other end gives way only when it must. */
export function movedEnd({ from, to }, end, t, seconds) {
  const least = Math.min(SHORTEST, seconds);
  if (end === "from") {
    from = clamp(t, 0, seconds - least);
    to = clamp(to, from + least, Math.min(seconds, from + LONGEST));
  } else {
    to = clamp(t, least, seconds);
    from = clamp(from, Math.max(0, to - LONGEST), to - least);
  }
  return { from: round(from), to: round(to) };
}
export function movedWhole({ from, to }, t, seconds) {
  const long = to - from, a = clamp(t, 0, seconds - long);
  return { from: round(a), to: round(a + long) };
}

/* Where a video can only be cut (shrink.js), it starts at one of its whole pictures (keys, in seconds): the one before t when
   the start is moved back, the nearest when it's dragged on, and always the next one when a key press moves it on (now). */
export const snapTo = (keys) => (t, back = false, now = null) => {
  if (back) return keys.filter((k) => k <= t + 0.01).pop() ?? keys[0];
  const near = keys.reduce((a, k) => (Math.abs(k - t) < Math.abs(a - t) ? k : a));
  return now != null && near <= now + 1e-6 ? keys.find((k) => k > now + 1e-6) ?? near : near;
};

/* seconds: the video's length; snap: where it can start (snapTo), or none when any moment will do; onChange
   (part, where): the chosen part and the moment to look at. pictures(times, draw) draws the little pictures. */
export function trimStrip({ seconds, snap = null, pictures, onChange }) {
  let part = { from: 0, to: round(Math.min(seconds, LONGEST)) }, start = 0;
  const span = Math.min(seconds, SPAN), box = el("div", "stack"), strip = el("div", "cs-trim"), canvas = el("canvas");
  const before = el("div", "cs-dim"), after = el("div", "cs-dim"), win = el("div", "cs-win");
  const handle = (end, label) => {
    const b = el("button", "cs-end");
    b.type = "button";
    b.setAttribute("role", "slider");
    b.setAttribute("aria-label", label);
    b.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1, Home: -1e6, End: 1e6 }[e.key];
      if (!by) return;
      e.preventDefault();
      set(movedEnd(part, end, part[end] + by, seconds), end, by < 0, true);
    });
    return b;
  };
  const ends = { from: handle("from", "Where it starts"), to: handle("to", "Where it ends") };
  canvas.width = 640;
  canvas.height = 96;
  strip.append(canvas, before, after, win, ends.from, ends.to);
  box.append(strip);

  const place = () => {
    const at = (t) => `${clamp((t - start) / span, 0, 1) * 100}%`, seen = (t) => t >= start - 0.01 && t <= start + span + 0.01;
    before.style.left = "0";
    before.style.width = win.style.left = ends.from.style.left = at(part.from);
    after.style.right = "0";
    after.style.left = ends.to.style.left = at(part.to);
    win.style.right = `${100 - clamp((part.to - start) / span, 0, 1) * 100}%`;
    win.hidden = part.to < start || part.from > start + span;
    for (const end of ["from", "to"]) {
      ends[end].hidden = !seen(part[end]);
      ends[end].setAttribute("aria-valuemin", "0");
      ends[end].setAttribute("aria-valuemax", String(round(seconds)));
      ends[end].setAttribute("aria-valuenow", String(part[end]));
      ends[end].setAttribute("aria-valuetext", `${part[end].toFixed(1)} seconds in`);
    }
  };
  /* back: the start is being moved earlier, so a snap goes to the place before, not after. */
  const set = (p, where, back = false, pressed = false) => {
    /* A place it can start is kept to the last digit: rounded down, the cut would begin a whole picture earlier. */
    let from = snap ? snap(p.from, back && where === "from", pressed && where === "from" ? part.from : null) : round(p.from), to = p.to;
    if (to - from > LONGEST) to = from + LONGEST;
    part = { from, to: round(clamp(to, from + Math.min(SHORTEST, seconds - from), seconds)) };
    place();
    onChange(part, where === "to" ? Math.max(part.from, part.to - 0.05) : part.from);
  };

  /* A press near a handle moves that end; on the window, the whole part. */
  let held = null;
  const timeAt = (e) => { const r = strip.getBoundingClientRect(); return start + ((e.clientX - r.left) / r.width) * span; };
  strip.addEventListener("pointerdown", (e) => {
    const t = timeAt(e), near = (22 / strip.clientWidth) * span, a = Math.abs(t - part.from), b = Math.abs(t - part.to);
    held = Math.min(a, b) <= near ? { end: a < b || (a === b && t < part.from) ? "from" : "to" } : t > part.from && t < part.to ? { whole: t - part.from } : { end: a < b ? "from" : "to" };
    strip.setPointerCapture(e.pointerId);
    e.preventDefault();
    if (held.end) ends[held.end].focus({ preventScroll: true });
    drag(e);
  });
  const drag = (e) => {
    if (!held) return;
    const t = timeAt(e);
    if (held.end) set(movedEnd(part, held.end, t, seconds), held.end, held.end === "from" && t < part.from);
    else set(movedWhole(part, t - held.whole, seconds), "from", t - held.whole < part.from);
  };
  strip.addEventListener("pointermove", drag);
  for (const ev of ["pointerup", "pointercancel"]) strip.addEventListener(ev, () => (held = null));

  const paint = () => {
    const n = 10, g = canvas.getContext("2d"), w = canvas.width / n, h = canvas.height;
    g.clearRect(0, 0, canvas.width, h);
    pictures(Array.from({ length: n }, (_, i) => start + ((i + 0.5) / n) * span), (i, source, sw, sh) => {
      const k = Math.max(w / sw, h / sh);
      g.drawImage(source, (sw - w / k) / 2, (sh - h / k) / 2, w / k, h / k, i * w, 0, w, h);
    });
  };
  if (seconds > SPAN) {
    const along = el("input", "cc-slider"), label = el("label", "field");
    along.type = "range";
    along.min = "0";
    along.max = String(Math.ceil(seconds - span));
    along.value = "0";
    label.append(el("span", null, "Move along the video"), along);
    const go = () => {
      start = Math.min(+along.value, seconds - span);
      /* The chosen part comes along, so its handles stay in reach. */
      if (part.from < start || part.to > start + span) set(movedWhole(part, clamp(part.from, start, start + span - (part.to - part.from)), seconds), "from");
      else place();
    };
    along.addEventListener("input", go);
    along.addEventListener("change", () => (go(), paint()));
    box.append(label);
  }
  set(part, "from");
  paint();
  return { el: box, get part() { return part; } };
}
