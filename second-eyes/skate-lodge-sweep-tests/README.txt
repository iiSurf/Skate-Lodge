Copy tests/* to app/tests/ and supabase-tests/* to app/supabase/tests/.
Node: node --test tests/sweep-*.test.js   (tests named "BUG:" fail on purpose until the bug is fixed)
SQL: run-sweep-sql.sh (needs a template database built from the CI stub + migrations, UTC).
Passing tests (sweep_08_cheats, sweep_09_social, sweep_10_clubs_rules, sweep_12_edges, sweep_17_catalog, sweep-18 node) are regression guards.
New sweep_*.sql files are not yet in the CI list in .github/workflows/ci.yml.
