/* "Download everything" (account.js) leaves nothing a skater keeps behind. Found 2026-12-12: 0029 to 0031 added skates,
   sharpening alerts and shop suggestions, and the download never read them. This test reads every migration from 0028 on
   (the phone's records and everything after) and fails when a table holding a person's id is in none of: the download's
   own tables, a my_* function the download calls, or the list below of tables left out on purpose, with why. Tables
   before 0028 were checked by hand when the download was built and are not read here. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

/* Read through a my_* function the download calls: the table, and the function that reads it for the skater. */
const THROUGH = {
  ice_moves: "my_ice_moves",
  pages_opened: "my_pages_opened",
  skater_names_past: "my_skater_names",
  last_on: "my_online_kept", pond_stickers: "my_online_kept",
  crowd_now: "my_here_now", crowd_limits: "my_here_now", checkin_shares: "my_here_now",
  sharpen_alerts: "my_skate_extras",
  shop_suggestions: "my_skate_extras",
  shop_reports: "my_skate_extras",
  /* The rink map (0036): whom you share rinks with, asks both ways, and your own "I am here" while it lasts. */
  rink_share_asks: "my_rink_sharing",
  rink_shares: "my_rink_sharing",
  rink_presence: "my_rink_sharing",
  rink_map_limits: "my_rink_sharing",
  /* Send a jump to your coach (0044): what was sent, the notes, the replies. The video itself is a file to watch, not data. */
  coach_clips: "my_coach_clips",
  coach_clip_notes: "my_coach_clips",
  coach_clip_replies: "my_coach_clips",
  coach_shows: "my_coach_videos",
  coach_show_people: "my_coach_videos",
  /* Club life (0060): times taken, hours, orders sent and reminders. */
  fundraiser_places: "my_club_life", club_hours: "my_club_life", orders_sent: "my_club_life", order_choices: "my_club_life", club_reminders: "my_club_life", club_feeds: "my_club_life",
  /* Club rewards (0061). */
  club_visits: "my_club_life", order_payments: "my_club_life",
  /* The level road (0080): minutes in the app and the Double XPs earned. */
  app_time: "my_extras_kept", double_earned: "my_extras_kept",
  /* The club challenge (0083): the stuffed animals won, and the one held. */
  toys_won: "my_toys",
  /* Practice hours (0102). */
  practice_open: "my_club_life", practice_checkins: "my_club_life", practice_times: "my_club_life", practice_off: "my_club_life", practice_medals: "my_club_life", practice_totals: "my_club_life", practice_nudges: "my_club_life",
  /* The finish line (0068). */
  hour_finishes: "my_club_life",
  /* My board card, and my own photo in a club (0091). */
  club_board_cards: "my_club_life", club_photos: "my_club_life",
};
/* Left out on purpose. Empty for now; a table added here needs its reason, and the privacy page should say so. */
const LEFT_OUT = {
  club_code_accounts: "the club code an account was opened with, kept only until its person joins",
  recovery_sets: "how many recovery codes are left shows in Profile; the codes are scrambled, and a secret isn't for a file",
  recovery_codes: "the same codes, scrambled, under their set",
  code_passwords: "that a code set the password, until its person signs in with their authenticator; the inbox says when",
  password_codes: "a scrambled code for a forgotten password, for a day at most: its secret is not for a file",
  messages: "what you wrote comes through /api/messages, which unlocks it (messages/api.js, allMine)",
  chats: "which chats you're in shows in the messages you wrote",
  message_reactions: "taps on other people's messages", chat_reads: "how far you've read, a number", thread_reads: "the same, for a thread", message_alerts: "gone once read",
  club_asks: "a club you asked to join, on your Club page until it's answered", chat_people: "the channels you're in show in the messages you wrote", message_mentions: "who was @'d, by name, in the words",
  message_photos: "files to look at, not data: the file says which of your messages had one", kept_photos: "kept because the law asks, and only then",
  order_pictures: "the club's: it holds who put the picture in", message_cards: "the words beside it come through /api/messages", club_fundraisers: "the club's, not the skater's: it holds who made it", club_orders: "the club's: it holds who made it and wrote how to pay",
  coach_show_reports: "your reports are in the file (account_reports)", coach_shows_held: "a reported video held for the owner to look at, then deleted", coach_show_links: "kept 3 hours, to count uploads that may still come",
  club_photo_reports: "a reported photo held for the owner to look at, then deleted",
  message_reports: "a copy held with a report; your reports are in the file",
};

