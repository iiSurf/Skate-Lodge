/* Messages, on the server (MESSAGES.md; 0054_messages.sql, 0056_club_channels.sql). The words, photos and club logos are locked here before they are stored and unlocked
   here after the database has said who may read them. The key is only in Doppler and this server's settings, never in the
   database, so a copy of the database alone shows no words.

   Every database call is made with the caller's own sign-in: this file never decides who may read or write, and it never
   uses the server's own database key. Nothing here logs a word, a name, a token or a chat's number. */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cleanJpeg } from "./picture.js";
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
/* Tied to its chat and the one message it was written for: locked words copied anywhere else don't open. A photo's chat is
   "photo 12", a member's own "face 3" for their club, a logo's "logo" and a team order's "order", so none ever opens as the other, or as words. */
const tie = (number, chat, id) => Buffer.from(`skate-lodge message|${number}|${chat}|${id}`);

export function lock(keys, chat, id, words) {
  const [number, key] = keys.entries().next().value;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  c.setAAD(tie(number, chat, id));
  const shut = Buffer.concat([Buffer.isBuffer(words) ? c.update(words) : c.update(words, "utf8"), c.final()]);
  return `1.${number}.${Buffer.concat([iv, c.getAuthTag(), shut]).toString("base64url")}`;
}

/* The words, or null when they can't be opened (changed, moved, or a key this server doesn't have). */
export function unlock(keys, chat, id, body) {
  return unlockBytes(keys, chat, id, body)?.toString("utf8") ?? null;
}
export function unlockBytes(keys, chat, id, body) {
  const m = /^1\.(\d{1,3})\.([A-Za-z0-9_-]+)$/.exec(String(body || ""));
  const key = m && keys.get(m[1]);
  if (!key) return null;
  const all = Buffer.from(m[2], "base64url");
  if (all.length < 29) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key, all.subarray(0, 12), { authTagLength: 16 });
    d.setAAD(tie(m[1], chat, id));
    d.setAuthTag(all.subarray(12, 28));
    return Buffer.concat([d.update(all.subarray(28)), d.final()]);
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
    if (f.photo) f.photo_id = id;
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

/* A picture from the page, as our own fresh copy, or refused. */
function picture(v, limits) {
  const file = typeof v === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(v) ? cleanJpeg(Buffer.from(v, "base64"), limits) : null;
  if (!file) throw new Refused(400, "photo");
  return file;
}
const LOGO = { bytes: 80000, side: 256 };
const FACE = { bytes: 60000, side: 320 };
const CLOTHES = { bytes: 180000, side: 900 };
const jpeg = (bytes) => (bytes ? { ok: true, jpeg: bytes.toString("base64") } : { ok: false });

/* Who was @'d: "@glide_owl", but not the end of an email address. The database keeps only people who can read the chat. */
export function atNames(words) {
  return [...new Set([...String(words || "").matchAll(/(?<![A-Za-z0-9_.@/-])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_@])/g)].map((m) => m[1].toLowerCase()))].slice(0, 10);
}

/* One ask from the page: read, lines (the newest of every chat), send, photo, logo, sign (the president: the club's short name and logo), order-picture and order-photo (clothes in a team order), set-face and faces (a member's own photo inside a club), reported-face (the owner only), mine (for "Download
   everything"), or reported and reported-photo (the owner only; the database checks, and writes down that it was opened
   before it answers). */
