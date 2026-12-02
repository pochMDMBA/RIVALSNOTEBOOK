-- RIVALSNOTEBOOK v13.84: public Synergy and Counterpicker notebook submissions.
-- Run this in the SAME Supabase project configured by the website.

create table if not exists public.community_matchups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  content_type text not null check (content_type in ('synergy','counter_tip')),
  source_id text not null,
  payload jsonb not null default '{}'::jsonb,
  submitted_by_name text not null default 'Community member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, content_type, source_id)
);

create index if not exists community_matchups_type_created_idx
  on public.community_matchups(content_type, created_at desc);

alter table public.community_matchups enable row level security;
drop policy if exists "Community matchups are publicly readable" on public.community_matchups;
create policy "Community matchups are publicly readable" on public.community_matchups
  for select to anon, authenticated using (true);
drop policy if exists "Members can publish their own matchups" on public.community_matchups;
create policy "Members can publish their own matchups" on public.community_matchups
  for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "Members can update their own matchups" on public.community_matchups;
create policy "Members can update their own matchups" on public.community_matchups
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "Members can delete their own matchups" on public.community_matchups;
create policy "Members can delete their own matchups" on public.community_matchups
  for delete to authenticated using (owner_id = auth.uid());

revoke all on public.community_matchups from anon, authenticated;
grant select on public.community_matchups to anon, authenticated;
grant insert on public.community_matchups to authenticated;
grant update, delete on public.community_matchups to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public'
      and tablename='community_matchups'
  ) then
    alter publication supabase_realtime add table public.community_matchups;
  end if;
end $$;

notify pgrst, 'reload schema';
