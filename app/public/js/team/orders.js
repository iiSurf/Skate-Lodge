/* Team orders: choosing sizes, your order with how to pay, and the purchaser's own screens (design/club-life.jpg, screens 11 to 14),
   who ordered what and who has paid (design/order-payments.jpg), and what stays once an order is cleared.
   Skate Lodge never takes or holds money. */
import { gameCall, myProfile } from "../account/auto.js";
import { ask } from "../messages/api.js";
import { shrink, pictureUrl } from "../messages/pictures.js";
import { wordsOf } from "../messages/words.js";
import { uid } from "../util.js";
import { inTime, ringPush } from "../push.js";
import { oneDate } from "./phone.js";
import { channelsOf } from "./fundraisers.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { duo } from "../club/duo.js";
import { garment } from "./garment.js";
import { closesWords, closesBrief, closesShort, clock, daysTo, placeInTime, momentOf, plusDays, dayMonth, money, typedCents, typedSizes, sheetOfOrders, owes, paidSums, many, no, SMALL_CLUB } from "./model.js";
import { card, small, note, pill, row2, line, field, input, pair, seg, said, check, remindCard, part, list, row, words, soft, solid, jelly, go, bigOn, askFirst } from "./parts.js";
import { goIcon } from "../frame/icons.js";
import { withDots } from "../safety/menu.js";
import { moreFor, myself } from "./more.js";

const SIDES = [["women", "Women's"], ["men", "Men's"]];
const sideWord = (s) => (s === "women" ? "women's" : "men's");
let picks = { order: null, sent: "", sizes: {}, side: null }; // what's chosen and not sent yet, and what was sent when it was filled

const pictures = new Map();
function pictureOf(item) {
  const box = el("span", "tm-pic");
  box.dataset.t = (Number(item.id) || 0) % 5;
  box.append(garment(item.name));
  if (!item.photo) return box;
  const k = `${item.id} ${item.photo}`;
  if (!pictures.has(k)) pictures.set(k, ask("order-photo", { item: item.id }).then((r) => (r.ok && r.jpeg ? pictureUrl(r.jpeg) : null)).catch(() => null).then((u) => (u || pictures.delete(k), u)));
  pictures.get(k).then((u) => {
    if (!u) return;
    const i = new Image();
    i.alt = item.name;
    i.src = u;
    box.replaceChildren(i);
  });
  return box;
}

export async function orders(t) {
  const r = await t.call("club_orders_list");
  if (!r) return;
  const line1 = (o) => row(jelly("shirt", o.open ? "club" : "ink"), words(o.name, o.cleared ? `Closed ${dayMonth(placeInTime(o.closes).day)} · ${many(o.people, "person", "people")}, ${many(o.count, "item")}` : `${o.draft ? "Not open yet · closes" : o.open ? "Closes" : "Closed"} ${closesBrief(o.closes)}`),
    o.sent ? soft(o.open ? "Sent" : "You ordered") : o.open ? solid("Open") : go(), { href: t.href(o.draft ? "build" : "order", o.id) });
  const open = r.list.filter((o) => o.open), draft = r.list.filter((o) => o.draft), past = r.list.filter((o) => !o.open && !o.draft), [big] = bigOn(String(open.length), `${open.length === 1 ? "order" : "orders"} open`, true);
  t.draw({ over: "", title: "Team orders", scene: "rink", hero: [...duo(t.club), big], left: [open.length ? list(...open.map(line1)) : note("Nothing to order right now."), draft.length > 0 && part("Not open yet", null, list(...draft.map(line1)))],
    right: [r.can_run && t.link("New order", "build"), past.length > 0 && part("Past orders", null, list(...past.map(line1))), note("Skate Lodge never takes the money.")] });
}

/* A small picture, a name, and what goes under it. */
const thing = (item, sub) => {
  const d = el("div", "tm-line"), w = el("span", "tm-words", item.name);
  w.append(el("small", null, sub));
  d.append(pictureOf(item), w);
  return d;
};
const Side = (s) => (s === "women" ? "Women's" : "Men's");
const dayOf = (at) => dayMonth(placeInTime(at).day);

