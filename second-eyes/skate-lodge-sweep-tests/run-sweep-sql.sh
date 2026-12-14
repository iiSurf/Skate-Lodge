#!/bin/bash
# Runs each sweep_*.sql in a fresh clone of a template DB (stub + migrations 0001-0043, UTC).
# Usage: TEMPLATE=sweep_tmpl PGHOST=... PGUSER=postgres PGTZ=UTC ./run-sweep-sql.sh
# Any "TEST FAILED" / ERROR line = a bug (BUG tests fail on purpose until fixed).
T=${TEMPLATE:-sweep_tmpl}
for f in supabase-tests/sweep_*.sql; do n=v_$(basename $f .sql); dropdb --if-exists $n; createdb -T $T $n
 echo "## $f"; psql -d $n -q -f $f 2>&1 | grep -E "TEST FAILED|ERROR" | cut -c1-250; dropdb $n; done
