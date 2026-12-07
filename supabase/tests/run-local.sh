#!/usr/bin/env bash
# Runs migrations + seed + SQL assertions against a throw-away local PostgreSQL (needs PostgreSQL 14+ server binaries and root/postgres access).
# It stubs Supabase's `auth` schema and roles, so it checks OUR SQL (credits, RLS, grants) - it is not a substitute for testing on a real Supabase project.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SQL="$HERE/.."
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"; D=/tmp/pgtest; PORT=5433
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
su postgres -c "$BIN/initdb -D $D/data -A trust >/dev/null"
su postgres -c "$BIN/pg_ctl -D $D/data -o '-p $PORT -k /tmp' -l $D/log -w start >/dev/null"
trap 'su postgres -c "$BIN/pg_ctl -D $D/data -m fast stop >/dev/null"' EXIT
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t"; P="$P -d t"
$P -c "create schema extensions;"
$P -f "$HERE/stub.sql"
for f in "$SQL"/migrations/*.sql; do echo "== $f"; $P -f "$f"; done
$P -f "$SQL/seed.sql"; $P -f "$SQL/seed.sql"   # twice: seed must be idempotent
$P -f "$HERE/test.sql"
