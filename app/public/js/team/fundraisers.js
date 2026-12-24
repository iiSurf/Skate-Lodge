/* Fundraisers: the list, one with its times to take, making one, and Who came? (design/club-life.jpg, screens 5, 6 and 9). */
import { wasThere } from "./came.js";
import { gameCall } from "../account/auto.js";
import { ask } from "../messages/api.js";
import { openPersonMenu } from "../safety/menu.js";
import { ringPush } from "../push.js";
import { uid } from "../util.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { dayLong, dayBrief, clock, span, slotsOf, many, no, SMALL_CLUB } from "./model.js";
import { card, small, note, pill, line, field, input, select, pair, said, check, remindCard, REMIND_NOTE } from "./parts.js";
import { approveList } from "./approve.js";
import { oneDate } from "./phone.js";

export async function fundraisers(t) {
  const r = await t.call("club_fundraisers_list");
  if (!r) return;
  const row = (f) => line({ kind: "fundraiser", title: f.name, sub: `${dayLong(f.day)} · ${clock(f.from)} to ${clock(f.until)}`, href: t.href("fundraiser", f.id), end: f.over ? null : f.mine ? pill("You're in", "is-dark") : pill(f.open ? `${f.open} open` : "None open", f.open ? "is-good" : "") });
  const on = r.list.filter((f) => !f.over), past = r.list.filter((f) => f.over).reverse();
  t.draw({ title: "Fundraisers", left: [card(small("Coming up"), ...(on.length ? on.map(row) : [note(r.can_run ? "Nothing yet. Make the first one." : "Nothing coming up. The executive board makes these.")]))],
    right: [r.can_run && t.link("New fundraiser", "make-fundraiser"), past.length > 0 && card(small("Over"), ...past.map(row))] });
}

