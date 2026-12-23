/* Messages, on the server (MESSAGES.md; 0054_messages.sql). The words are locked here before they are stored and unlocked
   here after the database has said who may read them. The key is only in Doppler and this server's settings, never in the
   database, so a copy of the database alone shows no words.

   Every database call is made with the caller's own sign-in: this file never decides who may read or write, and it never
   uses the server's own database key. Nothing here logs a word, a name, a token or a chat's number. */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { checkKey, DB_TIMEOUT_MS } from "./store.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export const LONGEST = 2000;

export class Refused extends Error {
  constructor(status, why) {
    super(why);
    this.status = status;
    this.why = why;
  }
}

/* ---------- the lock ---------- */

/* MESSAGES_KEY is "number:key", newest first when there is more than one: "2:…,1:…". New words use the first; every message
   says which number it was locked with, so old ones still open. Made by tools/messages-key.mjs. */
export function messageKeys(env = process.env) {
  const keys = new Map();
  for (const part of String(env.MESSAGES_KEY || "").split(",")) {
    const m = /^([1-9]\d{0,2}):([A-Za-z0-9_-]{43})$/.exec(part.trim());
    if (!m || keys.has(m[1])) throw new Error("No messages key on this server.");
    keys.set(m[1], Buffer.from(m[2], "base64url"));
  }
  return keys;
}
/* Tied to its chat and the one message it was written for: locked words copied anywhere else don't open. */
const tie = (number, chat, id) => Buffer.from(`skate-lodge message|${number}|${chat}|${id}`);

export function lock(keys, chat, id, words) {
  const [number, key] = keys.entries().next().value;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  c.setAAD(tie(number, chat, id));
  const shut = Buffer.concat([c.update(words, "utf8"), c.final()]);
  return `1.${number}.${Buffer.concat([iv, c.getAuthTag(), shut]).toString("base64url")}`;
}

/* The words, or null when they can't be opened (changed, moved, or a key this server doesn't have). */
export function unlock(keys, chat, id, body) {
  const m = /^1\.(\d{1,3})\.([A-Za-z0-9_-]+)$/.exec(String(body || ""));
  const key = m && keys.get(m[1]);
  if (!key) return null;
  const all = Buffer.from(m[2], "base64url");
  if (all.length < 29) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key, all.subarray(0, 12), { authTagLength: 16 });
    d.setAAD(tie(m[1], chat, id));
    d.setAuthTag(all.subarray(12, 28));
    return Buffer.concat([d.update(all.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* What was typed, tidied: no invisible control letters, none that turn the text around, at most two empty lines in a row. */
export function tidy(words) {
  if (typeof words !== "string") return "";
  return words
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g, (c) => (c === "\t" ? " " : ""))
    .replace(/\n{4,}/g, "\n\n\n")
    .toWellFormed()
    .trim();
}

/* ---------- the database, always as the one who asks ---------- */

function asCaller(env, token) {
  if (!JWT.test(token || "")) throw new Refused(401, "signin");
  const base = env.SUPABASE_URL.replace(/\/$/, "");
  const apikey = checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable");
  return async (name, args) => {
    const r = await fetch(`${base}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey, authorization: `Bearer ${token}` },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    if (r.status === 401 || r.status === 403) throw new Refused(401, "signin");
    if (!r.ok) throw new Error(`${name} answered ${r.status}`);
    return r.json();
  };
}

/* One row from the database, its words opened. What can't be opened says so, and the rest of the chat still shows. */
function opened(keys, m, chat = m?.chat) {
  if (!m || typeof m !== "object") return null;
  const { body, forwarded, chat: _, ...rest } = m;
  const words = (where, id, b) => {
    const w = unlock(keys, where, id, b);
    return w === null ? { broken: true } : { words: w };
  };
  if (body) Object.assign(rest, words(chat, m.id, body));
  if (forwarded) {
    const { body: b, id, chat: from, ...f } = forwarded;
    rest.forwarded = b ? { ...f, ...words(from, id, b) } : f;
  }
  return rest;
}

const chatId = (v) => {
  if (!Number.isSafeInteger(v) || v < 1) throw new Refused(400, "chat");
  return v;
};
const uuid = (v) => {
  if (typeof v !== "string" || !UUID.test(v)) throw new Refused(400, "id");
  return v;
};
const maybe = (v, check) => (v == null ? null : check(v));

/* One ask from the page: read, send, mine (for "Download everything") or reported (the owner only; the database checks,
   and writes down that it was opened before it answers). */
export async function act(env, token, body) {
  const keys = messageKeys(env);
  const db = asCaller(env, token);
  switch (body?.do) {
    case "read": {
      const r = await db("read_chat", { p_chat: chatId(body.chat), p_thread: maybe(body.thread, uuid), p_before: maybe(body.before, chatId) });
      if (!r?.ok) return { ok: false, ...(r?.why === "off" ? { why: "off" } : {}) };
      return { ...r, root: opened(keys, r.root, body.chat), messages: r.messages.map((m) => opened(keys, m, body.chat)) };
    }
    case "send": {
      const chat = chatId(body.chat), id = uuid(body.id), forward = maybe(body.forward, uuid), words = tidy(body.words);
      if (!words && !forward) throw new Refused(400, "words");
      if ([...words].length > LONGEST) throw new Refused(400, "long");
      const r = await db("send_message", { p_chat: chat, p_id: id, p_body: words ? lock(keys, chat, id, words) : null, p_thread: maybe(body.thread, uuid), p_forward: forward });
      return { ok: r?.ok === true, why: r?.why };
    }
    case "mine": {
      const list = await db("my_messages", { p_after: body.after == null || body.after === 0 ? 0 : chatId(body.after) });
      return { ok: true, messages: list.map((m) => opened(keys, m)) };
    }
    case "reported": {
      const r = await db("open_reported_messages", { p_username: String(body.username || "").slice(0, 20) });
      return r?.ok ? { ok: true, reports: r.reports.map((items) => items.map((m) => opened(keys, m))) } : { ok: false };
    }
    default:
      throw new Refused(400, "what");
  }
}
