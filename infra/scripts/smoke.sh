#!/usr/bin/env bash
# End-to-end smoke test against a running stack (local compose or a deployed environment).
# Usage: BACKEND_URL=http://localhost:3100 LITELLM_URL=http://localhost:4000 LITELLM_MASTER_KEY=... WEBHOOK_SECRET=... infra/scripts/smoke.sh
set -euo pipefail

backend="${BACKEND_URL:-http://localhost:3100}"
litellm="${LITELLM_URL:-http://localhost:4000}"
secret="${WEBHOOK_SECRET:?set WEBHOOK_SECRET}"

echo "1. backend health";  curl -fsS "$backend/health" | grep -q '"ok"'
echo "2. gateway liveness"; curl -fsS "$litellm/health/liveliness" >/dev/null
echo "3. unsigned webhook is rejected"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$backend/webhooks/datadog" -H 'content-type: application/json' -d '{}')
[ "$code" = "401" ] || { echo "expected 401, got $code"; exit 1; }

echo "4. signed incident flows through scoring"
body='{"id":"smoke-1","monitor":"smoke","service":"smoke","node":"infra","severity":"low","message":"GET /healthz returned 503","logs":[],"occurredAt":"2026-10-02T08:00:00.000Z","owner":{"name":"Smoke","email":"smoke@example.com"}}'
sig=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$secret" -hex | awk '{print $NF}')
curl -fsS -X POST "$backend/webhooks/datadog" -H 'content-type: application/json' -H "x-sentinel-signature: $sig" -d "$body" | grep -q 'suppressed'

echo "Smoke test passed."
