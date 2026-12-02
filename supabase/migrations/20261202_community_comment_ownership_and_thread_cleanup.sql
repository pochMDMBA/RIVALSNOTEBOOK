-- RIVALSNOTEBOOK v13.91: owner-only comment deletion, legacy-thread ownership lookup,
-- and cleanup of comments when the publisher deletes a Community entry.

drop policy if exists "Members can delete their own community matchup comments"
  on public.community_matchup_comments;
create policy "Members can delete their own community matchup comments"
  on public.community_matchup_comments
  for delete to authenticated
  using (owner_id = auth.uid());

grant delete on public.community_matchup_comments to authenticated;

-- Return only the caller's comment IDs for the requested thread. This avoids
-- exposing every comment author's auth user ID to other signed-in members.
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

-- Comments belong to the Community post discussion. Remove canonical and
-- known legacy Synergy/counter keys when the owner deletes the parent entry.
create or replace function public.cleanup_community_matchup_comments_after_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.community_matchup_comments
  where thread_key in (
    'community-matchup:' || old.id::text,
    'synergy:' || old.id::text,
    'synergy:' || old.source_id,
    'counter:' || coalesce(old.payload->>'hero','') || ':' || coalesce(old.payload->>'against','')
  );
  return old;
end;
$$;

drop trigger if exists community_matchup_comments_parent_cleanup
  on public.community_matchups;
create trigger community_matchup_comments_parent_cleanup
  after delete on public.community_matchups
  for each row execute function public.cleanup_community_matchup_comments_after_delete();

notify pgrst, 'reload schema';
