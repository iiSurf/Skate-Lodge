/* The executive board (design/our-board-2.jpg, and design/our-board.jpg for a person and a new board; the owner's yes 2026-12-26):
   everyone on three steps of ice, a card each person writes about themself, and a new board once a year in one save. The
   database decides who may do what (0091). Words only ever go on the page as text. */
import { gameCall } from "../account/auto.js";
import { icon, thing } from "../frame/icons.js";
import { dressedAs } from "../skill/outfit.js";
import { openPersonMenu } from "../safety/menu.js";
import { photoActs } from "../club/faces.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { note, said, row, words, go, seg } from "./parts.js";
import { SEATS, stepsOf, openSeats, picOf, titleOf, yearsOf, YEARS, yearWord, kindWords, draftOf, seat, listOf } from "./seats.js";

/* A band of the board's own spotlights, for the top of a page. */
export function beams() {
  const b = hidden("", "bd-beams");
  b.append(el("i"), el("i"), el("i"));
  return b;
}
/* The ways to stand that keep both arms on their own block of ice; the rest stand still. */
const CALM = ["wave", "hips"];
/* Their skater from the waist up, standing the way they stand on their pond, or their picture when they haven't dressed one. */
export function standing(t, p) {
  const outfit = dressedAs(p.outfit, p.wearing), s = hidden("", "bd-sk");
  if (!outfit) {
    s.append(t.head(p));
    s.classList.add("is-head");
    return s;
  }
  const c = document.createElement("canvas"), stand = outfit.look?.stand;
  c.className = "bd-pic";
  s.append(c);
  import("../pond/faces.js").then((m) => m.portraits([{ canvas: c, outfit }], `up-${CALM.includes(stand) ? stand : stand ? "still" : "wave"}`)).catch(() => {});
  return s;
}
/* A first name, or the whole one where two in the club share it. */
const nameOn = (t, p) => {
  const { name, user } = t.short(p.username), b = el("b", /\s/.test(name) || user ? "is-whole" : null, name);
  if (user) b.append(el("small", null, user));
  return b;
};
export const get = async (t) => {
  const r = await t.call("club_board");
  return r && { ...r, mine: r.people.find((p) => p.me) || null };
};
/* One person on their block of ice, or a place nobody has yet (the president alone sees those). */
function step(t, p) {
  if (!p) return hidden("", "bd-st is-gap");
  if (p.open) {
    const a = el("a", "bd-st is-open"), ice = el("span", "bd-ice"), plus = hidden("", "bd-plus");
    a.href = t.href("seat", p.open);
    plus.append(icon("plus"));
    ice.append(el("b", null, "Open"), el("span", null, p.title));
    a.append(plus, ice);
    a.setAttribute("aria-label", `${p.title}: nobody yet. Pick someone`);
    return a;
  }
  const a = el("a", `bd-st${p.president ? " is-top" : ""}`), ice = el("span", "bd-ice");
  a.href = t.href("person", null, null, p.username);
  ice.append(nameOn(t, p), el("span", null, titleOf(p)), thing(picOf(p), { cls: "bd-thing" }));
  a.append(standing(t, p), ice);
  a.setAttribute("aria-label", `${t.who(p.username)}, ${titleOf(p)}`);
  return a;
}

export async function board(t) {
  const r = await get(t);
  if (!r) return;
  const { top, below, mid } = stepsOf(r.people, r.president ? openSeats(r.people) : []), list = el("div", "bd-board"), pod = el("div", "bd-row is-pod"), rest = el("div", `bd-row${mid ? " is-mid" : ""}`);
  pod.append(...(top[0] || top[2] ? top : [top[1]]).map((p) => step(t, p)));
  rest.append(...below.map((p) => step(t, p)));
  list.append(pod, ...(below.length ? [rest] : []));
  const acts = el("div", "bd-acts");
  if (r.mine) acts.append(t.link(r.mine.ask ? "Fill in your card" : "Your board card", "board-card", null, `btn sf-wide${r.mine.ask ? " bd-gold" : " bd-glass"}`));
  if (r.president) acts.append(t.link("New board", "new-board", null, "btn sf-wide bd-glass"));
  const boss = r.people.find((p) => p.president);
  t.draw({ title: "Executive board", over: boss?.seat_year ? `${yearsOf(boss.seat_year)}` : t.name, scene: "board", hero: [beams()], left: [list, ...(acts.childElementCount ? [acts] : [])] });
}

/* ---------- one person ---------- */

