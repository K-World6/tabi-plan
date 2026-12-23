#!/bin/bash
# 手元の PostgreSQL に作り直してから、権限と動きを確かめる
set -e
cd "$(dirname "$0")/../.."
export PGHOST=${PGHOST:-/tmp/tabi-pg} PGPORT=${PGPORT:-54329} PGUSER=${PGUSER:-postgres}
DB=${1:-tabi_test}
psql -qX -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
for f in test/db/supabase_stub.sql supabase/migrations/*.sql; do psql -qX -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
[ -n "$2" ] || psql -qXAt -v ON_ERROR_STOP=1 -d "$DB" -f test/db/rules.sql
