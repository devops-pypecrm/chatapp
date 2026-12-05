#!/usr/bin/env bash
# Renders livekit.yaml + .env into livekit.rendered.yaml (no secrets in git), then starts the stack.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
: "${LIVEKIT_API_KEY:?run ./generate-keys.sh first}" "${LIVEKIT_API_SECRET:?}" "${TURN_DOMAIN:?}" "${LIVEKIT_DOMAIN:?}" "${PUBLIC_IP:?}"
mkdir -p certs
envsubst '${LIVEKIT_API_KEY} ${LIVEKIT_API_SECRET} ${TURN_DOMAIN}' < livekit.yaml > livekit.rendered.yaml
chmod 600 livekit.rendered.yaml
docker compose up -d
