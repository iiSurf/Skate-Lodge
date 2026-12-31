/* "From your coach" on the practice page (the owner's choices and approved drawing, 2026-11-30): the newest cue
   cards, with a way to report one, the newest videos a coach filmed for them (0066), and the coach's homework, ticked when a session that week met it (+15 XP, worked out
   by the database). Signed out, or with no coach, it stays hidden. Cues go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { onNewDay } from "./util.js";
import { goIcon, playIcon } from "./frame/icons.js";
import { loadSkills } from "./practice/skills.js";
import { shownToMe, shownFailed, shownWords, secondsOf, thumb } from "./coachclip/shown.js";
import { cardHref } from "./skill/link.js";
import { askFirst } from "./frame/ask.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* A mark that is seen and not read aloud: the words beside it say the same. */
const drawnOnly = (text, cls = null) => {
  const m = el("span", cls, text);
  m.setAttribute("aria-hidden", "true");
  return m;
};
/* "today", "Tuesday" for the last six days, "Dec 3" before that: a weekday alone made an old cue card look new (the sweep,
   2026-12-25). A plain date is that day here, never the evening before. */
const dayOf = (at, now = new Date()) => {
  const d = new Date(/^\d{4}-\d\d-\d\d$/.test(at) ? `${at}T12:00:00` : at), days = Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(d).setHours(12, 0, 0, 0)) / 864e5);
  return days <= 0 ? "today" : d.toLocaleDateString(undefined, days < 7 ? { weekday: "long" } : { month: "short", day: "numeric" });
};
/* A coach who has deleted their account has no name any more (gone, 0085). */
const from = (x) => (x.gone || !x.coach ? "a past coach" : x.coach);

async function start() {
  const [had, sk, shown] = await Promise.all([gameCall("my_coaching"), loadSkills().catch(() => null), shownToMe()]);
  const cut = Boolean(had?.error) || shownFailed();
  if (cut && !$("from-coach").hidden) return false; // no signal: what's here stays
  const v = had && !had.error ? had : {}, name = (id) => sk?.skills.get(id)?.name || id;
  /* The two newest from the last three weeks. The rest are on their skill cards. */
  const videos = shown.filter((s) => Date.now() - new Date(s.at) < 21 * 864e5).slice(0, 2);
  if (!v.homework?.length && !v.cues?.length && !videos.length) return ($("from-coach").hidden = true), !cut; // signed out, or none left
  /* Only homework links to the cards, so only then are they fetched: every card's words came with the Practice page (2026-12-30). */
  const { CARDS } = v.homework?.length ? await import("./skill/cards.js").catch(() => ({ CARDS: {} })) : { CARDS: {} };
  $("from-coach").hidden = false;
  $("fc-shows").replaceChildren(...videos.flatMap((s) => {
    const row = el("div", "cs-row"), words = el("span"), go = el("a", "btn cc-wide");
    go.append(playIcon(), " See it on the skill card");
    words.append(el("b", null, shownWords(s.coach, name(s.skill))), el("small", null, `${secondsOf(s.seconds)} · ${dayOf(s.at)}`));
    row.append(thumb(s), words);
    go.href = `${cardHref(s.skill)}&at=videos`;
    go.setAttribute("aria-label", `See ${s.coach}'s video of ${name(s.skill)} on the skill card`);
    return [row, go];
  }));
  $("fc-cues").replaceChildren(...(v.cues || []).slice(0, 2).flatMap((c) => [
    ...c.cues.map((t) => {
      const p = el("p", "cl-cue", t);
      p.append(el("small", null, `Cue card from ${from(c)} · ${dayOf(c.at)}`));
      return p;
    }),
    ...(c.gone ? [] : [(() => { // nobody left to report
      const b = el("button", "btn btn--plain btn--small", "Report this cue card");
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!(await askFirst(b, "Send this cue card to Skate Lodge to look at?", "Your coach isn't told.", "Send it"))) return;
        const r = await gameCall("report_cue", { p_id: c.id });
        /* At the day's report limit it said "Try again in a minute" (bug hunt, 2026-12-04). */
        $("fc-msg").textContent = r?.ok ? "Thanks for telling us. Your coach isn't told." : r?.why === "limit" ? "That's the most reports for today. Try again tomorrow." : "That didn't go through. Try again in a minute.";
      });
      return b;
    })()]),
  ]));
  $("fc-homework").replaceChildren(...(v.homework || []).map((h) => {
    const row = el("div", "cl-hw");
    const tick = drawnOnly(h.done ? "✓" : "", `cl-tick${h.done ? " is-done" : ""}`);
    const t = h.target_landed ? ` · land ${h.target_landed} of ${h.target_of}` : h.target_stars ? ` · ${h.target_stars} stars` : "";
    /* A skill with a card opens it: the skater doing it, the path on the ice, and drills. */
    const words = Object.hasOwn(CARDS, h.skill) ? el("a", "fr-link", `${name(h.skill)}${t} `) : el("span", null, `${name(h.skill)}${t}`);
    if (words.tagName === "A") words.append(goIcon());
    if (words.tagName === "A") words.href = `/skill#id=${encodeURIComponent(h.skill)}`;
    words.append(el("small", null, `Homework from ${from(h)} · ${h.done ? `done ${dayOf(h.done)}` : `week of ${new Date(`${h.week}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}`));
    row.append(tick, words, el("span", "cl-xp", h.done ? "+15 XP" : "+15"));
    return row;
  }));
  return !cut;
}

/* No signal at first: asked again when it's back, and every half minute until it comes. Homework and videos were missing with no
   word until a reload (2026-12-26). */
async function first() {
  let timer = null;
  const ok = await start().catch(() => false);
  if (ok !== false) return;
  const again = () => (clearTimeout(timer), removeEventListener("online", again), first());
  timer = setTimeout(again, 30000);
  addEventListener("online", again);
}
first();
/* Left open overnight: "today" is yesterday now. No signal: asked again in a minute. */
onNewDay(start);