/* An order cleared after its 14 days: that it happened, the skater's own part, and for whoever runs orders, who still owes. */
async function cleared(t, o) {
  const [r, me] = o.can_run ? await Promise.all([t.call("order_list", { p_id: o.id }, false), myself()]) : [null, null];
  if (o.can_run && !r) return;
  const msg = said(), left = r?.people || [];
  const rows = left.map((p) => {
    const [row, box] = check(t.who(p.username), false, t.small(p.username, `${money(p.total)} · not paid yet`));
    box.addEventListener("change", async () => {
      if (!(await askFirst(box, `Mark ${t.full(p.username)} as paid?`, "Their name and amount are removed from this list for good.", "Mark as paid"))) return (box.checked = false);
      if (await t.save(box, msg, "set_paid", { p_id: o.id, p_username: p.username, p_paid: true, p_total: p.total })) t.redraw(`${t.who(p.username)} is marked as paid.`);
      else if (t.why === "gone") t.redraw(no("gone"));
      else box.checked = false;
    });
    return withDots(row, moreFor(t, { ...p, me: p.username === me }));
  });
  t.draw({ over: `Closed ${dayOf(o.closes)}`, title: o.name, back: "orders",
    left: [card(small(`Cleared on ${dayOf(o.cleared)}`), note(`The pictures, items, prices, sizes and payment instructions are gone. ${many(o.all, "person", "people")} ordered ${many(o.count, "item")}.`)),
      o.sent && card(small("Your payment"), o.due ? row2("Not marked as paid yet", money(o.due), true) : note("Nothing left to pay."))],
    right: [o.can_run && card(small(left.length ? `Still to pay · ${many(left.length, "person", "people")}` : "Still to pay"), ...(rows.length ? rows : [note("Nobody.")])), msg, left.length > 0 && note("Each name is removed once it's marked as paid, or 90 days after the order closed.")] });
}

async function load(t) {
  const o = await t.call("club_order", { p_id: t.at.id }, false);
  if (!o) return null;
  if (o.cleared) return cleared(t, o), null;
  /* Filled again when something else has been sent since, on another device (sweep 6, 2026-12-25). */
  const sent = JSON.stringify(o.mine);
  if (picks.order !== o.id || picks.sent !== sent) picks = { order: o.id, sent, sizes: { ...o.mine }, side: picks.order === o.id ? picks.side : null };
  /* What the purchaser changed since goes from the list. */
  for (const [id, size] of Object.entries(picks.sizes)) if (!o.items.find((i) => String(i.id) === id)?.sizes.includes(size)) delete picks.sizes[id];
  return o;
}
const chosen = (o) => o.items.filter((i) => (o.open ? picks.sizes : o.mine)[i.id]).map((i) => ({ ...i, size: (o.open ? picks.sizes : o.mine)[i.id] }));
const total = (list) => list.reduce((n, i) => n + i.cents, 0);
const reportIt = (t, o) => button("Report this order", "linkish tm-report", async (e) => {
  if (!(await askFirst(e.currentTarget, "Report this order?", "This tells Skate Lodge something is wrong with its words or pictures. Nobody in the club is told.", "Report it"))) return;
  const r = await gameCall("report_order", { p_id: o.id }).catch(() => null);
  t.say(r?.ok ? "Thanks for telling us." : no(r?.why));
});