export async function person(t) {
  const r = await get(t);
  if (!r) return;
  const p = r.people.find((x) => x.username === t.at.who);
  if (!p) return t.away();
  const name = t.who(p.username), hero = el("div", "bd-face"), photoId = t.held.photos?.ids.get(p.username) || null, msg = said();
  hero.append(t.head(p));
  if (photoId) {
    const mini = el("span", "bd-mini");
    mini.append((await import("../pond/heads.js")).headOf(p));
    hero.append(mini);
  }
  const who = el("div", "bd-name"), pills = el("div", "bd-pills");
  who.append(el("h2", null, name), ...(t.small(p.username, p.me && "You") ? [el("small", null, t.small(p.username, p.me && "You"))] : []));
  pills.append(el("span", "is-gold", titleOf(p)), ...(yearWord(p.year) ? [el("span", null, yearWord(p.year))] : []), ...(p.seat_year ? [el("span", null, yearsOf(p.seat_year))] : []));
  const left = [who, pills];
  if (p.words) {
    const q = el("section", "lk-card bd-quote");
    q.append(el("small", null, kindWords(p.kind)), el("p", null, p.words));
    left.push(q);
  }
  const ask = el("div", "lk-card bd-ask");
  ask.append(row(thing("heart", { small: true }), words(p.me ? "They can ask you about" : "Ask them about", p.purchaser || p.president ? "Fundraisers, hours and team orders" : "Fundraisers and hours"), go(), { href: t.href("fundraisers") }));
  left.push(ask);
  if (p.me) left.push(t.link("Your board card", "board-card"));
  else {
    const m = el("a", "btn sf-wide");
    m.href = `/messages#u=${encodeURIComponent(p.username)}`;
    m.append(icon("bubble"), " Message");
    left.push(m);
    if (r.president) left.push(t.link("Team, position and jobs", "title", null, "btn btn--plain sf-wide"));
    if (r.president) left.at(-1).href = t.href("title", null, null, p.username);
    const more = button("Report or block", "btn btn--plain sf-wide", () => openPersonMenu(p.username, more, [
      ...photo.slice(0, 1),
      ...(p.words ? [{ label: "Report their card", sub: "What they wrote about themself.", icon: "flag", sure: { title: "Report this card?", words: "Skate Lodge looks at it. They aren't told.", yes: "Report it" },
        run: async () => ((await gameCall("report_board_card", { p_club: t.club, p_username: p.username }).catch(() => null))?.ok ? "Your report went to Skate Lodge." : null) }] : []),
      ...(r.president && p.words ? [{ label: "Clear their card", sub: "Takes the words off. They can write new ones.", icon: "minus", sure: { title: "Clear this card?", words: "The words come off. Their year stays.", yes: "Clear it" },
        run: async () => ((await gameCall("clear_board_card", { p_club: t.club, p_username: p.username }).catch(() => null))?.ok ? "Their card is clear." : null) }] : []),
      ...photo.slice(1),
    ], { onDone: async () => (await t.fresh(), t.redraw()) })), photo = photoActs({ club: t.club, who: p.username, held: t.held, president: r.president });
    left.push(more);
  }
  left.push(msg);
  t.draw({ title: titleOf(p), scene: "show", back: "board", hero: [beams(), hero], left });
}

/* ---------- my own card ---------- */

