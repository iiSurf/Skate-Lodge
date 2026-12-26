/* "Delete my data" on You (ROADMAP.md, Decided, the owner, 2026-12-22; the look: design/delete-data.html). One sheet,
   three kinds:
   - "fresh": Start fresh. Everything logged goes, here and in the account (start_fresh, 0048); the account stays.
   - "account": everything, and the account (delete_my_account).
   - "phone": no one is signed in, so what this phone keeps goes. No account is touched, and it says so.
   The first two need the word "delete" and a fresh 6-digit code, which the database checks too; the account goes first,
   so a refusal or no signal leaves everything as it was. What couldn't be removed from the phone is said, never hidden. */

import { clearPhone } from "./clear.js";

const n = (v, one, many = one + "s") => (v > 0 ? `${v.toLocaleString("en-US")} ${v === 1 ? one : many}` : "");

/* What the sheet lists before anything goes. c: counts, any of them null when it couldn't be counted. */
export function whatGoes(c = {}) {
  return [n(c.sessions, "practice session"), n(c.jumps, "jump"), n(c.stamps, "rink stamp"), n(c.programs, "program"), n(c.pages, "journal page")].filter(Boolean);
}

export const LEFT = { log: "your practice log", jumps: "Jump Lab's jumps and clips", music: "your program music", journal: "your journal" };

/* The last screen: { title, text }. left: what clearPhone couldn't remove. */
export function goneWords(kind, left = []) {
  const did = { fresh: "Everything you logged is deleted. Your account, friends and clubs are as they were.", account: "Your account and everything in it are deleted.", phone: "Everything Skate Lodge kept on this device is deleted." }[kind];
  if (left.length) {
    const parts = left.map((x) => LEFT[x] || x), list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
    return { title: "Almost everything is gone", text: `${kind === "phone" ? "" : did + " "}This device couldn't delete ${list}. ${kind === "fresh" ? "Close Skate Lodge's other tabs, and the rest goes the next time this device syncs." : "Close Skate Lodge's other tabs, then use Delete my data once more."}` };
  }
  return { title: kind === "fresh" ? "A clean slate" : "It's all gone", text: kind === "phone" ? did : `${did} This device is cleared too.` };
}

/* The work, apart from the page so it can be tested. verify(code) checks the code; remote() deletes in the account and
   answers { ok }, { ok: false, why } or { unsure: true } (no answer came); after(answer, left) runs once the phone is cleared.
   Resolves to { done: false, why } with nothing deleted, or { done: true, left }. */
export async function wipe({ kind, word, code = "", verify, remote, quiet = (f) => f(), phone, after = async () => {} }) {
  if (String(word).trim().toLowerCase() !== "delete") return { done: false, why: "Type delete in the box to confirm." };
  if (kind === "phone") return { done: true, left: await clearPhone(phone) };
  const digits = String(code).replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return { done: false, why: "Type the 6 digit code from your authenticator app too." };
  if (!(await verify(digits).catch(() => false))) return { done: false, why: "That code didn't work. Type the newest one." };
  /* No sync runs meanwhile, or it could put back what is being deleted. */
  return quiet(async () => {
    const answer = await remote().catch(() => null);
    /* No answer at all: it may have been deleted before the signal went, so this never says it wasn't. */
    if (!answer || answer.unsure) return { done: false, why: "Skate Lodge didn't answer, so we can't tell if it was deleted. Nothing on this device was removed. When you have signal, open this page again and look." };
    if (!answer.ok) return { done: false, why: answer?.why || "It couldn't be deleted just now, so nothing was changed. Try again in a minute." };
    const left = await clearPhone(phone);
    await after(answer, left);
    return { done: true, left };
  });
}

/* ---------- the sheet ---------- */

/* deps.kinds(): "account" or "phone"; deps.paused(): closed by the owner; deps.counts(kind); deps.notMine(): this phone's log was never moved into this
   account; deps.run(kind, word, code): wipe()'s answer; deps.download(); deps.closed(kind): after the last screen. */
