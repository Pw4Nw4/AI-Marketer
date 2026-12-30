#!/bin/sh
# Build and release what is in /opt/f09reach/src with the tag in /opt/f09reach/TAG, at the address in
# /opt/f09reach/HOST (just the name, no https://). Run as root on the server.
set -eu
cd /opt/f09reach/src; TAG=$(cat ../TAG); HOST=$(cat ../HOST); mkdir -p ../logs
URL=https://$HOST
ANON=$(sed -n 's/^SUPABASE_ANON_KEY=//p' ../.env)
docker build -q -t f09reach-db:17.6.1.136 -f deploy/db.Dockerfile deploy >/dev/null
docker build -q -t "f09reach-gateway:$TAG" -f deploy/gateway.Dockerfile deploy >/dev/null
docker build -t "f09reach-web:$TAG" -f deploy/Dockerfile --build-arg NEXT_PUBLIC_SUPABASE_URL=$URL --build-arg NEXT_PUBLIC_APP_URL=$URL \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON" . >../logs/web.log 2>&1 || { tail -25 ../logs/web.log; exit 1; }
sed "s/__TAG__/$TAG/; s/__HOST__/$HOST/" deploy/compose.yaml > ../compose.yaml
sed "s/__HOST__/$HOST/" deploy/coolify-service.php > ../coolify-service.php

trap 'docker exec -u 0 coolify rm -f /tmp/f09reach.env /tmp/f09reach-compose.yaml /tmp/f09reach.php' EXIT
put() { docker exec -i coolify sh -c "umask 077; cat > $1" < "$2"; }
put /tmp/f09reach-compose.yaml ../compose.yaml
put /tmp/f09reach.env ../.env
put /tmp/f09reach.php ../coolify-service.php
docker exec coolify php artisan tinker --execute="require '/tmp/f09reach.php';" 2>&1 | grep -E 'OUT|rror|xception' | cut -c1-900

i=0
until docker ps --format '{{.Image}} {{.Status}}' | grep -q "^f09reach-web:$TAG .*(healthy)"; do
  i=$((i+1)); [ $i -lt 40 ] || { echo "web did not become healthy"; exit 1; }; sleep 3
done
sh deploy/migrate.sh
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep -E 'f09reach|gotrue:v2.200|postgrest:v14'
