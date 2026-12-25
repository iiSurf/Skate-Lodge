/* The cloud beside You (the owner, 2026-12-03: "I love the cloud icon idea", "one single snowflake with the cloud",
   "Snowflake in the cloud"; design/save-cloud.html). It shows only while something on this phone hasn't reached the
   skater's account; when everything is there, nothing shows. The line above Your sessions and Your jumps says the same,
   and for someone without an account it says "Kept on this phone only" (design/save-status.html).

   Everything here is decided from this phone's storage alone: no network, no page. Every page can ask for the cost of
   reading a few small stored values, and the tests run the same decisions the pages use. */

export const WAITING_KEY = "skatelodge.waiting.v1"; // account/waiting.js
export const SYNC_KEY = "skatelodge.sync.v1"; // account/sync.js
export const PRACTICE_KEY = "skatelodge.practice.v1"; // practice.js
/* The accounts that said "Not now" to moving this phone's log into them (account/movein.js): a list, so on a shared phone
   one account's answer never replaces another's. The cloud doesn't ask them again, and any other account that signs in is
   told the log here may be someone else's. */
export const SAID_NO_KEY = "skatelodge.movein.no";
/* The event sent on the page whenever what's waiting, or who is signed in, changes. */
export const CHANGED = "skatelodge:waiting";
/* A save normally reaches the account a second or two after Save. Waiting this long first means the cloud never flickers
   after a save that goes through. */
export const QUIET_MS = 10000;

const read = (storage, key) => {
  try {
    return JSON.parse(storage.getItem(key) || "null");
  } catch {
    return null;
  }
};

/* Who is signed in on this phone, and whether two-step sign-in is finished, from the session the Supabase library keeps
   under "sb-<project>-auth-token" (the user, and the access token, whose middle part says "aal2" once the code was
   given). Read here only; never sent anywhere. Null when nobody is signed in or it can't be read. */
export function storedSession(storage = globalThis.localStorage) {
  try {
    for (const key of Object.keys(storage)) {
      if (!/^sb-[a-z0-9]+-auth-token$/.test(key)) continue;
      const s = read(storage, key);
      const user = s?.user?.id;
      if (typeof user !== "string" || !user) continue;
      let aal = null;
      try {
        const part = String(s.access_token || "").split(".")[1] || "";
        aal = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="))).aal || null;
      } catch {
        /* can't tell: not finished */
      }
      return { user, ready: aal === "aal2" };
    }
  } catch {
    /* no storage */
  }
  return null;
}

