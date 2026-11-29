/* Made-up earlier practice for a demo on this computer: practice sessions at two rinks, and some Jump Lab attempts that
   didn't land. Every name, date and number here is invented. */
import { deleteAll, saveJump } from "/js/jump/history.js";

const OUT = (n) => Object.fromEntries(["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((k) => [k, n[k] || 0]));
const kent = { id: "kent", name: "Kent Valley Ice Centre" }, brem = { id: "bremerton", name: "Bremerton Ice Center" };
const session = (id, date, rink, entries) => ({ id, date, savedAt: `${date}T20:30:00.000Z`, minutes: 60, rink, note: "", entries });
const line = (skillId, tries, stars = 0) => ({ skillId, tries: tries ? OUT(tries) : null, stars, target: null, note: "" });

document.getElementById("seed").addEventListener("click", async () => {
  const log = {
    schema: 1,
    plan: { bookedMin: 60, items: [{ skillId: "pre-free-skate.waltz-jump", target: { landed: 3, of: 8 } }, { skillId: "pre-free-skate.one-foot-upright-spin", target: { stars: 4 } }] },
    sessions: [
      session("demo-1", "2026-10-06", kent, [line("pre-free-skate.waltz-jump", { fell: 3, "two-footed": 2 }), line("pre-free-skate.one-foot-upright-spin", null, 2)]),
      session("demo-2", "2026-10-20", brem, [line("pre-free-skate.waltz-jump", { fell: 2, "two-footed": 3, popped: 1 }), line("pre-free-skate.one-foot-upright-spin", null, 2)]),
      session("demo-3", "2026-11-02", kent, [line("pre-free-skate.waltz-jump", { "two-footed": 4, "stepped-out": 2 }), line("pre-free-skate.one-foot-upright-spin", null, 3)]),
      session("demo-4", "2026-11-16", kent, [line("pre-free-skate.waltz-jump", { "two-footed": 3, "stepped-out": 3, fell: 1 }), line("pre-free-skate.one-foot-upright-spin", null, 3)]),
    ],
  };
  localStorage.setItem("skatelodge.practice.v1", JSON.stringify(log));
  localStorage.removeItem("skatelodge.practice.v1.draft");
  localStorage.setItem("skatelodge.lastRink.v1", JSON.stringify(kent));
  await deleteAll();
  const empty = { fps: 60, rough: false, turnsLow: null, turnsHigh: null, turns: null, clear: null, share: null, msPerFrame: null };
  for (const [when, outcome] of [["2026-11-09T19:42", "fell"], ["2026-11-12T19:15", "popped"], ["2026-11-14T19:28", "under-rotated"]]) {
    await saveJump({ savedAt: new Date(when).toISOString(), jump: "axel", level: 3, tried: 3.5, outcome, note: "", when, rink: kent, measured: empty, points: { w: 1080, h: 1920, fps: 60, from: 0, frames: [] } }, null);
  }
  document.getElementById("out").textContent = "Done: 4 practice sessions and 3 Jump Lab attempts, all made up.";
});
