#!/usr/bin/env bash
# Runs the database checks against a throwaway local Postgres.
# Needs Postgres 15+ binaries (initdb, pg_ctl, psql).
set -euo pipefail
cd "$(dirname "$0")/.."

BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
TMP=$(mktemp -d)
trap '"$BIN/pg_ctl" -D "$TMP/db" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT

if [ "$(id -u)" = 0 ]; then RUN="runuser -u postgres --"; chown postgres "$TMP"; else RUN=""; fi
$RUN "$BIN/initdb" -D "$TMP/db" -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$TMP/db" -o "-k $TMP -p 54329 -c listen_addresses=''" -l "$TMP/log" start >/dev/null

PSQL="psql -h $TMP -p 54329 -U postgres -q -v ON_ERROR_STOP=1 -d postgres"
$PSQL -f tests/supabase_stubs.sql
for m in supabase/migrations/*.sql; do $PSQL -f "$m"; done
$PSQL -f supabase/migrations/20261202000002_phone_models.sql   # running the models import twice must be safe
$PSQL -f tests/test_repair.sql
