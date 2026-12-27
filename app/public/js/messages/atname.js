/* @ with the skater's real name (the owner, 2026-12-26: "with the skaters name, not username because that would be hard to
   remember"). In the box and on the page it's "@Grace Obi". What is sent and kept is still "@glide_owl": the names in a club
   are only ever laid over it by club/names.js, so someone who may only know a first name sees only that, and a name that
   changes later changes here too. */

import { called } from "../club/names.js";

/* Small letters, one for one: a capital I with a dot is the only letter that would become two. */
const plain = (s) => String(s || "").normalize("NFC").replace(/\u2019/g, "'").replace(/\u0130/g, "i").toLowerCase();
const EDGE = /[\p{L}\p{M}\p{N}_]/u, BEFORE = /[\p{L}\p{M}\p{N}_.@/-]/u;

/* What goes after the @ for everyone in a club: their name there, or "Name (username)" when two are called the same or a
   name is someone else's username. held is clubNames' answer. */
const tags = new WeakMap();
export function tagsOf(held) {
  if (tags.has(held.names)) return tags.get(held.names);
  const n = new Map(), out = new Map();
  for (const name of held.names.values()) n.set(plain(name), (n.get(plain(name)) || 0) + 1);
  for (const [user, name] of held.names) out.set(user, n.get(plain(name)) > 1 || (plain(name) !== plain(user) && held.names.has(plain(name))) ? `${name} (${user})` : name);
  tags.set(held.names, out);
  return out;
}
export const tagOf = (held, username) => tagsOf(held).get(username) || username;

/* The words as they're sent: each @name made the username it stands for, the longest one that fits. A first name on its own
   will do when only one person has it, and takes the rest of their name in with it ("@Grace Obi" for Grace Ann Obi). Followed
   by some other name, while anyone here hasn't given theirs, it may be that person: it's sent as typed. A web address is
   left alone. */
export function toUsernames(words, usernames, held) {
  const text = String(words || "").normalize("NFC");
  if (!text.includes("@")) return text;
  const tags = new Map(), firsts = new Map(), users = new Set([...usernames, ...held.names.keys()]);
  for (const u of users) if (held.names.has(u)) {
    tags.set(plain(tagOf(held, u)), u);
    const f = plain(/^[^\s.()]+/.exec(held.names.get(u))?.[0]);
    if (f.length > 1) firsts.set(f, firsts.has(f) ? null : u);
  }
  const short = new Set(), unnamed = !usernames.length || usernames.some((u) => !held.names.has(u)); // or nobody could say who is here
  for (const [f, u] of firsts) if (u && !tags.has(f)) tags.set(f, u), short.add(f);
  const list = [...new Set([...tags.keys(), ...users])].sort((a, b) => b.length - a.length), low = plain(text);
  /* "@grace" is the username and "@Grace" the name, when they're two people. */
  const whose = (w, typed) => (users.has(w) && (typed === w || !tags.has(w)) ? w : tags.get(w));
  let out = "", at = 0;
  for (let i = 0; i < text.length; ) {
    const link = /^https:\/\/\S+/.exec(text.slice(i, i + 2100));
    if (link) {
      i += link[0].length;
      continue;
    }
    const hit = text[i] === "@" && !BEFORE.test(text[i - 1] || " ") && list.find((w) => low.startsWith(w, i + 1) && !EDGE.test(text[i + 1 + w.length] || " "));
    if (!hit) {
      i++;
      continue;
    }
    const typed = text.slice(i + 1, i + 1 + hit.length), user = whose(hit, typed);
    let end = i + 1 + hit.length;
    if (short.has(hit) && tags.get(hit) === user) {
      /* Only the words after the first name, in the name's own order, each once: "@Will will you be there?" keeps its "will". */
      const own = [...plain(held.names.get(user)).slice(hit.length).matchAll(/([\s.()-]+)([^\s.()-]+)/g)];
      for (let n = 0, more; (more = /^([ .-]{1,2})([\p{L}\p{M}\p{N}_']+)/u.exec(low.slice(end, end + 60))); end += more[0].length) {
        const k = own.findIndex((w, j) => j >= n && w[2] === more[2] && (!more[1].includes(".") || w[1].includes(".")));
        if (k < 0) break;
        n = k + 1;
      }
      if (unnamed && typed !== user && end === i + 1 + hit.length && /^ (?!I\b)\p{Lu}/u.test(text.slice(end, end + 4))) {
        i = end;
        continue;
      }
    }
    out += `${text.slice(at, i)}@${user}`;
    at = i = end;
  }
  return out + text.slice(at);
}
/* The other way, for one plain line: the list's newest message, and a copied one. */
export const withNames = (words, held) => String(words ?? "").replace(/(?<![A-Za-z0-9_.@/-])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_@])/g, (all, u) => (held.names.has(u.toLowerCase()) ? `@${tagOf(held, u.toLowerCase())}` : all));

/* The name being typed after an @, up to the cursor, or null. A name has spaces, so this may be a whole sentence after an
   old @: the list shows only while someone's name still starts like that. */
export function atPart(t, at) {
  const line = t.slice(Math.max(0, at - 64), at), i = line.lastIndexOf("@");
  if (i < 0 || BEFORE.test(line[i - 1] || " ")) return null;
  const part = line.slice(i + 1);
  return /^(?:[\p{L}\p{N}_][\p{L}\p{M}\p{N}_ .'\u2019()-]*)?$/u.test(part) ? part : null;
}
/* Whose name, or any word of it, or username starts like that; the names that start with it first. */
export function hitsFor(people, part, held) {
  const p = plain(part);
  /* "@Wes " is Wes, even with a Wes Park in the club: the list opens again once a P is typed. */
  if (p.endsWith(" ") && people.some((x) => plain(tagOf(held, x.username)) === p.trimEnd())) return [];
  const rank = (u) => {
    const name = plain(tagOf(held, u));
    return name.startsWith(p) ? 0 : name.split(/[\s(-]+/).some((w, i, all) => w.startsWith(p) || (p.includes(" ") && all.slice(i).join(" ").startsWith(p))) ? 1 : plain(u).startsWith(p) ? 2 : 9;
  };
  return people.filter((x) => !x.me).map((x) => [rank(x.username), x]).filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || called(held, a[1].username).localeCompare(called(held, b[1].username))).map(([, x]) => x);
}
