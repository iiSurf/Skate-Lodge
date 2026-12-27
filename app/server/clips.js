/* Send a jump to your coach, on the server (SECURITY.md section 7; plan in LOG.md, 2026-12-13). The page asks; the
   database decides who may do what (0044, asked with the caller's own sign-in), and only then does this file hand out a
   link for one file, for minutes:

   - an upload link for the one path the database gave a new send (the bucket's own limits: 50 MB, video only);
   - after the upload, it reads the stored file itself (its first box, every top-level box's header, and its moov box,
     never the picture) and marks the clip ready only if it is really an MP4 or QuickTime video of at most 20 seconds at
     60 frames a second, with no location and no filming time left in it (public/js/jump/strip.js). Otherwise the file
     and the send are deleted;
   - a watch link that works for 120 seconds, for the clip's skater or its coach, checked again on every ask;
   - the list of files to delete, emptied through the Storage API (after a delete, an unlink, a block, the job).

   Two places to keep things, with the same functions:
   - Supabase, when SUPABASE_URL is set: Postgres functions for the rules, Storage for the files, the secret key for the
     server's own steps only.
   - A local file (app/.data/coach-clips/, ignored by Git) when it is not, so the feature runs on a laptop with made-up
     accounts. Never on Vercel (createStore refuses to start there without Supabase), and never with Supabase set.

   A coach's own video of a skill, for the students they ticked (0066, 2026-12-23), takes the same road: the same bucket, the
   same links, and the same reading of the stored file, with its own limits (SHOW in strip.js: 30 MB, no sound track).

   Nothing here logs a path, a link, a token or a name. */

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, rmSync, statSync, openSync, readSync, closeSync, createReadStream, createWriteStream } from "node:fs";
import { checkKey, DB_TIMEOUT_MS } from "./store.js";
import { readTop, judge, MAX_BYTES, SHOW } from "../public/js/jump/strip.js";
import { cleanJpeg } from "./picture.js";

export const BUCKET = "coach-clips";
export const WATCH_SECONDS = 120;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp4$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export class Refused extends Error {
  constructor(status, why) {
    super(why);
    this.status = status;
    this.why = why;
  }
}

/* ---------- Supabase ---------- */

