-- Daily update email: pg_cron calls the daily-digest Edge Function at 23:00 UTC (08:00 KST).
-- The function checks the x-cron-secret header against the vault secret digest_cron_secret.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'openpick-daily-digest',
  '0 23 * * *',
  $$
  select net.http_post(
    url := 'https://mbubqlrthckqmqmulpfr.supabase.co/functions/v1/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'digest_cron_secret')
    ),
    body := '{"source":"cron"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
