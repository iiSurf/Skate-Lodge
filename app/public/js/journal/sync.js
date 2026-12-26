/* Journal pages, synced with the skater's account (0033), after the programs (account/records.js), from the practice
   log's sync (account/sync.js), so the same protections hold: nothing goes until this phone has synced with this
   account or the skater said yes, one sync at a time, deletions go first, and a sign-out during the sync stops it
   writing to the phone.

   Like a program, a page changed on two phones before either syncs is replaced whole by the later change. A page deleted
   here waits as a deletion (waiting.js) and is deleted from the account first; one deleted on another phone (gone from
   the account, saved there before, and not changed here since) is removed here too. A page whose program isn't on this
   phone anymore goes with it: the account deletes such pages itself when the program goes. Only the fields below are
   ever sent, and everything brought down is cleaned as the page would clean it. */

import { cleanPage, pageId, splitId } from "./model.js";
import { wasThere } from "../account/records.js";

const ms = (iso) => {
  const t = Date.parse(iso || "");
  return Number.isFinite(t) ? t : 0;
};
const inRange = (t) => t >= Date.UTC(2000, 0, 1) && t <= Date.UTC(2100, 0, 1);
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/* A refusal of the row itself (a rule of the table, a program the account doesn't have, the limit of pages), as
   opposed to no signal or no permission, which stop the sync. */
const rowRefused = (r) => Boolean(r.error) && (/^2[23]/.test(String(r.error.code || "")) || r.error.code === "54000");
/* The account has no journal yet: the site went live before 0033 reached it. The journal waits; the rest of the sync
   goes on (the separate review, 2026-12-12). The real project answers a missing table with 404 and PGRST205 (checked
   2026-12-12); 42P01 is Postgres's own "no such table" (from memory, not checked). */
const noTable = (r) => Boolean(r.error) && (r.error.code === "PGRST205" || r.error.code === "42P01" || r.status === 404);

/* ---------- pure ---------- */

/* The session goes only when the page has one (0039): the account keeps it only if it is one of the skater's own. */
export const pageRow = (p) => ({ program_id: p.program, day: p.day, feel: p.feel, marks: p.marks, words: p.words, next: p.next, updated_at: p.updated, ...(p.session ? { session_id: p.session } : {}) });
export const pageFromRow = (r, user) => cleanPage({ program: r.program_id, day: r.day, feel: r.feel, marks: r.marks, words: r.words, next: r.next, updated: r.updated_at, acct: user, synced: r.updated_at, session: r.session_id });

/* What to do with each page. local: this phone's pages; remote: Map of id to the account's time (ms); programs: the ids
   of the programs on this phone; since: when the last sync with this account began (ms, 0 when everything goes); gone:
   ids deleted here, waiting. same: those that are as the account has them, not noted so yet. */
export function journalPlan({ local, remote, user, programs, since = 0, firstTime = false, gone = new Set() }) {
  const push = [], pull = [], drop = [], same = [];
  const here = new Set();
  for (const p of local) {
    here.add(p.id);
    if (gone.has(p.id) || !programs.has(p.program)) continue;
    const lm = ms(p.updated), r = remote.get(p.id);
    if (r === undefined) {
      /* Saved to this account before and not changed here since: deleted on another phone. */
      if (!firstTime && wasThere(p, user, since)) drop.push(p.id);
      else push.push(p.id);
    } else if (lm > r) push.push(p.id);
    /* The same page in the account, but this phone never marked it as there (a sync sent it and stopped before
       writing that down): brought down once, so a deletion on another phone is recognised later (the separate review,
       2026-12-12). */
    else if (r > lm || p.acct !== user) pull.push(p.id);
    else if (ms(p.synced) !== lm) same.push(p.id);
  }
  for (const id of remote.keys()) {
    const s = splitId(id);
    if (!here.has(id) && !gone.has(id) && s && programs.has(s.program)) pull.push(id);
  }
  return { push, pull, drop, same };
}

/* What to write for one page once the sync is done, given what this phone holds now (cur, or null) and when the sync
   began (was: its time then, in ms, or undefined when it wasn't here). Answers the page to keep, null to delete it, or
   undefined to leave it as it is: a page changed or deleted here meanwhile keeps that change. */
export function settlePage({ cur, was, pulled = null, pushedAt = null, drop = false, deletedNow = false, user }) {
  const unchanged = cur && was !== undefined && ms(cur.updated) === was;
  if (drop) return unchanged ? null : undefined;
  if (pulled) {
    if (deletedNow) return undefined;
    if (!cur) return was === undefined ? pulled : undefined;
    return unchanged || ms(pulled.updated) > ms(cur.updated) ? pulled : undefined;
  }
  if (pushedAt) return unchanged ? { ...cur, acct: user, updated: pushedAt, synced: pushedAt } : undefined;
  return undefined;
}

/* ---------- the sync ---------- */

/* programs (ids) go back to the account after a deletion on another device took them, and their pages with them. Without
   this the pages here looked deleted too, and a skater's words went (the review, 2026-12-26). The oldest time there is
   never matches a page's own, so the next sync sends them. */
