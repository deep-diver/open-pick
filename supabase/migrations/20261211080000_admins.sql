-- Admins: the site owner can try features that are still in "preview" on the live site before they are released to everyone.
-- Clients can never grant admin to themselves: the tables below have no insert / update / delete rights for anon or
-- authenticated, only the database owner (SQL editor, migrations, service role) can change them.
--
--   public.admins        one row per admin user id. A signed-in user can read only their own row (RLS).
--   public.admin_emails  private list of emails that become admins automatically the first time that account signs up
--                        with Google (no client access at all). Seed rows with SQL, never from a client:
--                          insert into public.admin_emails (email) values ('someone@example.com');
--                          insert into public.admins (user_id) select id from auth.users where lower(email) = 'someone@example.com';
--   public.is_admin()    true when the caller (auth.uid()) has a row in public.admins.
-- The owner's own address is not stored in this repository; it was seeded on the live project with the SQL above.

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.admins is 'Admin users (preview features on open-pick x). Written only by the database owner.';

create table if not exists public.admin_emails (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
comment on table public.admin_emails is 'Emails that become admins when that Google account signs up. No client access.';

alter table public.admins enable row level security;
alter table public.admins force row level security;
alter table public.admin_emails enable row level security;
alter table public.admin_emails force row level security;

revoke all on public.admins from anon, authenticated, public;
revoke all on public.admin_emails from anon, authenticated, public;
grant select on public.admins to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admins' and policyname = 'admins_select_own') then
    create policy admins_select_own on public.admins
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- is_admin(): used by the client (rpc) and usable in RLS policies / other functions
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- a listed email becomes admin automatically when that account is created through Google (verified by Google)
create or replace function public.admin_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null
     and new.email_confirmed_at is not null
     and coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
     and exists (select 1 from public.admin_emails e where e.email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function public.admin_on_signup() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'admin_on_signup_trg') then
    create trigger admin_on_signup_trg
      after insert on auth.users
      for each row execute function public.admin_on_signup();
  end if;
end $$;