let open = null; // the time being taken: "fundraiser slot"
export async function fundraiser(t) {
  const f = await t.call("fundraiser", { p_id: t.at.id }, false);
  if (!f) return;
  /* The club's own name for you is filled in (0064); without one, an adult types a name here, as before. */
  const called = t.held.mine, typing = f.can_type && !called, HERE = called ? `You show here as ${f.can_type ? called : called.split(" ")[0]}.` : "Your club sees your username here.";
  const msg = said(), again = (words) => t.redraw(words), part = f.over ? await wasThere((await gameCall("event_came", { p_what: "fundraiser", p_ref: f.id }).catch(() => null))?.mine) : [];
  const times = f.slots.map((s) => {
    const left = f.people - s.taken, key = `${f.id} ${s.n}`, wide = open === key && !s.mine && left > 0 && !s.started, box = el("div", `tm-time${s.mine || wide ? " is-mine" : ""}`), top = el("div", "tm-timetop"), names = el("p", "tm-names");
    top.append(el("b", null, span(s.from, s.until)));
    if (s.mine) top.append(pill("You're on", "is-dark"));
    else if (s.started) top.append(pill("Started"));
    else if (!left) top.append(pill("Full"));
    else {
      const b = button(`${left} open`, "tm-pill is-good tm-open", () => {
        open = wide ? null : key;
        t.redraw().then(() => document.querySelector(`[data-slot="${s.n}"] input, [data-slot="${s.n}"] .btn, [data-slot="${s.n}"] .tm-open`)?.focus({ preventScroll: true }));
      }, `${left} open, ${span(s.from, s.until)}: take a place`);
      b.setAttribute("aria-expanded", String(wide));
      top.append(b);
    }
    s.who.forEach((w, i) => {
      if (i) names.append(" · ");
      const name = t.who(w.username, w.name);
      if (w.me) return names.append(!f.can_type && called ? called.split(" ")[0] : name);
      const b = button(name, "linkish", () => openPersonMenu(w.username, b, f.can_run && !s.started ? [{
        label: "Take them off this time", sub: `${f.name}, ${span(s.from, s.until)}`, icon: "−", sure: { title: `Take ${t.full(w.username)} off this time?`, words: "The place opens again. The club's history keeps that you did it.", yes: "Take them off" },
        run: async () => ((await gameCall("free_time", { p_id: f.id, p_slot: s.n, p_username: w.username }))?.ok ? `${t.full(w.username)} is off that time.` : null),
      }] : [], { onDone: () => t.redraw() }), `${name}, username ${w.username}: more`);
      names.append(b);
    });
    const more = s.taken - s.who.length;
    if (more > 0) names.append(`${s.who.length ? " · " : ""}${f.over ? many(more, "person", "people") : `${more} more`}`);
    if (!s.taken) names.append("Nobody yet");
    box.dataset.slot = s.n;
    box.append(top, names);
    if (wide) {
      const g = el("form", "stack"), name = input("text", "", { max: 30, need: true, place: "A first name is enough" }), go = el("button", "btn sf-wide", "Take this time");
      go.type = "submit";
      g.append(...(typing ? [field("Name to show", name)] : [note(HERE)]), go);
      g.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!(await t.save(go, msg, "take_time", { p_id: f.id, p_slot: s.n, p_name: typing ? name.value : null }))) return;
        open = null;
        await again(`You're on ${span(s.from, s.until)}.`);
      });
      box.append(g);
    }
    if (s.mine && !s.started) box.append(button("Give it back", "btn btn--plain btn--small", async (e) => {
      if (await t.save(e.currentTarget, msg, "free_time", { p_id: f.id, p_slot: s.n })) await again("Given back. The place is open again.");
    }));
    return box;
  });
  const run = f.can_run ? [f.came.length > 0 && t.link("Who came?", "came", f.id), !f.over && button("Post it in a channel", "btn btn--plain sf-wide", (e) => postSheet(t, f, e.currentTarget)), !f.over && t.link("Change it", "make-fundraiser", f.id, "btn btn--plain sf-wide"),
    !f.over && button("Call it off", "btn btn--plain sf-wide", async (e) => {
      if (!confirm(`Call off ${f.name}? Everyone's times go. Tell them in a channel too.`)) return;
      if (await t.save(e.currentTarget, msg, "end_fundraiser", { p_id: f.id })) t.go("fundraisers");
    })] : [];
  t.draw({ over: `Fundraiser · ${dayBrief(f.day)}`, title: f.name, back: "fundraisers",
    left: [card(el("p", null, `${clock(f.from)} to ${clock(f.until)} · ${f.place}`), f.details && el("p", "note tm-lines", f.details)),
      card(small(f.over ? "Times" : `Times · ${many(f.open, "place")} open`), ...times), msg, !f.over && note(typing ? "Your club sees this name, and your username when they tap it. A first name is enough." : HERE)],
    right: [...run, ...part, !f.over && remindCard({ what: "fundraiser", id: f.id, day: f.day, today: t.today(), remind: f.remind }), !f.over && note(REMIND_NOTE), !f.over && oneDate({ what: "fundraiser", ref: f.id, title: f.name, day: f.day, at: f.from, until: f.until, place: f.place })] });
}

const LENGTHS = [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], [90, "1 hour 30"], [120, "2 hours"], [180, "3 hours"], [240, "4 hours"]];
/* Null when they could not be read. A club too small for messages has channels, but none it can write in. */
export const channelsOf = async (club) => (await gameCall("my_chats").catch(() => null))?.clubs?.find((c) => c.id === club)?.channels || null;
const writable = (all) => (all || []).filter((c) => c.can_write);
const post = (f, chat, words, id = uid()) => ask("send", { chat: +chat, id, words, fundraiser: f });
const CALL = "We need your help! Pick a time.";

