/* Meeting a new blade buddy: the whole screen, your pond at night, and a white egg (the owner, 2026-12-24;
   design/hatching-eggs.jpg). Three taps open it. The page only offers an egg the server says is yours and hasn't opened
   (my_extras), and tells the server once it has (hatch_buddy), so it plays once. With less motion asked for, or where 3-D
   won't run, the buddy is simply there, sitting in its open shell. DOM calls only. */
import { gameCall } from "../account/auto.js";
import { NAMES, picOf } from "./list.js";
import { el, button } from "../messages/el.js";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/* The moment the still picture shows: out of the shell to its middle, looking at you. */
const PEEK = 5.5;

/* Gives { picked } when it's closed: whether they skate with you now. */
export function hatchUp(id, opener) {
  return new Promise((done) => {
    const d = el("dialog", "eg");
    d.setAttribute("aria-label", "A new buddy");
    const canvas = el("canvas"), top = el("div", "eg-top"), h = el("h2", null, NAMES[id]), sub = el("p", null, "Your new buddy"), acts = el("div", "eg-acts"), tap = button(null, "eg-tap", crack), word = el("span", "eg-word", "Tap the egg"), said = el("p", "eg-said");
    let show = null, AT = null, n = 0, t = 0, since = 0, last = 0, raf = 0, met = false, told = false, picked = false;
    canvas.setAttribute("aria-hidden", "true");
    said.setAttribute("role", "status");
    h.tabIndex = -1;
    top.append(h, sub);
    const go = button("Skate together", "btn", together), later = button("Later", "eg-later", () => d.close());
    acts.append(go, later, said);
    tap.append(word);
    d.append(canvas, tap, top, acts);
    top.hidden = acts.hidden = true;

    /* It's open: the server is told once, so it won't be an egg again. */
    function opened() {
      if (told) return;
      told = true;
      gameCall("hatch_buddy", { p_id: id }).catch(() => null);
    }
    function meet() {
      if (met) return;
      met = true;
      opened();
      tap.remove();
      top.hidden = acts.hidden = false;
      requestAnimationFrame(() => d.classList.add("is-met"));
      h.focus({ preventScroll: true });
    }
    /* No 3-D here: their picture, and nothing to wait for. */
    function plain() {
      const i = el("img", "eg-pic");
      i.alt = "";
      i.src = picOf(id);
      canvas.replaceWith(i);
      meet();
    }
    function crack() {
      if (!show || n >= 3 || t < AT.in) return;
      t = Math.max(t, AT.taps[n]);
      since = 0;
      n += 1;
      word.textContent = ["Again", "Once more", ""][n - 1];
      word.classList.remove("is-new");
      void word.offsetWidth;
      word.classList.add("is-new");
      if (n === 3) tap.classList.add("is-done");
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const step = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      /* The clock stops just before the next tap, and the egg rocks softly until it comes. */
      const stop = n < 3 ? AT.taps[n] - 0.02 : Infinity;
      if (t < stop) t = Math.min(stop, t + step);
      else since += step;
      show.draw(t, since);
      if (t >= AT.open) opened();
      if (t >= AT.name) meet();
      /* A minute after they've met it holds still, so a phone left open doesn't work all night. */
      if (t > AT.END + 60) cancelAnimationFrame(raf);
    }
    async function together() {
      go.disabled = true;
      const r = await gameCall("pick_extra", { p_kind: "buddy", p_id: id }).catch(() => null);
      go.disabled = false;
      if (!r?.ok) return (said.textContent = r?.why || "That didn't go through. Try again in a minute.");
      picked = true;
      d.close();
    }
    const fit = () => show && (show.fit(), still() ? show.draw(PEEK) : show.draw(t, since)), rest = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      if (show && !still() && document.visibilityState === "visible") raf = requestAnimationFrame(frame);
    };
    d.addEventListener("close", () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", rest);
      show?.stop();
      show = null;
      d.remove();
      opener?.isConnected && opener.focus({ preventScroll: true });
      done({ picked, met: met || told });
    });
    document.body.append(d);
    d.showModal();
    tap.focus({ preventScroll: true });
    import("./hatch.js").then((m) => {
      if (!d.isConnected) return;
      AT = m.AT;
      show = m.hatch(canvas, id, { dpr: Math.min(2, devicePixelRatio || 1) });
      addEventListener("resize", fit);
      if (still()) {
        show.draw(PEEK);
        return meet();
      }
      document.addEventListener("visibilitychange", rest);
      rest();
    }).catch(() => d.isConnected && plain());
  });
}
