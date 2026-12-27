/* What a message's words, links and photos look like on the page. */
import { ask } from "./api.js";
import { blocksOf, piecesOf, linkWords } from "./model.js";
import { pictureUrl } from "./pictures.js";
import { el, button, hidden, sheetOf } from "./el.js";

/* m.words with its lists, the @s that reached someone, and links, which say where they go and ask before leaving. */
export function wordsOf(m, me) {
  if (m.broken) return el("p", "ms-words", "This message can't be opened.");
  const box = el("div", "ms-words");
  const put = (into, line) => into.append(...piecesOf(line, m.at_names || [], me).map((p) => {
    if (p.at) return el("span", `ms-at${p.you ? " is-you" : ""}`, `@${p.at}`);
    if (!p.link) return p.text;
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
  const end = s.scrollHeight - s.scrollTop - s.clientHeight < 160, above = at.getBoundingClientRect().bottom < 0 && !CSS.supports("overflow-anchor", "auto"), tall = s.scrollHeight;
  change();
  if (end || above) s.scrollTop += s.scrollHeight - tall;
}
export function photoOf(id, who) {
  const b = button("Photo", "ms-photo", async () => {
    const u = await b.load();
    if (u) big(u, who, b);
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
function big(url, who, opener) {
  const d = el("dialog", "ms-big"), i = new Image();
  d.setAttribute("aria-label", `Photo from ${who}`);
  i.src = url;
  i.alt = `Photo from ${who}`;
  d.tabIndex = -1; // opened on the photo, with no ring around Close
  d.append(button("Close", null, () => d.close()), i);
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    d.remove();
    opener.focus({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();
  d.focus({ preventScroll: true });
}

/* What stays in the box once a message has gone: the words typed while it was on its way, without the ones just sent
   (2026-12-26: "Running late" and then "Save me a spot" went out as one message). */
export const leftOver = (box, sent) => (box.trimStart().startsWith(sent) ? box.trimStart().slice(sent.length).trimStart() : box);
