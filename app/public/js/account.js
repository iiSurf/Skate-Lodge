/* The account page: sign in, make an account (open to anyone 14 and over while the "signups" switch is on, by invite
   while it's off), two-step sign-in for every account, a forgotten password (which asks for the code too), sync, sign out
   (here or everywhere), download everything, delete the account, and (the owner only) make invites.
   Passwords go from here straight to Supabase; our own server never sees one. */

import { getClient } from "./account/client.js";
import { breachCount, passwordProblem } from "./account/breach.js";
import { syncNow, lastSync } from "./account/sync.js";
import { autoSync } from "./account/auto.js";

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => ($(id).hidden = !on);
const say = (id, text) => ($(id).textContent = text);
const SCREENS = ["out", "setup", "code", "reset", "in", "owner", "leave"];

/* A reset link opens this page with type=recovery in the address. Read it before the library tidies the address away. */
let recovering = /(^|[#&?])type=recovery(&|$)/.test(location.hash) || /(^|[?&])type=recovery(&|$)/.test(location.search);
let signupsOpen = false;
let setupFactor = null;
let drawing = Promise.resolve();

const sb = await getClient();
show("loading", false);
if (!sb) {
  show("off");
} else {
  /* The library's advice: don't call it again from inside this callback; hand the work on instead. */
  sb.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") recovering = true;
    if (event === "SIGNED_OUT") setupFactor = null;
    if (event !== "TOKEN_REFRESHED") setTimeout(render, 0);
  });
  render();
}

/* One screen at a time, drawn one after another (sign-in events can arrive close together). */
function render() {
  drawing = drawing.then(draw, draw);
  return drawing;
}

async function draw() {
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  for (const id of SCREENS) show(id, false);
  if (!user) {
    recovering = false;
    await prepareSignUp();
    return show("out");
  }
  /* aal1: the password only. aal2: the password and the code. Nothing in the account opens before aal2. */
  const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.currentLevel !== "aal2") return level?.nextLevel === "aal2" ? askCode() : startSetup();
  if (recovering) {
    show("reset");
    return $("reset-password").focus();
  }
  await signedIn(user);
}

/* ---------- tabs ---------- */

for (const [tab, form, other, otherForm] of [["tab-in", "form-in", "tab-up", "form-up"], ["tab-up", "form-up", "tab-in", "form-in"]]) {
  $(tab).addEventListener("click", () => {
    $(tab).setAttribute("aria-selected", "true");
    $(other).setAttribute("aria-selected", "false");
    show(form);
    show(otherForm, false);
  });
}

/* ---------- signing in ---------- */

$("form-in").addEventListener("submit", async (e) => {
  e.preventDefault();
  say("in-msg", "Signing in…");
  const { error } = await sb.auth.signInWithPassword({ email: $("in-email").value.trim(), password: $("in-password").value });
  $("in-password").value = "";
  /* The same words whether the email has no account, the password is wrong, or the email isn't confirmed yet. */
  say("in-msg", error ? "That email and password don't match an account, or the email isn't confirmed yet." : "");
  if (!error) render();
});

