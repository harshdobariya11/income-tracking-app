-- ============================================================================
-- Schedule the daily reminder Edge Function every 15 minutes using pg_cron + pg_net
-- Run this in Supabase SQL Editor AFTER deploying the Edge Function and setting CRON_SECRET.
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Replace <YOUR_PROJECT_REF> and <YOUR_CRON_SECRET> before executing
select cron.schedule(
  'shiftledger-daily-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/send-daily-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<YOUR_CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
