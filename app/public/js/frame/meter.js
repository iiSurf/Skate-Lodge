/* A bar that fills (lk-meter in frame.css): c is its colour there, say what it means for someone who can't see it. */
export function meter(percent, c, say = null) {
  const m = document.createElement("span"), i = document.createElement("i");
  m.className = "lk-meter";
  m.dataset.c = c;
  if (say) (m.setAttribute("role", "img"), m.setAttribute("aria-label", say));
  i.style.setProperty("--p", `${Math.max(0, Math.min(100, Math.round(percent)))}%`);
  m.append(i);
  return m;
}