test("every table from 0028 on that holds a skater's id is in the download", () => {
  const acc = read("public/js/account.js");
  const tables = JSON.parse(`[${acc.match(/DOWNLOAD_TABLES = \[(.*?)\]/)[1]}]`);
  const calls = JSON.parse(`[${acc.match(/DOWNLOAD_CALLS = \[(.*?)\];/)[1]}]`).map(([, fn]) => fn);
  const files = readdirSync(new URL("supabase/migrations/", root)).filter((f) => /^\d{4}_/.test(f) && Number(f.slice(0, 4)) >= 28).sort();
  assert.ok(files.length >= 7, "the migrations from 0028 on were found");
  const found = [];
  for (const f of files) {
    const sql = read(`supabase/migrations/${f}`);
    for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+) \(([\s\S]*?)\n\);/g)) {
      if (/^\s+\w+ uuid\b/m.test(m[2])) found.push([m[1], f]);
    }
  }
  assert.ok(found.some(([t]) => t === "journal_pages"), "the reader finds the tables");
  for (const [t, f] of found) {
    const ok = tables.includes(t) || (THROUGH[t] && calls.includes(THROUGH[t])) || t in LEFT_OUT;
    assert.ok(ok, `${t} (${f}) holds a skater's id but isn't in "Download everything"`);
  }
  /* And each function it relies on exists in a migration, for the skater to call. */
  for (const fn of new Set(Object.values(THROUGH))) {
    const sql = files.map((f) => read(`supabase/migrations/${f}`)).join("\n");
    assert.match(sql, new RegExp(`create (or replace )?function public\\.${fn}\\(\\)`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\(\\) to authenticated`));
  }
});

test("0034 reads only the caller's own rows, stops before two-step sign-in, and never returns who else", () => {
  const sql = read("supabase/migrations/0034_download_skates.sql");
  assert.match(sql, /security definer\s+set search_path = ''/);
  assert.match(sql, /perform public\.ready_or_stop\(\);/);
  assert.match(sql, /where a\.user_id = me\)/);
  assert.match(sql, /where s\.by_user = me or s\.confirmed_by = me\)/);
  assert.match(sql, /where r\.user_id = me\)/);
  assert.doesNotMatch(sql, /'by_user'|'confirmed_by'|'user_id'|'created_at'/, "no one's id, and no time of another skater's suggestion");
  assert.match(sql, /'live_on', s\.live_at::date, 'ended_on', s\.ended_at::date/, "what others did is a day only");
  assert.match(sql, /revoke execute on function public\.my_skate_extras\(\) from public, anon;/);
  assert.match(read("supabase/checks/ready.sql"), /\(35, '"Download everything" includes/);
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/download\.sql/);
});

/* What the database tells the page about other people so it can draw them isn't the skater's own record: it's taken out by
   running the page's own lines on a made-up answer (a friend's clothes; a coach's student's clothes and last 7 days, the
   separate review, 2026-12-24). */
test("the file holds who your friends and students are, never what they wear, when they were on or how they practiced", () => {
  const js = read("public/js/account.js"), body = js.slice(js.indexOf("async function download()"), js.indexOf('$("download").addEventListener'));
  const lines = [...body.matchAll(/^ {4}(if \(name === "my_(?:friends|students)" && .*;)$/gm)].map((m) => m[1]);
  assert.equal(lines.length, 2);
  const run = new Function("name", "data", `const key = "k", all = { k: data }; ${lines.join("\n")} return all.k;`);
  assert.deepEqual(run("my_students", [{ username: "jj_teen", colour: "#111", since: "2026-12-01", club: "Test", outfit: { hair: "#000" }, wearing: "rink", week: { sessions: 2, landed: 8, tries: 12 } }]), [{ username: "jj_teen", since: "2026-12-01", club: "Test" }]);
  assert.deepEqual(run("my_friends", { friends: [{ username: "larkloop", since: "x", on: "now", outfit: {}, wearing: null }], adult: true }), { friends: [{ username: "larkloop", since: "x" }], adult: true });
});
