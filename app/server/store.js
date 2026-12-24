/* Where schedules are kept. Two kinds, with the same functions:

   - Supabase, when SUPABASE_URL is set. Reads use the publishable key (sb_publishable_...), which runs as "anon", so the
     database's own rules limit it to reading rinks, approved sources, sessions and checks. Writes use the secret key
     (sb_secret_...), which only the server holds; it never reaches the page or a log. Replacing a source's sessions is one
     database function, so a failed run never leaves a gap. Supabase's older anon and service_role keys are being retired by
     the end of 2026, so only the new kind is accepted, and each key is checked to be the right kind for its job.
   - A local file (app/.data/store.json, ignored by Git) when it is not, so the site runs on a laptop with no accounts. Never
     on Vercel: there a missing setting must show "not available", not a quietly empty schedule.

   Seeded from data/rinks.json. */

import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "node:fs";

const SEED = JSON.parse(readFileSync(new URL("../data/rinks.json", import.meta.url), "utf8"));

export function createStore(env = process.env) {
  if (env.SUPABASE_URL) return supabaseStore(env);
  /* VERCEL and VERCEL_ENV are set by Vercel on its servers (from memory; checked on the next deploy). */
  if (env.VERCEL || env.VERCEL_ENV) throw new Error("No database settings on this server.");
  return fileStore(new URL("../.data/store.json", import.meta.url));
}

/* Each key must be the new kind, and the right one for its job: a secret key in the publishable slot would put the key that
   skips every rule into the code path meant for reading only. */
export function checkKey(key, kind) {
  if (!key) throw new Error(`The Supabase ${kind} key is missing from the server's settings.`);
  if (!String(key).startsWith(`sb_${kind}_`)) throw new Error(`The Supabase ${kind} key is not a ${kind} key (it should start with sb_${kind}_).`);
  return key;
}

/* ---------- The local file ---------- */

/* Switches the local file treats as off unless its file says true. */
const OFF_UNLESS_SET = new Set(["page_reader"]);

export function fileStore(fileUrl) {
  const load = () => {
    if (!existsSync(fileUrl)) return { sessions: [], checks: {}, runs: {}, switches: { schedule_job: true } };
    return JSON.parse(readFileSync(fileUrl, "utf8"));
  };
  const save = (data) => {
    mkdirSync(new URL(".", fileUrl), { recursive: true });
    const tmp = new URL(fileUrl.href + ".tmp");
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, fileUrl);
  };
  return {
    kind: "file",
    async rinks() {
      return SEED.rinks;
    },
    async reports() {
      return [];
    },
    async crowd() {
      return { now: [], past: [] };
    },
    async sources() {
      return SEED.sources.filter((s) => s.approved);
    },
    async switchOn(name) {
      /* A switch that is off until someone turns it on: missing means off here too, as it does in Supabase (the page
         reader's review, 2026-12-13). The older switches keep their local default of on. */
      if (OFF_UNLESS_SET.has(name)) return (load().switches || {})[name] === true;
      return load().switches[name] !== false;
    },
    async lastRun(name) {
      return load().runs[name] || null;
    },
    async setLastRun(name, when) {
      const d = load();
      d.runs[name] = when;
      save(d);
    },
    /* Every older row of the source goes, past ones too: nothing is kept once it has ended. */
    async replaceSessions(sourceId, fromDate, rows) {
      const d = load();
      d.sessions = d.sessions.filter((s) => s.sourceId !== sourceId).concat(rows.filter((r) => r.date >= fromDate));
      save(d);
    },
    async forgetSource(sourceId) {
      const d = load();
      const before = d.sessions.length;
      d.sessions = d.sessions.filter((s) => s.sourceId !== sourceId);
      delete d.checks[sourceId];
      save(d);
      return before - d.sessions.length;
    },
    async checkOf(sourceId) {
      return load().checks[sourceId] || null;
    },
    async lastTries() {
      return Object.fromEntries(Object.entries(load().checks).map(([id, c]) => [id, c.lastTried]));
    },
    async sessionsOf(sourceId, fromDate) {
      return load().sessions.filter((x) => x.sourceId === sourceId && x.date >= fromDate);
    },
    async recordCheck(sourceId, check) {
      const d = load();
      d.checks[sourceId] = { ...(d.checks[sourceId] || {}), ...check };
      save(d);
    },
    /* The gate's housekeeping (server/housekeeping.js): the local file keeps no logs, no accounts and no phones. */
    async tidyLogs() {
      return {};
    },
    async spikeCounts() {
      return {};
    },
    async ownerPhones() {
      return [];
    },
    async forgetDeadPhone() {},
    async week(start, end) {
      const d = load();
      return {
        sessions: d.sessions.filter((s) => s.date >= start && s.date <= end).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)),
        checks: d.checks,
        sources: SEED.sources.filter((s) => s.approved).map(({ id, rinkId, kind, label }) => ({ id, rinkId, kind, label })),
        demo: d.demo === true,
      };
    },
  };
}

