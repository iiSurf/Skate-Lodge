#!/usr/bin/env bash
# Runs each audit SQL file on its own fresh database (each BUG file stops at its first failure).
# Needs a local Postgres; set PGHOST/PGUSER as usual. Run from app/.
set -u
createdb audit_tmpl
grep -v '^create role' supabase/tests/stub_supabase.sql | psql -q -d audit_tmpl -f - >/dev/null 2>&1 || psql -q -d audit_tmpl -f supabase/tests/stub_supabase.sql >/dev/null
for f in supabase/migrations/*.sql; do psql -q -d audit_tmpl -v ON_ERROR_STOP=1 -f "$f" >/dev/null || exit 1; done
for t in supabase/tests/audit_*.sql; do
  db="a_$(basename "$t" .sql)"; createdb -T audit_tmpl "$db"
  # Some files turn ON_ERROR_STOP off to run every check, so any ERROR line counts as a failure.
  psql -q -d "$db" -v ON_ERROR_STOP=1 -f "$t" >/dev/null 2>/tmp/audit_err; code=$?
  if [ $code -eq 0 ] && ! grep -q ERROR /tmp/audit_err; then echo "pass  $t"; else echo "FAIL  $t:"; grep ERROR /tmp/audit_err | sed 's/^/      /' | cut -c1-220; fi
  dropdb "$db"
done
dropdb audit_tmpl