/* What's chosen, compared with what was sent. */
const unchanged = (o, list) => o.sent && list.length === Object.keys(o.mine).length && list.every((i) => o.mine[i.id] === i.size);
/* The button that sends an order, a change to it, or takes it back; then what comes next is its own page, with how to pay. */
function sendButton(t, o, msg, chosenNow) {
  const send = button("Send my order", "btn sf-wide", async () => {
    const list = chosenNow();
    if (!(await t.save(send, msg, "send_order", { p_id: o.id, p_choices: Object.fromEntries(list.map((i) => [i.id, i.size])), p_total: total(list) }))) {
      if (t.why !== "changed") return;
      /* What still fits stays chosen (load); what doesn't is named. */
      const now = await gameCall("club_order", { p_id: o.id }).catch(() => null), lost = list.filter((i) => !now?.items?.find((x) => x.id === i.id)?.sizes.includes(i.size));
      return t.redraw(now?.ok && lost.length ? `The order changed while you were choosing, so this came off yours: ${lost.map((i) => `${i.name}, ${i.size}`).join("; ")}. Look it over, then send it.` : "A price changed while you were choosing. Look it over, then send it.");
    }
    picks.order = null;
    if (list.length) await t.go("yours", o.id, "Sent. The purchaser has it.");
    else await t.redraw("Your order is canceled.");
  });
  const draw = () => {
    const list = chosenNow();
    send.textContent = list.length ? (o.sent ? "Send the change" : "Send my order") : "Cancel my order";
    send.hidden = !o.open || unchanged(o, list) || (!list.length && !o.sent);
  };
  draw();
  return [send, draw];
}
/* The day, and the hour too once it's close. */
const closesOn = (o, today) => {
  const p = placeInTime(o.closes), n = daysTo(today, p.day);
  return !o.open ? `Closed ${dayMonth(p.day)}` : n < 2 ? `Closes ${n < 1 ? "today" : "tomorrow"}, ${clock(p.time)}` : `Closes ${dayMonth(p.day)}`;
};

export async function order(t) {
  const o = await load(t);
  if (!o) return;
  const sides = SIDES.filter(([s]) => o.items.some((i) => i.side === s));
  picks.side = sides.some(([s]) => s === picks.side) ? picks.side : sides[0]?.[0];
  const msg = said(), things = el("div", "tm-items"), [sum, n] = bigOn("$0", closesOn(o, t.today())), mine = t.link(o.sent ? "Your order, and how to pay" : "Your order", "yours", o.id, "btn btn--card sf-wide"), [send, again] = sendButton(t, o, msg, () => chosen(o)), hint = note(o.open ? "Tap a size to choose it." : "This order has closed.");
  sum.setAttribute("role", "status");
  const count = () => {
    const c = chosen(o);
    n.textContent = money(total(c));
    sum.firstChild.dataset.long = Math.min(n.textContent.length, 6);
    again();
    mine.hidden = !o.sent;
    hint.hidden = o.open && c.length > 0;
  };
  const draw = () => {
    things.replaceChildren(...o.items.filter((i) => i.side === picks.side).map((i) => {
      const d = el("section", "lk-card tm-item"), w = el("div"), top = el("p", "tm-item-top"), sizes = el("div", "tm-sizes"), size = () => (o.open ? picks.sizes : o.mine)[i.id];
      sizes.setAttribute("role", "group");
      sizes.setAttribute("aria-label", `${i.name}: size`);
      sizes.append(...i.sizes.map((s) => {
        const b = button(s, null, () => {
          if (picks.sizes[i.id] === s) delete picks.sizes[i.id];
          else picks.sizes[i.id] = s;
          for (const x of sizes.children) x.setAttribute("aria-pressed", String(x.textContent === picks.sizes[i.id]));
          count();
        });
        b.setAttribute("aria-pressed", String(size() === s));
        b.disabled = !o.open;
        return b;
      }));
      top.append(el("b", null, i.name), el("span", null, money(i.cents)));
      w.append(top, sizes);
      d.append(pictureOf(i), w);
      return d;
    }));
  };
  draw();
  count();
  t.draw({ over: "", title: o.name, back: "orders", scene: "rink", hero: [...duo(t.club), sum],
    left: [sides.length > 1 && seg(sides, picks.side, (s) => ((picks.side = s), t.redraw()), "Page"), things],
    right: [hint, send, msg, mine, o.can_run && t.link("Run this order", "run", o.id, "btn btn--card sf-wide"), o.open && oneDate({ what: "order", ref: o.id, title: `${o.name} close`, day: placeInTime(o.closes).day, at: placeInTime(o.closes).time }), o.can_report && reportIt(t, o)] });
}

