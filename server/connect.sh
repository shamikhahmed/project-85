#!/usr/bin/env bash
# One guided run: puts your private sync server online and links your Fitbit Air (Google Health).
# Safe to run again. It picks up where it stopped.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n\033[1;32m%s\033[0m\n' "$1"; }
wait_key() { printf '\n   Press Return when that is done. '; read -r _ </dev/tty; }
copy() { printf '%s' "$1" | pbcopy 2>/dev/null || true; }
show() { open "$1" 2>/dev/null || echo "   Open: $1"; }
keep() { security add-generic-password -U -a p85 -s "$1" -w "$2" >/dev/null 2>&1 || true; }
kept() { security find-generic-password -a p85 -s "$1" -w 2>/dev/null || true; }
call() { # method, path. The key goes in through a pipe, never on the command line.
  printf 'header = "Authorization: Bearer %s"\n' "$key" | curl -sS --max-time 60 -K - -X "$1" "$site$2"
}

command -v npx >/dev/null || { echo "Node is missing. Get it from https://nodejs.org, then run this again."; exit 1; }

say "1 of 4  Your private server"
npm ci --silent
who=$(npx wrangler whoami 2>/dev/null || true)
if [[ "$who" != *"You are logged in"* ]]; then
  echo "   Your browser opens Cloudflare. Sign in, or make a free account, and press Allow."
  npx wrangler login
fi
new_kv() { # Finds the storage from an earlier run, or makes it
  local id out
  find_kv() { npx wrangler kv namespace list 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const n=process.argv[1];const m=s.match(/\[\s*(\{[\s\S]*\})?\s*\]/);const x=(m?JSON.parse(m[0]):[]).find(k=>k.title===n);console.log(x?x.id:"")})' "$1" || true; }
  id=$(find_kv "$1")
  if [[ -z "$id" ]]; then
    out=$(npx wrangler kv namespace create "$1" 2>&1) || true
    id=$(find_kv "$1")
  fi
  [[ -n "$id" ]] || { echo "Cloudflare did not make the storage: $out" >&2; exit 1; }
  printf '%s' "$id"
}
if grep -q REPLACE_WITH wrangler.jsonc; then
  store=$(new_kv p85-store)
  oauth=$(new_kv p85-oauth)
  sed -i.bak "s/REPLACE_WITH_STORE_ID/$store/; s/REPLACE_WITH_OAUTH_KV_ID/$oauth/" wrangler.jsonc
  rm -f wrangler.jsonc.bak
fi
echo "   If Cloudflare asks you to pick a workers.dev name, any name is fine."
npx wrangler deploy
site=$(npx wrangler deploy 2>&1 | grep -Eo 'https://[a-z0-9.-]+\.workers\.dev' | head -1) || true
[[ -n "$site" ]] || { echo "The server has no workers.dev address yet. Run this again."; exit 1; }

key=$(kept p85-sync-key)
if [[ -z "$key" ]]; then
  key=$(openssl rand -hex 24)
  printf '%s' "$key" | npx wrangler secret put APP_KEY >/dev/null
  keep p85-sync-key "$key"
fi
echo "   Online at $site"

say "2 of 4  Google's permission"
have=$(npx wrangler secret list 2>/dev/null || true)
if [[ "$have" == *GOOGLE_CLIENT_SECRET* ]]; then
  echo "   Already done."
else
  echo "   Use the Google account your Fitbit Air is on. Six short pages."
  echo
  echo "   a) Make a project called P90 and press Create."
  show "https://console.cloud.google.com/projectcreate"; wait_key
  echo
  echo "   b) Check P90 is picked at the top, then press Enable."
  show "https://console.cloud.google.com/apis/library/health.googleapis.com"; wait_key
  echo
  echo "   c) Press Get started. App name: P90. Your own email, twice. Audience: External. Then Create."
  show "https://console.cloud.google.com/auth/overview"; wait_key
  echo
  g=https://www.googleapis.com/auth/googlehealth
  copy "$g.activity_and_fitness.readonly
$g.health_metrics_and_measurements.readonly
$g.sleep.readonly"
  echo "   d) Press Add or remove scopes. Scroll down to Manually add scopes and paste."
  echo "      The three lines are already copied. They only let it read, never change."
  echo "      Press Add to table, Update, then Save at the bottom of the page."
  show "https://console.cloud.google.com/auth/scopes"; wait_key
  echo
  echo "   e) Press Publish app, so it says In production. You can skip verification: it is only for you."
  echo "      (Left in Testing, Google ends the link every 7 days.)"
  show "https://console.cloud.google.com/auth/audience"; wait_key
  echo
  copy "$site/callback/google"
  echo "   f) Create client. Type: Web application."
  echo "      Under Authorised redirect URIs, press Add and paste. It is already copied:"
  echo "      $site/callback/google"
  echo "      Press Create and leave the box with the ID and secret open."
  show "https://console.cloud.google.com/auth/clients/create"; wait_key
  echo
  echo "   Paste the Client ID, then the Client secret. They go straight to Cloudflare."
  npx wrangler secret put GOOGLE_CLIENT_ID </dev/tty
  npx wrangler secret put GOOGLE_CLIENT_SECRET </dev/tty
  sleep 5
fi

say "3 of 4  Link your Fitbit Air"
linked() { call GET /v1/status | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.exit(JSON.parse(s).google.connected?0:1)}catch{process.exit(1)}})'; }
if linked; then
  echo "   Already linked."
else
  go=$(call POST '/v1/connect?source=google' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).url||"")}catch{}})')
  [[ "$go" == https://accounts.google.com/* ]] || { echo "   The server is still starting. Wait a minute and run this again."; exit 1; }
  echo "   Choose the Google account your Fitbit Air is on and tick every box."
  echo "   Google says the app is not verified, because it is yours alone. Press Advanced, then Continue."
  show "$go"
  for _ in $(seq 1 100); do linked && break; sleep 3; done
  linked || { echo "   Not linked yet. Run this again to retry."; exit 1; }
fi
echo "   Linked. Fetching today, then everything back to your first reading."
call POST '/v1/pull?days=2' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s);for(const n of r.notes||[])console.log("   Note: "+n)}catch{console.log("   Still arriving. It keeps trying every 30 minutes.")}})'

call POST /v1/history >/dev/null || true
last=""
for _ in $(seq 1 60); do
  line=$(call GET /v1/status | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const h=JSON.parse(s).history;console.log(!h?"":h.done?"done "+h.days+" days"+(h.first?", back to "+h.first:"")+(h.problem?". Stopped: "+h.problem:""):h.days+" days so far, looking at "+h.reached)}catch{console.log("")}})') || true
  [[ -n "$line" && "$line" != "$last" ]] && echo "   $line"
  last="$line"
  [[ "$line" == done* ]] && break
  sleep 5
done
[[ "$line" == done* ]] || echo "   Still going. It carries on by itself, even with this window closed."

say "4 of 4  Your iPhone"
copy "$key"
echo "   Open P90 on your phone: More, Your data, Link your sync server."
echo "   Server address:  ${site#https://}"
echo "   Your key:        copied. On your iPhone, press and hold in the box and choose Paste."
echo "   (It is also saved in this Mac's Keychain as p85-sync-key.)"
echo
