#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${PGDATABASE:?Set PGDATABASE to the database connection string}"
: "${1:?Supply the output file path}"
output=$1
temporary=$(mktemp "$output.partial.XXXXXX")
trap 'rm -f -- "$temporary"' EXIT

# Dump one consistent database snapshot. Default scope includes managed schemas
# such as auth and storage. Fail if the connection cannot read any table.
pg_dump --no-password --format=custom --lock-wait-timeout=30s --file="$temporary"
# Read the entire archive to catch truncated or unreadable data before upload.
pg_restore --file=/dev/null "$temporary"
mv -- "$temporary" "$output"
