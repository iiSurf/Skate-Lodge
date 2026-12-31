/* Fundraisers: the list with its open times (design/new-look-more-club.jpg), one with its times to take, making one, and Who
   came? (design/new-look-mix-hours.jpg, screen 2; design/club-life.jpg, screens 6 and 9). */
import { wasThere } from "./came.js";
import { gameCall } from "../account/auto.js";
import { ask } from "../messages/api.js";
import { openPersonMenu } from "../safety/menu.js";
import { ringPush } from "../push.js";
import { uid } from "../util.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { dayBrief, clock, span, slotsOf, many, no, hoursBig, hoursShort, SMALL_CLUB } from "./model.js";
import { duo } from "../club/duo.js";
import { card, small, note, field, input, select, pair, said, check, remindCard, part, list, row, words, ends, soft, solid, tools, jelly, go, bigOn, askFirst } from "./parts.js";
import { saleRow } from "./hours.js";
import { approveList } from "./approve.js";
import { oneDate } from "./phone.js";

/* A fundraiser coming up, with its times to tap: each opens the fundraiser at that time. Before script 0074 the list doesn't
   say its times, so it's one line with how many places are open. */
const SHOWN = 6;
function saleCard(t, f) {
  if (!f.times) return list(saleRow(t, f));
  const c = el("section", "lk-card tm-sale"), top = el("a", "tm-sale-top"), w = el("span", "tm-words"), times = el("div", "tm-tiles"), tile = (cls, big, under, say, n = null) => {
    const a = el("a", `tm-tile ${cls}`.trim());
    a.href = t.href("fundraiser", f.id);
    a.setAttribute("aria-label", `${f.name}, ${say}`);
    a.append(el("b", null, big), el("small", null, under));
    a.addEventListener("click", () => (open = n == null ? null : `${f.id} ${n}`));
    return a;
  };
  top.href = t.href("fundraiser", f.id);
  top.addEventListener("click", () => (open = null));
  w.append(el("b", null, f.name), el("small", null, f.place));
  top.append(w, el("span", "tm-sale-day", dayBrief(f.day)));
  const all = f.times.length > SHOWN ? f.times.slice(0, SHOWN - 1) : f.times;
  times.dataset.n = Math.min(f.times.length, 3);
  times.append(...all.map((s) => {
    const words = s.mine ? "Signed up" : s.started ? "Started" : s.open ? `${s.open} open` : "Full", at = clock(s.from);
    return tile(s.mine ? "is-mine" : s.started || !s.open ? "is-full" : "", at, words, `${at}: ${words}`, s.n);
  }), ...(all.length < f.times.length ? [tile("is-full", `+${f.times.length - all.length}`, "more times", `${f.times.length - all.length} more times`)] : []));
  c.append(top, times);
  return c;
}
export async function fundraisers(t) {
  const [r, h] = await Promise.all([t.call("club_fundraisers_list"), gameCall("my_hours", { p_club: t.club }).catch(() => null)]);
  if (!r) return;
  const on = r.list.filter((f) => !f.over), past = r.list.filter((f) => f.over).reverse(), places = on.reduce((n, f) => n + f.open, 0), q = (h?.quarters || []).find((x) => x.term === h.now);
  const [big] = bigOn(String(places), `${places === 1 ? "spot" : "spots"} open`, true);
  /* Your hours as the Club page says them (doors.js): how many of how many, only for someone who has some to do. */
  const given = !q ? "" : h.on_team && q.needed ? `${q.served < 60 ? hoursShort(q.served) : hoursBig(q.served)[0]} of ${hoursShort(q.needed)} this ${q.term}` : q.served ? `${hoursShort(q.served)} this ${q.term}` : "";
  t.draw({ over: "", title: "Fundraisers", scene: "rink", hero: [...duo(t.club, "out-1"), big], left: on.length ? on.map((f) => saleCard(t, f)) : [note(r.can_run ? "Nothing yet. Make the first one." : "Nothing coming up. The executive board makes these.")],
    right: [r.can_run && t.link("New fundraiser", "make-fundraiser"), list(row(jelly("flag", "music"), words("My hours", given || "Hours you've volunteered"), go(), { href: t.href("hours") })),
      /* came: the board said so (0085). Until then the line only says you signed up. */
      past.length > 0 && part("Past fundraisers", null, list(...past.map((f) => saleRow(t, f, ends(f.came === true ? "You came" : "", "is-mute")))))] });
}

