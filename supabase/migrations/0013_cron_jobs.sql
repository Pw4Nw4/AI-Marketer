-- ────────────────────────────────────────────────────────────────────────────
-- Schedule the agent-tick Edge Function via pg_cron + pg_net.
--
-- The URL and secret are read from Supabase Vault each time the job fires.
-- Until both exist the job does nothing. Add them once, in the SQL editor:
--
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<INTERNAL_AGENT_TICK_SECRET>', 'cron_secret');
--
-- send-tick is deliberately NOT scheduled: email sending is off.
-- ────────────────────────────────────────────────────────────────────────────

-- agent-tick: every 5 minutes
select cron.schedule(
  'agent-tick',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := u.decrypted_secret || '/functions/v1/agent-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || s.decrypted_secret
    ),
    body := '{}'::jsonb
  )
  from vault.decrypted_secrets u, vault.decrypted_secrets s
  where u.name = 'project_url' and s.name = 'cron_secret';
  $$
);