export function supabaseClips(env) {
  const base = env.SUPABASE_URL.replace(/\/$/, "");
  const timeout = () => AbortSignal.timeout(DB_TIMEOUT_MS);
  const secret = () => checkKey(env.SUPABASE_SECRET_KEY, "secret");
  async function rpc(name, args, token) {
    const headers = { "content-type": "application/json" };
    if (token) {
      if (!JWT.test(token)) throw new Refused(401, "signin");
      headers.apikey = checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable");
      headers.authorization = `Bearer ${token}`;
    } else headers.apikey = secret(); // the new keys go in the apikey header only (store.js)
    const r = await fetch(`${base}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args || {}), signal: timeout() });
    /* Not signed in, or not with the code (ready_or_stop raises 42501, which PostgREST answers 401 or 403). Never the body. */
    if (r.status === 401 || r.status === 403) throw new Refused(401, "signin");
    if (!r.ok) throw new Error(`${name} answered ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }
  const storage = (path, init = {}) => fetch(`${base}/storage/v1${path}`, { ...init, headers: { apikey: secret(), ...(init.headers || {}) }, signal: timeout() });
  const objectPath = (path) => {
    if (!PATH.test(path)) throw new Error("not a clip path");
    return `${BUCKET}/${path}`;
  };
  return {
    kind: "supabase",
    user: (token) => ({ rpc: (name, args) => rpc(name, args, token) }),
    admin: { rpc: (name, args) => rpc(name, args, null) },
    /* A link that can upload this one path once (no overwriting). Supabase's own lifetime for these is 2 hours (from
       memory, not checked); the database gives a send 2 hours to finish, and keeps a deleted path on the list 3. */
    async signUpload(path) {
      const r = await storage(`/object/upload/sign/${objectPath(path)}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!r.ok) throw new Error(`upload link answered ${r.status}`);
      const { url } = await r.json();
      if (typeof url !== "string" || !url.startsWith(`/object/upload/sign/${BUCKET}/`)) throw new Error("upload link had no address");
      return `${base}/storage/v1${url}`;
    },
    async signView(path, seconds = WATCH_SECONDS) {
      const r = await storage(`/object/sign/${objectPath(path)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn: seconds }) });
      if (!r.ok) throw new Error(`watch link answered ${r.status}`);
      const { signedURL } = await r.json();
      if (typeof signedURL !== "string" || !signedURL.startsWith(`/object/sign/${BUCKET}/`)) throw new Error("watch link had no address");
      return `${base}/storage/v1${signedURL}`;
    },
    /* Bytes [start, end) of a stored file, and its size. A file that's missing gives null. */
    async read(path, start, end) {
      const r = await storage(`/object/${objectPath(path)}`, { headers: { range: `bytes=${start}-${end - 1}` } });
      if (r.status === 404 || r.status === 400) return null;
      if (r.status !== 206 && r.status !== 200) throw new Error(`reading the clip answered ${r.status}`);
      const m = /\/(\d+)$/.exec(r.headers.get("content-range") || "");
      const total = m ? Number(m[1]) : Number(r.headers.get("content-length"));
      /* A server that ignores the range sends everything: read no more than the most a clip may be. */
      const bytes = await capped(r, r.status === 206 ? end - start : MAX_BYTES + 1);
      return { bytes: r.status === 206 ? bytes : bytes.subarray(start, end), total };
    },
    async remove(paths) {
      if (!paths.length) return true;
      const r = await storage(`/object/${BUCKET}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths.map((p) => objectPath(p).slice(BUCKET.length + 1)) }) });
      return r.ok;
    },
    /* The clean-up of coaches' videos (0066): sends that never finished, and reported ones held long enough. */
    tidy: () => rpc("tidy_shows", {}, null),
  };
}

async function capped(r, most) {
  const chunks = [];
  let n = 0;
  for await (const c of r.body) {
    n += c.length;
    if (n > most) throw new Error("more than expected");
    chunks.push(c);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/* ---------- the server's steps ---------- */

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const short = (v, n) => (typeof v === "string" ? v.slice(0, n) : null);
const uuid = (v) => {
  if (typeof v !== "string" || !UUID.test(v)) throw new Refused(400, "id");
  return v;
};
const bigint = (v) => {
  if (!Number.isSafeInteger(v) || v < 1) throw new Refused(400, "id");
  return v;
};

/* Empties the list of files to delete, up to 100 at a time: each is deleted from Storage (a file already gone is fine),
   and the database drops the entries whose upload links are dead. Never a count or a path in a log. */
export async function drainTrash(clips) {
  const due = await clips.admin.rpc("clip_trash_due", {});
  const paths = (Array.isArray(due) ? due : []).filter((p) => typeof p === "string" && PATH.test(p));
  if (!paths.length) return 0;
  if (!(await clips.remove(paths))) throw new Error("Storage refused the delete");
  await clips.admin.rpc("clip_trash_done", { p_paths: paths });
  return paths.length;
}

/* Reads a stored clip and judges it (strip.js). Throws when Storage couldn't be read, which says nothing about the clip. */
export async function checkStored(clips, path, rules = {}) {
  let down = null;
  const read = (a, b) => clips.read(path, a, b).catch((err) => {
    down = err;
    throw err;
  });
  const first = await read(0, 16);
  if (!first) return { ok: false, why: "missing" };
  const total = first.total;
  if (!(total > 16) || total > (rules.bytes || MAX_BYTES)) return { ok: false, why: "size" };
  const found = await readTop(async (a, b) => {
    /* An iPhone's clip has an empty box before the picture: nothing to read, and no such range to ask for (2026-12-26). */
    if (b <= a) return new Uint8Array(0);
    const got = await read(a, b);
    if (!got || got.bytes.length !== b - a) throw new Error("short read");
    return got.bytes;
  }, total).catch(() => null);
  if (down) throw down;
  if (!found) return { ok: false, why: "type" };
  const verdict = judge(found, rules);
  return verdict.ok ? { ...verdict, bytes: total } : verdict;
}

/* One ask from the page. Answers plain JSON for the page; throws Refused for a 4xx. */
export async function act(clips, token, body) {
  const what = body && typeof body.do === "string" ? body.do : "";
  if (what === "sweep") return { ok: true };
  if (!token) throw new Refused(401, "signin");
  const me = clips.user(token);
  switch (what) {
    case "coaches":
      return { ok: true, coaches: await me.rpc("clip_coaches", {}) };
    case "start": {
      const kind = body.kind === "skeleton" ? "skeleton" : "video";
      const facts = body.facts && typeof body.facts === "object" ? body.facts : {};
      const f = {
        jump: short(facts.jump, 20), level: String(Math.round(num(facts.level) || 0)), outcome: short(facts.outcome, 20),
        turns_low: num(facts.turnsLow) == null ? null : String(Math.max(0, Math.min(9, facts.turnsLow))),
        turns_high: num(facts.turnsHigh) == null ? null : String(Math.max(0, Math.min(9, facts.turnsHigh))),
        clear: typeof facts.clear === "boolean" ? facts.clear : null, rough: typeof facts.rough === "boolean" ? facts.rough : null,
        body_pct: num(facts.bodyPct) == null ? null : String(Math.max(0, Math.min(100, Math.round(facts.bodyPct)))),
        jump_ref: short(facts.jumpRef, 80),
      };
      const points = body.points && typeof body.points === "object" && !Array.isArray(body.points) ? body.points : null;
      const r = await me.rpc("clip_start", {
        p_coach: short(body.coach, 40), p_kind: kind, p_bytes: kind === "video" ? Math.round(num(body.bytes) || 0) : null,
        p_seconds: kind === "video" ? num(body.seconds) : null, p_fps: num(body.fps), p_facts: f, p_points: points,
      });
      if (!r?.ok) return { ok: false, why: r?.why || "no" };
      if (kind === "skeleton") return { ok: true, id: r.id };
      return { ok: true, id: r.id, upload: await clips.signUpload(r.path) };
    }
    case "done": {
      const id = uuid(body.id);
      const p = await me.rpc("clip_pending", { p_id: id });
      if (!p?.ok) return { ok: false, why: "gone" };
      /* A Storage that doesn't answer is asked once more. Then the clip is left as it is, still waiting to be checked, never
         deleted as a bad file (sweep 3, 2026-12-23); one never checked goes with the unfinished sends after 3 hours. */
      const verdict = await checkStored(clips, p.path).catch(() => checkStored(clips, p.path)).catch(() => null);
      if (!verdict) return { ok: false, why: "server" };
      if (!verdict.ok) {
        await clips.admin.rpc("clip_refuse", { p_id: id });
        await drainTrash(clips).catch(() => {});
        return { ok: false, why: verdict.why };
      }
      const r = await clips.admin.rpc("clip_ready", { p_id: id, p_bytes: verdict.bytes, p_seconds: verdict.seconds, p_fps: verdict.fps });
      if (!r?.ok) await drainTrash(clips).catch(() => {});
      return { ok: Boolean(r?.ok), why: r?.ok ? undefined : "gone" };
    }
    case "list":
      return { ok: true, ...(await me.rpc("my_clips", {})) };
    case "inbox":
      return { ok: true, clips: await me.rpc("clips_for_coach", {}) };
    case "detail":
      return await me.rpc("clip_detail", { p_id: uuid(body.id) });
    case "watch": {
      const r = await me.rpc("clip_access", { p_id: uuid(body.id) });
      if (!r?.ok) return { ok: false };
      return { ok: true, url: await clips.signView(r.path, WATCH_SECONDS), seconds: WATCH_SECONDS };
    }
    case "delete": {
      const r = await me.rpc("clip_delete", { p_id: uuid(body.id) });
      await drainTrash(clips).catch(() => {});
      return { ok: Boolean(r?.ok) };
    }
    case "note": {
      const cues = Array.isArray(body.cues) ? body.cues.slice(0, 4).map((c) => short(c, 200)).filter((c) => c != null) : [];
      const drawing = Array.isArray(body.drawing) ? body.drawing : [];
      const pose = Array.isArray(body.pose) ? body.pose : null;
      return await me.rpc("clip_note", { p_id: uuid(body.id), p_frame: Math.round(num(body.frame) ?? -1), p_pose: pose, p_drawing: drawing, p_cues: cues });
    }
    case "answer":
      return await me.rpc("clip_answer", { p_note: bigint(body.note), p_answer: short(body.answer, 10) });
    case "reply":
      return await me.rpc("clip_reply", { p_id: uuid(body.id), p_body: short(body.body, 600) });
    case "report-note":
      return await me.rpc("report_clip_note", { p_note: bigint(body.note) });
    case "report-reply":
      return await me.rpc("report_clip_reply", { p_reply: bigint(body.reply) });
    /* ---------- a coach's own video of a skill, for the students they ticked (0066) ---------- */
    case "show-start": {
      if (clips.kind !== "supabase") return { ok: false, why: "off" };
      const names = (v, most) => (Array.isArray(v) ? v.slice(0, most + 1).map((x) => short(x, 80)).filter((x) => x != null) : []);
      const moves = body.moves && typeof body.moves === "object" && !Array.isArray(body.moves) ? body.moves : null;
      const r = await me.rpc("show_start", {
        p_skill: short(body.skill, 80), p_bytes: Math.round(num(body.bytes) || 0), p_seconds: num(body.seconds), p_fps: num(body.fps),
        p_cues: names(body.cues, 3), p_students: names(body.students, 300), p_moves: moves,
      });
      return r?.ok ? { ok: true, id: r.id, upload: await clips.signUpload(r.path) } : { ok: false, why: r?.why || "no" };
    }
    case "show-done": {
      const id = uuid(body.id);
      const p = await me.rpc("show_pending", { p_id: id });
      if (!p?.ok) return { ok: false, why: "gone" };
      const verdict = await checkStored(clips, p.path, SHOW).catch(() => checkStored(clips, p.path, SHOW)).catch(() => null);
      if (!verdict) return { ok: false, why: "server" };
      if (!verdict.ok) {
        await clips.admin.rpc("show_refuse", { p_id: id });
        await drainTrash(clips).catch(() => {});
        return { ok: false, why: verdict.why };
      }
      /* The still picture is built again from only the parts a JPEG needs, or left out. */
      const still = typeof body.still === "string" && body.still.length <= 80000 && /^[A-Za-z0-9+/]+={0,2}$/.test(body.still)
        ? cleanJpeg(Buffer.from(body.still, "base64"), { bytes: 44000, side: 480 }) : null;
      const r = await clips.admin.rpc("show_ready", { p_id: id, p_bytes: verdict.bytes, p_seconds: verdict.seconds, p_fps: verdict.fps, p_still: still ? still.toString("base64") : null });
      if (!r?.ok) await drainTrash(clips).catch(() => {});
      return { ok: Boolean(r?.ok), why: r?.ok ? undefined : r?.why || "gone" };
    }
    case "show-watch": {
      const r = await me.rpc("show_access", { p_id: uuid(body.id) });
      return r?.ok ? { ok: true, url: await clips.signView(r.path, WATCH_SECONDS), seconds: WATCH_SECONDS } : { ok: false, why: r?.why };
    }
    case "show-delete": {
      const r = await me.rpc("show_delete", { p_id: uuid(body.id) });
      await drainTrash(clips).catch(() => {});
      return { ok: Boolean(r?.ok) };
    }
    /* The owner's look at a reported one: the database checks it's the owner and writes it down first. */
    case "show-reported": {
      const r = await me.rpc("owner_show", { p_id: uuid(body.id) });
      return r?.ok ? { ok: true, url: await clips.signView(r.path, WATCH_SECONDS), seconds: WATCH_SECONDS, still: r.still || null } : { ok: false };
    }
    default:
      throw new Refused(400, "what");
  }
}

/* ---------- this computer only: made-up accounts, files in app/.data/ ---------- */

/* The made-up people (names from the drawing): a skater of 13 to 17, her coach, and a stranger. */
const within = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
function cleanPoints(p) {
  if (!p || typeof p !== "object" || !Array.isArray(p.frames) || p.frames.length > 480 || JSON.stringify(p).length > 1048576) return null;
  const frames = [];
  for (const f of p.frames) {
    if (f === null) {
      frames.push(null);
      continue;
    }
    if (!Array.isArray(f) || f.length > 33) return null;
    const out = [];
    for (const pt of f) {
      if (!Array.isArray(pt) || pt.length < 2 || pt.length > 3 || pt.some((v) => typeof v !== "number" || !(v >= -1 && v <= 2))) return null;
      out.push(pt.map((v) => Math.round(v * 1e4) / 1e4));
    }
    frames.push(out);
  }
  return { w: within(p.w, 0, 10000), h: within(p.h, 0, 10000), fps: within(p.fps, 0, 240), from: within(p.from, 0, 100000), frames };
}

export const LOCAL_PEOPLE = {
  glidepenguin: { id: "00000000-0000-4000-8000-0000000000c1", age: "13-17" },
  rowan_edges: { id: "00000000-0000-4000-8000-0000000000b1", age: "18+" },
  sam_stranger: { id: "00000000-0000-4000-8000-0000000000e1", age: "18+" },
};
const LOCAL_LINKS = [{ coach: "rowan_edges", student: "glidepenguin", club: "Maplewood FSC" }];

/* The blocked words, read from the same list the database has (0003), so the local rules match. */
let blocked = null;
function blockedWords() {
  if (!blocked) {
    const sql = readFileSync(new URL("../supabase/migrations/0003_accounts.sql", import.meta.url), "utf8");
    const at = sql.indexOf("insert into public.blocked_words (word) values");
    blocked = at < 0 ? [] : [...sql.slice(at, sql.indexOf(";", at)).matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
  }
  return blocked;
}
const plain = (t) => t.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "");
/* clean_line (0015): control characters out, trimmed, 1 to max characters, and no blocked word. */
export function cleanLine(text, max) {
  const t = String(text ?? "").slice(0, max * 2).replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (t.length < 1 || t.length > max) return null;
  const k = plain(t);
  return blockedWords().some((w) => k.includes(w)) ? null : t;
}

export function localClips(dir, { now = () => Date.now(), key = randomBytes(32) } = {}) {
  const dbFile = new URL("db.json", dir), files = new URL("files/", dir);
  const load = () => (existsSync(dbFile) ? JSON.parse(readFileSync(dbFile, "utf8")) : { clips: [], notes: [], replies: [], trash: [], tries: {}, reports: [], seq: 1 });
  const save = (d) => {
    mkdirSync(dir, { recursive: true });
    const tmp = new URL("db.json.tmp", dir);
    writeFileSync(tmp, JSON.stringify(d));
    renameSync(tmp, dbFile);
  };
  const fileOf = (path) => {
    if (!PATH.test(path)) throw new Error("not a clip path");
    return new URL(path.replace("/", "_"), files);
  };
  const nameOf = (id) => Object.keys(LOCAL_PEOPLE).find((n) => LOCAL_PEOPLE[n].id === id) || "someone";
  /* As 0044's clip_pair: a link, and the coach is an adult. */
  const linked = (coach, student) => LOCAL_LINKS.some((l) => LOCAL_PEOPLE[l.coach].id === coach && LOCAL_PEOPLE[l.student].id === student && LOCAL_PEOPLE[l.coach].age === "18+");
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const tryOnce = (d, me, kind, most) => {
    const k = `${me}|${today()}|${kind}`;
    d.tries[k] = (d.tries[k] || 0) + 1;
    return d.tries[k] <= most;
  };
  const pathOf = (c) => `${c.student}/${c.id}.mp4`;
  const gone = (d, c) => {
    /* As 0059's on_clip_gone: a send that never arrived gives its try back, on the day it was sent. */
    const k = `${c.student}|${c.sentAt.slice(0, 10)}|clip`;
    if (c.status === "uploading" && d.tries[k] > 0) d.tries[k]--;
    d.clips = d.clips.filter((x) => x.id !== c.id);
    d.replies = d.replies.filter((r) => r.clip !== c.id);
    for (const n of d.notes) if (n.clip === c.id) n.clip = null;
    if (c.kind === "video") d.trash.push({ path: pathOf(c), keepUntil: Math.max(now(), Date.parse(c.sentAt) + 3 * 3600e3) });
  };
  const live = (c) => c.status === "ready" && Date.parse(c.deletesAt) > now() && linked(c.coach, c.student);
  const forMe = (d, me, id) => d.clips.find((c) => c.id === id && live(c) && (c.student === me || c.coach === me)) || null;
  const json = (d, c, me, points) => {
    const n = d.notes.find((x) => x.clip === c.id);
    return {
      id: c.id, kind: c.kind, student: nameOf(c.student), coach: nameOf(c.coach), mine: c.student === me, jump: c.jump, level: c.level, outcome: c.outcome,
      jump_ref: c.student === me ? c.jumpRef : null, turns_low: c.turnsLow, turns_high: c.turnsHigh, clear: c.clear, rough: c.rough, body_pct: c.bodyPct,
      fps: c.fps, seconds: c.seconds, sent_at: c.sentAt, deletes_at: c.deletesAt, ...(points ? { points: c.points } : {}),
      note: n ? { id: n.id, frame: n.frame, cues: n.cues, answer: n.answer, at: n.at, ...(points ? { drawing: n.drawing, pose: n.pose } : {}) } : null,
      replies: d.replies.filter((r) => r.clip === c.id).map((r) => ({ id: r.id, body: r.body, at: r.at })),
    };
  };
  const JUMPS = ["waltz", "toe-loop", "salchow", "loop", "flip", "lutz", "axel", "other"];
  const OUTCOMES = ["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"];
  const PENS = ["blue", "coral", "gold"];
  const cleanDrawing = (p) => {
    if (!Array.isArray(p) || p.length > 20) return null;
    let total = 0;
    const out = [];
    for (const s of p) {
      if (!s || !PENS.includes(s.pen) || !Array.isArray(s.pts) || s.pts.length < 2 || s.pts.length > 400) return null;
      if ((total += s.pts.length) > 2000) return null;
      const pts = [];
      for (const pt of s.pts) {
        if (!Array.isArray(pt) || pt.length !== 2 || !pt.every((v) => typeof v === "number" && v >= 0 && v <= 1)) return null;
        pts.push(pt.map((v) => Math.round(v * 1e4) / 1e4));
      }
      out.push({ pen: s.pen, pts });
    }
    return out;
  };
  const cleanPose = (p) => (Array.isArray(p) && p.length <= 33 && p.every((pt) => Array.isArray(pt) && pt.length >= 2 && pt.length <= 3 && pt.every((v) => typeof v === "number" && v >= -1 && v <= 2)) ? p : null);

  function rpc(me, name, a) {
    const d = load();
    const out = (v) => (save(d), v);
    switch (name) {
      case "clip_coaches":
        return LOCAL_LINKS.filter((l) => LOCAL_PEOPLE[l.student].id === me).map((l) => ({ username: l.coach, colour: "#f4b98a", club: l.club }));
      case "clip_start": {
        const coach = LOCAL_PEOPLE[a.p_coach]?.id;
        if (!coach || coach === me || !linked(coach, me)) return { ok: false, why: "coach" };
        const f = a.p_facts || {};
        if (a.p_kind === "video" && !(a.p_bytes >= 1 && a.p_bytes <= MAX_BYTES)) return { ok: false, why: "size" };
        if (a.p_kind === "video" && !(Math.round(a.p_seconds * 100) > 0 && a.p_seconds <= 20.5)) return { ok: false, why: "length" };
        if (a.p_kind === "video" && !(a.p_fps >= 55 && a.p_fps <= 240)) return { ok: false, why: "fps" };
        /* As 0044's clean_points: numbers only, rebuilt; a skeleton-only send has a body in 10 frames or more. */
        const points = a.p_points == null ? null : cleanPoints(a.p_points);
        if (a.p_points != null && !points) return { ok: false, why: "points" };
        if (a.p_kind === "skeleton" && !(points && points.frames.filter((x) => x && x.length).length >= 10)) return { ok: false, why: "points" };
        if (!JUMPS.includes(f.jump) || !/^[1-4]$/.test(f.level || "") || (f.outcome != null && !OUTCOMES.includes(f.outcome))) return { ok: false, why: "facts" };
        if (d.clips.filter((c) => c.student === me).length >= 20) return { ok: false, why: "kept" };
        /* As 0059's clip_start: five a day that arrive, a refusal uses nothing up, and 8 starts at most. */
        if (!tryOnce(d, me, "clip", 5)) {
          d.tries[`${me}|${today()}|clip`] = 5;
          return out({ ok: false, why: "today" });
        }
        if (!tryOnce(d, me, "clipstart", 8)) return out({ ok: false, why: "today" });
        const sentAt = new Date(now()).toISOString();
        const c = {
          id: randomUUID(), student: me, coach, kind: a.p_kind, status: a.p_kind === "skeleton" ? "ready" : "uploading", bytes: a.p_bytes, seconds: a.p_seconds, fps: a.p_fps,
          jumpRef: f.jump_ref, jump: f.jump, level: f.jump === "waltz" ? 1 : +f.level, outcome: f.outcome, turnsLow: f.turns_low == null ? null : +f.turns_low,
          turnsHigh: f.turns_high == null ? null : +f.turns_high, clear: f.clear, rough: f.rough, bodyPct: f.body_pct == null ? null : +f.body_pct, points, notesSent: 0,
          sentAt, deletesAt: new Date(now() + 30 * 86400e3).toISOString(),
        };
        d.clips.push(c);
        return out({ ok: true, id: c.id, path: c.kind === "video" ? pathOf(c) : null });
      }
      case "clip_pending": {
        const c = d.clips.find((x) => x.id === a.p_id && x.student === me && x.status === "uploading" && x.kind === "video" && Date.parse(x.sentAt) > now() - 2 * 3600e3);
        return c ? { ok: true, path: pathOf(c) } : { ok: false };
      }
      case "my_clips":
        return {
          clips: d.clips.filter((c) => c.student === me && c.status === "ready" && Date.parse(c.deletesAt) > now()).sort((x, y) => (x.sentAt < y.sentAt ? 1 : -1)).map((c) => ({ ...json(d, c, me, false), linked: linked(c.coach, c.student) })),
          notes: d.notes.filter((n) => n.student === me && n.clip == null).slice(-20).reverse().map((n) => ({ id: n.id, coach: nameOf(n.coach), jump: n.jump, level: n.level, frame: n.frame, cues: n.cues, drawing: n.drawing, pose: n.pose, answer: n.answer, at: n.at })),
        };
      case "clips_for_coach":
        return d.clips.filter((c) => c.coach === me && live(c)).sort((x, y) => (x.sentAt < y.sentAt ? 1 : -1)).map((c) => json(d, c, me, false));
      case "clip_detail": {
        const c = forMe(d, me, a.p_id);
        return c ? { ok: true, clip: json(d, c, me, true) } : { ok: false };
      }
      case "clip_access": {
        const c = forMe(d, me, a.p_id);
        return c && c.kind === "video" ? { ok: true, path: pathOf(c) } : { ok: false };
      }
      case "clip_delete": {
        const c = d.clips.find((x) => x.id === a.p_id && (x.student === me || (x.coach === me && x.status === "ready")));
        if (!c) return { ok: false };
        gone(d, c);
        return out({ ok: true });
      }
      case "clip_answer": {
        const n = d.notes.find((x) => x.id === a.p_note && x.student === me);
        if (!n || !["got-it", "plan"].includes(a.p_answer)) return { ok: false };
        n.answer = a.p_answer;
        return out({ ok: true });
      }
      case "clip_reply": {
        const c = forMe(d, me, a.p_id);
        if (!c || c.student !== me || !d.notes.some((n) => n.clip === c.id)) return { ok: false, why: "clip" };
        const t = cleanLine(a.p_body, 280);
        if (!t) return { ok: false, why: "words" };
        if (d.replies.filter((r) => r.clip === c.id).length >= 5) return { ok: false, why: "many" };
        if (!tryOnce(d, me, "clipreply", 20)) return out({ ok: false, why: "today" });
        d.replies.push({ id: d.seq++, clip: c.id, body: t, at: new Date(now()).toISOString() });
        return out({ ok: true });
      }
      case "clip_note": {
        const c = forMe(d, me, a.p_id);
        if (!c || c.coach !== me) return { ok: false, why: "Not your student's clip." };
        const drawing = cleanDrawing(a.p_drawing), pose = a.p_pose == null ? null : cleanPose(a.p_pose);
        if (!drawing || !(a.p_frame >= 0 && a.p_frame <= 20000) || (a.p_pose != null && !pose)) return { ok: false, why: "That drawing couldn't be saved." };
        if ((a.p_cues || []).length > 3) return { ok: false, why: "Three cues at most." };
        const cues = [];
        for (const t of a.p_cues || []) {
          const c2 = cleanLine(t, 80);
          if (!c2) return { ok: false, why: "Each cue is 1 to 80 characters, in plain words." };
          cues.push(c2);
        }
        if (!cues.length && !drawing.length) return { ok: false, why: "Draw on the frame or choose a cue." };
        if ((c.notesSent || 0) >= 3) return { ok: false, why: "You've changed this note twice, the most for one clip." };
        if (!tryOnce(d, me, "cue", 30)) return out({ ok: false, why: "You've reached today's limit. Try again tomorrow." });
        c.notesSent = (c.notesSent || 0) + 1;
        d.notes = d.notes.filter((n) => n.clip !== c.id);
        d.notes.push({ id: d.seq++, clip: c.id, coach: me, student: c.student, jump: c.jump, level: c.level, frame: a.p_frame, pose, drawing, cues, answer: null, at: new Date(now()).toISOString() });
        return out({ ok: true });
      }
      case "report_clip_note": {
        const n = d.notes.find((x) => x.id === a.p_note && x.student === me);
        if (!n) return { ok: false };
        d.reports.push({ about: n.coach, by: me });
        return out({ ok: true });
      }
      case "report_clip_reply": {
        const r = d.replies.find((x) => x.id === a.p_reply && d.clips.some((c) => c.id === x.clip && c.coach === me));
        if (!r) return { ok: false };
        d.reports.push({ about: "reply", by: me });
        return out({ ok: true });
      }
      /* The server's own steps. */
      case "clip_ready": {
        const c = d.clips.find((x) => x.id === a.p_id && x.status === "uploading" && x.kind === "video");
        if (!c) return { ok: false };
        if (!(a.p_bytes >= 1 && a.p_bytes <= MAX_BYTES && a.p_seconds > 0 && a.p_seconds <= 20.5 && a.p_fps >= 55 && a.p_fps <= 240)) {
          gone(d, c);
          return out({ ok: false });
        }
        Object.assign(c, { status: "ready", bytes: a.p_bytes, seconds: a.p_seconds, fps: a.p_fps, sentAt: new Date(now()).toISOString(), deletesAt: new Date(now() + 30 * 86400e3).toISOString() });
        return out({ ok: true });
      }
      case "clip_refuse": {
        const c = d.clips.find((x) => x.id === a.p_id && x.status === "uploading");
        if (c) gone(d, c);
        return out(null);
      }
      case "clip_trash_due":
        return d.trash.slice(0, 100).map((t) => t.path);
      case "clip_trash_done":
        d.trash = d.trash.filter((t) => !(a.p_paths.includes(t.path) && t.keepUntil <= now()));
        return out(null);
      case "tidy": {
        const old = d.clips.filter((c) => Date.parse(c.deletesAt) <= now() || (c.status === "uploading" && Date.parse(c.sentAt) < now() - 3 * 3600e3));
        for (const c of old) gone(d, c);
        return old.length ? out({}) : {};
      }
      default:
        throw new Error(`no local ${name}`);
    }
  }

  /* Local "signed" links: an HMAC of what, which path and until when, made with a key that lives as long as the server. */
  const sign = (op, path, until) => createHmac("sha256", key).update(`${op}|${path}|${until}`).digest("base64url");
  const link = (op, path, seconds) => {
    const until = now() + seconds * 1000;
    return `/api/coach-clip?op=${op}&path=${encodeURIComponent(path)}&until=${until}&sig=${sign(op, path, until)}`;
  };
  const LOCAL_USER = /^local:([a-z_]{3,20})$/;
  return {
    kind: "local",
    user(token) {
      const m = LOCAL_USER.exec(token || "");
      const who = m && LOCAL_PEOPLE[m[1]];
      if (!who) throw new Refused(401, "signin");
      return { rpc: async (name, args) => rpc(who.id, name, args || {}) };
    },
    admin: { rpc: async (name, args) => rpc(null, name, args || {}) },
    async signUpload(path) {
      return link("put", path, 2 * 3600);
    },
    async signView(path, seconds = WATCH_SECONDS) {
      return link("get", path, seconds);
    },
    async read(path, start, end) {
      const f = fileOf(path);
      if (!existsSync(f)) return null;
      const total = statSync(f).size;
      const len = Math.max(0, Math.min(end, total) - start);
      const buf = Buffer.alloc(len);
      const fd = openSync(f, "r");
      try {
        readSync(fd, buf, 0, len, start);
      } finally {
        closeSync(fd);
      }
      return { bytes: new Uint8Array(buf), total };
    },
    async remove(paths) {
      for (const p of paths) rmSync(fileOf(p), { force: true });
      return true;
    },
    /* The link's own check: the right op, path and time, and a signature made here. */
    allowed(q, op) {
      const path = q.get("path") || "", until = Number(q.get("until")), sig = q.get("sig") || "";
      if (q.get("op") !== op || !PATH.test(path) || !(until > now())) return null;
      const want = Buffer.from(sign(op, path, until)), got = Buffer.from(sig);
      return want.length === got.length && timingSafeEqual(want, got) ? path : null;
    },
    /* An upload to a link: once (no overwriting), at most 50 MB, only while its send is waiting. */
    async put(path, req) {
      mkdirSync(files, { recursive: true });
      const f = fileOf(path);
      if (existsSync(f)) return 409;
      const waiting = load().clips.some((c) => pathOf(c) === path && c.status === "uploading");
      if (!waiting) return 404;
      let n = 0;
      const tmp = new URL(f.href + ".part");
      const out = createWriteStream(tmp);
      try {
        for await (const chunk of req) {
          n += chunk.length;
          if (n > MAX_BYTES) throw new Error("too big");
          if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
        }
        await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
      } catch {
        out.destroy();
        rmSync(tmp, { force: true });
        return 413;
      }
      renameSync(tmp, f);
      return 200;
    },
    stream(path, start, end) {
      return createReadStream(fileOf(path), { start, end });
    },
    size(path) {
      const f = fileOf(path);
      return existsSync(f) ? statSync(f).size : null;
    },
    async tidy() {
      return rpc(null, "tidy", {});
    },
  };
}

/* Which one this server uses: Supabase when set, else the local file (and never on Vercel without Supabase). */
let local = null;
export function clipsFor(env = process.env) {
  if (env.SUPABASE_URL) {
    if (!env.SUPABASE_SECRET_KEY) throw new Error("No database settings on this server.");
    return supabaseClips(env);
  }
  /* The made-up local accounts only when tools/dev.mjs started this server on 127.0.0.1, never anywhere else. */
  if (env.VERCEL || env.VERCEL_ENV || env.SKATE_LODGE_LOCAL !== "1") throw new Error("No database settings on this server.");
  local ||= localClips(new URL("../.data/coach-clips/", import.meta.url));
  return local;
}
