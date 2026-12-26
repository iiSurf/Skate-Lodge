/* What a week of the club challenge ends with, over the whole screen (design/club-challenge.jpg, the owner's yes 2026-12-25: "Winning is
   a toy toss"). Won: one stuffed animal falls onto the ice for each who skated, you pick yours up, and your skater hugs it. A really
   big week: the giant one, which sits on their pond. Just missed: how close it was, and what this week is for. The database says what's
   still to be shown (0083, open and missed) and is told once it was. The scene is challenge/show.js; with Reduce Motion it holds still, and
   where 3-D won't run a picture stands in. DOM calls only. */
import { gameCall } from "../account/auto.js";
import { el, button } from "../messages/el.js";
import { aToy, manyToys } from "../toy/list.js";
import { saveToy, localWorn, knowsWorn, myOutfit } from "../skill/outfit.js";
import { lanterns } from "./lanterns.js";
import { lanternsFor } from "./logic.js";
import { picture } from "./card.js";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches, WIDE = "(min-width: 1000px), (orientation: landscape) and (max-height: 500px)", wide = () => matchMedia(WIDE).matches; // a computer, or a phone on its side

/* The database is told it was shown. What Home kept for its next visit still has it waiting (home/club.js, KEPT): that goes at once,
   however they leave from here. */
const seen = async (what, week) => {
  const r = await gameCall("challenge_seen", { p_what: what, p_week: week }).catch(() => null);
  try {
    const k = r && !r.error && JSON.parse(sessionStorage.getItem("skatelodge.homeclub.v1") || "null");
    if (k) sessionStorage.setItem("skatelodge.homeclub.v1", JSON.stringify({ ...k, x: null }));
  } catch {
    /* nothing kept */
  }
  return r;
};

