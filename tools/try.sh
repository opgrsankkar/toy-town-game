#!/bin/sh
# Builds the game and runs it for testing on http://127.0.0.1:5188, with a throwaway passphrase.
# DATA=<folder> keeps the games there. NOBUILD=1 skips the build.
set -e
cd "$(dirname "$0")/.."
[ -n "$NOBUILD" ] || tools/box npx vite build >/tmp/tuppenny-build.log 2>&1 || { tail -30 /tmp/tuppenny-build.log; exit 1; }
docker rm -f toytown-try >/dev/null 2>&1 || true
[ -z "$DATA" ] || VOL="-v $DATA:/tmp/data"
docker run -d --rm --name toytown-try --user "$(id -u):$(id -g)" -v "$PWD:/app:ro" $VOL -w /app -p 127.0.0.1:5188:3000 -e TOWN_KEY=only-for-testing -e INSECURE_COOKIE=1 -e DATA_DIR=/tmp/data node:22-alpine node --experimental-strip-types --disable-warning=ExperimentalWarning src/server/index.ts >/dev/null