export async function yours(t) {
  const o = await load(t);
  if (!o) return;
  const list = chosen(o), msg = said(), same = unchanged(o, list), box = el("div"), [send] = sendButton(t, o, msg, () => list);
  const things = card(...list.map((i) => thing(i, `${Side(i.side)} ${i.size} · ${money(i.cents)}`)), list.length ? row2("Total", money(total(list)), true) : note("Nothing chosen."));
  const pay = o.pay && card(small("How to pay"), wordsOf({ words: o.pay }), note(`Written by ${t.full(o.pay_by)}${o.pay_job ? `, ${o.pay_job}` : ""} · ${dayMonth(placeInTime(o.pay_at).day)}`));
  const mine = o.items.reduce((n, i) => n + (o.mine[i.id] ? i.cents : 0), 0), y = o.paid, short = mine - (y?.cents || 0);
  const paid = (y || (o.sent && mine > 0)) && card(small("Your payment"), y && row2(`Marked paid by ${y.by ? t.who(y.by) : "the purchaser"}`, money(y.cents), true), short > 0 && row2(y ? "Still to pay" : "Not marked as paid yet", money(short), true), short < 0 && row2("Paid over your order's total", money(-short), true),
    note(y ? `${dayOf(y.at)}. Something wrong? Ask ${y.by ? t.who(y.by) : "the purchaser"}.` : "The purchaser marks it once your payment arrives."));
  const remind = button("Remind me before it closes", "btn btn--plain sf-wide", () => {
    box.replaceChildren(remindCard({ what: "order", id: o.id, day: placeInTime(o.closes).day, at: placeInTime(o.closes).time, today: t.today(), remind: o.remind }));
    box.querySelector("button")?.focus({ preventScroll: true });
  });
  box.append(remind);
  t.draw({ over: o.name, title: "Your order", back: ["order", o.id], left: [things, o.sent && el("p", "tm-sent", o.open && !same ? "You've changed it since you sent it. Send the change." : "Sent")],
    right: [pay, paid, send, msg, note(`${o.open ? `Change it any time until ${closesShort(o.closes)}. ` : ""}Skate Lodge never takes the money.`), o.open && box] });
}

/* ---------- the purchaser ---------- */

