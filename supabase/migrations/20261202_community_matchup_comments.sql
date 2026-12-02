-- RIVALSNOTEBOOK v13.88: shared public comments for community Synergy and Counterpicker submissions.
-- Run this in the SAME Supabase project configured by the website.

-- Public comments on community Synergy and Counterpicker submissions.
create table if not exists public.community_matchup_comments (
  id uuid primary key default gen_random_uuid(),
  thread_key text not null check (char_length(thread_key) between 1 and 500),
  owner_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Community member',
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists community_matchup_comments_thread_created_idx
  on public.community_matchup_comments(thread_key, created_at asc);
alter table public.community_matchup_comments enable row level security;
drop policy if exists "Community matchup comments are publicly readable" on public.community_matchup_comments;
create policy "Community matchup comments are publicly readable" on public.community_matchup_comments
  for select to anon, authenticated using (true);
drop policy if exists "Members can post their own community matchup comments" on public.community_matchup_comments;
create policy "Members can post their own community matchup comments" on public.community_matchup_comments
  for insert to authenticated with check (owner_id = auth.uid());
revoke all on public.community_matchup_comments from anon, authenticated;
grant select (id, thread_key, author_name, body, created_at) on public.community_matchup_comments to anon, authenticated;
grant insert (thread_key, owner_id, author_name, body) on public.community_matchup_comments to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public'
      and tablename='community_matchup_comments'
  ) then
    alter publication supabase_realtime add table public.community_matchup_comments;
  end if;
end $$;

notify pgrst, 'reload schema';