$("forgot").addEventListener("click", async () => {
  const email = $("in-email").value.trim();
  if (!email) return say("in-msg", "Type your email above first.");
  await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/account` });
  say("in-msg", "If that email has an account, a link to set a new password is on its way. You'll need your 6-digit code too.");
});

/* ---------- two-step sign-in ---------- */

async function startSetup() {
  show("setup");
  if (setupFactor) return;
  say("setup-msg", "Getting your code ready…");
  /* A setup that was started and never finished is cleared first, so only one is ever waiting. */
  const { data: list } = await sb.auth.mfa.listFactors();
  for (const f of list?.all || []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: "Skate Lodge", friendlyName: `Skate Lodge ${Date.now()}` });
  if (error) return say("setup-msg", "Two-step sign-in couldn't be set up right now. Try again in a minute.");
  setupFactor = data.id;
  /* The QR code comes as an SVG picture; it's re-encoded so a # inside it can't cut the picture short. */
  const qr = String(data.totp.qr_code || "");
  const svg = qr.replace(/^data:image\/svg\+xml;[^,]*,/, "");
  $("setup-qr").src = svg.startsWith("<svg") || svg.startsWith("<?xml") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : "";
  say("setup-secret", String(data.totp.secret || "").replace(/(.{4})(?=.)/g, "$1 "));
  say("setup-msg", "");
}

$("form-setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("setup-code").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return say("setup-msg", "Type the 6 digits your authenticator app shows.");
  if (!setupFactor) return render();
  say("setup-msg", "Checking…");
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: setupFactor, code });
  $("setup-code").value = "";
  if (error) return say("setup-msg", "That code didn't work. The code changes every 30 seconds: type the newest one.");
  setupFactor = null;
  say("setup-msg", "");
  render();
});

function askCode() {
  say("code-why", recovering ? "Before you set a new password, type the 6-digit code from your authenticator app." : "Type the 6-digit code from your authenticator app.");
  show("code");
  $("code-input").focus();
}

$("form-code").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("code-input").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return say("code-msg", "Type the 6 digits your authenticator app shows.");
  say("code-msg", "Checking…");
  const { data: list } = await sb.auth.mfa.listFactors();
  const factor = list?.totp?.[0];
  if (!factor) return render();
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  $("code-input").value = "";
  if (error) return say("code-msg", "That code didn't work. The code changes every 30 seconds: type the newest one.");
  say("code-msg", "");
  render();
});

for (const id of ["setup-out", "code-out"]) {
  $(id).addEventListener("click", async () => {
    setupFactor = null;
    await sb.auth.signOut({ scope: "local" });
    render();
  });
}

/* ---------- making an account ---------- */

/* The invite box shows only while sign-ups are closed. The database decides either way. */
async function prepareSignUp() {
  const { data, error } = await sb.rpc("signups_open");
  signupsOpen = !error && data === true;
  show("up-invite", !signupsOpen);
  $("up-code").required = !signupsOpen;
}

$("form-up").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = signupsOpen ? "" : $("up-code").value.trim().toUpperCase();
  const email = $("up-email").value.trim().toLowerCase();
  const username = $("up-name").value.trim().toLowerCase(), password = $("up-password").value;
  const age = document.querySelector('input[name="up-age"]:checked')?.value;
  if (!age) return say("up-msg", "Choose 14 to 17, or 18 and over.");
  const weak = passwordProblem(password, { email, username });
  if (weak) return say("up-msg", weak);
  say("up-msg", signupsOpen ? "Checking your username…" : "Checking your invite and username…");
  const { data: problem, error: checkError } = await sb.rpc("check_signup", { p_code: code, p_email: email, p_username: username });
  if (checkError) return say("up-msg", "That couldn't be checked right now. Try again in a minute.");
  if (problem) return say("up-msg", problem);
  say("up-msg", "Checking your password hasn't turned up in a data breach…");
  const seen = await breachCount(password);
  if (seen === null) return say("up-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("up-msg", `That password has turned up in ${seen.toLocaleString()} known data breaches, so it's easy to guess. Choose another.`);
  say("up-msg", "Making your account…");
  const data = { username, age_band: age };
  if (code) data.invite = code;
  const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/account`, data } });
  $("up-password").value = "";
  say("up-msg", error
    ? "That didn't work. Check the email and username, then try again."
    : "Nearly done: open the link in the email we sent to prove it's yours. Then sign in here and set up two-step sign-in.");
});

/* ---------- a new password: the email link, then the code, then the password ---------- */

$("form-reset").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("reset-password").value;
  const { data: me } = await sb.auth.getUser();
  const { data: profile } = me.user ? await sb.from("profiles").select("username").eq("id", me.user.id).maybeSingle() : { data: null };
  const weak = passwordProblem(pw, { email: me.user?.email || "", username: profile?.username || "" });
  if (weak) return say("reset-msg", weak);
  say("reset-msg", "Checking your password hasn't turned up in a data breach…");
  const seen = await breachCount(pw);
  if (seen === null) return say("reset-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("reset-msg", "That password has turned up in known data breaches. Choose another.");
  const { error } = await sb.auth.updateUser({ password: pw });
  $("reset-password").value = "";
  if (error) return say("reset-msg", "That didn't work. Ask for a new link and try again.");
  /* Anyone who knew the old password is signed out everywhere else. */
  await sb.auth.signOut({ scope: "others" });
  say("reset-msg", "Saved. Every other device has been signed out.");
  recovering = false;
  setTimeout(render, 1500);
});

/* ---------- signed in ---------- */

async function signedIn(user) {
  const { data: profile } = await sb.from("profiles").select("username, age_band").eq("id", user.id).maybeSingle();
  say("hello", profile ? `Hello, ${profile.username}` : "Signed in");
  say("who", `${user.email}${profile ? ` · ${profile.age_band === "18+" ? "18 and over" : "14 to 17"}` : ""} · two-step sign-in on`);
  showLastSync(user.id);
  show("in");
  show("leave");
  /* The invite form shows only for the owner; the database refuses anyone else anyway. */
  const { data: owner } = await sb.rpc("am_i_owner");
  show("owner", owner === true);
  /* Everything on this phone goes up, and anything from another device comes down, without a button. */
  autoSync().then(() => showLastSync(user.id));
}

function showLastSync(userId) {
  const last = lastSync();
  say("sync-msg", last && last.user === userId
    ? `Last synced ${new Date(last.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`
    : "Not synced on this phone yet.");
}

$("sync").addEventListener("click", async () => {
  $("sync").disabled = true;
  try {
    const r = await syncNow(sb, { onStep: (t) => say("sync-msg", t) });
    say("sync-msg", `Synced: ${r.up} saved to your account, ${r.down} brought down.`);
  } catch (err) {
    say("sync-msg", "Sync stopped: " + err.message);
  }
  $("sync").disabled = false;
});

$("change-password").addEventListener("click", async () => {
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return;
  await sb.auth.resetPasswordForEmail(data.user.email, { redirectTo: `${location.origin}/account` });
  say("leave-msg", "A link to set a new password is on its way to your email. Open it on any device; you'll need your code too.");
});

$("form-invite").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { data, error } = await sb.rpc("make_invite", { p_email: $("invite-email").value.trim(), p_days: 14 });
  say("invite-msg", error ? "That invite couldn't be made." : `Invite code: ${data}. Give it to them with the email it's for. It works once, for 14 days.`);
});

$("signout").addEventListener("click", async () => {
  await sb.auth.signOut({ scope: "local" });
  render();
});
$("signout-all").addEventListener("click", async () => {
  await sb.auth.signOut({ scope: "global" });
  render();
});

$("download").addEventListener("click", async () => {
  const tables = ["profiles", "practice_plans", "practice_sessions", "practice_entries", "jump_results"];
  const all = { app: "Skate Lodge", exportedAt: new Date().toISOString() };
  for (const t of tables) all[t] = (await sb.from(t).select("*")).data || [];
  const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = `skate-lodge-account-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});

$("delete").addEventListener("click", async () => {
  if ($("delete-confirm").value.trim().toLowerCase() !== "delete") return say("delete-msg", "Type delete in the box to confirm.");
  const { error } = await sb.rpc("delete_my_account");
  if (error) return say("delete-msg", "The account couldn't be deleted. Try again, or ask for help.");
  await sb.auth.signOut({ scope: "local" });
  try {
    localStorage.removeItem("skatelodge.sync.v1");
  } catch {}
  await render();
  say("in-msg", "Your account is deleted. What's kept on this phone stays until you delete it in Jump Lab and the practice log.");
});
