#!/usr/bin/env bash
# Puts P90 Sync on your own Cloudflare account. Run it on your Mac: ./setup.sh
# After making the Google sign-in (README step 2): ./setup.sh google
set -euo pipefail
cd "$(dirname "$0")"

put() { npx wrangler secret put "$1"; }

if [[ "${1:-}" == "google" || "${1:-}" == "strava" ]]; then
  name=$(echo "$1" | tr '[:lower:]' '[:upper:]')
  echo "Paste the $1 client ID, then the client secret. They go straight to Cloudflare and are not saved here."
  put "${name}_CLIENT_ID"
  put "${name}_CLIENT_SECRET"
  echo "Done. In P90 open More, Your data, and press Link."
  exit 0
fi

npm ci
npx wrangler whoami | grep -q "You are logged in" || npx wrangler login

new_kv() {
  local id
  id=$(npx wrangler kv namespace create "$1" 2>&1 | grep -Eo '"id": *"[0-9a-f]{32}"' | grep -Eo '[0-9a-f]{32}' | head -1)
  [[ -n "$id" ]] || { echo "Cloudflare did not create the $1 storage. Run: npx wrangler kv namespace list"; exit 1; }
  echo "$id"
}
if grep -q REPLACE_WITH wrangler.jsonc; then
  store=$(new_kv p85-store)
  oauth=$(new_kv p85-oauth)
  sed -i.bak "s/REPLACE_WITH_STORE_ID/$store/; s/REPLACE_WITH_OAUTH_KV_ID/$oauth/" wrangler.jsonc && rm wrangler.jsonc.bak
fi

npx wrangler deploy
if ! npx wrangler secret list | grep -q APP_KEY; then
  key=$(openssl rand -hex 24)
  printf '%s' "$key" | npx wrangler secret put APP_KEY
  echo
  echo "Your key (put it in your password manager, it is shown once):"
  echo "  $key"
fi
echo
echo "The address above that ends in workers.dev is your server. Next: README step 2."
