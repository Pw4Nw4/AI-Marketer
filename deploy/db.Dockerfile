# Supabase Postgres. These scripts run only on an empty volume.
FROM supabase/postgres:17.6.1.136
COPY roles.sql /docker-entrypoint-initdb.d/init-scripts/99-roles.sql
COPY privileges.sql /docker-entrypoint-initdb.d/migrations/99-privileges.sql
