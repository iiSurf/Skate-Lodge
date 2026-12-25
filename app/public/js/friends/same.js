/* Friends, Club and Home: signed out, or signed in as someone else, in another tab. Nothing of the last skater stays on the
   screen, and the page starts again (sweep, 2026-12-23). Read on this device alone, so losing the signal clears nothing. */
import { storedSession } from "../frame/cloud.js";

const skater = () => {
  const s = storedSession();
  return s?.ready ? s.user : null;
};

/* title: the page's own heading. forget(): anything it kept in this tab, such as a waiting code. */
export function onlyFor(title, forget) {
  let owner = skater();
  const look = () => {
    const is = skater();
    if (is === owner) return;
    const had = owner;
    owner = is;
    if (!had) return; // signed in since: nothing was here
    document.querySelector("main").hidden = true;
    /* Names and faces stand at the top too, beside the heading (the separate review, 2026-12-24). */
    for (const n of document.querySelectorAll("header.top > :not(.top-in, .hm-rink), header.top .top-in > button")) n.hidden = true;
    delete document.body.dataset.mate;
    document.querySelector("h1").textContent = title;
    document.title = `Skate Lodge: ${title.toLowerCase()}`;
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    for (const i of document.querySelectorAll("main input")) if (i.type === "text" || i.type === "search") i.value = "";
    forget();
    history.replaceState(null, "", location.pathname);
    location.reload();
  };
  window.addEventListener("storage", (e) => (!e.key || e.key.startsWith("sb-")) && look());
  window.addEventListener("pageshow", look);
  document.addEventListener("visibilitychange", look);
}
