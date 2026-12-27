/* What a message's words, links and photos look like on the page. */
import { ask } from "./api.js";
import { blocksOf, piecesOf, linkWords } from "./model.js";
import { pictureUrl } from "./pictures.js";
import { icon } from "../frame/icons.js";
import { tagOf, withNames } from "./atname.js";
import { el, button, hidden, sheetOf } from "./el.js";

/* m.words with its lists, the @s that reached someone (everyone by the name this reader may know them by: held is club/names.js's answer), and links, which say where they go and ask before leaving. */
export function wordsOf(m, me, held) {
  if (m.broken) return el("p", "ms-words", "This message can't be opened.");
  const box = el("div", "ms-words");
  const put = (into, line) => into.append(...piecesOf(line, m.at_names || [], me).map((p) => {
    if (p.at) return el("span", `ms-at${p.you ? " is-you" : ""}`, `@${tagOf(held, p.at)}`);
    if (!p.link) return withNames(p.text, held);
    const b = button(linkWords(p.link), "ms-url", () => leave(p.link, b), `Link to ${p.link.host}`);
    b.append(hidden(" ↗"));
    return b;
  }));
  for (const b of blocksOf(m.words)) {
    if (b.list) {
      const ul = el("ul");
      for (const line of b.lines) put(ul.appendChild(el("li")), line);
      box.append(ul);
    } else if (b.lines.some((l) => l) || !box.children.length) put(box.appendChild(el("p")), b.lines.join("\n"));
  }
  return box;
}

/* The whole address, then a tap to open it. The site it opens isn't told where the tap came from. */
function leave(url, opener) {
  const s = sheetOf(opener, "Open this link?"), a = el("a", "btn", "Open it"), row = el("div", "sf-btns");
  a.href = url.href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.addEventListener("click", () => s.close());
  row.append(button("Stay here", "btn btn--plain", s.close), a);
  s.fill(el("h2", "ms-more", `This opens ${url.host}`), el("p", "cl-link", url.href), el("p", "note", "It isn't part of Skate Lodge. Open it only if you trust who sent it."), row);
}

/* Photos: fetched when they come near the screen, kept only while the chat is open. */
let kept = new Map();
export function forgetPhotos() {
  for (const p of kept.values()) p.then((u) => u && URL.revokeObjectURL(u));
  kept = new Map();
}
const fetchPhoto = (id) => {
  if (!kept.has(id)) {
    const mine = kept;
    const p = ask("photo", { id }).then((r) => (r.ok && r.jpeg ? pictureUrl(r.jpeg) : null)).catch(() => null);
    kept.set(id, p);
    p.then((u) => !u && mine.delete(id)); // didn't come: the next look tries again
  }
  return kept.get(id);
};
const near = globalThis.IntersectionObserver ? new IntersectionObserver((all) => {
  for (const x of all) if (x.isIntersecting) near.unobserve(x.target), x.target.load();
}, { rootMargin: "300px" }) : null;
/* The whole picture shows, so its height is known only once it's here: the chat stays at its end, or where it's being read
   (Safari doesn't hold the place by itself). */
