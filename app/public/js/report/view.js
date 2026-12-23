/* The weekly report card's page (/sessions#report=<any day of the week>), drawn inside Sessions. The look is
   design/last-notes.html, approved by the owner 2026-12-22. DOM calls only, never HTML strings; nothing moves. */

import * as M from "../sessions/model.js";
import * as W from "../season/week.js";
import { el, btn, link, sheet } from "../skates/ui.js";
import { cleanLog } from "../practice/log.js";
import { PRACTICE_KEY, readLog } from "../skates/store.js";
import { stamp } from "../account/stamps.js";
import { loadVideos, watchButton } from "../videos.js";
import { reportCard, keepOptions } from "./model.js";
import { WEEK_PICKS_KEY, MAX_PICKS, cleanWeekPicks, withPicks } from "./picks.js";

export function readPicks(storage = globalThis.localStorage) {
  try {
    return cleanWeekPicks(JSON.parse(storage.getItem(WEEK_PICKS_KEY) || "null"));
  } catch {
    return cleanWeekPicks(null);
  }
}

/* Saves next week's picks, and adds each one to the practice plan if it isn't there (a coach's cues and targets already
   in the plan stay as they are). Returns how many the plan had room for, or null when this phone can't save. */
export function savePicks(week, skills, storage = globalThis.localStorage) {
  const log = readLog();
  const have = new Set(log.plan.items.map((i) => i.skillId));
  const fresh = skills.filter((s) => !have.has(s));
  const next = cleanLog({ ...log, plan: { ...log.plan, items: [...log.plan.items, ...fresh.map((skillId) => ({ skillId, target: null }))] } });
  try {
    storage.setItem(WEEK_PICKS_KEY, JSON.stringify(withPicks(readPicks(storage), week, skills)));
    stamp("weekpicks", undefined, storage);
    if (fresh.length) {
      storage.setItem(PRACTICE_KEY, JSON.stringify(next));
      stamp("plan", undefined, storage);
    }
  } catch {
    return null;
  }
  return skills.filter((s) => next.plan.items.some((i) => i.skillId === s)).length;
}

const stars = (n) => {
  const s = el("span", "ss-st", "★".repeat(n));
  s.append(el("em", null, "★".repeat(5 - n)));
  s.setAttribute("aria-label", `${n} of 5 stars`);
  s.setAttribute("role", "img");
  return s;
};

/* ctx: { log, colors, skills (the lists or null), skillName(id), today, syncSoon() }. Returns the page's parts. */
export function drawReport(week, ctx) {
  const card = reportCard(week, { sessions: ctx.log.sessions, picks: readPicks(), today: ctx.today });
  const out = [];
  const part = (title, note) => {
    const c = el("section", "card ss-sec");
    c.append(el("h2", null, title));
    if (note) c.append(el("p", "note", note));
    return c;
  };

  /* The week before and after, when there is one to see. */
  const nav = el("nav", "rc-nav");
  nav.setAttribute("aria-label", "Weeks");
  const weeks = W.weeksWithSessions(ctx.log.sessions, ctx.today);
  const older = weeks.find((w) => w.start < week.start);
  const newer = [...weeks].reverse().find((w) => w.start > week.start) || (week.start < W.weekFrom(ctx.today).start ? W.weekFrom(ctx.today) : null);
  for (const [w, before] of [[older, true], [newer, false]]) {
    if (!w) {
      nav.append(el("span"));
      continue;
    }
    const label = W.weekLabel(w, ctx.today);
    const a = link(before ? `‹ ${label}` : `${label} ›`, "rc-go", `#report=${w.start}`);
    a.setAttribute("aria-label", `${before ? "Earlier" : "Later"}: ${label}`);
    nav.append(a);
  }
  if (older || newer) out.push(nav);

  const sum = el("div", "card rc-sum");
  for (const [n, t] of [[String(card.count), card.count === 1 ? "session" : "sessions"], [M.hm(card.minutes), "on the ice"], [String(card.skills.length), card.skills.length === 1 ? "skill" : "skills"]]) {
    const d = el("div");
    d.append(el("b", null, n), el("span", null, t));
    sum.append(d);
  }
  out.push(sum);

  /* Each session, with its times when it was timed. */
  const ses = part("Sessions");
  if (!card.count) ses.append(el("p", "note", card.soFar ? "None yet this week." : "None this week. Weeks off count as rest."));
  for (const s of card.sessions) {
    const a = link("", "rc-ses", `#s=${encodeURIComponent(s.id)}`);
    const c = ctx.colors.get(s.rink?.name);
    if (c) a.style.setProperty("--c", c);
    const { wd, n } = M.dayParts(s.date);
    const day = el("span", "rc-day");
    day.append(el("small", null, wd), el("b", null, String(n)));
    const what = el("span", "rc-what");
    what.append(el("b", null, s.startedAt ? `${M.clockTime(s.startedAt)} – ${M.clockTime(s.endedAt)}` : "No times: logged after"), el("small", null, s.rink?.name || "No rink named"));
    a.append(day, what, el("b", "rc-min", M.hm(s.minutes)));
    ses.append(a);
  }
  if (card.sessions.some((s) => s.startedAt)) ses.append(el("p", "note", "Only you see these times."));
  out.push(ses);

  if (card.skills.length) {
    const sk = part("What you worked on");
    for (const k of card.skills) {
      const row = el("div", "rc-row");
      row.append(el("b", null, ctx.skillName(k.skillId)));
      const v = el("span", "rc-v");
      if (k.tries) v.append(el("span", null, `${k.landed} of ${k.tries} landed`));
      if (k.stars) v.append(stars(k.stars));
      if (k.up) {
        const u = el("span", "rc-up", `↑ from ${k.up.from}`);
        u.setAttribute("aria-label", k.up.words);
        u.setAttribute("role", "img");
        v.append(u);
      } else if (k.first) v.append(el("span", "rc-up", "new"));
      row.append(v);
      sk.append(row);
    }
    out.push(sk);
  }

  if (card.needs.length) {
    const nd = part("Still needs work");
    for (const k of card.needs) {
      const row = el("div", "rc-row");
      row.append(el("b", null, ctx.skillName(k.skillId)), el("span", "rc-v", k.why));
      nd.append(row);
      const slot = el("div");
      nd.append(slot);
      loadVideos().then((v) => {
        const b = watchButton(v, k.skillId, ctx.skillName(k.skillId));
        if (b) slot.replaceWith(b);
      });
    }
    nd.append(el("p", "note", "From your own ratings and targets, never a grade."));
    out.push(nd);
  }

  /* Next week's picks: only while that week is still ahead or going on. */
  if (W.weekFrom(card.next.week).end >= ctx.today) out.push(nextCard(card, ctx));

  if (card.said.length) {
    const sd = part(card.soFar ? "You said you'd work on" : "You'd said you'd work on");
    for (const k of card.said) {
      const row = el("div", "rc-row");
      row.append(el("b", null, ctx.skillName(k.skillId)), el("span", k.done ? "rc-v rc-up" : "rc-v", k.done ? "✓ worked on it" : card.soFar ? "not yet" : "not this time, and that's fine"));
      sd.append(row);
    }
    out.push(sd);
  }

  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  if (card.count) {
    out.push(btn("Save as a picture", "btn btn--plain", async () => {
      const { saveReportPicture } = await import("./picture.js");
      msg.textContent = await saveReportPicture(card, week, ctx.skillName).catch(() => "The picture couldn't be made.");
    }), msg);
  }
  return out;
}

