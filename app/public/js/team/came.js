/* Who came to a club's event (design/club-rewards.jpg, screens 1 to 3): the board's list to tick, and what someone who came sees.
   The database refuses a tick of one's own, and works out the XP and trophies (0061_club_rewards.sql). */
import { gameCall } from "../account/auto.js";
import { el, button } from "../messages/el.js";
import { dayMonth, dayLong, many } from "./model.js";
import { card, small, note, row2, said, check, tick } from "./parts.js";
import { withDots } from "../safety/menu.js";
import { moreFor } from "./more.js";

/* For an event that is over: the skater's own card, or nothing. */
export async function wasThere(mine) {
  if (!mine) return [];
  const all = mine.xp ? await gameCall("my_badges").catch(() => null) : null;
  const fresh = Array.isArray(all) ? all.filter((b) => b.group === "With your club" && b.earned === mine.day) : [];
  const go = el("a", "btn btn--plain sf-wide", "See your trophies");
  go.href = "/trophies#room";
  return [card(small("You were there"), row2("For being there", `${mine.xp} XP`, true), row2("Club events so far", String(mine.events)), ...fresh.map((b) => row2("New trophy", b.name, true)),
    mine.xp === 0 && note(mine.other ? "You already got 40 XP from another club event that day. Only one a day counts." : "XP counts from when you opened your account, or last started fresh."), go), note("Only you see this. The club's board sees who was marked as there.")];
}

/* The board's card on a calendar date that is over. */
export function whoCame(t, d, r) {
  if (!r.people) return [];
  const n = r.people.filter((p) => p.came).length;
  const words = r.small ? "Club trophies and XP start once your club has four members."
    : !r.can_tick ? `${n ? many(n, "person", "people") : "Nobody"} marked as there. The list closed on ${dayMonth(r.until)}.`
    : `${n ? `${many(n, "person", "people")} marked so far.` : "Nobody marked yet."} Each skater who came gets 40 XP, and it counts toward their club trophies.`;
  return [card(small("Who came"), note(words), !r.small && r.can_tick && t.link(n ? "Change who came" : "Mark who came", "attended", d.id)), note(`You see this because you're ${d.can_edit ? "the president" : "on the board"}.`)];
}

export async function attended(t) {
  const [d, r] = await Promise.all([t.call("club_date", { p_id: t.at.id }, false), t.call("event_came", { p_what: "date", p_ref: t.at.id }, false)]);
  if (!d || !r) return;
  if (!r.people || r.small || !r.can_tick) return t.away();
  const now = new Map(r.people.map((p) => [p.username, p.came])), msg = said();
  const changes = () => Object.fromEntries(r.people.filter((p) => !p.me && now.get(p.username) !== p.came).map((p) => [p.username, now.get(p.username)]));
  const go = button("", "btn sf-wide", async () => {
    const c = changes();
    if (!Object.keys(c).length) return t.go("date", d.id);
    const s = await t.save(go, msg, "save_came", { p_id: d.id, p_changes: c });
    if (s) t.go("date", d.id, `Saved. ${many(s.n, "person", "people")} came.`);
  });
  const over = small(""), count = () => {
    go.textContent = `Save · ${[...now.values()].filter(Boolean).length} came`;
    over.textContent = `Members · ${r.people.length}`;
  };
  count();
  const rows = r.people.map((p) => {
    if (p.me) {
      const row = el("div", "tm-check"), w = el("span", "tm-words", `${t.who(p.username)} (you)`);
      w.append(el("small", null, t.small(p.username, p.came ? "Someone else on the board marked you as there" : "Someone else on the board marks if you came")));
      row.append(tick(p.came), w);
      return withDots(row);
    }
    const [row, box] = check(t.who(p.username), p.came, t.small(p.username));
    box.addEventListener("change", () => (now.set(p.username, box.checked), count()));
    /* Blocked: they leave the list as it stands, so what's ticked and not saved yet stays. The database wouldn't take a tick for them. */
    const line = withDots(row, moreFor(t, p, { down: () => {}, done: (what) => {
      if (what !== "block") return;
      r.people = r.people.filter((x) => x !== p);
      now.delete(p.username);
      line.remove();
      count();
    } }));
    return line;
  });
  t.draw({ over: `${d.title} · ${dayMonth(d.day)}`, title: "Who came?", back: ["date", d.id], left: [card(over, ...rows)],
    right: [go, msg, note(`You can change it until ${dayLong(r.until)}. The club's history shows who marked it.`)] });
}
