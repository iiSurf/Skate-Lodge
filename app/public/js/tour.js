/* The tour (design/first-tour.jpg and design/tour-try.jpg, the owner's yes 2026-12-24): a walk through the real pages. The
   page dims, one part stays lit, and your own skater says a few words about it. Next goes on; Try it opens one small thing
   to do in a preview (tour/preview.js). Skip is always there, and Esc is Skip too. Everything behind it is out of reach while
   it's open, so nothing can be pressed or saved by mistake. Which stop you're at is kept in this tab (tour/plan.js). DOM
   calls only. */

import { STOPS, END, stopHere, readAt, keepAt, keepTour, startTour } from "./tour/plan.js";
import { el, button, pic, rink, styled } from "./tour/bits.js";
import { yourPictures } from "./skill/pictures.js";
import { isWide } from "./frame/side.js";

const px = (n, v) => Object.entries(v).forEach(([k, x]) => n.style.setProperty(k, `${Math.round(x)}px`));

/* ---------- hello, once ---------- */

/* A new account's first look at Home. Not over anything that's open, nor when the first-day setup is about to open. */
export async function hello() {
  const [{ shouldStart, readFirstDay }, { doneNow }] = await Promise.all([import("./firstday/model.js"), import("./home/firstday.js")]);
  const over = document.querySelector("dialog[open]");
  /* "Make it your app" is first (js/addhome.js), and the tour comes right after it. The old guide sat in the way, so nobody
     new on an iPhone was ever offered the tour (2026-12-24). */
  if (over?.id === "add-home") return over.addEventListener("close", () => hello(), { once: true });
  if (over || shouldStart(readFirstDay(), doneNow())) return;
  await styled();
  keepTour();
  const d = el("dialog", "tour tr-hi");
  d.setAttribute("aria-labelledby", "tour-hi");
  const h = el("h2", null, "Take a look around"), you = el("span", "tr-you"), a = pic(), b = pic("tr-under"), go = el("div", "tr-go");
  h.id = "tour-hi";
  you.setAttribute("aria-hidden", "true");
  you.append(a, b);
  go.append(button("Show me", "btn", () => startTour()));
  d.append(rink(), you, h, go, button("Skip", "tr-skip", () => d.close()));
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  go.firstChild.focus();
  yourPictures([a, b].map((img) => ({ img, id: "night-land" })));
}

/* ---------- a stop ---------- */

/* The part to light: the first of the stop's that is really on the page. */
function found(stop) {
  for (const q of (isWide() && stop.wide) || stop.on) for (const n of document.querySelectorAll(q)) if (n.getClientRects().length && n.offsetHeight > 12) return n;
  return null;
}
const NEAR = 9; // the light is this much bigger than the part

export async function goOn() {
  const n = stopHere(readAt(), location.pathname);
  if (n == null) return keepAt(null);
  await styled();
  show(n);
}

