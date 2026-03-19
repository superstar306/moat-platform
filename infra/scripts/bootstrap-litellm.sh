#!/usr/bin/env bash
# Creates the gateway identities SENTINEL needs: a service key for the backend and per-user keys with the $50 cap.
# Usage: LITELLM_URL=http://localhost:4000 LITELLM_MASTER_KEY=sk-... infra/scripts/bootstrap-litellm.sh [user@example.com ...]
set -euo pipefail

url="${LITELLM_URL:-http://localhost:4000}"
master="${LITELLM_MASTER_KEY:?set LITELLM_MASTER_KEY}"
budget="${MONTHLY_BUDGET_USD:-50}"

call() { curl -fsS -X POST "$url$1" -H "authorization: Bearer $master" -H 'content-type: application/json' -d "$2"; }

echo "Backend service key (no per-key cap; per-user spend is tracked via the user field)"
call /key/generate '{"key_alias":"sentinel-backend","models":["solve","explain","score","narrate","tts"],"metadata":{"owner":"sentinel-backend"}}' \
  | python3 -c 'import json,sys; print("LITELLM_API_KEY=" + json.load(sys.stdin)["key"])'

for email in "$@"; do
  echo "User ${email}: \$${budget}/month"
  call /user/new "{\"user_id\":\"${email}\",\"user_email\":\"${email}\",\"max_budget\":${budget},\"budget_duration\":\"30d\",\"models\":[\"solve\",\"explain\",\"score\",\"narrate\",\"tts\"]}" >/dev/null
done

echo "System user for automated triage"
call /user/new '{"user_id":"system:ticket-engine","max_budget":150,"budget_duration":"30d","models":["score"]}' >/dev/null || true
echo "Done."
