/* Small builders the messages screens share. Words only ever go on the page as text. */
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
/* A sheet from the bottom. fill(...) puts a new screen in it and the focus on its first control. */
export function sheetOf(opener, label) {
  const d = el("dialog", "bell-sheet ms-sheet"), box = el("div", "bell-in");
  d.setAttribute("aria-label", label);
  d.append(box);
  d.addEventListener("click", (e) => e.target === d && d.close());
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
  return { fill, close: () => d.close(), open: () => d.isConnected && d.open };
}