export async function run(t) {
  const rooms = channelsOf(t.club);
  const o = await t.call("club_order", { p_id: t.at.id }, false);
  if (!o) return;
  if (!o.can_run) return t.away();
  if (o.draft) return t.go("build", o.id);
  if (o.cleared) return cleared(t, o);
  const quiet = (await rooms)?.find((c) => c.main)?.can_write === false; // too small for messages yet
  const msg = said(), [tell, on] = check("Tell # general the time changed", true), at = placeInTime(o.closes), now = placeInTime(Date.now()), pick = el("form", "stack"), day = input("date", at.day < now.day ? now.day : at.day, { need: true, min: now.day }), time = input("time", at.time, { need: true }), set = el("button", "btn sf-wide", "Change the time");
  const move = async (from, closes) => {
    const all = [...btns.children, set], rest = (off) => all.forEach((b) => b !== from && (b.disabled = off));
    rest(true);
    const r = await t.save(from, msg, "move_order", { p_id: o.id, p_closes: closes });
    if (!r) return rest(false);
    let words = `It now closes ${closesWords(closes)}.`;
    if (on.checked && !quiet) {
      const club = await gameCall("club_roster", { p_club: t.club }).catch(() => null);
      const sent = club?.general ? await ask("send", { chat: club.general, id: uid(), words: `${o.name}${Date.parse(closes) > Math.max(Date.parse(o.closes), Date.now()) ? ": you have more time. It closes" : " now closes sooner:"} ${closesWords(closes)}.` }) : null;
      if (sent?.ok) ringPush();
      words += sent?.ok ? " #\u00a0general knows." : " The message to #\u00a0general didn't go.";
    }
    await t.redraw(words);
  };
  const later = (n) => (e) => {
    const from = Date.parse(o.closes) > Date.now() ? at.day : now.day, to = momentOf(plusDays(from, n), at.time);
    move(e.currentTarget, to);
  };
  set.type = "submit";
  pick.hidden = true;
  pick.append(pair(field("Day", day), field("At", time)), set);
  pick.addEventListener("submit", (e) => {
    e.preventDefault();
    const to = momentOf(day.value, time.value);
    if (!to || Date.parse(to) <= Date.now()) return (msg.textContent = no("past"));
    move(set, to);
  });
  const btns = el("div", "tm-three"), open = button("Pick", "btn btn--plain", () => {
    pick.hidden = !pick.hidden;
    open.setAttribute("aria-expanded", String(!pick.hidden));
    if (!pick.hidden) day.focus();
  });
  open.setAttribute("aria-expanded", "false");
  btns.append(button("+ 1 day", "btn btn--plain", later(1)), button("+ 3 days", "btn btn--plain", later(3)), open);
  const counts = o.items.map((i) => row2(`${i.name}${o.items.some((x) => x.id !== i.id && x.name === i.name) ? ` · ${sideWord(i.side)}` : ""}`, i.sizes.filter((s) => o.counts[i.id]?.[s]).map((s) => `${s} ${o.counts[i.id][s]}`).join(" · ") || "None yet"));
  const foot = el("div", "sf-btns");
  if (o.open) foot.append(button("Close now", "btn btn--plain", async (e) => {
    const b = e.currentTarget;
    if (!(await askFirst(b, `Close ${o.name} now?`, "Nobody can order or change theirs after that, until you give it more time.", "Close it"))) return;
    if (await t.save(b, msg, "move_order", { p_id: o.id, p_closes: null })) t.redraw();
  }));
  foot.append(listButton(t, o, msg));
  const closes = card(small(o.open ? "Closes" : "Closed"), el("h3", null, closesWords(o.closes)), btns, pick, quiet ? note(SMALL_CLUB) : tell);
  /* Closed: the day it clears comes first, and more time is a tap away (design/club-rewards.jpg, screen 6). */
  const more = !o.open && button("Give more time", "btn btn--plain sf-wide", () => {
    more.hidden = true;
    closes.hidden = false;
    btns.querySelector("button").focus();
  });
  closes.hidden = !o.open;
  const clears = o.clears && card(small(`Clears on ${dayMonth(o.clears)}`), note("The pictures, prices, sizes and payment instructions are deleted early that day. Get the list first, or give people more time."));
  t.draw({ over: o.open ? "Team purchaser" : `Closed ${dayMonth(at.day)}`, title: o.name, back: ["order", o.id], left: [clears, closes, msg, card(small(`${o.people} of ${o.members} ${o.people === 1 ? "has" : "have"} ordered`), ...counts)],
    right: [t.link("Who ordered, and who paid", "bought", o.id), foot, more, t.link("Change the order", "build", o.id, "btn btn--plain sf-wide"), o.open && note("Pictures, prices and sizes are deleted 14 days after it closes.")] });
}

