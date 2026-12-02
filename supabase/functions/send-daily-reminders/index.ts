// Supabase Edge Function: send-daily-reminders
// Invoked every 15 minutes via pg_cron + pg_net.
// Checks users whose Melbourne reminder time has arrived and who haven't logged income today.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import webpush from 'npm:web-push@3.6.7';

const MELBOURNE_TZ = 'Australia/Melbourne';

function getMelbourneDateAndTime(now = new Date()): { dateISO: string; timeHHMMSS: string } {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: MELBOURNE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    dateISO: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMMSS: `${hour}:${get('minute')}:${get('second')}`,
  };
}

Deno.serve(async (req) => {
  // Verify shared cron secret so random callers cannot trigger notifications
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret && req.headers.get('x-cron-secret') !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')!;
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')!;
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:you@example.com';

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { dateISO: melbourneToday, timeHHMMSS: melbourneNow } = getMelbourneDateAndTime();

  // Fetch users with reminders enabled whose reminder_time <= now and not yet processed today
  const { data: candidates, error: settingsErr } = await supabase
    .from('user_settings')
    .select('user_id, reminder_time, last_reminded_date')
    .eq('reminder_enabled', true)
    .lte('reminder_time', melbourneNow)
    .or(`last_reminded_date.is.null,last_reminded_date.lt.${melbourneToday}`);

  if (settingsErr) {
    return new Response(JSON.stringify({ error: settingsErr.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let sentCount = 0;
  let skippedLoggedCount = 0;

  for (const row of candidates ?? []) {
    const userId = row.user_id as string;

    // Skip reminder if the user already logged at least one income entry today
    const { count, error: txErr } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('type', 'income')
      .eq('transaction_date', melbourneToday);

    if (txErr) continue;

    if ((count ?? 0) > 0) {
      skippedLoggedCount += 1;
      await supabase
        .from('user_settings')
        .update({ last_reminded_date: melbourneToday })
        .eq('user_id', userId);
      continue;
    }

    // Fetch all push subscriptions for this user
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId);

    for (const sub of subs ?? []) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify({
            title: 'Log today’s income 💰',
            body: 'Worked a shift today? Tap to log your earnings in under 20 seconds.',
            url: '/',
          })
        );
        sentCount += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        // Clean up expired or revoked browser subscriptions
        if (statusCode === 404 || statusCode === 410) {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        }
      }
    }

    await supabase
      .from('user_settings')
      .update({ last_reminded_date: melbourneToday })
      .eq('user_id', userId);
  }

  return new Response(
    JSON.stringify({
      ok: true,
      melbourneToday,
      melbourneNow,
      sentCount,
      skippedLoggedCount,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