export async function makeFundraiser(t) {
  const { id } = t.at, [f, all] = await Promise.all([id ? t.call("fundraiser", { p_id: id }, false) : { people: 2, each: 60, from: "10:00", until: "14:00", day: t.today() }, id ? [] : channelsOf(t.club)]);
  if (!f || (id && !f.can_run)) return f && t.away();
  const form = el("form", "stack"), name = input("text", f.name, { max: 60, need: true }), place = input("text", f.place, { max: 80, need: true }), more = input("area", f.details, { max: 300 }), day = input("date", f.day, { need: true, min: t.today() }), from = input("time", f.from.slice(0, 5), { need: true }), until = input("time", f.until.slice(0, 5), { need: true }),
    each = select(LENGTHS.some(([n]) => n === f.each) ? LENGTHS : [[f.each, `${f.each} minutes`], ...LENGTHS], f.each), people = select(Array.from({ length: 50 }, (_, i) => [i + 1, i + 1]), f.people), msg = said(), go = el("button", "btn sf-wide");
  go.type = "submit";
  const count = () => {
    const n = slotsOf(from.value, until.value, +each.value, +people.value);
    go.disabled = !n;
    go.textContent = n ? `${id ? "Save" : "Make it"} · ${many(n.times, "time")}, ${many(n.places, "place")}` : id ? "Save" : "Make it";
    msg.textContent = n || !from.value || !until.value ? "" : no("times");
  };
  for (const i of [from, until, each, people]) i.addEventListener("input", count);
  count();
  const rooms = writable(all), [tell, on] = check("Post it in a channel", true), room = select(rooms.map((c) => [c.id, `${c.locked ? "🔒" : "#"} ${c.name}`]), rooms.find((c) => c.main)?.id), words = input("text", CALL, { max: 300 }), where = el("div", "stack");
  room.setAttribute("aria-label", "Channel");
  where.append(field("Channel", room), field("What to say", words));
  on.addEventListener("change", () => (where.hidden = !on.checked));
  form.append(card(field("Name", name), field("Where", place), pair(field("Day", day), field("Each time is", each), field("From", from), field("Until", until)), field("People for each time", people), field("Details (optional)", more)),
    ...(rooms.length ? [card(small("Tell the club"), tell, where)] : all?.length ? [note(SMALL_CLUB)] : []), msg, go);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await t.save(go, msg, "save_fundraiser", { p_club: t.club, p_id: id, p_name: name.value, p_place: place.value, p_details: more.value, p_day: day.value, p_from: from.value, p_until: until.value, p_each: +each.value, p_people: +people.value });
    if (!r) return;
    let said = null;
    if (rooms.length && on.checked) {
      go.disabled = true;
      const sent = await post(r.id, room.value, words.value.trim() || CALL);
      if (sent.ok) ringPush();
      said = sent.ok ? "Made, and posted." : "It's made, but the post didn't go. Try Post it in a channel.";
    }
    t.go("fundraiser", r.id, said);
  });
  t.draw({ over: "Fundraisers", title: id ? "Change it" : "New fundraiser", back: id ? ["fundraiser", id] : "fundraisers", left: [form] });
}

async function postSheet(t, f, opener) {
  opener.disabled = true;
  const all = await channelsOf(t.club), rooms = writable(all);
  opener.disabled = false;
  if (!rooms.length) return t.say(all?.length ? SMALL_CLUB : no());
  const s = sheetOf(opener, "Post it in a channel"), form = el("form", "stack"), room = select(rooms.map((c) => [c.id, `${c.locked ? "🔒" : "#"} ${c.name}`]), rooms.find((c) => c.main)?.id), words = input("text", CALL, { max: 300, need: true }), msg = said(), go = el("button", "btn sf-wide", "Post"), id = uid();
  go.type = "submit";
  form.append(field("Channel", room), field("What to say", words), msg, go);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    go.disabled = true;
    const r = await post(f.id, room.value, words.value.trim() || CALL, id);
    go.disabled = false;
    if (!r.ok) return (msg.textContent = no(r.why));
    ringPush();
    s.close();
    t.say("Posted.");
  });
  s.fill(el("h2", "ms-more", "Post it in a channel"), form);
}

/* Who came?: everyone whose time has ended. */
export async function came(t) {
  const f = await t.call("fundraiser", { p_id: t.at.id }, false);
  if (!f) return;
  if (!f.can_run) return t.away();
  t.draw({ over: `Fundraiser · ${dayBrief(f.day)}`, title: "Who came?", back: ["fundraiser", f.id],
    left: f.came.length ? approveList(t, f.came.map((p) => ({ ...p, title: t.who(p.username, p.name), sub: `${t.who(p.username, p.name) === p.username ? "" : `${p.username} · `}${span(p.from, p.until)}`, key: { f: f.id, slot: p.slot, username: p.username } })), "Didn't come") : [card(note("Nobody's time has ended yet."))] });
}