const listButton = (t, o, msg) => button("Get the list", "btn", async (e) => {
  const r = await t.save(e.currentTarget, msg, "order_list", { p_id: o.id }, { again: true });
  if (!r) return;
  const a = el("a"), url = URL.createObjectURL(new Blob(["\ufeff", sheetOfOrders(r.list, r.people, t.held.names)], { type: "text/csv" }));
  a.href = url;
  a.download = `${o.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "order"}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  msg.textContent = "Saved to your device. It has people's sizes and payments in it, so share it only with whoever places the order.";
});

const nameOver = (t, username) => {
  const h = el("h3", null, t.who(username)), small = t.small(username);
  if (small) h.append(" ", el("small", "tm-user", small));
  return h;
};

/* Who ordered what, in which size, and who has paid: by person, with the tick, or by thing (design/order-payments.jpg). */
let shown = "person";
export async function bought(t) {
  const [o, r, me] = await Promise.all([t.call("club_order", { p_id: t.at.id }, false), t.call("order_list", { p_id: t.at.id }, false), myself()]);
  if (!o || !r) return;
  if (!o.can_run) return t.away();
  if (o.cleared) return cleared(t, o);
  const msg = said(), sums = paidSums(r.people), item = new Map(o.items.map((i) => [i.id, i])), by = new Map(r.people.map((p) => [p.username, p]));
  const person = (p) => {
    const own = r.list.filter((x) => x.username === p.username), short = owes(p), done = !short && Boolean(p.paid), when = p.paid ? `Marked paid by ${p.by ? t.who(p.by) : "someone who has left"}, ${dayOf(p.at)}` : null;
    const words = done ? "Paid" : p.paid ? `Paid ${money(p.paid)}, ${money(short)} still to pay` : "Not paid yet";
    const [row, box] = check(words, done, done && p.paid > p.total ? `${when}. That was ${money(p.paid)}, ${money(p.paid - p.total)} more than the order now` : when);
    box.setAttribute("aria-label", `${t.full(p.username)}: ${words}`);
    box.addEventListener("change", async () => {
      const ok = await t.save(box, msg, "set_paid", { p_id: o.id, p_username: p.username, p_paid: box.checked, p_total: p.total });
      if (ok || t.why === "gone") return t.redraw(ok ? `${t.who(p.username)} is ${box.checked ? "marked as paid" : "back to not paid"}.` : no("gone"));
      box.checked = !box.checked;
    });
    /* Someone who has left can't change their own (0090). Never offered for a member's. */
    const off = p.left && own.length > 0 && button("Take this order off", "btn btn--plain sf-wide", async (e) => {
      const b = e.currentTarget;
      if (!(await askFirst(b, `Take ${t.full(p.username)}'s order off ${o.name}?`, `This can't be undone.${p.paid ? ` They're marked as paid ${money(p.paid)}, so give that back before this order clears, 14 days after it closes.` : ""}`, "Take it off"))) return;
      if (await t.save(b, msg, "take_off_order", { p_id: o.id, p_username: p.username })) t.redraw(`${t.who(p.username)}'s order is off.`);
      else if (t.why === "gone") t.redraw(no("gone"));
    });
    return card(withDots(nameOver(t, p.username), moreFor(t, { ...p, me: p.username === me })), p.left && note("Has left the club."), ...(own.length ? own.map((x) => thing(item.get(x.item) || x, `${Side(x.side)} ${x.size} · ${money(x.cents)}`)) : [note(p.left ? "Their order is off. Uncheck Paid once you've given the money back." : "Canceled their order.")]), row2("Total", money(p.total), true), p.total || p.paid ? row : note("Nothing to pay."), off);
  };
  const each = (i) => {
    const rows = r.list.filter((x) => x.item === i.id), sizes = i.sizes.filter((s) => o.counts[i.id]?.[s]).map((s) => `${s} ${o.counts[i.id][s]}`).join(" · ");
    return card(thing(i, [Side(i.side), sizes || "none yet"].join(" · ")), ...rows.map((x) => {
      const p = by.get(x.username), short = owes(p);
      const l = line({ title: t.who(x.username), sub: t.small(x.username, x.size), end: pill(!short ? "Paid" : p.paid ? "Part paid" : "Not paid", short ? "" : "is-good") }), dots = moreFor(t, { ...x, me: x.username === me });
      if (dots) l.append(dots);
      return l;
    }));
  };
  const list = !r.people.length ? [card(note("Nobody has ordered yet."))] : shown === "person" ? r.people.map(person) : o.items.map(each);
  const top = card(small(`${o.people} of ${o.members} ${o.people === 1 ? "has" : "have"} ordered`), row2("Paid", `${many(sums.paid, "person", "people")}, ${money(sums.paidCents)}`), row2("Not paid yet", `${many(sums.unpaid, "person", "people")}, ${money(sums.unpaidCents)}`, true));
  const get = listButton(t, o, msg);
  get.classList.add("sf-wide");
  t.draw({ over: "Team purchaser", title: o.name, back: ["run", o.id], left: [seg([["person", "By person"], ["thing", "By item"]], shown, (s) => ((shown = s), t.redraw()), "Show"), top, msg, ...list], right: [get, note("A check mark is only your note that the money arrived. Skate Lodge never takes the money.")] });
}