/* One big word, and a line in the ice with a stop for each year: drag it, tap a stop, or use the arrows. value: 0 to 5, null for no year, or undefined for one not picked yet, which is never saved as a year. */
export function yearSlider(value, pick) {
  const s = el("section", "lk-card bd-year"), top = el("div", "bd-year-top"), word = el("b"), line = el("div", "bd-line"), range = el("input"), ends = el("div", "bd-ends"), off = button("", "bd-off", () => set(now === null && !fresh ? 0 : null));
  let now = value ?? null, fresh = value === undefined;
  const turn = (d, name, label) => {
    const b = button(null, "bd-turn", () => set(now === null ? 0 : now + d), label);
    b.append(icon(name));
    return b;
  };
  const less = turn(-1, "back", "The year before"), more = turn(1, "go", "The year after"), mid = el("span", "bd-word");
  mid.append(thing("learn", { cls: "bd-cap" }), word);
  top.append(less, mid, more);
  range.type = "range";
  range.min = 0;
  range.max = YEARS.length - 1;
  range.step = 1;
  range.setAttribute("aria-label", "Your year");
  range.addEventListener("input", () => set(Number(range.value)));
  range.addEventListener("click", () => now === null && set(Number(range.value)));
  line.append(hidden("", "bd-done"), ...YEARS.map((_, i) => hidden("", "bd-dot")), range);
  ends.append(hidden(YEARS[0][1]), hidden(YEARS.at(-1)[1]));
  s.append(top, line, ends, off);
  function set(n, tell = true) {
    now = n === null ? null : Math.min(YEARS.length - 1, Math.max(0, n));
    if (tell) fresh = false;
    s.dataset.n = now === null ? "none" : now;
    word.textContent = now !== null ? YEARS[now][1] : fresh ? "Pick one" : "No year";
    range.value = now ?? 0;
    range.setAttribute("aria-valuetext", word.textContent);
    less.disabled = now === 0;
    more.disabled = now === YEARS.length - 1;
    off.textContent = now === null && !fresh ? "Add my year" : "Not in school? Leave it out";
    [...line.querySelectorAll(".bd-dot")].forEach((d, i) => (d.className = `bd-dot${now !== null && i < now ? " is-past" : ""}${i === now ? " is-now" : ""}`));
    if (tell) pick(now);
  }
  set(now, false);
  return s;
}
export async function boardCard(t) {
  const r = await get(t);
  if (!r) return;
  const p = r.mine;
  if (!p) return t.away();
  let year = YEARS.findIndex(([k]) => k === p.year), kind = p.kind || "fact";
  if (year < 0) year = null;
  const hero = el("div", "bd-me"), who = el("div"), f = el("form", "stack"), about = el("textarea"), count = el("small"), field = el("label", "lk-card bd-box"), msg = said(), save = el("button", "btn sf-wide", "Save"), picks = el("div");
  const called = t.short(p.username).name;
  who.append(el("b", called.length > 8 ? "is-long" : null, called), el("span", "bd-rib", titleOf(p)));
  hero.append(standing(t, p), who);
  about.maxLength = 120;
  about.rows = 3;
  about.value = p.words || "";
  about.setAttribute("aria-label", "One thing about you");
  const tell = () => (count.textContent = `${about.value.length} of 120`);
  about.addEventListener("input", tell);
  tell();
  field.append(about, count);
  const hint = () => (about.placeholder = kind === "fact" ? "Something the club doesn't know yet" : "A moment you still talk about");
  const drawKinds = () => picks.replaceChildren(seg([["fact", "Fun fact"], ["memory", "Favorite team memory"]], kind, (v) => {
    kind = v;
    drawKinds();
    hint();
    picks.querySelector('[aria-pressed="true"]').focus();
  }, "What it is"));
  drawKinds();
  hint();
  save.type = "submit";
  f.append(el("h2", "bd-h", "Your year"), yearSlider(year === null && p.ask ? undefined : year, (n) => (year = n)), el("h2", "bd-h", "One thing about you"), picks, field, msg, save, el("p", "note bd-mid", "Only your club sees this."));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const w = about.value.replace(/\s+/g, " ").trim();
    if (await t.save(save, msg, "set_board_card", { p_club: t.club, p_year: year === null ? null : YEARS[year][0], p_kind: w ? kind : null, p_words: w || null })) t.go("person", null, "Your card is saved.", null, p.username);
  });
  t.draw({ title: "Your board card", scene: "show", back: "board", hero: [beams(), hero], left: [f] });
}

/* ---------- giving a place ---------- */

/* A sheet with everyone in the club: pick(username or null). none: words for the last row, which leaves the place empty. */
function chooser(t, opener, { title, members, now, none, pick }) {
  const s = sheetOf(opener, title), find = el("input"), rows = el("div", "bd-pick"), h = el("h2", "sf-title", title), field = el("label", "bd-find");
  find.type = "search";
  find.placeholder = "Find a name";
  find.setAttribute("aria-label", "Find a name");
  find.autocomplete = "off";
  field.append(find);
  const take = (who) => (s.close(), pick(who));
  const list = members.map((m) => {
    const b = row(t.head(m), words(t.who(m.username), t.small(m.username, m.role === "admin" ? "President" : m.title)), m.username === now ? hidden("✓", "tm-tick is-on") : null, { run: () => take(m.username) });
    if (m.username === now) b.setAttribute("aria-current", "true");
    return [b, `${t.who(m.username)} ${m.username}`.toLowerCase()];
  });
  const empty = note("Nobody by that name is in the club.");
  empty.hidden = true;
  rows.append(...list.map(([b]) => b), empty, ...(none && now ? [row(null, words(none), null, { run: () => take(null) })] : []));
  find.addEventListener("input", () => {
    const q = find.value.trim().toLowerCase();
    let n = 0;
    for (const [b, text] of list) n += (b.hidden = !text.includes(q)) ? 0 : 1;
    empty.hidden = n > 0;
  });
  s.fill(h, ...(members.length > 8 ? [field] : []), rows);
}
const roster = async (t) => {
  const r = await t.call("club_roster");
  if (r && r.role !== "admin") return void t.away();
  if (r) r.members.sort((a, b) => t.who(a.username).localeCompare(t.who(b.username), undefined, { sensitivity: "base" }));
  return r;
};
/* An open place, from the board: who gets it. Their title page opens with it picked, so its jobs are seen before anything is saved. */
export async function seatFor(t) {
  const s = SEATS[t.at.id - 1], r = s && (await roster(t));
  if (!s) return t.away();
  if (!r) return;
  const list = el("section", "lk-card bd-pick"), free = r.members.filter((m) => !m.me && !(m.title === s[0] && m.board));
  list.append(...free.map((m) => row(t.head(m), words(t.who(m.username), t.small(m.username, m.title)), go(), { href: t.href("title", t.at.id, null, m.username) })));
  const hero = el("div", "bd-seat");
  hero.append(thing(s[1], { cls: "bd-big" }));
  t.draw({ title: s[0], scene: "show", back: "board", hero: [beams(), hero], left: [el("h2", "bd-h", "Who has it?"), free.length ? list : note("Nobody else has joined yet. Pick someone once they have.")] });
}

