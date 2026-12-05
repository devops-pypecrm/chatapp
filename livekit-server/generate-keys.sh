#!/usr/bin/env bash
# Writes a random API key/secret into .env (only if empty). Prints nothing secret to the terminal.
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || cp .env.example .env
rnd() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
grep -q '^LIVEKIT_API_KEY=.\+' .env || sed -i "s/^LIVEKIT_API_KEY=.*/LIVEKIT_API_KEY=API$(rnd 12)/" .env
grep -q '^LIVEKIT_API_SECRET=.\+' .env || sed -i "s/^LIVEKIT_API_SECRET=.*/LIVEKIT_API_SECRET=$(rnd 43)/" .env
chmod 600 .env
echo "Keys stored in .env. Put the same LIVEKIT_API_KEY / LIVEKIT_API_SECRET into the backend env (see README)."
