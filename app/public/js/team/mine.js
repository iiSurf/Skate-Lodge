/* Your own ice on the club's calendar page, when "My ice" is ticked (design/club-calendar.jpg, screen 2): this week's and next week's,
   the same sessions as "Your next ice" on Home (home/logic.js). Worked out on this device, and only ever on your own page. */
import { addDays } from "../util.js";
import { kindName } from "../ice.js";
import { joinBlocks } from "../schedule.js";
import { fromShared } from "../shared.js";
import { gameCall } from "../account/auto.js";
import { getClient } from "../account/client.js";
import { MY_ICE } from "../myice.js";
import { nextPicked, laterIce, keyOf } from "../home/logic.js";
import { weekOf } from "./caldays.js";

/* A session as the calendar has its events. */
export const asEvent = (s, rink) => ({ what: "ice", ref: keyOf(s), kind: "ice", title: kindName(s.kind), day: s.date, last_day: null, at: s.start, until: s.end, place: rink || null });

const kept = (key) => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return (Array.isArray(v) ? v : []).filter((k) => typeof k === "string").slice(0, 500);
  } catch {
    return [];
  }
};
const week = async (start) => {
  const res = await fetch(`/api/week?start=${encodeURIComponent(start)}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
export async function myIce(today) {
  const sunday = weekOf(today)[0], monday = today === sunday ? addDays(sunday, -6) : addDays(sunday, 1), to = addDays(monday, 13), sb = await getClient().catch(() => null);
  const [one, two, shared, picked] = await Promise.all([week(monday), week(addDays(monday, 7)).catch(() => null), sb?.rpc("shared_week", { p_from: monday, p_to: to }).then((r) => (Array.isArray(r.data) ? r.data.map(fromShared).filter(Boolean) : []), () => []), gameCall("my_ice", { p_from: monday, p_to: to }).catch(() => null)]);
  const rinks = new Map(), all = [...(shared || [])];
  for (const w of [one, two].filter(Boolean)) {
    for (const r of w.rinks || []) rinks.set(r.id, r.name);
    all.push(...joinBlocks(w.sessions || []));
  }
  const local = new Set(kept("skatelodge.picks.v1")), account = Array.isArray(picked?.picks) ? new Set(picked.picks) : null, chosen = new Set(kept(MY_ICE));
  const isPick = (k) => (account && k.startsWith("shared:") ? account.has(k.slice(7)) : local.has(k)), next = nextPicked(all, isPick, today, 0, chosen);
  return next ? [next, ...laterIce(all, isPick, next, chosen, 30)].map((s) => asEvent(s, rinks.get(s.rinkId))) : [];
}