/* ---------- a new board ---------- */

export async function newBoard(t) {
  const [b, r] = [await get(t), await roster(t)];
  if (!b || !r) return;
  if (!b.president) return t.away();
  const byName = new Map(r.members.map((m) => [m.username, m])), was = b.people.find((p) => p.president)?.username;
  let rows = draftOf(b.people, r.members).map((x) => (byName.has(x.who) ? x : { ...x, who: null })), year = b.years.at(-1);
  const list = el("section", "lk-card bd-pick"), years = el("div"), big = el("div", "bd-big-year"), msg = said(), start = button("Start the new board", "btn sf-wide", () => sure(start));
  const drawYear = () => {
    big.replaceChildren(el("b", null, String(year)), el("span", null, `to ${year + 1}`));
    if (b.years.length > 1) years.replaceChildren(seg(b.years.map((y) => [y, yearsOf(y)]), year, (y) => ((year = y), drawYear(), years.querySelector('[aria-pressed="true"]').focus()), "Which year"));
  };
  const drawRows = (focus = null) => {
    list.replaceChildren(...rows.map((x, i) => {
      const m = byName.get(x.who), face = m ? t.head(m) : hidden("", "bd-add");
      if (!m) face.append(icon("plus"));
      const line = row(face, words(x.title, m ? t.who(m.username) : "Pick once they've joined"), go(), { run: () => chooser(t, line, { title: x.title, members: r.members, now: x.who, none: x.president ? null : "Nobody yet", pick: (who) => ((rows = seat(rows, i, who || null)), drawRows(i)) }) });
      if (!m) line.classList.add("is-free");
      return line;
    }));
    start.disabled = !rows[0].who;
    if (focus !== null) list.children[focus]?.focus({ preventScroll: true });
  };
  /* What will happen, once, with who stops: it can't be taken back by the one who gave the club away. */
  const sure = (opener) => {
    const s = sheetOf(opener, "Start the new board"), boss = rows[0].who, off = [...b.people, ...r.members.filter((m) => m.role !== "admin" && SEATS.some(([x]) => x === m.title) && !b.people.some((p) => p.username === m.username))].filter((p) => !rows.some((x) => x.who === p.username)), yes = button("Start the new board", "btn sf-wide", async () => {
      cancel.disabled = true; // it's on its way, and can't be called back
      s.hold(true);
      const ok = await t.save(yes, no, "start_board", { p_club: t.club, p_year: year, p_list: listOf(rows) });
      cancel.disabled = false;
      s.hold(false);
      /* A yes that was lost on the way: the club has its new president, so asking again would be refused every time. */
      const lost = !ok && !t.why && boss !== was && (await gameCall("club_board", { p_club: t.club }).catch(() => null))?.people?.find((p) => p.president)?.username === boss;
      if (!ok && !lost) {
        if (t.why === "who") no.textContent = `${t.who(t.whom)} can't be given a place. Pick someone else, or leave it open.`;
        if (!no.isConnected) msg.textContent = no.textContent; // the sheet was closed meanwhile
        return;
      }
      s.close();
      t.arrive("board", `The ${yearsOf(year)} board has started.`);
    }), cancel = button("Cancel", "btn btn--plain sf-wide", () => s.close()), no = said(), lines = el("div", "stack");
    if (boss !== was) lines.append(el("p", "tm-warn", `${t.full(boss)} becomes the president, and runs the club. You stop, and only they can give it back.`));
    if (off.length) lines.append(note(`${off.map((p) => t.who(p.username)).join(", ")} ${off.length === 1 ? "leaves" : "leave"} the board, and their jobs stop.`));
    if (rows.some((x) => !x.who)) lines.append(note(`${rows.filter((x) => !x.who).length === 1 ? "One place is" : `${rows.filter((x) => !x.who).length} places are`} still open. You can fill ${rows.filter((x) => !x.who).length === 1 ? "it" : "them"} later.`));
    s.fill(el("h2", "sf-title", `Start the ${yearsOf(year)} board?`), lines, no, yes, cancel);
  };
  drawYear();
  drawRows();
  t.draw({ title: "New board", scene: "show", back: "board", hero: [beams(), big], left: [years, list, msg, start, el("p", "note bd-mid", "The old board's jobs stop the same moment.")] });
}
