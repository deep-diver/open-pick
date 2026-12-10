-- Daily update email: one row per signed-in user, written when they answer the one-time consent prompt.
-- Opt-in only (opted_in defaults to false). Users read and change only their own row, and only
-- opted_in and lang; consent timestamps, the unsubscribe token and last_sent_at are set on the server.
create table public.email_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  opted_in boolean not null default false,
  lang text not null default 'ko' check (lang in ('ko', 'en')),
  consent_answered_at timestamptz not null default now(),
  opted_in_at timestamptz,
  opted_out_at timestamptz,
  unsubscribe_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.email_prefs is 'Opt-in for the open-pick daily update email. One row per user; RLS: own row only.';

-- the daily sender reads only opted-in rows
create index email_prefs_opted_in_idx on public.email_prefs (user_id) where opted_in;

-- server-side stamps: clients cannot forge consent times, tokens or send times
create function public.email_prefs_stamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.consent_answered_at := now();
    new.opted_in_at := case when new.opted_in then now() end;
    new.opted_out_at := case when new.opted_in then null else now() end;
    new.last_sent_at := null;
  elsif new.opted_in is distinct from old.opted_in then
    if new.opted_in then new.opted_in_at := now(); else new.opted_out_at := now(); end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.email_prefs_stamp() from public, anon, authenticated;

create trigger email_prefs_stamp
before insert or update on public.email_prefs
for each row execute function public.email_prefs_stamp();

alter table public.email_prefs enable row level security;

create policy "email_prefs: read own row" on public.email_prefs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "email_prefs: insert own row" on public.email_prefs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "email_prefs: update own row" on public.email_prefs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- column-level grants: the browser may only write opted_in and lang (no delete, nothing for anon)
revoke all on table public.email_prefs from anon, authenticated;
grant select on table public.email_prefs to authenticated;
grant insert (user_id, opted_in, lang) on table public.email_prefs to authenticated;
grant update (opted_in, lang) on table public.email_prefs to authenticated;
grant all on table public.email_prefs to service_role;

-- shared secret between pg_cron and the daily-digest Edge Function (value is generated here and never shown)
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'digest_cron_secret', 'pg_cron -> daily-digest Edge Function');

-- the Edge Function checks the header against the vault value; only service_role may call this
create function public.digest_cron_ok(secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'digest_cron_secret' and secret is not null and length(secret) = 64 and decrypted_secret = secret
  );
$$;

revoke all on function public.digest_cron_ok(text) from public, anon, authenticated;
grant execute on function public.digest_cron_ok(text) to service_role;
