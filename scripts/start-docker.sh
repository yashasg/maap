#!/bin/sh
set -e

if [ -z "${SKIP_DB_CHECK:-}" ]; then
  ./maap-server --check-db
  if [ -z "${SKIP_DB_MIGRATION:-}" ]; then
    DATABASE_URL="${DIRECT_DATABASE_URL:-$DATABASE_URL}" ./node_modules/.bin/prisma migrate deploy
  fi
fi

# Next's standalone server binds to $HOSTNAME. Some runtimes (e.g. Podman pods)
# overwrite it with the container hostname, which binds only to the pod IP and
# breaks localhost healthchecks, so force all interfaces here.
case "${MAAP_SERVER:-rust}" in
  node)
    node scripts/update-tracker.js
    node scripts/fetch-font.mjs
    export HOSTNAME=0.0.0.0
    exec node server.js
    ;;
  rust) ;;
  *) echo "MAAP_SERVER must be node or rust" >&2; exit 2 ;;
esac

if [ "${MAAP_NODE_FALLBACK:-0}" = "1" ]; then
  HOSTNAME=127.0.0.1 PORT="${MAAP_NODE_PORT:-3001}" node server.js &
fi

export HOSTNAME=0.0.0.0
exec ./maap-server