function nextCard(card, ctx) {
  const c = el("section", "card ss-sec");
  const going = card.next.week <= ctx.today;
  c.append(el("h2", null, going ? "This week I want to…" : "Next week I want to…"));
  const picked = new Set(card.next.picked);
  const keep = keepOptions(card);
  let fresh = [...picked].filter((s) => !keep.includes(s));
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const save = btn("Put these in my plan", "btn", () => {
    const n = savePicks(card.next.week, [...picked]);
    msg.textContent = n === null ? "This device couldn't save that." : !picked.size ? "Cleared. Your plan stays as it was."
      : n < picked.size ? "Saved. Your plan is full, so some aren't in it: take one off in Practice first." : "Saved. They're in your plan in Practice.";
    ctx.syncSoon();
  });
  const paint = () => {
    save.disabled = !picked.size && !card.next.picked.length;
  };
  const chip = (id) => {
    const b = btn("", "chip", () => {
      if (picked.has(id)) picked.delete(id);
      else if (picked.size >= MAX_PICKS) return void (msg.textContent = `${MAX_PICKS} is plenty for one week. Take one off first.`);
      else picked.add(id);
      msg.textContent = "";
      show();
      paint();
    });
    const show = () => {
      b.setAttribute("aria-pressed", String(picked.has(id)));
      b.textContent = `${picked.has(id) ? "✓ " : ""}${ctx.skillName(id)}`;
    };
    show();
    return b;
  };
  const group = (title, ids, extra) => {
    const g = el("div", "cluster");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", title);
    g.append(...ids.map(chip), ...(extra ? [extra] : []));
    return [el("p", "rc-k", title), g];
  };
  if (keep.length) c.append(...group("Keep working on", keep));
  const add = btn("+ Pick a skill", "chip", () => pickSkill(ctx, add, (id) => {
    if (picked.size >= MAX_PICKS && !picked.has(id)) return void (msg.textContent = `${MAX_PICKS} is plenty for one week. Take one off first.`);
    if (!picked.has(id)) {
      picked.add(id);
      if (!keep.includes(id)) {
        if (!fresh.includes(id)) fresh = [...fresh, id];
        add.before(chip(id));
      }
    }
    paint();
  }));
  add.disabled = !ctx.skills;
  c.append(...group("Start something new", fresh, add), save, msg);
  paint();
  return c;
}

/* A skill from the lists, by level. */
function pickSkill(ctx, opener, onPick) {
  const { d, in_ } = sheet("Pick a skill", "From your skill lists.");
  const field = el("label", "field");
  const sel = el("select");
  for (const l of ctx.skills.levels) {
    const o = el("option", null, `${l.name} (${l.list})`);
    o.value = l.key;
    sel.append(o);
  }
  sel.value = (ctx.skills.levels.find((l) => l.name === "Pre-Free Skate") || ctx.skills.levels[0]).key;
  field.append(el("span", null, "Level"), sel);
  const list = el("div", "rc-list");
  const fill = () => {
    const l = ctx.skills.levels.find((x) => x.key === sel.value);
    list.replaceChildren(...l.skillIds.map((id) => btn(ctx.skills.skills.get(id).name, "rc-pick", () => {
      d.close();
      onPick(id);
      opener.focus();
    })));
  };
  sel.addEventListener("change", fill);
  fill();
  in_.append(field, list, btn("Not now", "btn btn--plain", () => d.close()));
  d.showModal();
}