let typed = null; // what's typed and not saved, while a thing is added
export async function build(t) {
  let { id } = t.at;
  const o = id ? await t.call("club_order", { p_id: id }, false) : { items: [], draft: true, can_run: true, pay: "" };
  if (!o) return;
  if (!o.can_run) return t.away();
  if (o.cleared) return cleared(t, o);
  if (typed && typed.id === id && id) Object.assign(o, typed.o);
  typed = null;
  const at = o.at || (id ? placeInTime(o.closes) : { day: plusDays(t.today(), 14), time: "21:00" }), f = el("form", "stack"), name = input("text", o.name, { max: 60, need: true, place: "Team jackets" }), day = input("date", at.day, { need: true }), time = input("time", at.time, { need: true }), pay = input("area", o.pay, { max: 600, place: "Please pay the total to the club's treasury account by…" }), msg = said(), go = el("button", "btn sf-wide", o.draft ? "Open it to the club" : "Save");
  go.type = "submit";
  const save = async (from, open) => {
    if (!name.reportValidity() || !day.reportValidity() || !time.reportValidity()) return null;
    /* The same minute sends the very time it closes, so "Close now" and its seconds aren't a change. */
    const was = o.closes && placeInTime(o.closes), closes = was && was.day === day.value && was.time === time.value.slice(0, 5) ? o.closes : momentOf(day.value, time.value);
    return t.save(from, msg, "save_order", { p_club: t.club, p_id: id, p_name: name.value, p_closes: closes, p_pay: pay.value, p_open: open }, { again: !open });
  };
  /* A new order is kept, for people who run orders only, as soon as its first thing is added. */
  const item = async (from, side, i = null) => {
    const r = o.draft ? await save(from, false) : { id };
    if (!r) return;
    if (!id) t.rename((id = r.id)); // kept once, however many things are added or given up on
    const mine = await inTime(myProfile(), 4000).catch(() => null), young = Boolean(mine) && mine.age_band !== "18+"; // only 18 and over add a picture (0092)
    if ((!from.isConnected && !document.contains(f)) || document.querySelector("dialog[open]")) return; // gone by now, or tapped twice
    itemSheet(t, id, side, i, from, o.pictures === false ? "unchecked" : young ? "age" : null, () => (typed = { id, o: { name: name.value, pay: pay.value, at: { day: day.value, time: time.value } } }));
  };
  const pages = SIDES.map(([s, word]) => {
    const list = o.items.filter((i) => i.side === s), c = card(small(`${word} page${list.length ? ` · ${many(list.length, "item")}` : ""}`), ...list.map((i) => {
      const b = button(null, "tm-line", () => item(b, s, i), `Change ${i.name}`), w = el("span", "tm-words", i.name);
      w.append(el("small", null, `${money(i.cents)} · ${i.sizes.length > 2 ? `${i.sizes[0]} to ${i.sizes.at(-1)}` : i.sizes.join(", ")}`));
      b.append(pictureOf(i), w, goIcon());
      return b;
    }));
    const add = button(null, "tm-line", () => item(add, s), `Add to the ${word.toLowerCase()} page: a picture, sizes and price`);
    add.append(hidden("+", "tm-tick is-on"), el("span", "tm-words", "Add a picture, sizes and price"));
    c.append(add);
    return c;
  });
  f.append(card(field("Name", name), pair(field("Closes", day), field("At", time))), ...pages, card(field("How to pay", pay, { hint: "In your own words. Your username and the day show under it." })), msg, go);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (o.draft && !o.items.length) return (msg.textContent = no("empty"));
    if (await save(go, true)) t.go("order", id);
  });
  if (id) f.append(button("Delete this order", "btn btn--plain sf-wide", async (e) => {
    const b = e.currentTarget;
    if (!(await askFirst(b, `Delete ${o.name}?`, "Everyone's choices are deleted too. This can't be undone.", "Delete"))) return;
    if (await t.save(b, msg, "remove_order", { p_id: id })) t.go("orders");
  }));
  t.draw({ over: "Team orders", title: id ? o.name : "New order", back: id && !o.draft ? ["run", id] : "orders", left: [f] });
}

