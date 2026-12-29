#!/bin/sh
# Apply supabase/migrations that have not run yet, each in one transaction. Run as root on the server.
# Uses the same tracking table as the Supabase CLI. Back up the database first if it holds data.
set -eu
DB=$(docker ps --format '{{.Names}} {{.Image}}' | awk '$2 ~ /^f09reach-db:/ {print $1}')
[ -n "$DB" ] || { echo "f09reach database is not running"; exit 1; }
sql() { docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql -c "create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);"
for f in /opt/f09reach/src/supabase/migrations/*.sql; do
  b=$(basename "$f" .sql); v=${b%%_*}; n=${b#*_}
  [ -z "$(sql -At -c "select 1 from supabase_migrations.schema_migrations where version='$v'")" ] || continue
  { cat "$f"; echo; echo "insert into supabase_migrations.schema_migrations (version, name) values ('$v', '$n');"; } | sql -1 -f -
  echo "applied $b"
done
# pg_cron resumes interrupted runs through the gateway. The secret goes in by stdin, never on a command line.
. /opt/f09reach/.env
sql <<SQL
delete from vault.secrets where name in ('project_url', 'cron_secret');
select 'ok' from (select vault.create_secret('http://gateway:8080', 'project_url'), vault.create_secret('$INTERNAL_AGENT_TICK_SECRET', 'cron_secret')) s \g /dev/null
notify pgrst, 'reload schema';
SQL
echo "migrations and schedule ready"
