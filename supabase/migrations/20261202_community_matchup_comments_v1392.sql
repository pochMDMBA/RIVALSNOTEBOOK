-- RIVALSNOTEBOOK v13.92: owner-only comment deletion and batched ownership lookup.
-- Run this in the SAME Supabase project connected to the deployed website.
-- The community_matchup_comments table must already exist (v13.88+ schema).

alter table public.community_matchup_comments enable row level security;

drop policy if exists "Members can delete their own community matchup comments"
  on public.community_matchup_comments;
create policy "Members can delete their own community matchup comments"
  on public.community_matchup_comments
  for delete to authenticated
  using (owner_id = auth.uid());

grant delete on public.community_matchup_comments to authenticated;

-- Preserve the single-thread function for older clients.
create or replace function public.my_community_matchup_comment_ids(p_thread_key text)
returns table(comment_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id
  from public.community_matchup_comments c
  where c.thread_key = p_thread_key
    and c.owner_id = auth.uid();
$$;

revoke all on function public.my_community_matchup_comment_ids(text) from public;
grant execute on function public.my_community_matchup_comment_ids(text) to authenticated;

-- One secure ownership lookup supports cards composed from multiple Community posts.
create or replace function public.my_community_matchup_comment_ids(p_thread_keys text[])
returns table(comment_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id
  from public.community_matchup_comments c
  where c.thread_key = any(coalesce(p_thread_keys, array[]::text[]))
    and c.owner_id = auth.uid();
$$;

revoke all on function public.my_community_matchup_comment_ids(text[]) from public;
grant execute on function public.my_community_matchup_comment_ids(text[]) to authenticated;

notify pgrst, 'reload schema';