export function setUpWipe(deps) {
  const $ = (id) => document.getElementById(id);
  const dlg = $("wipe"), steps = ["wipe-choose", "wipe-check", "wipe-done"];
  let kind = "phone", picked = null, finished = false, busy = false;
  const step = (id) => {
    for (const s of steps) $(s).hidden = s !== id;
    dlg.setAttribute("aria-labelledby", id + "-title");
    dlg.scrollTop = 0;
    $(id + "-title").focus();
  };
  const say = (t) => ($("wipe-msg").textContent = t);

  async function check(k) {
    kind = k;
    say("");
    $("wipe-word").value = "";
    $("wipe-code").value = "";
    $("wipe-code-field").hidden = k === "phone";
    $("wipe-go").textContent = { fresh: "Start fresh", account: "Delete everything", phone: "Delete everything on this device" }[k];
    $("wipe-says").textContent = {
      fresh: "Everything you've logged will be gone from your account and from this device:",
      account: "Your account and everything in it will be gone from Skate Lodge and from this device:",
      phone: "Everything Skate Lodge keeps on this device will be gone:",
    }[k];
    $("wipe-also").textContent = {
      fresh: "Your other devices clear their old copy the next time they sync. Clips and music on them go too. Skates, programs or punch cards you've used there since then stay.",
      account: "Your other devices keep their copy until you clear them there.",
      phone: "If you have an account, what's in it stays. Sign in to delete that too.",
    }[k];
    $("wipe-list").replaceChildren();
    $("wipe-warn").hidden = k === "phone" || !deps.notMine();
    step("wipe-check");
    const c = await deps.counts(k).catch(() => ({}));
    if (kind !== k) return;
    const items = [...whatGoes(c), "clips, music and choices kept on this device"];
    $("wipe-list").replaceChildren(...items.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  }

  for (const b of document.querySelectorAll("[data-wipe-open]")) {
    b.addEventListener("click", () => {
      finished = false;
      dlg.showModal();
      if (deps.kinds() === "phone") check("phone");
      /* A paused account can only be deleted: the database refuses starting fresh and the download (2026-12-26). */
      else if (deps.paused?.()) check("account");
      else {
        for (const r of document.querySelectorAll('#wipe [name="wipe-kind"]')) r.checked = false;
        picked = null;
        $("wipe-next").disabled = true;
        step("wipe-choose");
      }
    });
  }
  for (const r of document.querySelectorAll('#wipe [name="wipe-kind"]')) r.addEventListener("change", () => ((picked = r.value), ($("wipe-next").disabled = false)));
  $("wipe-next").addEventListener("click", () => {
    if (picked) check(picked);
  });
  $("wipe-download").addEventListener("click", () => {
    dlg.close();
    deps.download();
  });
  for (const b of document.querySelectorAll("#wipe [data-wipe-keep]")) b.addEventListener("click", () => dlg.close());
  $("wipe-go").addEventListener("click", async () => {
    if (busy) return;
    busy = $("wipe-go").disabled = true;
    say("Deleting…");
    const r = await deps.run(kind, $("wipe-word").value, $("wipe-code").value).catch(() => ({ done: false, why: "Something went wrong. Look at what's left, and try again." }));
    busy = $("wipe-go").disabled = false;
    $("wipe-code").value = "";
    if (!r.done) return say(r.why);
    const w = goneWords(kind, r.left);
    $("wipe-done-title").textContent = w.title;
    $("wipe-done-text").textContent = w.text;
    finished = true;
    step("wipe-done");
  });
  $("wipe-home").addEventListener("click", () => dlg.close());
  /* Not closed halfway through a delete. */
  dlg.addEventListener("cancel", (e) => busy && e.preventDefault());
  dlg.addEventListener("close", () => finished && deps.closed(kind));
}
