# Self-hosted deployment (F09 internal Coolify)

One Coolify service, five containers: `gateway` (nginx, the only one with an address), `web` (this app), `auth` and `rest` (Supabase sign-in and data API), `db` (Supabase Postgres). No Supabase cloud project is involved.

`pg_cron` in the database calls the gateway every 5 minutes to resume interrupted agent runs. This replaces the `agent-tick` Edge Function, which is only needed on Supabase cloud.

## First install and updates

On the admin PC, from the repo root, after committing (over SSH, root through sudo):

1. `git -c core.autocrlf=false -c core.eol=lf archive --format=tar HEAD`, unpacked into an emptied `/opt/f09reach/src`. Write the short commit to `/opt/f09reach/TAG`, and on the first install the app's address (just the name) to `/opt/f09reach/HOST`.
2. First install only: `sudo sh /opt/f09reach/src/deploy/make-env.sh` generates `/opt/f09reach/.env`.
3. Updates only: back up the database (`pg_dump` from the `db` container).
4. `sudo sh /opt/f09reach/src/deploy/release.sh` builds the images, creates or updates the Coolify service, and applies new migrations.

After the first install, Coolify's environment variables are the live settings; `.env` is only read once.
Change a key in Coolify and use **Restart**, not "pull latest": the images exist only on the server.