function itemSheet(t, orderId, side, i, opener, shut, keep) { // shut: why no picture can be added, or null
  const allowed = !shut;
  const s = sheetOf(opener, i ? `Change ${i.name}` : "Add an item"), f = el("form", "stack"), name = input("text", i?.name, { max: 50, need: true, place: "Crewneck, purple" }), price = input("text", i ? money(i.cents).slice(1) : "", { max: 8, mode: "decimal", need: true, place: "42" }), sizes = input("text", i ? i.sizes.join(", ") : "XS, S, M, L, XL", { max: 120, need: true }), file = input("file"), msg = said(), save = el("button", "btn sf-wide", "Save"), show = el("div", "tm-pickpic");
  let itemId = i?.id || null, picture = null, preview = null, behind = false; // behind: saved, and the page under this sheet doesn't show it yet
  file.accept = "image/*";
  file.hidden = true;
  save.type = "submit";
  const choose = button(i?.photo ? "Choose another picture" : "Choose a picture", "btn btn--plain", () => file.click());
  show.append(i ? pictureOf(i) : pictureOf({}), ...(allowed ? [choose, file] : []));
  file.addEventListener("change", async () => {
    if (!file.files[0]) return;
    save.disabled = true; // Save waits for the picture
    msg.textContent = "Getting the picture ready…";
    try {
      picture = await shrink(file.files[0], { side: 900, most: 175000 });
      if (preview) URL.revokeObjectURL(preview);
      preview = pictureUrl(picture);
      const img = new Image();
      img.alt = "The picture you chose";
      img.src = preview;
      show.querySelector(".tm-pic").replaceChildren(img);
      msg.textContent = "";
    } catch {
      msg.textContent = no("photo");
    }
    save.disabled = false;
  });
  const done = async () => {
    behind = false;
    s.close();
    keep();
    await t.redraw();
  };
  f.append(show, ...(allowed ? [note("A picture of the clothes, not of a person.")] : [note(no(shut))]), field("Name", name), pair(field("Price in dollars", price), field("Sizes", sizes)), msg, save);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cents = typedCents(price.value);
    if (cents === null) return (msg.textContent = no("price"));
    const r = await t.save(save, msg, "save_order_item", { p_order: orderId, p_item: itemId, p_side: side, p_name: name.value, p_cents: cents, p_sizes: typedSizes(sizes.value) }, { again: true });
    if (!r) return;
    itemId = r.id;
    behind = true;
    if (picture) {
      save.disabled = true;
      const p = await ask("order-picture", { item: itemId, picture });
      save.disabled = false;
      if (p.why === "age") picture = null; // the next Save closes the sheet
      if (!p.ok) return (msg.textContent = `It's saved, but not its picture. ${no(p.why)}`);
    }
    done();
  });
  if (i) f.append(button("Take it off the order", "btn btn--plain sf-wide", async (e) => {
    if (await t.save(e.currentTarget, msg, "remove_order_item", { p_item: i.id })) done();
  }));
  s.fill(el("h2", "ms-more", `${side === "women" ? "Women's" : "Men's"} page`), f);
  /* Saved, but not its picture, and the sheet closed another way: the page showed no item, and it was added again (2026-12-26). */
  f.closest("dialog").addEventListener("close", () => behind && (keep(), t.redraw()));
}