function keepPlace(at, change) {
  let s = at.parentElement;
  while (s && s !== document.body && !/auto|scroll/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
  if (!s || s === document.body) s = document.scrollingElement;
  const end = s.scrollHeight - s.scrollTop - s.clientHeight < 160, above = at.getBoundingClientRect().bottom < 0 && !CSS.supports("overflow-anchor", "auto"), rest = s.scrollHeight - s.scrollTop;
  change();
  if (end || above) s.scrollTop = s.scrollHeight - rest; // from the end: the browser may have moved it already
}
export function photoOf(id, who) {
  const b = button("Photo", "ms-photo", async () => {
    const u = await b.load();
    if (u && b.offsetParent && !document.querySelector("dialog[open]")) big(u, who, b, id); // not over another page by now, and not twice
  }, `Photo from ${who}: open it`);
  b.load = async () => {
    const u = await fetchPhoto(id);
    b.setAttribute("aria-label", u ? `Photo from ${who}: open it` : `Photo from ${who} can't be opened: try again`);
    if (!u) b.textContent = "This photo can't be opened. Tap to try again.";
    else if (!b.querySelector("img")) {
      const i = new Image();
      i.alt = "";
      i.src = u;
      await i.decode?.().catch(() => null);
      if (!b.querySelector("img")) keepPlace(b, () => (b.replaceChildren(i), b.classList.add("is-in")));
    }
    return u;
  };
  near ? near.observe(b) : b.load();
  return b;
}
/* A photo opened, on glass: its own size, made smaller to fit the screen and never stretched, which looks soft (the owner, 2026-12-26). The X, a swipe down, Escape or a tap beside it goes back. */
function big(url, who, opener, id) {
  const d = el("dialog", "ms-big"), i = new Image(), x = button(null, null, () => d.close(), "Close the photo");
  d.setAttribute("aria-label", `Photo from ${who}`);
  const fit = () => i.naturalHeight && (i.style.setProperty("--r", i.naturalWidth / i.naturalHeight), i.style.setProperty("--n", `${i.naturalWidth}px`));
  i.addEventListener("load", fit);
  i.src = url;
  i.alt = `Photo from ${who}`;
  i.draggable = false;
  fit();
  d.tabIndex = -1; // opened on the photo, with no ring around the X
  x.append(icon("close"));
  d.append(x, i);
  d.addEventListener("click", (e) => e.target === d && d.close());
  const home = opener.closest(".ms-side") || document, zoom = window.visualViewport, zoomed = () => d.classList.toggle("is-zoomed", (zoom?.scale ?? 1) > 1.02),
    s = document.scrollingElement, gap = () => s.scrollHeight - s.scrollTop - s.clientHeight, // a chat at its end stays there, whatever came in
    place = gap() < 160 ? gap : () => (home === document ? opener.getBoundingClientRect().top : -window.scrollY), was = place();
  zoom?.addEventListener("resize", zoomed);
  const wide = s.clientWidth;
  let touched = false;
  d.addEventListener("pointerdown", () => (touched = true));
  d.addEventListener("keydown", () => (touched = false));
  swipeAway(d, i);
  d.addEventListener("close", () => {
    zoom?.removeEventListener("resize", zoomed);
    d.remove();
    if (opener.offsetParent) window.scrollBy(0, place() - was), home === document && s.clientWidth !== wide && opener.scrollIntoView({ block: "center" }); // Safari moves the chat behind a zoomed photo; a turned phone shows the photo again
    /* The message may have been drawn again, or be gone, while its photo was open. */
    (opener.isConnected ? opener : home.querySelector(`[data-key="${CSS.escape(id)}"] .ms-photo`) || document.getElementById("ms-h"))?.focus({ preventScroll: true, ...(touched && { focusVisible: false }) }); // the ring is for the keyboard
  });
  document.body.append(d);
  d.showModal();
  d.focus({ preventScroll: true });
}
/* The photo follows one finger down, and goes when it's let go far enough or fast enough. Two fingers still zoom, and a
   zoomed photo moves as the browser moves it. */
export const goesAway = (down, ms) => down > 110 || (down > 30 && down / Math.max(ms, 1) > 0.55);
function swipeAway(d, i) {
  let from = null, down = 0;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const put = (y) => ((down = Math.max(0, y)), i.style.setProperty("--down", `${down}px`));
  const back = () => {
    from = null;
    i.classList.remove("is-held");
    put(0);
  };
  d.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.02) return back();
    from = { y: e.touches[0].clientY, x: e.touches[0].clientX, at: e.timeStamp };
  }, { passive: true });
  d.addEventListener("touchmove", (e) => {
    if (!from) return;
    if (e.touches.length > 1) return back();
    const y = e.touches[0].clientY - from.y, x = e.touches[0].clientX - from.x;
    if (!down && Math.hypot(x, y) < 8) return;
    if (e.cancelable) e.preventDefault(); // the chat behind stays where it is
    if (!down && y < Math.abs(x)) return;
    i.classList.add("is-held");
    put(y);
  }, { passive: false });
  d.addEventListener("touchend", (e) => {
    if (!from) return;
    const go = goesAway(down, e.timeStamp - from.at);
    if (!go) return back();
    from = null;
    i.classList.remove("is-held");
    if (calm()) return d.close();
    put(window.innerHeight);
    setTimeout(() => d.close(), 200);
  });
  d.addEventListener("touchcancel", back);
}

/* What stays in the box once a message has gone: the words typed while it was on its way, without the ones just sent
   (2026-12-26: "Running late" and then "Save me a spot" went out as one message). */
export const leftOver = (box, sent) => (box.trimStart().startsWith(sent) ? box.trimStart().slice(sent.length).trimStart() : box);
