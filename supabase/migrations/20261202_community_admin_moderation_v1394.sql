-- RIVALSNOTEBOOK v13.94: Community admin moderation and public-post cleanup.
-- Run this migration in the SAME Supabase project configured by config.js.
-- Admin access is granted only to the verified Supabase Auth account matching the email below.

create or replace function public.is_rn_community_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and lower(coalesce(u.email, '')) = 'pocholoansay@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.is_rn_community_admin() from public, anon;
grant execute on function public.is_rn_community_admin() to authenticated;

-- Keep owner deletion and add admin moderation for public submissions.
alter table public.community_matchups enable row level security;
drop policy if exists "Members can delete their own matchups" on public.community_matchups;
create policy "Members can delete their own matchups" on public.community_matchups
  for delete to authenticated using (owner_id = auth.uid());
drop policy if exists "Community admins can delete any matchup" on public.community_matchups;
create policy "Community admins can delete any matchup" on public.community_matchups
  for delete to authenticated using (public.is_rn_community_admin());
grant delete on public.community_matchups to authenticated;

-- Owners may delete their comments; admins may moderate any Community comment.
alter table public.community_matchup_comments enable row level security;
drop policy if exists "Members can delete their own community matchup comments"
  on public.community_matchup_comments;
create policy "Members can delete their own community matchup comments"
  on public.community_matchup_comments
  for delete to authenticated
  using (owner_id = auth.uid());
drop policy if exists "Community admins can delete any matchup comments"
  on public.community_matchup_comments;
create policy "Community admins can delete any matchup comments"
  on public.community_matchup_comments
  for delete to authenticated
  using (public.is_rn_community_admin());
grant delete on public.community_matchup_comments to authenticated;

-- The ownership lookup returns only the caller's rows, except for the admin account.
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
    and (c.owner_id = auth.uid() or public.is_rn_community_admin());
$$;
revoke all on function public.my_community_matchup_comment_ids(text) from public;
grant execute on function public.my_community_matchup_comment_ids(text) to authenticated;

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
    and (c.owner_id = auth.uid() or public.is_rn_community_admin());
$$;
revoke all on function public.my_community_matchup_comment_ids(text[]) from public;
grant execute on function public.my_community_matchup_comment_ids(text[]) to authenticated;

-- Also remove the public post's canonical discussion and votes when it is deleted.
create or replace function public.cleanup_community_matchup_comments_after_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.community_votes
  where content_type = old.content_type
    and content_id = old.id::text;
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
drop trigger if exists community_matchup_comments_parent_cleanup on public.community_matchups;
create trigger community_matchup_comments_parent_cleanup
  after delete on public.community_matchups
  for each row execute function public.cleanup_community_matchup_comments_after_delete();

notify pgrst, 'reload schema';
