/* How tonight's plan is going: one line per planned skill, from today's sessions in the practice log and the one being
   written (Log). Home's ring and pictures and Practice's list all say the same because they all ask here (the new look,
   2026-12-23). Pure, so it can be tested. */

import { totalTries, targetMet } from "./log.js";

/* An entry with everything done today for that skill: tries added up, the best stars. */
function today(entries, target) {
  const tries = {};
  let any = false, stars = 0;
  for (const e of entries) {
    if (e.tries) for (const [k, n] of Object.entries(e.tries)) (tries[k] = (tries[k] || 0) + n), (any = any || n > 0);
    stars = Math.max(stars, e.stars || 0);
  }
  return { tries: any ? tries : null, stars, target };
}

/* plan: the log's plan; sessions: the log's; draft: the session being written, or null; day: today.
   Each: { skillId, target, coach, landed, tries, stars, done, part (0 to 1), fresh (never logged before) }. */
export function tonight(plan, sessions, draft, day) {
  const now = (sessions || []).filter((s) => s.date === day && s.id !== draft?.id);
  if (draft && draft.date === day) now.push(draft);
  const before = new Set((sessions || []).filter((s) => s.date !== day).flatMap((s) => s.entries.map((e) => e.skillId)));
  return (plan?.items || []).map((it) => {
    const e = today(now.flatMap((s) => s.entries.filter((x) => x.skillId === it.skillId)), it.target), n = totalTries(e.tries), landed = e.tries?.landed || 0, met = targetMet(e);
    const done = met ?? (n > 0 || e.stars > 0), t = it.target;
    const part = done ? 1 : t && "of" in t ? Math.min(0.95, landed / t.landed) : t?.stars ? Math.min(0.95, e.stars / t.stars) : 0;
    return { skillId: it.skillId, target: t, coach: it.coach || null, landed, tries: n, stars: e.stars, done, part, fresh: !before.has(it.skillId) && !n && !e.stars };
  });
}

/* The few words under a skill's name. */
export function tonightWords(x) {
  const t = x.target;
  if (x.tries) return x.done && t ? "Done" : `${x.landed} of ${t && "of" in t ? Math.max(t.of, x.tries) : x.tries}`;
  if (x.stars) return x.done && t ? "Done" : `${x.stars} ${x.stars === 1 ? "star" : "stars"}`;
  if (x.coach) return `From ${x.coach}`;
  if (t && "of" in t) return `Land ${t.landed} of ${t.of}`;
  if (t?.stars) return `Aim for ${t.stars} ${t.stars === 1 ? "star" : "stars"}`;
  return x.fresh ? "New" : "Not yet";
}
