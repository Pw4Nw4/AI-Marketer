#!/bin/sh
# Generate the server's secrets once, into /opt/f09reach/.env (root only). Prints nothing secret.
set -eu
F=/opt/f09reach/.env
[ ! -e "$F" ] || { echo "$F already exists, kept"; exit 0; }
umask 077
b64() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
JWT_SECRET=$(openssl rand -hex 32)
NOW=$(date +%s); EXP=$((NOW + 315360000))
key() {
  body="$(printf '{"alg":"HS256","typ":"JWT"}' | b64).$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$1" "$NOW" "$EXP" | b64)"
  printf '%s.%s' "$body" "$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64)"
}
cat > "$F" <<ENV
REACH_DB_PASSWORD=$(openssl rand -hex 24)
REACH_JWT_SECRET=$JWT_SECRET
REACH_DISABLE_SIGNUP=false
SUPABASE_ANON_KEY=$(key anon)
SUPABASE_SERVICE_ROLE_KEY=$(key service_role)
INTERNAL_AGENT_TICK_SECRET=$(openssl rand -hex 32)
ANTHROPIC_API_KEY=not-set
TAVILY_API_KEY=
SERPER_API_KEY=
ENV
echo "created $F"
