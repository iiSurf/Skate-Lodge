/* The Look picker on You (the owner, 2026-12-05). The choice is kept on this phone only, under the same name look.js
   reads before every page is drawn, and the page changes at once. Only a theme from look.js's list is ever stored. */
const KEY = "skatelodge.look.v1";
const BAR = { aurora: "#12736e", cabin: "#f8f1e6", sunrise: "#fff3ec", snowglobe: "#eeecfa", evergreen: "#eef4ee", bold: "#f7f8fb", iceberry: "#0f3b57", purplegold: "#f5f1fb", seattle: "#eef6f3", nightice: "#0d1530", journal: "#fbf6ea" };

export function pickLook(name, doc = document, store = localStorage) {
  if (!Object.hasOwn(BAR, name)) return false;
  try { store.setItem(KEY, name); } catch { /* a private window may refuse; the page still changes */ }
  doc.documentElement.setAttribute("data-theme", name);
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[name]);
  return true;
}

if (typeof document !== "undefined") {
  const now = document.documentElement.getAttribute("data-theme");
  for (const r of document.querySelectorAll('input[name="look"]')) {
    r.checked = r.value === now;
    r.addEventListener("change", () => { if (r.checked) pickLook(r.value); });
  }
  /* The account page shows this card once its own card is drawn. If that never happens (no signal, a script that
     didn't load), the picker still appears: it needs no account. */
  const card = document.getElementById("look");
  if (card?.hidden) setTimeout(() => { card.hidden = false; }, 4000);
}
