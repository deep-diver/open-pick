-- vault.decrypted_secrets has its own "secret" column, which shadowed the parameter; compare against $1.
create or replace function public.digest_cron_ok(secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets d
    where d.name = 'digest_cron_secret' and $1 is not null and length($1) = 64 and d.decrypted_secret = $1
  );
$$;
revoke execute on function public.digest_cron_ok(text) from public, anon, authenticated;
grant execute on function public.digest_cron_ok(text) to service_role;
