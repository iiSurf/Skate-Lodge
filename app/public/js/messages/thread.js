/* A thread beside its chat, in a wide window (design/desktop/4-messages.jpg, the owner's yes 2026-12-22). It reads and
   sends exactly as the thread page does on a phone (messages/api.js; the database decides), and its rows are the page's
   own (row, from messages.js). "Open it wide" goes to that full page, with photos, @ and the rest. */

import { gameCall } from "../account/auto.js";
import { ringPush } from "../push.js";
import { ask } from "./api.js";
import { rowsOf, repliesWords, say } from "./model.js";
import { el, button } from "./el.js";

/* page: { row(m, next, inThread), learn(people), close(), wide(), sent(), draft(at), read(thread) } */
export function besideThread(page) {
  const box = el("aside", "ms-side"), top = el("div", "ms-side-top"), h = el("h2", null, "Replies"), log = el("div", "ms-side-log"), more = button("Show earlier replies", "btn btn--plain btn--small", () => load(true)), msg = el("p", "note"), form = el("form", "ms-side-form"), words = el("textarea"), send = el("button", "btn btn--small", "Send");
  h.tabIndex = -1;
  h.id = "ms-side-h";
  box.setAttribute("aria-labelledby", h.id);
  box.hidden = true;
  log.setAttribute("role", "log");
  log.setAttribute("aria-labelledby", h.id);
  msg.setAttribute("role", "status");
  words.rows = 2;
  words.maxLength = 2000;
  words.placeholder = "Reply…";
  words.setAttribute("aria-label", "Reply in thread");
  send.type = "submit";
  top.append(h, button("⤢", "ms-side-btn", () => page.wide(), "Open this thread wide, with photos, @ and links"), button("✕", "ms-side-btn", () => page.close(), "Close the replies"));
  form.append(words, send);
  box.append(top, log, msg, form);

  let at = null, turn = 0, root = null, shown = [], rest = false, last = 0, read = 0, line = Promise.resolve();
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
        if (old?.contains(document.activeElement)) setTimeout(() => log.querySelector(`[data-key="${CSS.escape(key)}"] button`)?.focus({ preventScroll: true }));
      }
      want.push(n);
    };
    const one = (m, next) => put(m.id, JSON.stringify([m, next]), () => page.row(m, next, true));
    const day = (key, text, plain) => put(key, text, () => {
      const d = el("p", `ms-day${plain ? " ms-day--plain" : ""}`);
      d.append(el("span", null, text));
      return d;
    });
    if (root) one(root, false);
    if (shown.length) day("replies", repliesWords(Math.max(root?.replies?.n || 0, shown.length)), true);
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
    const mine = turn, r = await ask("read", { ...at, ...(older && shown[0] ? { before: shown[0].seq } : {}) });
    if (mine !== turn) return;
    if (!r.ok) return r.why ? void (msg.textContent = "Can't reach these replies. Trying again soon.") : page.close();
    page.learn(r.people);
    if (msg.textContent.startsWith("Can't reach")) msg.textContent = "";
    const end = log.scrollHeight - log.scrollTop - log.clientHeight < 60, tall = log.scrollHeight - log.scrollTop, fresh = !root;
    if (older) shown = [...r.messages, ...shown];
    else {
      /* Read back to where the pane already was, so nothing deleted stays on it. */
      const oldest = shown[0]?.seq ?? Infinity;
      let list = r.messages, on = r.more;
      for (let n = 0; n < 4 && on && list[0]?.seq > oldest; n++) {
        const o = await ask("read", { ...at, before: list[0].seq });
        if (mine !== turn || !o.ok) return;
        page.learn(o.people);
        list = [...o.messages, ...list];
        on = o.more;
      }
      shown = list;
      r.more = on;
      root = r.root;
      last = r.last;
    }
    rest = r.more;
    draw(r.chat.can_write);
    if (older) log.scrollTop = log.scrollHeight - tall;
    else if (fresh || end) log.scrollTop = log.scrollHeight;
    markRead();
  });

  async function markRead() {
    if (!at || document.visibilityState !== "visible" || last <= read) return;
    const mine = turn, n = last, r = await gameCall("mark_chat_read", { p_chat: at.chat, p_seq: n, p_thread: at.thread }).catch(() => null);
    if (mine !== turn || !r?.ok) return;
    read = Math.max(read, n);
    page.read(at.thread);
  }

  words.addEventListener("input", () => at && (draft().words = words.value));
  words.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    e.preventDefault();
    form.requestSubmit();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = words.value.trim(), mine = turn, place = at, d = at && draft();
    if (!at || !text || d.sending) return;
    /* A photo, or posting as the club, chosen on the thread's own page: it's sent from there, where both can be seen. */
    if (d.photo || d.club || d.getting) return page.wide();
    const all = JSON.stringify([text, null, false]);
    /* The same number until it's through, so trying again never sends it twice. */
    if (d.for !== all) (d.id = crypto.randomUUID()), (d.for = all);
    d.sending = send.disabled = true;
    msg.textContent = "";
    const r = await ask("send", { ...place, id: d.id, words: text });
    d.sending = false;
    if (mine === turn) send.disabled = false;
    if (r.ok) {
      d.for = null;
      if (d.words.trim() === text) d.words = "";
      ringPush();
      page.sent();
    }
    if (mine !== turn) return;
    if (!r.ok) return void (msg.textContent = say(r.why));
    words.value = d.words;
    words.focus({ preventScroll: true });
    await load();
    log.scrollTop = log.scrollHeight;
  });

  return {
    box,
    get messages() {
      return [root, ...shown].filter(Boolean);
    },
    get open() {
      return Boolean(at);
    },
    refresh: () => (at ? load() : null),
    show(chat, thread) {
      if (at?.chat === chat && at.thread === thread) return load();
      this.clear();
      at = { chat, thread };
      box.hidden = false;
      words.value = draft().words;
      send.disabled = Boolean(draft().sending);
      form.hidden = true;
      h.focus({ preventScroll: true });
      return load();
    },
    /* Nothing of a thread stays on the page once it's closed. */
    clear() {
      turn++;
      line = Promise.resolve();
      at = root = null;
      shown = [];
      last = read = 0;
      msg.textContent = words.value = "";
      log.replaceChildren();
      box.hidden = true;
    },
  };
}
