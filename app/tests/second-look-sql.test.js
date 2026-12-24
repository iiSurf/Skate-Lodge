/* The second look's database fixes (0022, 2026-12-05), as far as they can be checked without a database. The SQL itself is
   tried in a real Postgres by supabase/tests/second_look.sql in CI. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const SQL = readFileSync(new URL("../supabase/migrations/0022_second_look.sql", import.meta.url), "utf8");
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const body = (name) => {
  const at = SQL.indexOf(`function public.${name}(`);
  assert.ok(at > 0, name);
  return SQL.slice(at, SQL.indexOf("$$;", SQL.indexOf("as $$", at)));
};

test("is_skill lists exactly the skills on the skill lists, each once", () => {
  const dir = new URL("../public/data/skills/", import.meta.url);
  const ids = [];
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") {
      if (o.id && o.cat) ids.push(o.id);
      Object.values(o).forEach(walk);
    }
  };
  for (const f of readdirSync(dir)) walk(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
  // The newest script that sets the list (0065, the record book's skills).
  const at = new URL("../supabase/migrations/", import.meta.url);
  const newest = readdirSync(at).sort().map((f) => readFileSync(new URL(f, at), "utf8")).filter((s) => /function public\.is_skill\(/.test(s)).at(-1);
  const from = newest.indexOf("function public.is_skill(");
  const listed = [...newest.slice(from, newest.indexOf("$$;", from)).matchAll(/'([a-z0-9.-]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length > 100);
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual([...listed].sort(), [...ids].sort());
});

test("give_homework takes only a skill from the lists", () => {
  const g = body("give_homework");
  assert.match(g, /or not public\.is_skill\(p_skill\)/);
  assert.doesNotMatch(g, /char_length\(coalesce\(p_skill/);
});

test("new helpers are the server's only; claim_job only for the secret key", () => {
  assert.match(SQL, /revoke execute on function public\.look_key\(text\), public\.is_skill\(text\), public\.claim_job\(text, interval\)\s+from public, anon, authenticated;/);
  assert.match(SQL, /grant execute on function public\.claim_job\(text, interval\) to service_role;/);
  assert.doesNotMatch(SQL, /grant execute[^;]*to (anon|authenticated)/);
  for (const t of ["friend_asks", "late_jumps"]) {
    assert.match(SQL, new RegExp(`alter table public\\.${t} enable row level security;\\nrevoke all on public\\.${t} from public, anon, authenticated;`));
  }
});

test("0022 keeps every table's data and every function's arguments", () => {
  assert.doesNotMatch(SQL, /\bdrop\b/i);
  assert.doesNotMatch(SQL, /\balter table\b(?! public\.(friend_asks|late_jumps) enable row level security)/i);
  // Outside the functions' bodies (and comments), nothing deletes or updates a row.
  const outside = SQL.replace(/as \$\$[\s\S]*?\n\$\$;/g, "").replace(/--.*$/gm, "");
  assert.doesNotMatch(outside, /\b(delete from|update|truncate)\b/i);
  // name_key is left alone: the unique index on profiles is built on it.
  assert.doesNotMatch(SQL, /function public\.name_key\(/);
});

test("the marked fixes are in place", () => {
  assert.match(body("friends_of_friends"), /join public\.profiles m on m\.id = .* and m\.closed_at is null/);
  assert.match(body("my_friends"), /from public\.friend_asks k/);
  assert.doesNotMatch(body("my_friends"), /'i_asked'[\s\S]*avatar_colour[\s\S]*'who_may_ask'/);
  assert.match(body("look_key"), /replace\(replace\(replace\(lower\(name\), '_', ''\), 'rn', 'm'\), 'vv', 'w'\)/);
  assert.match(body("stamp_row_facts"), /c\.at >= now\(\) - interval '4 hours'/);
  assert.match(body("xp_items"), /coalesce\(r\.filmed_at, r\.first_synced_at, r\.saved_at\)/);
  assert.match(body("push_due"), /set n = least\(s\.n \+ 1, 1000\)/);
  assert.match(body("outfit_ok"), /select coalesce\(jsonb_typeof\(o\) = 'object'/);
  for (const f of ["make_club_invite", "make_friend_code"]) assert.match(body(f), /get_byte\(bytes, case when i < 6 then i else i \+ 1 end\)/);
});

test("CI runs the second look's SQL, and the readiness check has its row", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.ok(ci.includes("supabase/tests/second_look.sql"));
  assert.match(read("supabase/checks/ready.sql"), /\(25, 'The second look''s fixes \(0022\) are in'/);
});
