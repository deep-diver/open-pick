-- Community Pick: per-post totals of signed-in users' marks, derived from user_state.
-- One user holds at most one record per post (items is keyed by post id), so one vote per user per post.
-- Un-liked posts are stored as interest=false (a tombstone) and are not counted.
-- Only aggregate numbers leave the function; no user id or per-user data is returned.
create or replace function public.community_pick_counts()
returns table (post_id text, likes integer, saves integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.key as post_id,
    count(*) filter (where e.value -> 'interest' = 'true'::jsonb)::integer as likes,
    count(*) filter (where e.value -> 'bookmark' = 'true'::jsonb)::integer as saves
  from public.user_state s
  cross join lateral jsonb_each(
    case when jsonb_typeof(s.state -> 'items') = 'object' then s.state -> 'items' else '{}'::jsonb end
  ) as e
  where e.key ~ '^[0-9]{5,25}$'
    and jsonb_typeof(e.value) = 'object'
  group by e.key
  having count(*) filter (where e.value -> 'interest' = 'true'::jsonb) > 0
  order by likes desc, e.key desc
  limit 500;
$$;

revoke all on function public.community_pick_counts() from public;
grant execute on function public.community_pick_counts() to anon, authenticated;

comment on function public.community_pick_counts() is 'Community Pick: per-post like and save totals across signed-in users. Aggregate only.';