export async function pagesGoBack(store, programs, user) {
  for (const p of await store.all()) {
    if (programs.has(p.program)) await store.update(p.id, (cur) => (cur?.acct === user ? { ...cur, synced: "2000-01-01T00:00:00.000Z" } : undefined));
  }
}

/* sb: the Supabase client; store: the pages on this phone (journal/store.js, or a stand-in); programs: the ids of the
   programs on this phone, after their own sync; the rest as for syncRecords. Resolves to { up, down, skipped,
   sentPages }. */
export async function syncJournal(sb, { user, store, programs, since = "", firstTime = false, gone = new Set(), deletedNow = () => new Set(), stillHere = () => {}, reallyOpen = async () => true, fresh = null, onStep }) {
  const out = { up: 0, down: 0, skipped: 0, before: 0, sentPages: [] };
  const check = (r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  onStep?.("Saving your journal to your account…");

  for (const id of gone) {
    const s = splitId(id);
    if (!s) {
      out.sentPages.push(id);
      continue;
    }
    if (!(await sb.from("journal_pages").delete().eq("user_id", user).eq("program_id", s.program).eq("day", s.day)).error) out.sentPages.push(id);
  }

  /* Pages of programs gone from this phone go with them. */
  stillHere();
  await store.prune(programs);

  const listed = [];
  for (let from = 0; ; from += 1000) {
    const answer = await sb.from("journal_pages").select("program_id, day, updated_at").order("program_id").order("day").range(from, from + 999);
    if (from === 0 && noTable(answer)) return { ...out, sentPages: [], noTable: true };
    const part = check(answer);
    listed.push(...part);
    if (part.length < 1000) break;
  }
  const remote = new Map(listed.map((r) => [pageId(r.program_id, r.day), ms(r.updated_at)]));
  const local = await store.all();
  const seen = new Map(local.map((p) => [p.id, ms(p.updated)]));
  const plan = journalPlan({ local, remote, user, programs, since: ms(since), firstTime, gone });
  /* As with programs (account/records.js): looked for once more, and the account asked whether it's open, before any goes. */
  if (plan.drop.length) {
    const back = new Set(), days = [...new Set(plan.drop.map((id) => splitId(id).day))];
    for (const part of chunks(days, 100)) for (const r of check(await sb.from("journal_pages").select("program_id, day").in("day", part))) back.add(pageId(r.program_id, r.day));
    plan.drop = (await reallyOpen()) ? plan.drop.filter((id) => !back.has(id)) : [];
  }

  const same = new Set(plan.same);
  const pushed = new Map(plan.same.map((id) => [id, local.find((x) => x.id === id).updated]));
  for (const id of plan.push) {
    const p = local.find((x) => x.id === id);
    /* From before the skater started fresh (0048): the account won't take it. */
    if (fresh?.before(p.updated)) {
      out.before++;
      continue;
    }
    const row = pageRow(fresh ? { ...p, updated: fresh.lift(p.updated) } : p);
    const answer = await sb.from("journal_pages").upsert({ user_id: user, ...row }, { onConflict: "user_id,program_id,day" }).select("updated_at");
    if (rowRefused(answer)) {
      out.skipped++;
      continue;
    }
    check(answer);
    /* The time the account stored, which may be earlier than the one sent (0033 never takes one far ahead of its clock). */
    const t = ms((Array.isArray(answer.data) ? answer.data[0] : answer.data)?.updated_at);
    pushed.set(id, new Date(t && inRange(t) ? t : ms(row.updated_at)).toISOString());
    out.up++;
  }

  const pulled = new Map();
  const byProgram = new Map();
  for (const id of plan.pull) {
    const s = splitId(id);
    (byProgram.get(s.program) || byProgram.set(s.program, []).get(s.program)).push(s.day);
  }
  for (const [program, days] of byProgram) {
    for (const part of chunks(days, 100)) {
      for (const r of check(await sb.from("journal_pages").select("*").eq("program_id", program).in("day", part))) {
        const p = pageFromRow(r, user);
        if (p) pulled.set(p.id, p);
      }
    }
  }

  const ids = new Set([...pushed.keys(), ...pulled.keys(), ...plan.drop]);
  if (ids.size) {
    const deleted = deletedNow();
    for (const id of ids) {
      stillHere();
      let next;
      try {
        next = await store.update(id, (cur) => settlePage({
          cur, was: seen.get(id), pulled: pulled.get(id) || null, pushedAt: pushed.get(id) || null, drop: plan.drop.includes(id), deletedNow: deleted.has(id), user,
        }));
      } catch (err) {
        if (!same.has(id)) throw err; // no room left: only noting that the account has it can wait
      }
      /* Counted only when something here changed: not a page only marked as in the account. */
      if (next !== undefined && ((pulled.has(id) && seen.get(id) !== ms(pulled.get(id).updated)) || plan.drop.includes(id))) out.down++;
    }
  }
  return out;
}
