/* GET /api/week?start=YYYY-MM-DD (a Monday): every rink, and the public sessions in that week with where each came from and
   when its calendar was last read. Public information only; no account, nothing about any person. */

import { createStore } from "../server/store.js";
import { send, query } from "../server/http.js";
import { isDay } from "../public/js/ice.js";
import { addDays, weekKey } from "../public/js/util.js";
import { todayIn, DAYS_AHEAD } from "../public/js/schedule.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Use GET." }, { allow: "GET" });
  const today = todayIn("America/Los_Angeles");
  const thisWeek = weekKey(today);
  const q = query(req);
  /* "start" once, and nothing else: each extra parameter (?cb=123) is a new key in the shared cache, so every made-up one
     would reach the database again (sweep, 2026-12-13). */
  if ([...q.keys()].some((k) => k !== "start") || q.getAll("start").length > 1) {
    return send(res, 400, { error: "Ask for a Monday from this week on." }, { "cache-control": "no-store" });
  }
  const asked = q.get("start") || thisWeek;
  /* Only real Mondays from this week up to the last week we keep. Sessions are kept from today to today + DAYS_AHEAD - 1,
     so a Monday after that last day would only be an empty week (second look, 2026-12-05). */
  if (!isDay(asked) || weekKey(asked) !== asked || asked < thisWeek || asked > addDays(today, DAYS_AHEAD - 1)) {
    return send(res, 400, { error: "Ask for a Monday from this week on." }, { "cache-control": "no-store" });
  }
  try {
    const store = createStore();
    /* The reports and the counts are a bonus: if one can't be read (say, before its SQL is run), the week still loads. */
    const bonus = (name, none) => store[name]().catch((err) => {
      console.error(`${name} failed:`, err && err.message);
      return none;
    });
    /* All asked at once: one after another, a visitor waited for each. */
    const [rinks, { sessions, checks, sources, demo }, reports, crowd] = await Promise.all([
      store.rinks(), store.week(asked, addDays(asked, 6)), bonus("reports", []), bonus("crowd", { now: [], past: [] }),
    ]);
    return send(res, 200, { start: asked, today, rinks, sources, sessions, checks, reports, crowd, demo: demo === true }, { "cache-control": "public, max-age=60, s-maxage=300" });
  } catch (err) {
    console.error("week failed:", err && err.message);
    return send(res, 503, { error: "Schedules are not available right now." }, { "cache-control": "no-store" });
  }
}