export async function act(env, token, body) {
  const keys = messageKeys(env);
  const db = asCaller(env, token);
  switch (body?.do) {
    case "read": {
      const r = await db("read_chat", { p_chat: chatId(body.chat), p_thread: maybe(body.thread, uuid), p_before: maybe(body.before, chatId) });
      if (!r?.ok) return { ok: false, ...(r?.why === "off" ? { why: "off" } : {}) };
      return { ...r, root: opened(keys, r.root, body.chat), messages: r.messages.map((m) => opened(keys, m, body.chat)) };
    }
    /* Every chat's newest message, for the list: the first line's worth of its words and no more. */
    case "lines": {
      const r = await db("newest_lines", {});
      if (!r?.ok) return { ok: false, ...(r?.why === "off" ? { why: "off" } : {}) };
      return { ok: true, lines: r.lines.map((l) => {
        const { broken, words, ...rest } = { ...opened(keys, l), chat: l.chat };
        return { ...rest, ...(broken ? { broken } : {}), ...(words == null ? {} : { words: [...words.replace(/\s+/g, " ").trim()].slice(0, 90).join("") }) };
      }) };
    }
    case "send": {
      const chat = chatId(body.chat), id = uuid(body.id), forward = maybe(body.forward, uuid), words = tidy(body.words);
      const photo = body.photo == null ? null : picture(body.photo);
      if (!words && !forward && !photo) throw new Refused(400, "words");
      if ([...words].length > LONGEST) throw new Refused(400, "long");
      /* A fundraiser's card in one of its club's channels (0060): the words and the card, or neither. */
      if (body.fundraiser != null) {
        const r = await db("post_fundraiser", { p_fundraiser: chatId(body.fundraiser), p_chat: chat, p_id: id, p_body: lock(keys, chat, id, words) });
        return { ok: r?.ok === true, why: r?.why };
      }
      const r = await db("send_message", { p_chat: chat, p_id: id, p_body: words ? lock(keys, chat, id, words) : null, p_thread: maybe(body.thread, uuid), p_forward: forward,
        p_at: atNames(words), p_official: body.as_club === true, p_photo: photo ? lock(keys, `photo ${chat}`, id, photo) : null });
      return { ok: r?.ok === true, why: r?.why };
    }
    case "photo":
    case "reported-photo": {
      const id = uuid(body.id), r = await db(body.do === "photo" ? "read_photo" : "owner_photo", { p_id: id });
      return r?.ok ? jpeg(unlockBytes(keys, `photo ${r.chat}`, id, r.body)) : { ok: false };
    }
    case "logo": {
      const club = chatId(body.club), shut = await db("club_logo", { p_club: club, p_code: typeof body.code === "string" ? body.code.slice(0, 20) : null });
      return shut ? jpeg(unlockBytes(keys, "logo", club, shut)) : { ok: false };
    }
    case "sign": {
      const club = chatId(body.club), logo = body.logo == null || body.logo === "" ? body.logo : lock(keys, "logo", club, picture(body.logo, LOGO));
      const r = await db("set_club_sign", { p_club: club, p_short: String(body.short || "").slice(0, 60), p_logo: logo ?? null });
      return { ok: r?.ok === true, why: r?.why };
    }
    /* A thing in a team order (0060): its picture, locked for that one thing. */
    case "order-picture": {
      const item = chatId(body.item), r = await db("set_order_picture", { p_item: item, p_body: body.picture ? lock(keys, "order", item, picture(body.picture, CLOTHES)) : "" });
      return { ok: r?.ok === true, why: r?.why };
    }
    case "order-photo": {
      const item = chatId(body.item), shut = await db("order_picture", { p_item: item });
      return shut ? jpeg(unlockBytes(keys, "order", item, shut)) : { ok: false };
    }
    /* A member's own photo inside one club (0091), locked for that club: put one up, or read up to twelve the database lets
       the caller see. */
    case "set-face": {
      const club = chatId(body.club), id = uuid(body.id), r = await db("set_club_photo", { p_club: club, p_id: id, p_body: lock(keys, `face ${club}`, id, picture(body.photo, FACE)) });
      return { ok: r?.ok === true, why: r?.why };
    }
    case "faces": {
      if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 12) throw new Refused(400, "ids");
      const r = await db("read_club_photos", { p_ids: body.ids.map(uuid) });
      if (!r?.ok) return { ok: false };
      return { ok: true, photos: Object.fromEntries(r.photos.map((f) => [f.id, unlockBytes(keys, `face ${f.club}`, f.id, f.body)?.toString("base64")]).filter(([, j]) => j)) };
    }
    case "reported-face": {
      const id = uuid(body.id), r = await db("owner_club_photo", { p_id: id });
      return r?.ok ? jpeg(unlockBytes(keys, `face ${r.club}`, id, r.body)) : { ok: false };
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