/* ---------- Supabase ---------- */

export const DB_TIMEOUT_MS = 8000;

export function supabaseStore(env) {
  const base = env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1";
  const call = async (path, { key, method = "GET", body, prefer } = {}) => {
    /* The new keys go in the apikey header only, never as "Authorization: Bearer" (Supabase's docs). */
    const res = await fetch(base + path, {
      method,
      headers: { apikey: key, "content-type": "application/json", ...(prefer ? { prefer } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      /* A slow database can't hold the job past its time (the gate's review, 2026-12-13). */
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    /* Never echo the response body: it can carry database details. */
    if (!res.ok) throw new Error(`The database answered ${res.status} for ${method} ${path.split("?")[0]}.`);
    /* An answer with no body (204, or 201 to "return=minimal") is no data: res.json() threw on it, so every job write that
       asked for no answer failed after it had worked (bug hunt, 2026-12-04). */
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  const read = (path) => call(path, { key: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable") });
  const write = (path, opts) => call(path, { key: checkKey(env.SUPABASE_SECRET_KEY, "secret"), ...opts });
  return {
    kind: "supabase",
    async rinks() {
      /* Where each rink is comes from data/rinks.json (the page uses it to work out "you're at this rink"; the database
         doesn't need it). */
      const rows = await read("/rinks?select=id,org_id,name,city,address,website,schedule_page,time_zone,color,note&order=name");
      return rows.map((r) => {
        const seed = SEED.rinks.find((x) => x.id === r.id);
        return seed && Number.isFinite(seed.lat) ? { ...r, lat: seed.lat, lng: seed.lng } : r;
      });
    },
    /* Skaters' session reports, as the public summary only (rink_reports: counts over 8 weeks, from the next day, no
       skater in them). */
    async reports() {
      const rows = await call("/rpc/rink_reports", { key: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable"), method: "POST", body: {} });
      return (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.rink_id === "string" && r.dow >= 1 && r.dow <= 7 && ["morning", "afternoon", "evening"].includes(r.part))
        .map((r) => {
          const n = (v) => Math.max(0, Math.min(10000, Math.round(Number(v) || 0)));
          return { rinkId: r.rink_id, dow: r.dow, part: r.part, reports: n(r.reports), quiet: n(r.quiet), busy: n(r.busy), packed: n(r.packed), fresh: n(r.fresh), fine: n(r.fine), rough: n(r.rough) };
        });
    },
    /* About how many are on the ice (0050): numbers only, now and by date, with no skater in them. */
    async crowd() {
      const ask = (name) => call(`/rpc/${name}`, { key: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable"), method: "POST", body: {} });
      /* Supabase returns at most 1000 rows a request, and last year's come last: up to 3 pages. */
      const history = async () => {
        const all = [];
        for (let from = 0; from < 3000; from += 1000) {
          const part = await ask(`crowd_history?limit=1000&offset=${from}`);
          if (!Array.isArray(part)) break;
          all.push(...part);
          if (part.length < 1000) break;
        }
        return all;
      };
      const [now, past] = await Promise.all([ask("crowd_live"), history()]);
      const ok = (r) => r && typeof r.rink_id === "string" && Number.isInteger(r.band) && r.band >= 1 && r.band <= 4;
      return {
        now: (Array.isArray(now) ? now : []).filter((r) => ok(r) && Number.isInteger(r.reports) && r.reports > 0 && !Number.isNaN(Date.parse(r.at))).map((r) => ({ rinkId: r.rink_id, band: r.band, reports: r.reports, at: new Date(r.at).toISOString() })),
        past: past.filter((r) => ok(r) && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && ["morning", "afternoon", "evening"].includes(r.part))
          .map((r) => ({ rinkId: r.rink_id, day: r.day, part: r.part, band: r.band })),
      };
    },
    async sources() {
      /* The job's own view: approved sources, read with the secret key so terms_checked is included. */
      return (await write("/schedule_sources?select=id,rink_id,kind,via,calendar_id,url,label,approved,terms_checked&approved=is.true")).map((s) => ({
        id: s.id, rinkId: s.rink_id, kind: s.kind, via: s.via, calendarId: s.calendar_id, url: s.url, label: s.label, approved: s.approved, termsChecked: s.terms_checked,
      }));
    },
    async switchOn(name) {
      const rows = await write(`/kill_switches?select=enabled&name=eq.${encodeURIComponent(name)}`);
      return rows.length ? rows[0].enabled === true : false;
    },
    async lastRun(name) {
      const rows = await write(`/job_runs?select=last_started&name=eq.${encodeURIComponent(name)}`);
      return rows.length ? rows[0].last_started : null;
    },
    async setLastRun(name, when) {
      await write("/job_runs", { method: "POST", body: { name, last_started: when }, prefer: "resolution=merge-duplicates,return=minimal" });
    },
    /* The claim in one step, in the database (0022's claim_job): true for the one caller that may run now, false if it ran
       within the gap. Anything else (0022 not in yet) is an error, and the job falls back to lastRun and setLastRun
       (second look, 2026-12-05). */
    async claimRun(name, gapMs) {
      const got = await write("/rpc/claim_job", { method: "POST", body: { p_name: name, p_every: `${Math.round(gapMs / 1000)} seconds` } });
      if (typeof got !== "boolean") throw new Error("claim_job gave no answer.");
      return got;
    },
    async replaceSessions(sourceId, fromDate, rows) {
      await write("/rpc/replace_source_sessions", {
        method: "POST",
        body: { p_source: sourceId, p_from: fromDate, p_rows: rows.map((r) => ({ rink_id: r.rinkId, date: r.date, start_time: r.start, end_time: r.end, kind: r.kind, title: r.title })) },
      });
    },
    async forgetSource(sourceId) {
      return write("/rpc/forget_source", { method: "POST", body: { p_source: sourceId } });
    },
    /* One source's last check, for the Kraken page sources that step aside when the dated calendar was read lately. */
    async checkOf(sourceId) {
      const rows = await write(`/source_checks?select=last_tried,last_ok,ok,covered_from,covered_to,message&source_id=eq.${encodeURIComponent(sourceId)}`);
      return rows.length ? { lastTried: rows[0].last_tried, lastOk: rows[0].last_ok, ok: rows[0].ok, coveredFrom: rows[0].covered_from, coveredTo: rows[0].covered_to, message: rows[0].message || "" } : null;
    },
    /* When each source was last tried, by id: the job begins with the oldest. */
    async lastTries() {
      return Object.fromEntries((await write("/source_checks?select=source_id,last_tried")).map((c) => [c.source_id, c.last_tried]));
    },
    /* One source's sessions from a day on, as the job wrote them (to trim a Kraken page source right after its calendar). */
    async sessionsOf(sourceId, fromDate) {
      const rows = await write(`/sessions?select=rink_id,date,start_time,end_time,kind,title&source_id=eq.${encodeURIComponent(sourceId)}&date=gte.${fromDate}&order=date,start_time`);
      return rows.map((r) => ({ sourceId, rinkId: r.rink_id, date: r.date, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5), kind: r.kind, title: r.title || "" }));
    },
    async recordCheck(sourceId, c) {
      await write("/source_checks", {
        method: "POST",
        body: { source_id: sourceId, last_tried: c.lastTried, ...(c.lastOk ? { last_ok: c.lastOk } : {}), ...(c.coveredFrom ? { covered_from: c.coveredFrom, covered_to: c.coveredTo } : {}), ok: c.ok, sessions_found: c.found ?? null, message: (c.message || "").slice(0, 300) },
        prefer: "resolution=merge-duplicates,return=minimal",
      });
    },
    /* The gate (0043): old logs cleared, the spike counts (numbers only), and the owner's phones. The job's key only. */
    async tidyLogs() {
      return write("/rpc/tidy_logs", { method: "POST", body: {} });
    },
    async spikeCounts(sinceIso) {
      const got = await write("/rpc/spike_counts", { method: "POST", body: { p_since: sinceIso } });
      return got && typeof got === "object" && !Array.isArray(got) ? got : {};
    },
    async ownerPhones() {
      const rows = await write("/rpc/owner_phones", { method: "POST", body: {} });
      return (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.endpoint === "string").map((r) => ({ endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth }));
    },
    async forgetDeadPhone(endpoint) {
      await write("/rpc/forget_dead_phone", { method: "POST", body: { p_endpoint: endpoint } });
    },
    async week(start, end) {
      const [sessions, checks, sources] = await Promise.all([
        read(`/sessions?select=source_id,rink_id,date,start_time,end_time,kind,title&date=gte.${start}&date=lte.${end}&order=date,start_time`),
        read("/source_checks?select=source_id,last_tried,last_ok,ok,sessions_found"),
        read("/schedule_sources?select=id,rink_id,kind,label"),
      ]);
      return {
        sources: sources.map((s) => ({ id: s.id, rinkId: s.rink_id, kind: s.kind, label: s.label })),
        sessions: sessions.map((s) => ({ sourceId: s.source_id, rinkId: s.rink_id, date: s.date, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5), kind: s.kind, title: s.title || "" })),
        checks: Object.fromEntries(checks.map((c) => [c.source_id, { lastTried: c.last_tried, lastOk: c.last_ok, ok: c.ok, found: c.sessions_found }])),
      };
    },
  };
}

export const seed = SEED;
