/* Two choices about friends, on Profile (they were on Friends until the new look, 2026-12-23): whether friends see when
   you're on, never where (0052), and who may ask to be your friend (0013). The database decides both. */
import { gameCall } from "../account/auto.js";
import { inTime } from "../push.js";
import { shownNow, setShown, WORDS as JUMP_WORDS } from "./jumps.js";

const $ = (id) => document.getElementById(id);
const WORDS = { anyone: "Anyone", fof: "Friends of friends", nobody: "Nobody" };
const LATER = "That didn't go through. Try again in a minute.";
let data = null;

/* still(): the same skater is still signed in. Each look asks its own, so a late answer for the last one never lands. */
export async function drawChoices(still, left = 2) {
  const d = await gameCall("my_friends").catch(() => null);
  if (!still()) return;
  if ((!d || d.error) && left > 0) setTimeout(() => still() && drawChoices(still, left - 1), 2500); // asked for again, twice at most (2026-12-27)
  const has = Boolean(d) && !d.error;
  $("go-who").hidden = !has;
  /* Not there while it's switched off for everyone. */
  $("seen").hidden = !has || typeof d.show_online !== "boolean";
  if (!has) return;
  data = d;
  $("show-on").checked = d.show_online === true;
  drawWho();
  drawLanded(still);
}
/* Under 18, "Anyone" is never what the database does (may_ask), so it is never shown chosen (bug hunt, 2026-12-04). */
function drawWho() {
  const who = !data.adult && data.who_may_ask === "anyone" ? "fof" : data.who_may_ask;
  for (const r of document.querySelectorAll('input[name="who"]')) {
    r.checked = r.value === who;
    r.disabled = !data.adult && r.value === "anyone";
  }
  $("v-who").textContent = WORDS[who] || "";
  $("who-note").textContent = data.adult
    ? "Your QR code works whatever you choose here: showing it means you say yes."
    : "Under 18, requests come only from friends of friends and clubmates. Your QR code still works: showing it means you say yes.";
}

/* The jumps you've landed in Jump Lab, for your friends to see (friends/jumps.js). Not there before script 0073. */
async function drawLanded(still) {
  const now = await shownNow();
  if (!still()) return;
  $("landed").hidden = now === null;
  $("show-landed").checked = now === true;
}
$("show-landed").addEventListener("change", async (e) => {
  e.target.disabled = true;
  const kept = await setShown(e.target.checked);
  e.target.disabled = false;
  if (kept === null) e.target.checked = !e.target.checked;
  $("landed-msg").textContent = kept === null ? JUMP_WORDS.failed : kept ? "Only their names. Never video." : "Friends don't see them.";
});

$("show-on").addEventListener("change", async (e) => {
  const on = e.target.checked;
  e.target.disabled = true;
  const r = await gameCall("set_show_online", { p_show: on }).catch(() => null);
  e.target.disabled = false;
  if (!r?.ok) {
    e.target.checked = !on;
    return ($("seen-msg").textContent = LATER);
  }
  data.show_online = e.target.checked = r.shown;
  $("seen-msg").textContent = r.shown ? "Online now, or how long ago. Never where you are." : "Friends don't see when you're online.";
});

/* One at a time, in the order tapped. One that wasn't saved goes back to what the account has, and says so (sweep,
   2026-12-23). */
let saving = Promise.resolve(), picks = 0;
for (const r of document.querySelectorAll('input[name="who"]')) {
  r.addEventListener("change", () => {
    const mine = ++picks;
    saving = saving.then(async () => {
      const a = await inTime(gameCall("set_who_may_ask", { p_choice: r.value }), 15000).catch(() => null), ok = Boolean(a?.ok);
      if (ok && data) data.who_may_ask = r.value;
      if (mine !== picks || !data) return;
      drawWho();
      if (!ok) $("who-note").textContent = "That wasn't saved. Try again in a minute.";
    });
  });
}
