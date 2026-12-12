-- Sync table for open-pick /papers: one row per signed-in user, holding that user's paper marks (interest = Like, bookmark = Save,
-- hidden = Dismiss) as the same versioned JSON document the X explore view keeps in public.user_state (see x/sync-core.js).
-- It is a separate table on purpose: the X explore document is rewritten whole by every X client, so paper marks never ride along in it
-- and can never collide with post ids. Additive and idempotent; user_state is not touched.

create table if not exists public.paper_state (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.paper_state is 'Per-visitor synced paper marks (interest, bookmark, hidden) for open-pick /papers. One row per signed-in user.';

alter table public.paper_state enable row level security;
alter table public.paper_state force row level security;

revoke all on public.paper_state from anon;
revoke all on public.paper_state from public;
grant select, insert, update, delete on public.paper_state to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'paper_state' and policyname = 'paper_state_select_own') then
    create policy paper_state_select_own on public.paper_state
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'paper_state' and policyname = 'paper_state_insert_own') then
    create policy paper_state_insert_own on public.paper_state
      for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'paper_state' and policyname = 'paper_state_update_own') then
    create policy paper_state_update_own on public.paper_state
      for update to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'paper_state' and policyname = 'paper_state_delete_own') then
    create policy paper_state_delete_own on public.paper_state
      for delete to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- keep updated_at fresh on every write
create or replace function public.paper_state_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.paper_state_touch() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.paper_state'::regclass and tgname = 'paper_state_touch_trg') then
    create trigger paper_state_touch_trg
      before insert or update on public.paper_state
      for each row execute function public.paper_state_touch();
  end if;
end $$;

-- cap the payload size (1 MB); state must be a JSON object
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.paper_state'::regclass and conname = 'paper_state_state_size') then
    alter table public.paper_state add constraint paper_state_state_size check (pg_column_size(state) < 1048576);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.paper_state'::regclass and conname = 'paper_state_state_is_object') then
    alter table public.paper_state add constraint paper_state_state_is_object check (jsonb_typeof(state) = 'object');
  end if;
end $$;

-- realtime: allow live updates of the user's own row (RLS applies)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'paper_state') then
    alter publication supabase_realtime add table public.paper_state;
  end if;
end $$;