/* Who said "Not now", from this phone. A single id (as first kept, 2026-12-03) reads as a list of one. */
export function notNowList(storage = globalThis.localStorage) {
  let raw = null;
  try {
    raw = storage.getItem(SAID_NO_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    list = [raw];
  }
  if (typeof list === "string") list = [list];
  return Array.isArray(list) ? list.filter((x) => typeof x === "string" && x && x.length <= 80) : [];
}

/* The facts, read from this phone. The practice log (which can be large) is read only when it matters: someone is
   signed in whose account this phone's log hasn't been moved into. Jumps, kept in IndexedDB, are left to the page. */
export function phoneFacts(storage = globalThis.localStorage, now = Date.now()) {
  const session = storedSession(storage);
  const user = session?.ready ? session.user : null;
  const lastUser = read(storage, SYNC_KEY)?.user ?? null;
  /* Read the way account/waiting.js reads it: only an object with a text "at" is waiting. An array or a text has a
     built-in .at, which showed the cloud for ever while nothing was waiting (second look, 2026-12-05). */
  let waiting = read(storage, WAITING_KEY);
  if (!waiting || typeof waiting !== "object" || Array.isArray(waiting)) waiting = null;
  const notNow = user ? notNowList(storage) : [];
  let hasLog = false;
  if (user && lastUser !== user) {
    const log = read(storage, PRACTICE_KEY);
    hasLog = Boolean(log && ((Array.isArray(log.sessions) && log.sessions.length) || (Array.isArray(log.plan?.items) && log.plan.items.length)));
  }
  return {
    user, lastUser, at: typeof waiting?.at === "string" ? waiting.at : null, why: typeof waiting?.why === "string" ? waiting.why : null, hasLog,
    saidNo: notNow.includes(user),
    othersHere: notNow.some((x) => x !== user),
    now,
  };
}

/* What shows, from those facts.
   - cloud: "waiting" (it goes when it can), "ask" (signed in, and this phone's own log was never moved into any
     account), or null.
   - line, above Your sessions and Your jumps: the cloud's state, or "phone" (no account here), "off" (this account said
     "Not now" to moving the log in, so new saves stay here too), "other" (the log here may be another account's: it was
     last synced with one, or one said "Not now" to it), or null.
   - recheckAt: when a change that has waited quietly becomes worth showing.
   A log that may be another account's is never offered to this one by the cloud, whatever this account answered
   before: on a shared phone it is someone else's (the separate reviews, 2026-12-03). The You page asks, with "Only say
   yes if they're yours". */
export function decide({ user, lastUser, at, why = null, hasLog, saidNo = false, othersHere = false, onYouPage = false, now = Date.now() }) {
  if (!user) return { cloud: null, line: "phone", why: null };
  if (lastUser !== user) {
    if (!hasLog) return { cloud: null, line: null, why: null };
    if (lastUser || othersHere) return { cloud: null, line: "other", why: null };
    if (saidNo) return { cloud: null, line: "off", why: null };
    return { cloud: onYouPage ? null : "ask", line: "ask", why: null };
  }
  if (!at) return { cloud: null, line: null, why: null };
  const due = Date.parse(at) + QUIET_MS;
  /* Can't tell how old, or dated ahead of this phone's clock (the clock was moved back): show it now, so nothing waits
     on a timer that can't be trusted. */
  if (!Number.isFinite(due) || now >= due || due - now > QUIET_MS) return { cloud: "waiting", line: "waiting", why: why === "account" ? "account" : "signal" };
  return { cloud: null, line: null, why: null, recheckAt: due };
}

/* How long to wait before looking again: never longer than the quiet time, so a strange date can't stop it (a timer
   longer than about 24 days runs at once, every time). */
export const recheckDelay = (recheckAt, now = Date.now()) => Math.min(Math.max(0, recheckAt - now), QUIET_MS) + 50;

const WAITING_LINE = {
  signal: "It goes to your account when you have signal.",
  account: "It couldn't be saved to your account just now. Skate Lodge tries again by itself.",
};

/* The line's words, and its look: amber with the cloud while something is on its way, plain with a phone when it stays
   here. phoneNote is the page's own extra words for "Kept on this phone only" (Practice: the spreadsheet download). */
export function lineWords(line, why = "signal", phoneNote = "") {
  switch (line) {
    case "waiting":
      return { look: "wait", title: "On this device for now", text: WAITING_LINE[why] || WAITING_LINE.signal };
    case "ask":
      return { look: "wait", title: "On this device for now", text: "To keep it in your account too, say yes on the Profile page." };
    case "phone":
      return { look: "phone", title: "Kept on this device only", text: phoneNote };
    case "off":
      return { look: "phone", title: "Kept on this device only", text: "Sync is off for your account on this device. Tap Sync now on the Profile page to move it into your account." };
    case "other":
      return { look: "phone", title: "Kept on this device only", text: "This device was used with another account. Its log goes into your account only if you say it's yours, on the Profile page." };
    default:
      return null;
  }
}

/* "2 sessions and 1 jump haven't reached your account yet." Changes with nothing to count (a plan, a deletion) get the
   plain sentence. */
export function waitingSentence(sessions, jumps) {
  const n = (k, one) => `${k} ${one}${k === 1 ? "" : "s"}`;
  const parts = [sessions ? n(sessions, "session") : "", jumps ? n(jumps, "jump") : ""].filter(Boolean);
  if (!parts.length) return "Your latest changes haven't reached your account yet.";
  return `${parts.join(" and ")} ${sessions + jumps === 1 ? "hasn't" : "haven't"} reached your account yet.`;
}

/* The sheet a tap on the cloud opens: its heading, its words, and which buttons it has. */
export function sheetWords(cloud, why = "signal", sessions = 0, jumps = 0) {
  if (cloud === "ask") {
    return { mark: true, title: "On this device for now", text: "This device's practice log and Jump Lab results aren't in your account yet. To keep them in your account too, say yes on the Profile page.", tryNow: false, goYou: true };
  }
  if (cloud === "waiting") {
    const one = sessions + jumps === 1;
    const [it, goes, itself] = one ? ["it", "It goes", "itself"] : ["them", "They go", "themselves"];
    const how = why === "account"
      ? `Your account couldn't save ${it} just now, and Skate Lodge tries again by itself.`
      : `${goes} by ${itself} when you have signal.`;
    return { mark: true, title: "On this device for now", text: `${waitingSentence(sessions, jumps)} ${how} Closing the app doesn't lose ${it}.`, tryNow: true, goYou: false };
  }
  /* Only after everything went while the sheet was open: the status line under it says so (triedWords), once. */
  return { mark: false, title: "In your account", text: "", tryNow: false, goYou: false };
}

/* What "Try now" says when it's done: nothing more to say if everything went, otherwise why it's still waiting. */
export function triedWords(cloud, why) {
  if (!cloud) return "Everything is in your account now.";
  return why === "account" ? "It still couldn't be saved to your account. Skate Lodge tries again by itself." : "Still no signal. It goes by itself when there is.";
}
