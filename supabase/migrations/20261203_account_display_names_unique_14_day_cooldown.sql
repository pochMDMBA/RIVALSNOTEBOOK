-- RIVALSNOTEBOOK v14.05: account-owned unique display names.
-- The matching migration has been applied to the connected production Supabase project.

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  display_name_normalized text not null,
  display_name_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_display_name_length
    check (char_length(display_name) between 1 and 48),
  constraint user_profiles_display_name_normalized_key
    unique (display_name_normalized)
);

alter table public.user_profiles enable row level security;
drop policy if exists "Users can read their own profile" on public.user_profiles;
create policy "Users can read their own profile"
  on public.user_profiles for select to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_profiles from anon, authenticated;
grant select on public.user_profiles to authenticated;

insert into public.user_profiles
  (user_id, display_name, display_name_normalized, display_name_changed_at)
select
  u.id,
  left(
    regexp_replace(
      btrim(coalesce(nullif(u.raw_user_meta_data->>'display_name',''), split_part(u.email,'@',1), 'Player')),
      '[[:space:]]+', ' ', 'g'
    ), 48
  ),
  lower(
    regexp_replace(
      btrim(coalesce(nullif(u.raw_user_meta_data->>'display_name',''), split_part(u.email,'@',1), 'Player')),
      '[[:space:]]+', ' ', 'g'
    )
  ),
  coalesce(u.created_at, now())
from auth.users u
on conflict (user_id) do nothing;

create or replace function public.rn_normalize_display_name(p_display_name text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select lower(regexp_replace(btrim(coalesce(p_display_name,'')), '[[:space:]]+', ' ', 'g'));
$$;
revoke all on function public.rn_normalize_display_name(text) from public, anon, authenticated;

create or replace function public.is_display_name_available(p_display_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_name text;
  v_normalized text;
begin
  v_name := regexp_replace(btrim(coalesce(p_display_name,'')), '[[:space:]]+', ' ', 'g');
  v_normalized := public.rn_normalize_display_name(v_name);
  if char_length(v_name) < 1 or char_length(v_name) > 48 then
    return false;
  end if;
  return not exists (
    select 1 from public.user_profiles p
    where p.display_name_normalized = v_normalized
  );
end;
$$;
revoke all on function public.is_display_name_available(text) from public;
grant execute on function public.is_display_name_available(text) to anon, authenticated;

create or replace function public.get_my_display_name()
returns table (
  display_name text,
  changed_at timestamptz,
  next_change_at timestamptz,
  can_change boolean
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    p.display_name,
    p.display_name_changed_at,
    p.display_name_changed_at + interval '14 days',
    p.display_name_changed_at + interval '14 days' <= now()
  from public.user_profiles p
  where p.user_id = auth.uid();
$$;
revoke all on function public.get_my_display_name() from public, anon;
grant execute on function public.get_my_display_name() to authenticated;

create or replace function public.set_my_display_name(p_display_name text)
returns table (
  display_name text,
  changed_at timestamptz,
  next_change_at timestamptz,
  can_change boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text;
  v_normalized text;
  v_profile public.user_profiles%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in before changing your display name';
  end if;

  v_name := regexp_replace(btrim(coalesce(p_display_name,'')), '[[:space:]]+', ' ', 'g');
  v_normalized := public.rn_normalize_display_name(v_name);
  if char_length(v_name) < 1 or char_length(v_name) > 48 then
    raise exception 'Display names must be between 1 and 48 characters';
  end if;

  select * into v_profile
  from public.user_profiles
  where user_id = v_user_id
  for update;

  if not found then
    raise exception 'Your account profile is not ready. Sign out and sign in again.';
  end if;

  if v_profile.display_name_normalized <> v_normalized then
    if v_profile.display_name_changed_at + interval '14 days' > now() then
      raise exception 'You can change your display name again on %',
        to_char(v_profile.display_name_changed_at + interval '14 days', 'Mon DD, YYYY');
    end if;

    update public.user_profiles p
    set display_name = v_name,
        display_name_normalized = v_normalized,
        display_name_changed_at = now(),
        updated_at = now()
    where p.user_id = v_user_id
    returning * into v_profile;
  end if;

  return query select
    v_profile.display_name,
    v_profile.display_name_changed_at,
    v_profile.display_name_changed_at + interval '14 days',
    v_profile.display_name_changed_at + interval '14 days' <= now();
exception
  when unique_violation then
    raise exception 'That display name is already taken. Choose another name.';
end;
$$;
revoke all on function public.set_my_display_name(text) from public, anon;
grant execute on function public.set_my_display_name(text) to authenticated;

create or replace function public.rn_handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_name text;
  v_normalized text;
begin
  v_name := regexp_replace(
    btrim(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1), 'Player')),
    '[[:space:]]+', ' ', 'g'
  );
  if v_name = '' then
    v_name := 'Player-' || left(new.id::text, 8);
  end if;
  v_name := left(v_name, 48);
  v_normalized := public.rn_normalize_display_name(v_name);

  insert into public.user_profiles
    (user_id, display_name, display_name_normalized, display_name_changed_at)
  values
    (new.id, v_name, v_normalized, coalesce(new.created_at, now()))
  on conflict (user_id) do nothing;

  return new;
exception
  when unique_violation then
    raise exception 'That display name is already taken. Choose another name.';
end;
$$;
revoke all on function public.rn_handle_new_user_profile() from public, anon, authenticated;
drop trigger if exists rn_create_user_profile on auth.users;
create trigger rn_create_user_profile
  after insert on auth.users
  for each row execute function public.rn_handle_new_user_profile();

update public.community_matchups cm
set submitted_by_name = p.display_name,
    updated_at = now()
from public.user_profiles p
where cm.owner_id = p.user_id
  and cm.submitted_by_name is distinct from p.display_name;

update public.community_matchup_comments cc
set author_name = p.display_name
from public.user_profiles p
where cc.owner_id = p.user_id
  and cc.author_name is distinct from p.display_name;

notify pgrst, 'reload schema';
