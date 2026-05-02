-- ────────────────────────────────────────────────────────────────────────────
-- Schedule the agent-tick and send-tick Edge Functions via pg_cron.
-- These call the deployed Edge Function URLs using pg_net.
-- Configure your project URL in app.settings.project_url before applying:
--
--   alter database postgres set "app.settings.project_url" = 'https://<ref>.supabase.co';
--   alter database postgres set "app.settings.cron_secret" = '<INTERNAL_AGENT_TICK_SECRET>';
-- ────────────────────────────────────────────────────────────────────────────

-- agent-tick: every 5 minutes
select cron.schedule(
  'agent-tick',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.project_url') || '/functions/v1/agent-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- send-tick: every 1 minute
select cron.schedule(
  'send-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.project_url') || '/functions/v1/send-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
