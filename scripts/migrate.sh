#!/bin/sh
set -eu

if [ -n "${SKIP_DB_CHECK:-}" ]; then
  echo "Skipping database check and migration."
  exit 0
fi
./maap-server --check-db
if [ -n "${SKIP_DB_MIGRATION:-}" ]; then
  echo "Skipping database migration."
  exit 0
fi
export DATABASE_URL="${DIRECT_DATABASE_URL:-$DATABASE_URL}"
exec ./node_modules/.bin/prisma migrate deploy
