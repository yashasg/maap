#!/bin/bash
# ponytail: single-host Compose deploy script called over IAP SSH by GitHub Actions
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"

tag="${1:-}"
[[ $# == 1 && $tag =~ ^[0-9a-f]{40}$ ]] || { echo "Usage: $0 <40-hex-commit-sha>" >&2; exit 2; }
if [[ -n ${MAAP_TELEMETRY_WEBSITE_ID:-} && ! $MAAP_TELEMETRY_WEBSITE_ID =~ ^[[:xdigit:]]{8}(-[[:xdigit:]]{4}){3}-[[:xdigit:]]{12}$ ]]; then
  echo "Expected a telemetry website UUID" >&2
  exit 2
fi

if [[ ! -f .env ]]; then
  cat > .env <<EOF
UMAMI_IMAGE=ghcr.io/yashasg/umami-td
UMAMI_IMAGE_TAG=${tag}
POSTGRES_PASSWORD=$(openssl rand -hex 32)
APP_SECRET=$(openssl rand -hex 32)
TWO_FACTOR_ENCRYPTION_KEY=$(openssl rand -hex 32)
TUNNEL_TOKEN=${TUNNEL_TOKEN:-pending-cloudflare-tunnel-token}
TD_HOSTNAME=app.ios
TD_TEST_WEBSITE_ID=
TD_ALLOWED_KEYS=
MAAP_TELEMETRY_WEBSITE_ID=${MAAP_TELEMETRY_WEBSITE_ID:-}
EOF
else
  awk -v tag="$tag" -v tunnel="${TUNNEL_TOKEN:-}" '
    BEGIN { updated_tag = 0; updated_tunnel = 0 }
    /^MAAP_LEGACY_TAG=/ { next }
    /^MAAP_TELEMETRY_WEBSITE_ID=/ && "MAAP_TELEMETRY_WEBSITE_ID" in ENVIRON { next }
    /^UMAMI_IMAGE_TAG=/ { print "UMAMI_IMAGE_TAG=" tag; updated_tag = 1; next }
    /^TUNNEL_TOKEN=/ && tunnel != "" { print "TUNNEL_TOKEN=" tunnel; updated_tunnel = 1; next }
    { print }
    END {
      if ("MAAP_TELEMETRY_WEBSITE_ID" in ENVIRON) print "MAAP_TELEMETRY_WEBSITE_ID=" ENVIRON["MAAP_TELEMETRY_WEBSITE_ID"]
      if (!updated_tag) print "UMAMI_IMAGE_TAG=" tag
      if (tunnel != "" && !updated_tunnel) print "TUNNEL_TOKEN=" tunnel
    }
  ' .env > .env.tmp
  chmod 0600 .env.tmp
  mv -f .env.tmp .env
fi
unset TUNNEL_TOKEN
chmod 0600 .env

if [[ -n "${GHCR_TOKEN:-}" ]]; then
  printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "${GHCR_USER:-yashasg}" --password-stdin
  trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
  unset GHCR_TOKEN
fi

# ponytail: reclaim unused SHA-tagged images before backup/pull so the 30 GB root disk cannot hit ENOSPC
docker image prune -af >/dev/null || true

docker compose config --quiet
# Inspect the approved SHA itself. A failed companion pull must never select legacy mode.
release=$(MAAP_LEGACY_TAG="$tag" docker compose config --images | grep ":$tag$" | sort -u)
docker pull "$release"
runtime=$(docker image inspect --format '{{index .Config.Labels "io.maap.runtime"}}' "$release")
if [[ $runtime != rust ]]; then
  docker run --rm --network none "$release" test -f scripts/check-db.js
  cp .env .env.tmp
  printf 'MAAP_LEGACY_TAG=%s\n' "$tag" >> .env.tmp
  mv -f .env.tmp .env
fi
docker compose pull db migrate umami
docker compose up -d --no-recreate --wait --wait-timeout 240 db

# A stopped stack may still have a populated volume. Never skip its backup.
existing=$(docker compose exec -T db psql -XAt -v ON_ERROR_STOP=1 -U umami -d umami \
  -c "SELECT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public')")
[[ $existing == t || $existing == f ]] || { echo "Cannot determine database state" >&2; exit 1; }
if [[ $existing == t ]]; then
  BACKUP_DIR="${BACKUP_DIR:-/var/backups/maap}"
  [[ -d $BACKUP_DIR ]] || mkdir -p -- "$BACKUP_DIR"
  BACKUP_DIR="$BACKUP_DIR" bash ./backup.sh
fi

docker compose up -d --wait --wait-timeout 240 db umami
docker compose exec -T umami curl -fsS --max-time 4 http://127.0.0.1:3000/api/heartbeat >/dev/null

tunnel_token="$(awk -F= '/^TUNNEL_TOKEN=/{sub(/^[^=]*=/, ""); print; exit}' .env)"
if [[ -n $tunnel_token && $tunnel_token != "pending-cloudflare-tunnel-token" ]]; then
  docker compose pull cloudflared
  docker compose up -d --no-deps cloudflared
fi

docker image prune -af >/dev/null
printf 'Deployed %s\n' "$tag"
