/* POST /api/push: "a change may have gone live; send what's due." The page that confirmed a change calls it, the week
   calls it on each signed-in visit (so a closed tab doesn't hold alerts back), and the Account page after turning alerts
   on. It takes nothing from the caller but proof they're signed in: no names, addresses, or words. The database decides
   what's due (public.push_due in 0020_push.sql: claimed once, one per skater, at most 10 a day, only sessions they
   picked), and the words on the phone are fixed. So calling it can only send alerts that were already owed, and calling
   it again sends nothing new. */

import { send, hasSecret } from "../server/http.js";
import { checkKey } from "../server/store.js";
import { vapidKeys, sendPush, sharpenMessage, NEW_MESSAGE, MENTION, CLUB_DATE } from "../server/webpush.js";
import { spikeMessage } from "../server/spikes.js";

/* Asked with the caller's own sign-in: only a ready account (two-step sign-in, a profile, not closed) may ring, and the
   database lets a flush through at most once every 5 seconds, whoever rings (public.push_ring, 0020). */
async function mayRing(env, token) {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token || "")) return "no";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/push_ring`, {
    method: "POST",
    headers: { apikey: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable"), authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(FLUSH.callMs),
  });
  if (!r.ok) return "no";
  return (await r.json()) === true ? "go" : "wait";
}

async function rpc(env, name, body) {
  const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(FLUSH.callMs),
  });
  if (!r.ok) throw new Error(`${name} answered ${r.status}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

/* How many sends run at once, and how long a flush may keep starting new ones. A flush can be handed up to 100 skaters'
   alerts and 100 skaters' blade alerts, up to 5 phones each, and each send may take sendPush's 5 seconds: ten at a time,
   one batch after another, was up to 500 seconds against the function's 30 (vercel.json). Now they share one pool, a slow
   phone holds up only its own slot, and nothing new starts after the budget (sweep, 2026-12-13). Alerts the database
   already claimed but this flush did not start are logged as a count.
   The whole call fits in api/push.js's maxDuration (vercel.json, 30 s): the ring check and the two lists (asked side by
   side) are one callMs each, then budgetMs of starting sends and forgets, then at most one more callMs for whatever
   started last, and one to say which message alerts got through: 5 + 5 + 8 + 5 + 5 = 28 s (tests/sweep-12-push.test.js reads these numbers). */
export const FLUSH = Object.freeze({ concurrent: 200, budgetMs: 8000, callMs: 5000 });

async function pool(items, size, work) {
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      await work(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane));
}

export async function flush(env = process.env, opts = {}) {
  const keys = vapidKeys(env);
  if (!keys) return { sent: 0, off: true };
  const clock = opts.clock || Date.now;
  const deadline = clock() + (opts.budgetMs ?? FLUSH.budgetMs);
  /* Session changes (0020), full blades with their minutes (0030), then new messages (0054), then new clubs, for the owner (0058), and calendar
     reminders (0060). Each claimed once by the database. Asked side by side so two slow answers don't add up. One that fails gives nothing this time, and the others, already claimed, still go. */
  const due = (name) => rpc(env, name).catch((err) => {
    console.log(`push: ${name} stopped (${err && err.name ? err.name : "error"})`);
    return [];
  });
  const [ice, sharpen, words, clubs, dates] = await Promise.all([due("push_due"), due("push_due_sharpen"), due("push_due_messages"), due("push_due_clubs"), due("push_due_reminders")]);
  /* Messages first: people wait for those. */
  const phones = [...(Array.isArray(words) ? words.map((p) => ({ ...p, message: p.at === true ? MENTION : NEW_MESSAGE, urgent: true })) : []),
    ...(Array.isArray(ice) ? ice : []), ...(Array.isArray(sharpen) ? sharpen.map((p) => ({ ...p, message: sharpenMessage(p.minutes) })) : []),
    ...(Array.isArray(dates) ? dates.map((p) => ({ ...p, message: CLUB_DATE })) : []),
    ...(Array.isArray(clubs) ? clubs.map((p) => ({ ...p, message: spikeMessage(p.what, p.n, p.club) })) : [])]; // the owner's phones only (0058)
  if (!phones.length) return { sent: 0 };
  let sent = 0, gone = 0, failed = 0, late = 0;
  const through = []; // message alerts Apple or Google took: the database tries the rest again (0096)
  const send = { timeoutMs: FLUSH.callMs, ...opts };
  delete send.clock;
  delete send.budgetMs;
  await pool(phones, FLUSH.concurrent, async (p) => {
    if (clock() >= deadline) return void late++;
    const r = await sendPush(p, keys, p.message ? { ...send, message: p.message, urgent: p.urgent === true } : send);
    if (r === "sent") {
      sent++;
      if (Number.isSafeInteger(p.id) && Number.isSafeInteger(p.turn)) through.push({ id: p.id, turn: p.turn });
    }
    else if (r === "gone") {
      gone++;
      /* In the same pool, so a hundred gone phones are forgotten side by side, not one 5-second call after another.
         One found gone after the budget stays on the list, and the next flush that finds it gone forgets it. */
      if (clock() < deadline) await rpc(env, "forget_dead_phone", { p_endpoint: p.endpoint }).catch(() => {});
    } else failed++;
  });
  if (through.length) await rpc(env, "push_sent", { p_done: through }).catch((err) => console.log(`push: push_sent stopped (${err && err.name ? err.name : "error"})`)); // they ring once more, rather than never
  /* Counts only: never an address, a key or who. */
  console.log(`push: ${phones.length} phones, ${sent} sent, ${gone} gone, ${failed} failed${late ? `, ${late} not started (out of time)` : ""}`);
  return { sent };
}

/* How long a ring that was told "wait" should wait before the page rings once more: a little over the database's 5
   seconds. The page waits, not this function: a function held open for the gap on every call could be made to run up
   server time (the separate review, 2026-12-04). */
export const ringGap = { ms: 5500 };

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  const env = process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return send(res, 200, { ok: true });
  try {
    /* GitHub's job (reminders.yml): the spare for the database's timer below. GitHub often starts it hours late. */
    if (hasSecret(req, env.JOB_SECRET)) {
      await flush(env);
      return send(res, 200, { ok: true }, { "cache-control": "no-store" });
    }
    /* The database itself: with each new message (0096), and on its timers (0062, 0096) when something is due. A ticket works once, for 2 minutes. */
    const ticket = /^Ticket ([0-9a-f]{64})$/.exec(String(req.headers.authorization || ""));
    if (ticket) {
      if ((await rpc(env, "take_push_ticket", { p_ticket: ticket[1] })) !== true) return send(res, 401, { error: "Sign in first." });
      await flush(env);
      return send(res, 200, { ok: true }, { "cache-control": "no-store" });
    }
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    const may = await mayRing(env, token);
    if (may === "no") return send(res, 401, { error: "Sign in first." });
    /* Another ring flushed under 5 seconds ago, maybe just before this caller's change went live: it waited for the next
       visit to the week, which may never come (bug hunt, 2026-12-04). The answer asks the page to ring once more after
       the gap (push.js ringPush). */
    if (may === "wait") return send(res, 200, { ok: true, again: ringGap.ms }, { "cache-control": "no-store" });
    await flush(env);
    /* The answer says nothing about who was sent what. */
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  } catch (err) {
    console.log(`push: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 80)})`);
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  }
}
