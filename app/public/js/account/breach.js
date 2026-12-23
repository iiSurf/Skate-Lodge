/* Has this password turned up in a known breach? Worked out on the phone: only the first 5 characters of the password's
   SHA-1 are sent (to our own /api/pwned), and the rest is compared here. The password never leaves the phone.
   Resolves to how many times it was seen (0: not found), or null if the check couldn't be made. */

export async function sha1Hex(text) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function breachCount(password, fetchRange = (prefix) => fetch(`/api/pwned?prefix=${prefix}`, { cache: "no-store" })) {
  const hash = await sha1Hex(password), prefix = hash.slice(0, 5), suffix = hash.slice(5);
  let text;
  try {
    const res = await fetchRange(prefix);
    if (!res.ok) return null;
    text = await res.text();
  } catch {
    return null;
  }
  /* An answer with no line of the right shape means the check didn't really happen: say so, never "not found". */
  let shaped = 0;
  for (const line of text.split("\n")) {
    const [s, n] = line.trim().split(":");
    if (!/^[0-9A-F]{35}$/.test(s || "") || !/^\d+$/.test(n || "")) continue;
    shaped++;
    if (s === suffix) return Number(n) || 0;
  }
  return shaped ? 0 : null;
}

/* The password rules from SECURITY.md section 2: long beats clever. Returns a reason it can't be used, or null. */
export function passwordProblem(pw, { email = "", username = "" } = {}) {
  if (typeof pw !== "string" || pw.length < 10) return "Use at least 10 characters. A few words together is easy to remember.";
  if (new TextEncoder().encode(pw).length > 72) return "That's longer than Supabase accepts (72 characters, fewer with accents or emoji).";
  const lower = pw.toLowerCase();
  if (username && lower.includes(username.toLowerCase())) return "Don't put your username in your password.";
  const local = email.split("@")[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return "Don't put your email in your password.";
  if (/^(.)\1+$/.test(pw)) return "That's one character repeated. Choose something harder to guess.";
  return null;
}