let open = null; // the time that's open: "fundraiser slot"
export async function fundraiser(t) {
  const [f, mine] = await Promise.all([t.call("fundraiser", { p_id: t.at.id }, false), gameCall("my_hours", { p_club: t.club }).catch(() => null)]);
  if (!f) return;
  /* The club's own name for you is filled in (0064); without one, an adult types a name here, as before. */
  const called = t.held.mine, typing = f.can_type && !called, HERE = called ? `Your club sees you here as ${f.can_type ? called : t.first(called)}.` : "Your club sees your username here.";
  const msg = said(), again = (words) => t.redraw(words), was = f.over ? await wasThere((await gameCall("event_came", { p_what: "fundraiser", p_ref: f.id }).catch(() => null))?.mine) : [];
  /* Tapping a time opens it: who is on it, and taking it or giving it back. */
  const times = f.slots.map((s) => {
    const left = f.people - s.taken, key = `${f.id} ${s.n}`, wide = open === key, can = !s.mine && left > 0 && !s.started && !f.over, box = el("div", `tm-time${s.mine ? " is-mine" : ""}`), names = el("div", "tm-names"), more = s.taken - s.who.length;
    const [n, half] = clock(s.from).split(" "), at = el("b", "tm-at", n), faces = hidden("", "lk-faces"), told = [s.who.map((w) => t.who(w.username, w.name)).join(", "), more > 0 && (f.over ? many(more, "person", "people") : `${more} more`)].filter(Boolean).join(", ") || (s.taken ? many(s.taken, "person", "people") : "Nobody yet");
    at.append(el("small", null, ` ${half}`));
    faces.append(...s.who.slice(0, 5).map((w) => t.head(w)));
    const end = s.mine ? solid("Signed up") : s.started || f.over ? ends(f.over ? "" : "Started", "is-mute") : left ? soft(`${left} open`) : ends("Full", "is-mute");
    const top = row(at, s.taken ? (s.who.length ? faces : el("span", "tm-nobody", told)) : el("span", "tm-nobody", "Nobody yet"), end, { say: `${span(s.from, s.until)}: ${told}. ${end.textContent}`, run: () => {
      open = wide ? null : key;
      t.redraw().then(() => document.querySelector(`[data-slot="${s.n}"] .lk-ln`)?.focus({ preventScroll: true }));
    } });
    top.setAttribute("aria-expanded", String(wide));
    box.dataset.slot = s.n;
    box.append(top);
    if (!wide) return box;
    s.who.forEach((w) => {
      const name = t.who(w.username, w.name);
      if (w.me) return names.append(el("span", "tm-name", `${!f.can_type && called ? t.first(called) : name} (you)`));
      const b = button(name, "tm-name", () => openPersonMenu(w.username, b, f.can_run && !s.started ? [{
        label: "Remove them from this time", sub: `${f.name}, ${span(s.from, s.until)}`, icon: "minus", sure: { title: `Remove ${t.full(w.username)} from this time?`, words: "The spot opens again. The club's history shows that you did it.", yes: "Remove them" },
        run: async () => ((await gameCall("free_time", { p_id: f.id, p_slot: s.n, p_username: w.username }))?.ok ? `${t.full(w.username)} is off that time.` : null),
      }] : [], { onDone: () => t.redraw() }), `${name}, username ${w.username}: more`);
      names.append(b);
    });
    if (more > 0) names.append(el("span", "tm-name", f.over ? many(more, "person", "people") : `${more} more`));
    const inner = el("div", "tm-open-time stack");
    inner.append(names.childNodes.length ? names : note(f.over ? "Nobody took this one." : "Nobody yet. Be the first."));
    if (can) {
      const g = el("form", "stack"), name = input("text", "", { max: 30, need: true, place: "A first name is enough" }), go = el("button", "btn sf-wide", `Sign up for ${span(s.from, s.until)}`);
      go.type = "submit";
      g.append(...(typing ? [field("Name to show", name), note("Your club sees this name, and your username when they tap it.")] : [note(HERE)]), go);
      g.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!(await t.save(go, msg, "take_time", { p_id: f.id, p_slot: s.n, p_name: typing ? name.value : null }))) return;
        open = null;
        await again(`You're signed up for ${span(s.from, s.until)}.`);
      });
      inner.append(g);
    }
    if (s.mine && !s.started) inner.append(button("Cancel my sign up", "btn btn--plain sf-wide", async (e) => {
      if (await t.save(e.currentTarget, msg, "free_time", { p_id: f.id, p_slot: s.n })) await again("Canceled. The spot is open again.");
    }));
    box.append(inner);
    return box;
  });
  const run = f.can_run && tools("Running it", [f.came.length > 0 && ["check", "map", "Who came?", t.href("came", f.id)], !f.over && ["horn", "music", "Post it", (b) => postSheet(t, f, b)], !f.over && ["page", "ice", "Change it", t.href("make-fundraiser", f.id)],
    !f.over && ["close", "jumplab", "Call it off", async (b) => {
      if (!(await askFirst(b, `Call off ${f.name}?`, "Everyone's sign ups are removed. Tell them in a channel too.", "Call it off", "Keep it"))) return;
      if (await t.save(b, msg, "end_fundraiser", { p_id: f.id })) t.go("fundraisers");
    }]].filter(Boolean));
  /* What one time gives: the quarter it falls in, when there is one. */
  const q = (mine?.quarters || []).find((x) => f.day >= x.starts && f.day <= x.ends), plus = hidden(`+${hoursBig(f.each)[0]}`, "tm-plus"), h = timeWords(f.each);
  const day = el("p", "tm-when");
  day.append(el("b", null, dayBrief(f.day)), el("span", null, `${f.place}, ${clock(f.from)} to ${clock(f.until)}`));
  t.draw({ over: "", title: f.name, back: "fundraisers", scene: "take", hero: [day],
    left: [part(f.over ? "Times" : "Pick a time", el("span", null, `${hoursShort(f.each)} each`), list(...times), msg), f.details && el("p", "lk-card tm-lines tm-pad", f.details)],
    right: [run, ...was, !f.over && remindCard({ what: "fundraiser", id: f.id, day: f.day, at: f.from, today: t.today(), remind: f.remind }), !f.over && list(row(plus, words(q ? `${h} for ${q.term}` : h, "Once the board approves it"))),
      !f.over && oneDate({ what: "fundraiser", ref: f.id, title: f.name, day: f.day, at: f.from, until: f.until, place: f.place })] });
}
/* "One hour", "Two hours", "30 minutes", "1½ hours". */
const NUMBERS = ["", "One", "Two", "Three", "Four"];
export const timeWords = (min) => {
  const [n, w] = hoursBig(min);
  return `${min % 60 ? n : NUMBERS[min / 60] || n} ${w}`;
};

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
    go.textContent = n ? `${id ? "Save" : "Make it"} · ${many(n.times, "time slot")}, ${many(n.places, "spot")}` : id ? "Save" : "Make it";
    msg.textContent = n || !from.value || !until.value ? "" : no("times");
  };
  for (const i of [from, until, each, people]) i.addEventListener("input", count);
  count();
  const rooms = writable(all), [tell, on] = check("Post it in a channel", true), room = select(rooms.map((c) => [c.id, c.locked ? `${c.name} (locked)` : `# ${c.name}`]), rooms.find((c) => c.main)?.id), words = input("text", CALL, { max: 300 }), where = el("div", "stack");
  room.setAttribute("aria-label", "Channel");
  where.append(field("Channel", room), field("What to say", words));
  on.addEventListener("change", () => (where.hidden = !on.checked));
  form.append(card(field("Name", name), field("Where", place), pair(field("Day", day), field("Each time lasts", each), field("From", from), field("Until", until)), field("People for each time", people), field("Details (optional)", more)),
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
      said = sent.ok ? "Made, and posted." : "It's made, but the post didn't send. Tap Post it to try again.";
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
  const s = sheetOf(opener, "Post it in a channel"), form = el("form", "stack"), room = select(rooms.map((c) => [c.id, c.locked ? `${c.name} (locked)` : `# ${c.name}`]), rooms.find((c) => c.main)?.id), words = input("text", CALL, { max: 300, need: true }), msg = said(), go = el("button", "btn sf-wide", "Post"), id = uid();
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
    left: f.came.length ? approveList(t, f.came.map((p) => ({ ...p, title: t.who(p.username, p.name), sub: `${t.who(p.username, p.name).includes(p.username) ? "" : `${p.username} · `}${span(p.from, p.until)}`, key: { f: f.id, slot: p.slot, username: p.username } })), "Didn't come") : [card(note("None of the times are over yet."))] });
}
