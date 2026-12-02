-- ============================================================================
-- Schedule `send-daily-reminders` Edge Function every 15 minutes via pg_cron
-- Run in Supabase SQL Editor AFTER deploying the Edge Function & setting secrets
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Replace <PROJECT_REF> and <YOUR_CRON_SECRET> before executing:
select cron.schedule(
  'daily-income-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-daily-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<YOUR_CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
