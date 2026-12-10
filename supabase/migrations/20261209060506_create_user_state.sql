-- Sync table: one row per signed-in user, holding that user's marks (interest, bookmark, hidden, seen) and prefs as JSON.
-- Recorded on the live project as 20261209060506 "create_user_state" and 20261209061302 "user_state_raise_size_cap"
-- (the size cap raise is folded in here: 1 MB). This file is idempotent, so running it on the live database changes nothing.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.user_state is 'Per-visitor synced marks (interest, bookmark, hidden) for open-pick x. One row per signed-in user.';

alter table public.user_state enable row level security;
alter table public.user_state force row level security;

revoke all on public.user_state from anon;
revoke all on public.user_state from public;
grant select, insert, update, delete on public.user_state to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_state' and policyname = 'user_state_select_own') then
    create policy user_state_select_own on public.user_state
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_state' and policyname = 'user_state_insert_own') then
    create policy user_state_insert_own on public.user_state
      for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_state' and policyname = 'user_state_update_own') then
    create policy user_state_update_own on public.user_state
      for update to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_state' and policyname = 'user_state_delete_own') then
    create policy user_state_delete_own on public.user_state
      for delete to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- keep updated_at fresh on every write
create or replace function public.user_state_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.user_state_touch() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.user_state'::regclass and tgname = 'user_state_touch_trg') then
    create trigger user_state_touch_trg
      before insert or update on public.user_state
      for each row execute function public.user_state_touch();
  end if;
end $$;

-- cap the payload size (1 MB) so a client cannot store huge blobs; state must be a JSON object
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.user_state'::regclass and conname = 'user_state_state_size') then
    alter table public.user_state add constraint user_state_state_size check (pg_column_size(state) < 1048576);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.user_state'::regclass and conname = 'user_state_state_is_object') then
    alter table public.user_state add constraint user_state_state_is_object check (jsonb_typeof(state) = 'object');
  end if;
end $$;

-- realtime: allow live updates of the user's own row (RLS applies)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_state') then
    alter publication supabase_realtime add table public.user_state;
  end if;
end $$;
