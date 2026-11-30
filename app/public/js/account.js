/* The account page: sign in, sign up with an invite, a forgotten password, sync, sign out (here or everywhere), download
   everything, delete the account, and (the owner only) make invites. Passwords go from here straight to Supabase. */

import { getClient } from "./account/client.js";
import { breachCount, passwordProblem } from "./account/breach.js";
import { syncNow, lastSync } from "./account/sync.js";

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => ($(id).hidden = !on);
const say = (id, text) => ($(id).textContent = text);

const sb = await getClient();
show("loading", false);
if (!sb) {
  show("off");
} else {
  sb.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") return showReset();
    render();
  });
  render();
}

async function render() {
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  for (const id of ["out", "in", "owner", "leave", "reset"]) show(id, false);
  if (!user) return show("out");
  const { data: profile } = await sb.from("profiles").select("username, age_band, created_at").eq("id", user.id).maybeSingle();
  say("hello", profile ? `Hello, ${profile.username}` : "Signed in");
  say("who", `${user.email}${profile ? ` · ${profile.age_band === "18+" ? "18 and over" : "14 to 17"}` : ""}`);
  const last = lastSync();
  say("sync-msg", last && last.user === user.id ? `Last synced ${new Date(last.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.` : "Not synced on this phone yet.");
  show("in");
  show("leave");
  /* The invite form shows only for the owner; the database refuses anyone else anyway. */
  show("owner", !!(await isOwner()));
}

/* Whether this account may make invites, asked without making one. */
async function isOwner() {
  const { data } = await sb.rpc("am_i_owner");
  return data === true;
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
  say("in-msg", "If that email has an account, a link to set a new password is on its way.");
});

/* ---------- signing up ---------- */

$("form-up").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("up-code").value.trim().toUpperCase(), email = $("up-email").value.trim().toLowerCase();
  const username = $("up-name").value.trim().toLowerCase(), password = $("up-password").value;
  const age = document.querySelector('input[name="up-age"]:checked')?.value;
  if (!age) return say("up-msg", "Choose 14 to 17, or 18 and over.");
  const weak = passwordProblem(password, { email, username });
  if (weak) return say("up-msg", weak);
  say("up-msg", "Checking your invite and username…");
  const { data: problem, error: checkError } = await sb.rpc("check_signup", { p_code: code, p_email: email, p_username: username });
  if (checkError) return say("up-msg", "That couldn't be checked right now. Try again in a minute.");
  if (problem) return say("up-msg", problem);
  say("up-msg", "Checking your password hasn't turned up in a data breach…");
  const seen = await breachCount(password);
  if (seen === null) return say("up-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("up-msg", `That password has turned up in ${seen.toLocaleString()} known data breaches, so it's easy to guess. Choose another.`);
  say("up-msg", "Making your account…");
  const { error } = await sb.auth.signUp({
    email, password,
    options: { emailRedirectTo: `${location.origin}/account`, data: { invite: code, username, age_band: age } },
  });
  $("up-password").value = "";
  say("up-msg", error ? "That didn't work. Check the invite, email and username, then try again." : "Nearly done: open the link in the email we sent to confirm it's yours, then sign in.");
});

/* ---------- a new password after a reset link ---------- */

function showReset() {
  for (const id of ["out", "in", "owner", "leave"]) show(id, false);
  show("reset");
}
$("form-reset").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("reset-password").value, weak = passwordProblem(pw);
  if (weak) return say("reset-msg", weak);
  const seen = await breachCount(pw);
  if (seen === null) return say("reset-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("reset-msg", "That password has turned up in known data breaches. Choose another.");
  const { error } = await sb.auth.updateUser({ password: pw });
  $("reset-password").value = "";
  say("reset-msg", error ? "That didn't work. Open the link in the email again." : "Saved. You're signed in.");
  if (!error) setTimeout(render, 1200);
});

/* ---------- signed in ---------- */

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
  say("delete-msg", "Your account is deleted.");
  render();
});