/* ends: from logic.js, endsOf(). Gives { held } once it's closed: whether something was picked up. */
export function showEnds(ends, opener = null) {
  return new Promise((done) => {
    const d = el("dialog", "ch-end"), scene = el("div", "ch-scene"), string = el("div"), say = el("div", "ch-say"), snow = el("div", "ch-snow"), said = el("p", "ch-said");
    const dressed = knowsWorn() ? Promise.resolve(localWorn()) : myOutfit(gameCall).then((o) => o.worn).catch(localWorn);
    let canvas = el("canvas"), i = 0, show = null, held = false, plain = false;
    d.setAttribute("aria-label", "Club challenge");
    canvas.setAttribute("aria-hidden", "true");
    snow.setAttribute("aria-hidden", "true");
    said.setAttribute("role", "status");
    scene.append(canvas);
    d.append(scene, el("div", "ch-dark"), snow, string, say);

    const words = (h, sub, ...acts) => {
      const t = el("h2", null, h);
      t.tabIndex = -1;
      said.textContent = "";
      say.replaceChildren(t, el("p", null, sub), ...acts, said);
      t.focus({ preventScroll: true });
    };
    const lights = (e) => string.replaceChildren(lanterns(lanternsFor(e.skaters, e.usual || 0), wide() ? { wide: 1360, tall: 110, big: 10 } : { wide: 390, tall: 100, big: 9 }));
    const step = (name, e) => {
      d.dataset.step = name;
      if (plain || name === "miss") return void scene.replaceChildren(Object.assign(picture(e.toy, true, 720), { className: "ch-hero" }));
      if (!canvas.isConnected) scene.replaceChildren(canvas);
      show?.step(name, e);
    };
    const next = () => ((i += 1), i < ends.length ? play() : d.close());
    const link = (text, href) => {
      const a = el("a", "ch-more", text);
      a.href = href;
      return a;
    };
    const failed = "That didn't go through. Try again in a minute.";

    function play() {
      const e = ends[i];
      if (ends[i - 1]?.week !== e.week) lights(e); // the same week's stay lit
      step(e.kind, e);
      if (e.kind === "toss") {
        const go = button("Pick yours up", "btn", async () => {
          go.disabled = true;
          /* With a weak signal, or none, there's a way out: it waits to be picked up. */
          const leave = () => !later.isConnected && go.isConnected && go.before(later), wait = setTimeout(leave, 3000), r = await seen("toy", e.week);
          clearTimeout(wait);
          go.disabled = false;
          if (!d.open) return void (r?.ok && saveToy(e.week));
          /* Picked up on another device since: it's theirs all the same. */
          if (!r || r.error) {
            leave();
            return void (said.textContent = failed);
          }
          held = true;
          if (r.ok) saveToy(e.week);
          step("hug", e);
          words("It's yours!", "Your skater will hold it on Home.", link("All your stuffed animals", "/wardrobe#toys"), button(ends[i + 1] ? "Next" : "Done", "btn", next));
        });
        const later = button("Later", "ch-more ch-later", () => d.close());
        words("We did it!", `${e.skaters} of us skated. ${manyToys(e.toy)} for everyone!`, go);
      } else if (e.kind === "giant") {
        seen("giant", e.week);
        words("Giant!", `${e.skaters} of us skated. This one sits on your pond.`, button("Give it a hug", "btn", () => {
          step("squeeze", e);
          words("Best week", "It's waiting on your pond.", link("See your pond", "/pond"), button(ends[i + 1] ? "Next" : "Done", "btn", next));
        }));
      } else {
        seen("miss", e.week);
        const then = el("div", "ch-next");
        then.append(picture(e.next, false, 420), el("b", null, `This week: ${aToy(e.next)}`));
        words("So close", `${e.percent}% there. Your XP is still yours.`, then, button("Let's go", "btn", next));
      }
    }
    /* The skater's scene, drawn for this shape of window; turning the phone draws it again. */
    let tries = 0, spare = 1;
    const scenery = () => {
      const mine = ++tries, on = canvas, late = () => !d.isConnected || mine !== tries;
      /* Turned before this was ready: the newer one draws, and this one never touches its canvas. */
      Promise.all([import("./show.js"), dressed]).then(([m, outfit]) => (late() ? null : m.stage(on, { outfit, wide: wide(), still }))).then((s) => {
        if (!s || late()) return s?.stop();
        show = s;
        show.step(d.dataset.step, ends[i]);
        rest();
        d.classList.add("is-in");
      }).catch(() => {
        if (late()) return;
        if (spare-- > 0) return anew(); // once more, on a canvas of its own
        plain = true;
        step(d.dataset.step, ends[i]);
      });
    };
    const anew = () => {
      show?.stop();
      show = null;
      d.classList.remove("is-in");
      const old = canvas;
      canvas = el("canvas");
      canvas.setAttribute("aria-hidden", "true");
      if (old.isConnected) old.replaceWith(canvas);
      scenery();
    };
    const turned = () => {
      lights(ends[i]);
      if (!plain && ends.some((e) => e.kind !== "miss")) anew();
    };
    const shape = matchMedia(WIDE);
    const fit = () => show?.fit(), rest = () => show?.run(!still() && document.visibilityState === "visible");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    d.addEventListener("close", () => {
      removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", rest);
      motion.removeEventListener("change", rest);
      shape.removeEventListener("change", turned);
      show?.stop();
      show = null;
      d.remove();
      opener?.isConnected && opener.focus({ preventScroll: true });
      done({ held });
    });
    document.body.append(d);
    d.showModal();
    play();
    addEventListener("resize", fit);
    document.addEventListener("visibilitychange", rest);
    motion.addEventListener("change", rest);
    shape.addEventListener("change", turned);
    if (ends.some((e) => e.kind !== "miss")) scenery();
  });
}
/* Shown by itself once in a tab, and never over something else or while they're on the ice. Right after a win, no near miss of another
   week: that waits for the next visit. */
const SHOWN = "skatelodge.toss.v1";
let won = 0; // when
const nameOf = (e) => `${e.kind}|${e.week}`;
export const mayShow = (ends) => {
  try {
    return ends.length > 0 && !(Date.now() - won < 432e5 && ends[0].kind === "miss") && document.visibilityState === "visible" && !document.querySelector("dialog[open]") && !localStorage.getItem("skatelodge.clock.v1") && !(sessionStorage.getItem(SHOWN) || "").split(" ").includes(nameOf(ends[0]));
  } catch {
    return false;
  }
};
export const wasShown = (ends) => {
  if (ends[0]?.kind === "toss" || ends[0]?.kind === "giant") won = Date.now();
  try {
    /* All that were waiting: with two, closing the second opened it again at once (bug hunt, 2026-12-26). */
    sessionStorage.setItem(SHOWN, [...new Set([...(sessionStorage.getItem(SHOWN) || "").split(" "), ...ends.map(nameOf)])].filter(Boolean).join(" "));
  } catch {
    /* shown again next time, then */
  }
};