let open = null;
function show(n) {
  open?.();
  const stop = STOPS[n], last = n === STOPS.length - 1;
  keepAt(n);
  const d = el("dialog", "tour");
  d.setAttribute("aria-labelledby", "tour-h");
  const hole = el("div", "tour-hole"), say = el("section", "tour-say"), top = el("div", "tour-top"), face = el("span", "tour-face"), img = pic();
  const words = el("div"), h = el("h2", null, stop.title), p = el("p", null, (isWide() && stop.wideWords) || stop.words), foot = el("div", "tour-foot"), pips = el("span", "tour-pips");
  h.id = "tour-h";
  p.id = "tour-p";
  d.setAttribute("aria-describedby", p.id);
  face.dataset.b = stop.face;
  face.append(img);
  words.append(h, p);
  top.append(face, words);
  pips.append(...STOPS.map((_, i) => el("i", i === n ? "on" : i < n ? "ok" : "")));
  pips.setAttribute("role", "img");
  pips.setAttribute("aria-label", `${n + 1} of ${STOPS.length}`);
  const onward = () => {
    if (last) {
      keepAt(null);
      return void (location.href = END);
    }
    keepAt(n + 1);
    if (STOPS[n + 1].path === stop.path) show(n + 1);
    else location.href = STOPS[n + 1].path;
  };
  /* Try it is the bigger one; Next is always there for a skater who'd rather just look. */
  const acts = el("div", "tour-acts"), next = button(last ? "Finish" : "Next", stop.try ? "btn tour-next" : "btn", onward);
  acts.append(next);
  if (stop.try) acts.append(button("Try it", "btn", () => import("./tour/preview.js").then((m) => m.openPreview(stop.try, { next: { label: `Next: ${STOPS[n + 1].name}`, go: onward }, skip: onward })).catch(onward)));
  foot.append(pips, acts);
  say.append(top, foot);
  d.append(hole, say, button("Skip", "tr-skip", () => d.close()));

  scrollTo({ top: 0, behavior: "instant" }); // the bar is whole again at the top of a page

  /* Where the light and the words go. The part can still be moving: the page is loading behind it. */
  let part = null, timer = 0;
  const wide = isWide();
  const place = () => {
    const now = found(stop);
    if (now && now !== part) {
      part = now;
      const r = part.getBoundingClientRect(), fixed = part.closest(".tabbar");
      if (!fixed && (r.top < 70 || r.bottom > innerHeight * (wide ? 0.95 : 0.62))) scrollBy({ top: r.top - (r.height > innerHeight * 0.45 ? 90 : innerHeight * 0.3), behavior: "instant" });
    }
    d.classList.toggle("is-lit", Boolean(part));
    if (!part) return px(say, { "--x": wide ? (innerWidth - say.offsetWidth) / 2 : 14, "--y": (innerHeight - say.offsetHeight) / 2 });
    const r = part.getBoundingClientRect();
    let x = Math.max(6, r.left - NEAR), y = Math.max(6, r.top - NEAR), w = Math.min(innerWidth - 6, r.right + NEAR) - x, q = Math.min(innerHeight - 6, r.bottom + NEAR) - y;
    if (!wide) q = Math.min(q, innerHeight * 0.5);
    px(hole, { "--x": x, "--y": y, "--w": w, "--h": q });
    const sw = say.offsetWidth, sh = say.offsetHeight, gap = 18;
    if (!wide) {
      d.dataset.side = "none";
      const low = innerHeight - sh - 16;
      return px(say, { "--x": 14, "--y": y + q + 12 > low ? Math.max(60, y - sh - 14) : low });
    }
    const fitY = (v) => Math.max(16, Math.min(innerHeight - sh - 16, v)), fitX = (v) => Math.max(16, Math.min(innerWidth - sw - 16, v)), mid = Math.min(y + q / 2, innerHeight * 0.45);
    const at = x + w + gap + sw < innerWidth ? ["right", x + w + gap, fitY(mid - sh / 2)] : y + q + gap + sh < innerHeight ? ["below", fitX(x + w / 2 - sw / 2), y + q + gap] : y - gap - sh > 0 ? ["above", fitX(x + w / 2 - sw / 2), y - gap - sh] : ["none", fitX(x + w - sw - 24), fitY(y + q - sh - 24)];
    d.dataset.side = at[0];
    px(say, { "--x": at[1], "--y": at[2] });
  };
  const close = () => {
    clearInterval(timer);
    removeEventListener("resize", place);
    removeEventListener("scroll", place);
    d.remove();
    open = null;
  };
  open = close;
  d.addEventListener("close", () => {
    if (open === close) {
      keepAt(null);
      close();
    }
  });
  document.body.append(d);
  d.showModal();
  place();
  acts.lastChild.focus({ preventScroll: true });
  timer = setInterval(place, 250);
  addEventListener("resize", place);
  addEventListener("scroll", place, { passive: true });
  yourPictures([{ img, id: `head-${stop.face}` }]);
}
