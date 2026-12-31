/* Small builders the messages screens share. Words only ever go on the page as text. */
import { icon } from "../frame/icons.js";

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
export const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
export const hidden = (text, cls = null) => {
  const s = el("span", cls, text);
  s.setAttribute("aria-hidden", "true");
  return s;
};
/* One of our line icons in its colored tile (css/frame.css, .jelly). */
export const jewel = (name, color, small = true) => {
  const s = hidden(null, `jelly${small ? " jelly--s" : ""}`);
  s.dataset.c = color;
  s.append(icon(name));
  return s;
};
/* A row in a sheet: its icon and what it does. */
export const act = (name, color, text, run) => {
  const b = button(null, "ms-act", run);
  b.append(jewel(name, color), el("span", null, text));
  return b;
};
/* A time as it's shown, with am or pm for a screen reader and when pointed at. */
export const clockOf = (at, words, full) => {
  const t = el("time"), [, short, half] = /^(.*?)( [ap]m)?$/.exec(words);
  t.dateTime = at;
  t.title = full;
  t.append(short, ...(half ? [el("span", "sr", half)] : []));
  return t;
};
/* A sheet from the bottom. fill(...) puts a new screen in it and the focus on its first control. */
export function sheetOf(opener, label) {
  const d = el("dialog", "bell-sheet ms-sheet"), box = el("div", "bell-in");
  d.setAttribute("aria-label", label);
  d.append(box);
  /* hold(true): something is on its way that can't be called back, so a tap outside or Escape doesn't close it. */
  let held = false;
  d.addEventListener("click", (e) => e.target === d && !held && d.close());
  d.addEventListener("cancel", (e) => held && e.preventDefault());
  d.addEventListener("close", () => {
    d.remove();
    opener?.focus?.({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();
  const fill = (...children) => {
    box.replaceChildren(el("div", "bell-grab"), ...children.filter(Boolean));
    (box.querySelector("[data-first]") || box.querySelector("button, input, select"))?.focus();
  };
  return { fill, close: () => d.close(), open: () => d.isConnected && d.open, hold: (on) => (held = on) };
}
/* A sheet's title that is read first, so no button starts out with the ring around it. */
export function titleFirst(text) {
  const h = el("h2", "ms-more", text);
  h.tabIndex = -1;
  h.dataset.first = "";
  return h;
}
/* In a row drawn again, the same button as the one that was in use: another one there would be tapped by mistake. */
const what = (b) => `${b.className} ${(b.getAttribute("aria-label") || "").split(",")[0]}`;
export const likeIt = (row, was) => {
  const all = [...(row?.querySelectorAll("button, a") || [])];
  return all.find((b) => what(b) === what(was)) || all.find((b) => b.matches(".ms-opt")) || all[0];
};
