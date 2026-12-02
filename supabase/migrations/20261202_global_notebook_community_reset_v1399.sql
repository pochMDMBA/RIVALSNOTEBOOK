-- RIVALSNOTEBOOK v13.99: global Counterpicker / Synergy notebook reset.
-- Run once in the SQL Editor of the SAME Supabase project configured by config.js.
--
-- Preserves:
--   * Official in-game Team-Ups (canonical r11-b## records only)
--   * My Groups, Group Counter Rules, Group Synergy Rules, saved Plays,
--     shared Playbooks, accounts, and Community Groups.
--
-- Clears:
--   * Counterpicker and non-official Synergy records in every private account workspace
--   * Every published Community Counterpicker / Synergy submission
--   * All comments and votes attached to those card directories

begin;

do $$
declare
  v_workspaces integer := 0;
  v_community_submissions integer := 0;
  v_community_comments integer := 0;
  v_card_votes integer := 0;
  v_card_vote_totals integer := 0;
begin
  -- Clear private card collections for every account. Official Team-Ups are
  -- retained only when they match the canonical bundled game-data identity.
  update public.user_workspaces as w
  set data = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          coalesce(w.data, '{}'::jsonb),
          '{counterTips}',
          '[]'::jsonb,
          true
        ),
        '{combos}',
        coalesce(
          (
            select jsonb_agg(entry.item order by entry.ordinality)
            from jsonb_array_elements(
              case
                when jsonb_typeof(w.data->'combos') = 'array'
                  then w.data->'combos'
                else '[]'::jsonb
              end
            ) with ordinality as entry(item, ordinality)
            where entry.item->>'id' ~ '^r11-b[0-9]+$'
              and entry.item->'official' = 'true'::jsonb
              and lower(coalesce(entry.item->>'source', '')) =
                  'marvel rivals official team-up page'
          ),
          '[]'::jsonb
        ),
        true
      ),
      '{deletedCounterTipIds}',
      '[]'::jsonb,
      true
    ),
    '{deletedComboIds}',
    '[]'::jsonb,
    true
  ),
  updated_at = now();

  get diagnostics v_workspaces = row_count;

  -- Delete all user-published Synergy and Counterpicker Community cards.
  -- The existing parent-delete trigger also removes linked vote/comment rows
  -- for canonical and legacy thread keys where that migration is installed.
  delete from public.community_matchups;
  get diagnostics v_community_submissions = row_count;

  -- The comments table is dedicated to discussions on these Community cards.
  -- Remove all rows so no orphaned legacy discussion remains.
  delete from public.community_matchup_comments;
  get diagnostics v_community_comments = row_count;

  -- Remove card votes and their public aggregate totals, retaining Group votes.
  delete from public.community_votes
  where content_type in ('counter_tip', 'synergy');
  get diagnostics v_card_votes = row_count;

  delete from public.community_vote_totals
  where content_type in ('counter_tip', 'synergy');
  get diagnostics v_card_vote_totals = row_count;

  raise notice
    'RIVALSNOTEBOOK reset complete. Workspaces updated: %, Community submissions deleted: %, comments deleted: %, card votes deleted: %, card vote totals deleted: %.',
    v_workspaces,
    v_community_submissions,
    v_community_comments,
    v_card_votes,
    v_card_vote_totals;
end
$$;

commit;
