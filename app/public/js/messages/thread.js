/* A thread beside its chat, in a wide window (design/desktop/4-messages.jpg, the owner's yes 2026-12-22). It reads and
   sends exactly as the thread page does on a phone (messages/api.js; the database decides), and its rows are the page's
   own (row, from messages.js). Its + goes to that full page, with photos, @ and links. */

import { gameCall } from "../account/auto.js";
import { ringPush } from "../push.js";
import { ask, readBack } from "./api.js";
import { rowsOf, repliesWords, sayTo, putIn } from "./model.js";
import { mentions } from "./mention.js";
import { icon } from "../frame/icons.js";
import { leftOver } from "./words.js";
import { el, button, likeIt } from "./el.js";

/* page: { row(m, next, inThread), out(words), people(), held(), awake(), where(), known(m), learn(people), close(), wide(), sent(draft, answer), draft(at), read(thread), mine() } */
export function besideThread(page) {
  const box = el("aside", "ms-side"), top = el("div", "ms-side-top"), h = el("h2", null, "Thread"), where = el("p", "ms-side-where"), log = el("div", "ms-side-log"), more = button("Show earlier replies", "btn btn--plain btn--small", () => load(true)), msg = el("p", "note"), form = el("form", "ms-side-form ms-box"), words = el("textarea"), send = el("button", "ms-send");
  h.tabIndex = -1;
  h.id = "ms-side-h";
  box.setAttribute("aria-labelledby", h.id);
  box.hidden = true;
  log.setAttribute("role", "log");
  log.setAttribute("aria-labelledby", h.id);
  msg.setAttribute("role", "status");
  words.rows = 1;
  words.maxLength = 2000;
  words.placeholder = "Reply";
  words.setAttribute("aria-label", "Reply in thread");
  send.type = "submit";
  send.setAttribute("aria-label", "Send");
  send.append(icon("up"));
  const shut = button(null, "ms-side-btn", () => page.close(), "Close the replies"), plus = button(null, "ms-plus", () => page.wide(), "Open this thread wide, with photos, @ and links");
  shut.append(icon("close"));
  plus.append(icon("plus"));
  const names = el("div");
  names.append(h, where);
  top.append(names, shut);
  form.append(plus, words, send);
  const list = el("div", "ms-names"), said = el("span", "sr");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "People to @");
  list.hidden = true;
  said.setAttribute("role", "status");
  list.addEventListener("pointerdown", (e) => document.activeElement === words && e.preventDefault()); // the keyboard stays up
  box.append(top, log, msg, said, list, form);

  let at = null, turn = 0, root = null, shown = [], rest = false, writes = false, last = 0, read = 0, stamp = null, line = Promise.resolve();
  const draft = () => page.draft(at);
  const inLine = (f) => (line = line.then(f, f));

  function draw(canWrite) {
    const had = new Map([...log.children].map((n) => [n.dataset.key, n])), want = [];
    const put = (key, sign, make) => {
      let n = had.get(key);
      if (!n || n.sign !== sign) {
        const old = n;
        n = make();
        n.dataset.key = key;
        n.sign = sign;
        const was = document.activeElement;
        if (old?.contains(was)) setTimeout(() => likeIt(log.querySelector(`[data-key="${CSS.escape(key)}"]`), was)?.focus({ preventScroll: true }));
      }
      want.push(n);
    };
    const one = (m, next) => put(m.id, JSON.stringify([m, next, m.forwarded && new Date().toDateString(), page.known(m)]), () => page.row(m, next, true));
    const day = (key, text) => put(key, text, () => {
      const d = el("p", "ms-day");
      d.append(el("span", null, text));
      return d;
    });
    writes = canWrite;
    const n = Math.max(root?.replies?.n || 0, shown.filter((m) => !m.gone).length);
    where.textContent = page.where();
    /* A thread is never a private side room, and says so. */
    if (!rest && root) put("who", page.who(), () => el("p", "ms-day ms-side-who", page.who()));
    if (root) one(root, false);
    if (n) put("replies", String(n), () => {
      const d = el("p", "ms-day ms-count");
      d.append(el("span", null, repliesWords(n)));
      return d;
    });
    if (rest) put("more", "", () => more);
    const first = root && new Date(root.at).toDateString(), rows = rowsOf(shown);
    /* The first day's name is left out when it's the day of the message itself. */
    rows.forEach((r, i) => (r.m ? one(r.m, r.next) : (i === 0 && new Date(rows[1]?.m?.at).toDateString() === first) || day(r.key, r.day)));
    const keep = new Set(want);
    for (const n of [...log.children]) if (!keep.has(n)) n.remove();
    want.forEach((n, i) => log.children[i] !== n && log.insertBefore(n, log.children[i] || null));
    form.hidden = !canWrite;
  }

  const load = (older = false) => inLine(async () => {
    if (!at) return;
    const mine = turn, r = await (older && shown[0] ? ask("read", { ...at, before: shown[0].seq }) : readBack(at, shown));
    if (mine !== turn || !page.mine()) return;
    if (!r.ok) return r.why ? void (msg.textContent = older ? "Can't reach the earlier replies. Try again in a minute." : "Can't reach these replies. Trying again soon.") : page.close();
    page.learn(r.people);
    if (msg.textContent.startsWith("Can't reach")) msg.textContent = "";
    const end = log.scrollHeight - log.scrollTop - log.clientHeight < 60, tall = log.scrollHeight - log.scrollTop, fresh = !root;
    if (older) shown = [...r.messages, ...shown];
    else {
      shown = r.messages;
      root = r.root;
      last = r.last;
      stamp = r.stamp;
    }
    rest = r.more;
    draw(r.chat.can_write);
    if (older) log.scrollTop = log.scrollHeight - tall;
    else if (fresh || end) log.scrollTop = log.scrollHeight;
    markRead();
  });

  async function markRead() {
    if (!at || !page.awake() || last <= read) return;
    const mine = turn, n = last, r = await gameCall("mark_chat_read", { p_chat: at.chat, p_seq: n, p_thread: at.thread }).catch(() => null);
    if (mine !== turn || !r?.ok) return;
    read = Math.max(read, n);
    page.read(at.thread);
  }

  const refill = () => {
    if (!at) return;
    if (words.value !== draft().words) words.value = draft().words;
    size();
    send.disabled = Boolean(draft().sending);
  };
  /* As tall as its words, up to a few lines. */
  const size = () => {
    words.style.setProperty("height", "auto");
    if (words.value) words.style.setProperty("height", `${Math.min(words.scrollHeight, 160)}px`);
  };
  const picker = mentions({ box: words, list, said, people: () => page.people(), held: () => page.held(), here: () => `${turn} ${at?.thread}`, put: (from, to, text) => {
    const now = putIn(words.value, from, to, text);
    if (now.text.length > words.maxLength || !at) return;
    draft().words = words.value = now.text;
    size();
    words.focus({ preventScroll: true });
    words.setSelectionRange(now.at, now.at);
  } });
  words.addEventListener("input", () => {
    if (at) draft().words = words.value;
    size();
    picker.look();
  });
  document.addEventListener("selectionchange", () => document.activeElement === words && picker.look());
  words.addEventListener("keydown", (e) => {
    if (picker.key(e)) return;
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    e.preventDefault();
    form.requestSubmit();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const mine = turn, place = at, d = at && draft(), text = d ? d.words.trim() : "";
    if (!at || !text || d.sending || !page.mine()) return;
    /* A photo, or posting as the club, chosen on the thread's own page: it's sent from there, where both can be seen. */
    if (d.photo || d.club || d.getting) return page.wide();
    const all = JSON.stringify([text, null, false]);
    /* The same number until it's through, so trying again never sends it twice. */
    if (d.for !== all) (d.id = crypto.randomUUID()), (d.for = all);
    d.sending = send.disabled = true;
    msg.textContent = "";
    const out = await page.out(text);
    if (out === null) return;
    const r = await ask("send", { ...place, id: d.id, words: out });
    d.sending = false;
    if (r.ok) {
      d.for = null;
      d.words = leftOver(d.words, text);
      ringPush();
    }
    page.sent(d, r);
    /* The same thread, even if it was closed and opened again meanwhile: its box never keeps what has gone. */
    if (!at || draft() !== d) return;
    refill();
    if (!r.ok) return void (msg.textContent = sayTo(r.why, text, out));
    if (mine === turn) words.focus({ preventScroll: true });
    await load();
    log.scrollTop = log.scrollHeight;
  });

  return {
    box,
    seen: () => markRead(), // asked at every look: a reply that came while nobody was there is read once somebody is
    get messages() {
      return [root, ...shown].filter(Boolean);
    },
    get open() {
      return Boolean(at);
    },
    /* How new the replies here are, to compare with the chat's own (messages.js). */
    get stamp() {
      return stamp;
    },
    refill,
    /* Someone's place in the club has just come, for the names here too. */
    redraw: () => at && root && draw(writes),
    shows: (d) => Boolean(at) && draft() === d,
    refresh: () => (at ? load() : null),
    show(chat, thread) {
      if (at?.chat === chat && at.thread === thread) return load();
      this.clear();
      at = { chat, thread };
      box.hidden = false;
      refill();
      form.hidden = true;
      h.focus({ preventScroll: true });
      return load();
    },
    /* Nothing of a thread stays on the page once it's closed. */
    clear() {
      turn++;
      line = Promise.resolve();
      at = root = stamp = null;
      shown = [];
      last = read = 0;
      msg.textContent = words.value = where.textContent = "";
      log.replaceChildren();
      box.hidden = true;
    },
  };
}
