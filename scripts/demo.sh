#!/usr/bin/env bash
# Runs the site in production mode on this Mac and opens it to the internet through a
# Cloudflare Tunnel, for the thesis demo. Web, API and storage share one address:
# scripts/demo-proxy.mjs routes /api, /socket.io and the storage bucket.
#
#   pnpm demo                 a temporary https://….trycloudflare.com link, new on every start
#   DEMO_URL=https://… pnpm demo   a fixed address whose tunnel you run yourself
#
# Ports differ from pnpm dev (3000/4000), so both can run side by side.
set -euo pipefail
cd "$(dirname "$0")/.."

export DEMO_WEB_PORT=${DEMO_WEB_PORT:-3300}
export API_PORT=${DEMO_API_PORT:-4300}
export DEMO_PROXY_PORT=${DEMO_PROXY_PORT:-8300}
LOGS=.demo
mkdir -p "$LOGS"

if [ ! -f .env ]; then
  echo "No .env. Copy .env.example to .env and fill in the keys first." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop, then run pnpm demo again." >&2
  exit 1
fi

PIDS=()
cleanup() {
  for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

echo "1/5 Starting PostgreSQL, Redis and MinIO..."
docker compose up -d --wait
for _ in $(seq 1 30); do
  curl -sf http://localhost:9000/minio/health/live >/dev/null && break
  sleep 1
done

echo "2/5 Building (a few minutes)..."
export NEXT_PUBLIC_API_URL=/api
export API_INTERNAL_URL="http://127.0.0.1:$API_PORT"
pnpm --filter @shirt-design/shared build >"$LOGS/build.log" 2>&1
pnpm --filter api prisma:generate >>"$LOGS/build.log" 2>&1
pnpm --filter api prisma:deploy >>"$LOGS/build.log" 2>&1
# Its own folder, so a running `pnpm dev` (which empties dist/) does not break it.
(cd apps/api && pnpm exec tsc -p tsconfig.build.json --outDir dist-demo \
  --tsBuildInfoFile dist-demo/.tsbuildinfo) >>"$LOGS/build.log" 2>&1
NODE_ENV=production pnpm --filter web build >>"$LOGS/build.log" 2>&1 || {
  echo "Build failed; see $LOGS/build.log" >&2
  exit 1
}

echo "3/5 Opening the tunnel..."
if [ -n "${DEMO_URL:-}" ]; then
  URL=${DEMO_URL%/}
else
  : >"$LOGS/tunnel.log"
  cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$DEMO_PROXY_PORT" \
    >"$LOGS/tunnel.log" 2>&1 &
  PIDS+=($!)
  URL=
  for _ in $(seq 1 60); do
    URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOGS/tunnel.log" | head -1 || true)
    [ -n "$URL" ] && break
    sleep 1
  done
  if [ -z "$URL" ]; then
    echo "The tunnel did not start; see $LOGS/tunnel.log" >&2
    exit 1
  fi
fi

echo "4/5 Starting the API, web and proxy..."
# These win over .env: the API and storage links must name the public address.
export NODE_ENV=production
export WEB_ORIGIN=$URL
export S3_PUBLIC_ENDPOINT=$URL
export SEPAY_WEBHOOK_URL="$URL/api/deposits/sepay/webhook"
# Its own queue, so a running `pnpm dev` never takes the demo's image jobs.
export QUEUE_PREFIX=demo

(cd apps/api && exec node dist-demo/main.js) >"$LOGS/api.log" 2>&1 &
PIDS+=($!)
(cd apps/web && exec pnpm exec next start --port "$DEMO_WEB_PORT") >"$LOGS/web.log" 2>&1 &
PIDS+=($!)
node --env-file=.env scripts/demo-proxy.mjs >"$LOGS/proxy.log" 2>&1 &
PIDS+=($!)

for _ in $(seq 1 60); do
  curl -sf "http://127.0.0.1:$API_PORT/health" >/dev/null &&
    curl -sf -o /dev/null "http://127.0.0.1:$DEMO_WEB_PORT/" && break
  sleep 1
done

echo "5/5 Ready."
echo
echo "  Site:            $URL"
echo "  SePay webhook:   $SEPAY_WEBHOOK_URL"
echo
echo "Set the SePay webhook to the address above when it has changed. Logs are in $LOGS/."
echo "Keep this window open; Ctrl+C stops everything."
wait
