# RIVALSNOTEBOOK

**Current deployment package: v14.27.** Fixes cross-device Supabase initialization by bundling the public project URL and publishable key in the deployed config, so mobile browsers no longer depend on another device’s local storage. Corrects touch drag-and-drop by forwarding finger coordinates to the existing board drop handlers and using a long-press touch bridge for Playbook heroes, abilities, tactical shapes and vision tools. Adds a unified mobile layout for iOS Safari and Android Chrome, plus long-press touch drag-and-drop for hero, skill, group-member, whiteboard, and tactical-shape workflows. The Counterpicker, Synergies, Groups, dialogs, map library and full-screen Playbook now adapt to phone and tablet viewports. Fixes deleted built-in Counterpicker entries reappearing after reload, displays public comments before ownership checks finish, restores legacy Counterpicker discussion threads, and keeps open discussions synchronized between Community and My Notebook. Owner-only comment deletion remains protected by the included Supabase migration. It also integrates My Notebook and public Community tabs directly into the existing Synergies and Counterpicker card areas. The tabs and card content stay hidden until a relevant hero is selected.nd public Community directories for Synergies and Counterpicker, community import / submission actions, display-name attribution and the imported-entry filter. Group rule cards retain a four-column desktop width when fewer than four cards are present.

**v13.30 baseline:** Replaced the six Competitive Domination cover thumbnails with clean crops from the latest unannotated `marvelrivals.gg/maps/` screenshot. All 18 Domination 2D layout URLs and the separate cover/tactical map asset registries are retained. Saved Plays are restricted to one map and its complete Point/Submap plus 2D view set; changing maps from an active saved play prompts to start a new play.

RIVALSNOTEBOOK is the renamed Marvel Rivals counter-pick, synergy, hero-group and tactical whiteboard app. This package adds a Vercel-ready static site and a Supabase backend layer for account sync, shared community votes, public Community Groups, and live collaborative Playbook notebooks.

## Important: what is ready, and what still needs your project

The application code, SQL schema, login UI, private workspace sync, public group and matchup directories, global vote handling, share-link flow and Realtime notebook sync are included. Cross-account services become active after you connect your own Supabase project and deploy this folder to Vercel. I cannot activate a Supabase database or publish a Vercel site without access to your projects and credentials.

The app still works locally without a backend connection. My Groups and app data use browser storage until an account backend is connected.

## 1. Create your Supabase project

1. Create a project in Supabase.
2. Open **SQL Editor** in the Supabase dashboard.
3. Run the full script in `supabase/schema.sql`.
4. In **Integrations → Data API**, copy the Project URL. In **Settings → API Keys**, copy the **publishable key** (or legacy `anon` key). Do not use the `service_role` key.
5. In **Authentication → URL Configuration**, add your Vercel production URL to the allowed redirect URLs. Add your local preview URL too if you plan to test previews.
6. In **Authentication → Providers**, enable Email. For a production public app, configure the SMTP sender and email confirmation settings you want.

The schema enables row-level security. Private workspaces are account-scoped, Community Groups and aggregate vote counts are publicly readable, and individual vote rows are visible only to the account that cast them. Notebook links let authenticated accounts join as editors. Do not disable RLS.

## 1A. Fixing “Could not find the table in the schema cache”

The app depends on the public tables `notebooks`, `community_groups` and `community_matchups` (plus their related tables). A `PGRST205` error means the connected Supabase Data API cannot see the table. The browser cannot safely create database tables itself.

Follow these steps in order. Do not skip the project-match check.

1. **Open the Supabase project used by the live website.** In this package, open `config.js`. Read the `supabaseUrl`, which looks like `https://abcdefghijk.supabase.co`. The part before `.supabase.co` is the project reference. Open that exact project in the Supabase Dashboard. If you use the in-app **SIGN IN → CONNECT SUPABASE PROJECT** settings instead, check the URL saved there as well.
2. **Expose the `public` schema.** In the Supabase Dashboard, open **Integrations → Data API → Settings**. Under **Exposed schemas**, make sure `public` is present, then click **Save**. Depending on the Dashboard layout, this setting may appear under **Project Settings → Data API**. If the Dashboard has an **Exposed tables** list, make sure `notebooks`, `community_groups` and `community_matchups` are enabled too.
3. **Run the full database setup.** Open **SQL Editor → New query** in the same project. Open this package's `supabase/schema.sql`, copy the entire file, paste it into the editor, and click **Run**. Do not run only the last `NOTIFY` line. Wait for the SQL Editor to report success. This script creates `public.notebooks`, `public.community_groups`, `public.community_matchups`, their related tables, RLS policies, grants, triggers and the notebook-join function. It is idempotent and safe to run again.
4. **Verify the tables.** In SQL Editor, create another query, paste the entire contents of `supabase/verify_schema.sql`, and click **Run**. The first result should show a non-NULL name in every table column, especially `notebooks` and `community_groups`. The final block should report that the core tables exist. If either is NULL or the query raises a missing-table error, the schema setup did not finish successfully. Check the SQL Editor's error output from step 3 and run the full script again after correcting the reported issue.
5. **Reload the Data API cache.** Run this as a separate SQL query and click **Run**:

   ```sql
   NOTIFY pgrst, 'reload schema';
   ```

   Supabase documents this statement as the way to refresh PostgREST's schema cache. Wait a few seconds, then refresh RIVALSNOTEBOOK. Sign out and sign in again if the page still displays the earlier error.
6. **If the error remains**, re-check the project reference in `config.js` against the Dashboard project you just updated. Make sure the browser deployment contains the same URL and publishable/anon key for that project. If you changed `config.js`, commit it and redeploy to Vercel. Never paste a `service_role` key into the browser app.

Do not create these tables manually in the Table Editor with a different structure. The app's policies, triggers, grants and collaboration RPC function are also required. A schema-cache reload alone cannot create a missing database table.

## 1B. Enable account-based upvotes and downvotes (v13.37)

After deploying v13.37, open the SQL Editor in the same Supabase project used by `config.js` and run the complete `supabase/migrations/20261126_community_vote_directions.sql` file. This adds an account-owned vote direction, permits net scores below zero, and updates the public score trigger. Existing community votes are preserved as upvotes. New installations already receive the updated structure from `supabase/schema.sql`.

The migration is required for downvotes. Until it is applied, existing upvotes continue to work, while a downvote action asks you to apply the migration.

## 1C. Enable public Synergy and Counterpicker notebooks (v13.84)

For an existing Supabase project, run the complete `supabase/migrations/20261202_community_matchups.sql` file in the SQL Editor. This creates the public `community_matchups` directory with owner-only publishing/editing policies and public read access. Community votes reuse `community_votes` and `community_vote_totals`, so the existing voting migration remains applicable. New installations receive this table from `supabase/schema.sql`.

After applying the migration, refresh the website. In Synergies and Counterpicker, the private notebook has no vote controls; public cards can be upvoted and imported into the local/account workspace. Imported entries can be shown or hidden with **Include Imported from Community**.

## 2. Connect the app to Supabase

Edit `config.js` and fill the values:

```js
window.RIVALSNOTEBOOK_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
};
```

Only the publishable/anon key belongs in this browser file. The database policies in `supabase/schema.sql` protect the data. Never place a service-role key in `config.js`, HTML, JavaScript, or any Vercel public environment variable.

You can also enter the project URL and publishable/anon key from **SIGN IN → CONNECT SUPABASE PROJECT**. That method stores the configuration in the current browser only. Editing `config.js` is the right option for a public Vercel deployment so every visitor receives the same backend configuration.

## 3. Deploy to Vercel

### Dashboard deployment

1. Put this folder in a Git repository.
2. Import the repository into Vercel.
3. Set the project root to this folder if the repository contains other folders.
4. Select **Other** as the framework preset. No build command is required; the site is static HTML, CSS and JavaScript.
5. Deploy.

### Vercel CLI

From this folder, run:

```bash
npm install
npx vercel
npx vercel --prod
```

The included `vercel.json` applies static-site headers and clean URLs. Vercel's standard static deployment serves `index.html` at the project root.

## 4. How the account features work

### Private account workspace

After sign-in, RIVALSNOTEBOOK loads the account's `user_workspaces` record and saves changes back to it. This includes My Groups, counter tips, synergies and saved plays. My Groups are private to their owner under RLS. A new account starts with a clean workspace; the sign-in window offers an explicit **IMPORT THIS DEVICE'S LOCAL DATA** action when local data exists, so one account's private data is never silently copied into another account.

### Community upvotes

Upvotes require an account. Each account can have one vote per content item. The app stores individual votes in `community_votes` and maintains public aggregate totals in `community_vote_totals`. Aggregate counts are readable by everyone, including signed-out visitors, while voter IDs are not exposed through the app's read policy. Realtime updates refresh vote totals while the app is open.

The built-in counter tips and synergies use stable IDs, so their vote totals are shared across all accounts. Custom locally-authored tips and synergies stay in the owner's private workspace until submitted from My Notebook to the public community directory.

### My Groups and Community Groups

- **My Groups** are private to the signed-in account.
- **Community Groups** are publicly readable and sorted by upvotes.
- **Submit to Community** publishes a copy of a private group.
- **Add to My Groups** copies a public group into the signed-in user's private collection.
- Community group votes are one per signed-in account and visible in the public vote count.

### Live collaborative notebooks

Press **COLLABORATE** while signed in and create a share link. Friends open that unique URL, create or sign in to their own accounts, and join the notebook. Notebook membership is recorded in `notebook_members`; edits to the Playbook name and whiteboard objects sync through Supabase Realtime. The shared notebook contains Playbook data only. It does not expose the owner's private My Groups or private account workspace.

The current collaboration layer synchronizes the notebook document state after an app save/action. It is a shared live board with last-save-wins behavior for overlapping edits, not a character-by-character text CRDT like Google Docs. Avoid editing the same object at the exact same time. Users can collaborate in one shared notebook with two or more accounts.

## 5. Quick test checklist

1. Deploy and connect Supabase.
2. Create two accounts using separate browser profiles.
3. On account A, make a private group. Confirm it appears in My Groups.
4. Submit that group. Open Community Groups from account B and confirm it is visible.
5. Upvote from account B. Refresh account A and confirm the count is visible there too.
6. From account A, open Playbook → Collaborate → Create Share Link.
7. Open the link in account B. Confirm B joins and can move or add an object on the board; verify the change appears in account A.
8. Confirm account B cannot see A's private My Groups unless A explicitly submits them to Community Groups.
9. From My Notebook - Synergies and My Notebook - Counterpicker, submit a custom entry. Confirm it appears in the matching Community directory with the submitter display name and an upvote control.
10. Import a public entry into the private notebook. Confirm it remains hidden until Include Imported from Community is checked, and confirm private cards have no vote controls.

## Files

- `index.html` — app interface, Playbook map picker and existing application logic.
- `assets/maps/` — ten full tactical maps and their cover thumbnails in broadly supported JPEG format.
- `map-library.json` — map names, modes, and asset paths.
- `rivalsnotebook.css` — RIVALSNOTEBOOK brand and community styling.
- `rivalsnotebook.js` — Supabase Auth, private data sync, Community Groups, Community Synergies / Counterpicker, votes and collaboration.
- `rn-v1384-notebook-community-matchups.js` — private matchup notebooks, public community cards, imports, submissions and four-column Groups card sizing.
- `config.js` — public Supabase URL and publishable/anon key configuration.
- `supabase/schema.sql` — database tables, RLS policies, triggers, Realtime publication setup and schema-cache reload.
- `supabase/verify_schema.sql` — checks that every required public table exists, then reloads the Data API schema cache.
- `supabase/migrations/20261202_community_matchups.sql` — enables public Synergy and Counterpicker submissions.
- `SUPABASE_SETUP_STEPS.md` — step-by-step troubleshooting for the missing Community Groups / notebooks table error.
- `V13.84_RELEASE_NOTES.md` — this release's notebook, community and Groups layout changes.
- `V6_RELEASE_NOTES.md` — earlier UI, portrait and packaging changes.
- `package.json` — Vercel CLI convenience scripts.
- `vercel.json` — static Vercel deployment configuration.

## Recent interface update

The Playbook pen now has an adjustable 0.5%–5.0% stroke-width control. The selected thickness is saved with each stroke, so older and saved plays retain their own line width when reloaded. A refreshed dark navy / teal interface polish improves the navigation, cards, panels, inputs and board controls.


## Counterpick list improvements

- Every applicable matchup reason is shown directly under its suggested counter hero.
- Each suggested hero can be collapsed or expanded independently to make room for lower-ranked suggestions.
- Matchup labels include the enemy hero portrait beside the `VS` label.
- Counter suggestions and the hero roster use bounded, touch-friendly scroll areas when their lists are long.


## v4: current hero coverage, Pocket Strat layout and Playbook polish

- Expanded built-in counterpick tips by 39 (132 total) and synergies by 29 (162 total). Every one of the 55 heroes is now represented as a suggested counter, a counter target and in at least one community synergy.
- New tips are conservatively tiered and source-labelled. Reddit-informed entries link to player discussions; other gaps are explicitly labelled mechanics-based soft checks rather than being represented as proven counters. New entries start with zero votes.
- Older local and Supabase workspace data merges new built-ins by stable ID, while keeping existing user edits and votes.
- Pocket Strat autogenerated hero tokens are larger, centered and consistently spaced; the notes block is centered and given its own readable area.
- Freehand-arrow and dashed-arrow strokes now meet the triangular arrowhead at its base.
- Active board tools have a stronger selected state. Clear Board removes all board objects, including text and callouts.
- Default pen thickness is 0.5%; explicitly saved per-stroke widths are preserved.
- Hero portrait images across roster, counter suggestions, synergies, groups, and Playbook tokens use centered `object-fit: contain` sizing to avoid clipping.
- See `RESEARCH_NOTES.md` for the full list of additions, evidence labels, caveats and source links.


## v5 Playbook editor update

- Added a screenshot-inspired primary toolbar with active Select, Pen, Eraser, Text, and Image tools.
- Added contextual Type, Color, Opacity, and Thickness controls.
- Rebuilt the tactical shape palette with click-to-place and drag-to-canvas behavior.
- Added editable numeric zoom percentage.
- Fixed text callout save handling so the checkmark creates and persists the callout.
- Improved Pocket Strat auto-layout for hero art and notes in preview and editing.
- Added eraser interaction and extended tactical shape serialization.
- Matched arrow pen shaft termination to the arrowhead base.

The live Supabase project was not changed by this front-end update; no SQL migration is required.


## v5 Playbook editor refresh

- Reorganized the editor into a primary tool row, contextual Type/Color/Opacity/Thickness settings, and a lower shape/stamp palette.
- The Select cursor is active on startup and has a persistent active-state highlight.
- Shapes and tactical stamps can be clicked to place at the canvas center or dragged onto the board at the drop location.
- Added numeric zoom percentage entry.
- Fixed the inline callout editor save action so the checkmark creates and persists text notes.
- Improved Pocket Strat hero-card and note sizing, and retained `layoutRole`, pen, shape, image, and skill metadata during saved-play hydration.
- Set the default pen thickness to 0.5%.

For this front-end update, no new Supabase migration is required. Replace the deployed app files and redeploy through the connected GitHub/Vercel project.


## v6 counter/team layout, portrait framing and sidebar tool fit

- Replaced the Counterpicks roster's left-side `ENEMY TEAM 0/6` tab with a red ENEMY TEAM badge and selection hint, matching the green ALLIED TEAM badge on Synergies. The right-side enemy lineup count remains available beside the lineup.
- Expanded hero-art frames and removed clipping from roster, counter suggestion, Synergy pair and team-lineup portrait wrappers. Hero artwork is centered and scaled with `object-fit: contain`.
- Tightened toolbar icon and settings sizing so primary tools, pen-type buttons, color swatches, sliders and tactical markers stay within their borders in narrow Playbook sidebars.
- Updated the on-screen missing-table guidance and the Supabase setup walkthrough.
- Restored all required static deployment files in the package (`rivalsnotebook.css`, `rivalsnotebook.js`, `config.js`, `package.json`, and `vercel.json`). Earlier v5 ZIP packaging omitted several files referenced by `index.html`; this release includes them.

No new database migration is required if the full `supabase/schema.sql` was already applied. If the Community Groups / notebook table error is still present, follow section 1A and run the full schema against the exact Supabase project configured in `config.js`.


## v8 tactical map library

The Playbook now has a **TACTICAL MAP** picker at the top of the left sidebar. It contains the ten maps supplied in the November 22, 2026 upload: five Convoy maps and five Convergence maps. Each selectable tile uses the matching cover artwork cropped from the supplied map-selection screenshot. Selecting a tile loads the corresponding full annotated tactical map as a fitted whiteboard background.

- Convoy: Yggdrasil Path, Spider-Islands, Midtown, Arakko and Thebes.
- Convergence: Shin-Shibuya, Hall Of Djalia, Central Park, Symbiotic Surface and Heart Of Heaven.
- Domination is intentionally marked as coming soon. Only cover cards appeared in this upload; the full Domination tactical maps have not yet been supplied.

Each saved Playbook stores its selected map using a `mapId` field. The field is retained by local workspace hydration and Supabase notebook snapshots, so shared plays can restore their chosen map. No Supabase schema migration is required because the map ID is part of the existing saved-play JSON.

Map files are stored as `.jpg` in `assets/maps/`; cover thumbnails are `.jpg` in `assets/maps/covers/`. JPEG is used for the bundled map assets for compatibility with static hosting and image-serving pipelines. `map-library.json` lists the metadata and root-absolute asset paths used by the Vercel deployment.


## v10 update

This release embeds every tactical-map JPEG and cover thumbnail directly into `index.html`, so the map picker and board backgrounds do not rely on relative asset paths. The separate `assets/maps/` JPEGs remain included for editing/export. Counterpick and Synergy portrait frames and typography are standardized. Group cards now show heroes by Vanguard, Duelist and Support, with Deadpool shown under all three, and include View Group, Edit and Submit to Community actions.


## v11 update

- Counterpicker and Synergy page columns now use the same two-panel geometry, portrait dimensions (82×104 desktop, 68×88 small screens), and recommendation typography.
- Synergies is the first navigation tab; Counterpicker remains the default landing page.
- Group cards open a full detail view when the card surface is clicked. The view includes applicable Group Synergy Rules and Group Counter Rules with expanded hero combinations.
- Group Synergy Rules are displayed above Group Counter Rules. Group delete control is at the upper-right of each card.
- The Playbook no-map state uses a CSS tactical grid preview instead of an empty image. The Playbook header uses the brand SVG mark.
- Select/Move is the default active whiteboard tool. Pen and eraser are only highlighted when explicitly selected. Multi-selected objects can be dragged together and retain a visible selection outline.
- Deadpool is displayed under Vanguard, Duelist and Support, including the hero dock role filters and group editor role views. No Multi-role filter is shown.
- Default whiteboard zoom is 100%.

No Supabase schema migration is required for these frontend changes. Preserve your existing `config.js` values and Supabase project settings when updating the GitHub repository.


## v12 performance and asset-loading update

- Tactical map metadata is now lightweight; all 10 cover JPEGs and 10 full-map JPEGs are separate files under `assets/maps/` and referenced with root-absolute `/assets/maps/...` URLs. Keep the complete `assets/maps` directory in the Vercel deployment.
- The multi-megabyte Base64 map payload has been removed from the inline JavaScript. Covers are lazy-loaded by the map picker; a full map loads only when selected.
- Supabase JS is dynamically loaded after the page shell has parsed. If the CDN is blocked or slow, the local notebook UI still loads; cloud features show an availability message and can be retried after refreshing.


## Map library and point views (V13.7)

- Existing Convergence overview images remain the **2D** view.
- The uploaded Point A, Point B and Point C screenshots are available as separate selectable views for Central Park, Hall of Djalia, Symbiotic Surface, Heart of Heaven, Shin-Shibuya and Lower Manhattan.
- Lower Manhattan is listed under Convergence and has a hosted cover image. A verified full-map 2D overview was not available for this package, so its 2D option stays disabled while Points A, B and C remain available.
- Map choice and selected point view are saved with the active play and in browser storage.
- User-supplied Point A/B/C screenshots are stored as JPEG files directly under `assets/maps/` beside the established 2D overview images. Flat placement avoids deployment rules that omit nested point-image folders.


## V13.8
See `V13.8_RELEASE_NOTES.md` for the JPEG point-map conversion, group counter rule navigation, consistent Counterpicker hero picker, and Playbook placement/drawing improvements.


## V13.9
See `V13.9_RELEASE_NOTES.md` for the latest changes.


## V13.13

See [V13.13 Release Notes](V13.13_RELEASE_NOTES.md) for deployment-safe embedded Convergence point images and Playbook text styling/editor improvements.


## V13.14

See [V13.14 Release Notes](V13.14_RELEASE_NOTES.md) for the latest Playbook toolbar, themed save actions, Enemy toggle, and editable text-box improvements.


## V13.15

See [V13.15 Release Notes](V13.15_RELEASE_NOTES.md) for bounded Save As controls, compact FILL/BORDER/TEXT controls, reduced Playbook heading spacing, and the corrected Synergies results layout.


## V13.16

See [V13.16 Release Notes](V13.16_RELEASE_NOTES.md) for smaller default hero/enemy tokens, accurate pen-type icons, a green preset swatch, text-box no-fill/no-border options, editable font size, free width/height resizing, and the transparent Recommended Synergies heading.


## V13.17

See [V13.17 Release Notes](V13.17_RELEASE_NOTES.md) for the arrowhead-base connector fix, removed Eraser tool, updated freehand button styling, non-overlapping text font-size controls, and tighter Playbook tool-header spacing.

## V13.18

See [V13.18 Release Notes](V13.18_RELEASE_NOTES.md) for release-time-only arrowheads with exact base connection, simplified live pen previews, and custom text FILL/BORDER color popovers with icon-only no-fill/no-border actions.

## V13.69

See [V13.69 Release Notes](V13.69_RELEASE_NOTES.md) for consolidated text-box controls, character-level text formatting, neutral unmodified hero icons, expanded Group Counter / Synergy Rules, smaller representative previews, and immediate layer reordering.

## V13.70

See [V13.70 Release Notes](V13.70_RELEASE_NOTES.md) for restored independent text-box controls, reliable bold / fill / border editing, neutral default hero icons when no modifier is active, and compact Group Rule previews.

## V13.71

See [V13.71 Release Notes](V13.71_RELEASE_NOTES.md) for Group Rule preview VIEW/HIDE controls, points-only strength labels, visible representative-hero selections on new rule forms, revised editor field order, and removal of the Group Synergy icon and Community badge.


## V13.72 account persistence recovery

The private account workspace is stored in Supabase table `public.user_workspaces`. If the account bar shows **DATABASE SETUP REQUIRED**, run [the focused workspace recovery SQL](supabase/migrations/20261202_user_workspace_recovery.sql) in the same Supabase project configured for the site, then run [the schema verification query](supabase/verify_schema.sql).

The sign-out path now attempts a final cloud save before clearing the signed-in workspace. If that write fails, the browser keeps a per-account recovery copy and restores it at the next sign-in rather than replacing it with an empty workspace. A recovered local copy must be imported after the database is available to become the cloud copy.


## V13.73 interaction and notebook-sharing fixes

- Synergies hero roster hover no longer shifts the hovered hero card, preventing cursor-triggered flicker.
- Community Groups render the same vector icon used in My Groups.
- Shared notebook creation calls the account-aware `create_notebook_for_current_user` Supabase function, which derives the owner from the authenticated session and generates the share token in the database.
- The legacy duplicate DEFAULT appearance button is disabled. The single DEFAULT / CIRCULAR frame toggle remains available.
- The Green Ally placement modifier is now labelled **A**, appears before **E**, and neutral, unmodified hero icons retain a subtle neutral border.

For installations already using Supabase, run [the notebook-creation RPC migration](supabase/migrations/20261202_create_notebook_rpc.sql) in the same project configured for the website. The complete [schema.sql](supabase/schema.sql) also includes the function for new installations.

## V13.99 global notebook and Community reset

- Run [the global notebook / Community reset SQL](supabase/migrations/20261202_global_notebook_community_reset_v1399.sql) once in the SQL Editor of the Supabase project configured by `config.js`.
- The SQL clears every account's private Counterpicker tips and non-official Synergy notebook entries, while retaining only canonical Official Team-Ups in saved workspace data.
- It deletes all published Community Counterpicker / Synergy submissions, their discussion comments, and their upvotes / vote totals.
- My Groups, Group Rules, Community Groups, saved Plays, shared Playbooks, accounts, and other workspace data are preserved.
- The client also performs a one-time local-device reset and ignores pre-reset account backups on each account's first load after this version, preventing old cards from being restored.
- The old bundled player-submitted Counterpicker examples are no longer treated as Community submissions.
- No schema migration is needed beyond running the reset SQL file. This is a one-time destructive content reset and should not be run again after users start adding new entries.

## V13.94 Community voting and moderation

- Published Synergy and Counterpicker entries use the public Community submission UUID as their voting identity. Linked My Notebook cards now display the same public vote count and the signed-in member's upvote state.
- Counterpicker synchronizes the card-level vote and each individual matchup vote with the corresponding Community submission.
- Members can delete their own public submissions from Community and from their linked My Notebook cards. The local My Notebook copy remains in place.
- The verified Supabase Auth account `pocholoansay@gmail.com` is authorized to moderate and delete any Community Synergy or Counterpicker submission and any Community discussion comment. Supabase row-level security enforces this permission.
- Run `supabase/migrations/20261202_community_admin_moderation_v1394.sql` in the SQL Editor of the Supabase project configured in `config.js` to enable admin moderation and the matching owner-deletion policies.

## V13.95 private notebook deletion

- Deleting a Counterpicker tip or Synergy from My Notebook now removes the private entry regardless of whether its public Community submission is still present, has already been deleted, or was never published.
- When a linked public submission still exists, Community cleanup is attempted in the background. A missing public record, RLS denial, or temporary Community connection error no longer blocks the local notebook deletion.
- Public Community deletion remains permission-controlled: the submitter or the verified Community admin can delete the public post. Removing another member's imported copy from My Notebook does not grant public deletion rights.

## V13.96 My Notebook discussion controls and account setup

- Community discussions remain visible in My Notebook, but My Notebook is read-only: comment forms and comment deletion controls are removed there. Members can continue posting and moderating their own comments in the Community tab.
- **DELETE SUBMISSION** appears only in the Community tab. Removing a tip or synergy through **EDIT → DELETE TIP / DELETE SYNERGY** removes only the private My Notebook entry and never deletes its public Community post.
- When no Supabase client is connected, **SIGN IN** and **CREATE ACCOUNT** now open and scroll to **CONNECT SUPABASE PROJECT**, with a clear explanation that the email/password fields are account credentials and the separate Project URL / publishable key configure the backend.
- The repository's `config.js` is intentionally blank by default. A user can connect the current browser using the in-app settings, which are saved to that browser's local storage, or the project owner can configure `config.js` for deployment-wide defaults.


## V14.21 Playbook interface and map previews

- Removed the central instructional overlay from the Playbook board.
- Added a visible trash drop target at the lower-right of the whiteboard panel. Drag one item or a selected group onto it to delete those objects from the active board.
- Map picker cards use the matching preview images linked from the [Marvel Rivals Wiki Maps page](https://marvelrivals.fandom.com/wiki/Maps). Card labels were removed because the preview artwork already includes its map/location text.
- Existing local cover images remain as load-failure fallbacks. Thebes and God Quarry retain their local previews because neither appears in the Fandom Maps page preview list.
- No Supabase schema migration is required.


## V14.22 map labels and canvas trash control

- The map picker renders each map's own name as centered, uppercase white text directly over its preview image. Region/world names such as Empire of Eternal Night are not used as preview labels.
- The 16 standard-mode previews listed in the Marvel Rivals Wiki Maps gallery use the corresponding Fandom image assets; Thebes and God Quarry retain their existing local preview artwork because they are not included in that gallery.
- The visible map-card footer label remains removed to avoid duplicate names.
- The trash control is now a compact icon-only button anchored to the bottom-right of the visible whiteboard viewport. It remains fixed relative to the canvas while the map stage pans and zooms, and it is no longer mounted in the hero/tools panel.
- No Supabase schema migration is required.


## V14.23 exact Fandom map previews and sidebar simplification

- Updated all 18 map-picker preview sources to the exact `static.wikia.nocookie.net` image URLs and revision/cache parameters supplied by the project owner.
- Kept the centered, uppercase white overlay using the map's game name only. Region/world prefixes are excluded from the displayed text; the image itself remains the preview background.
- Removed the duplicate map-name line from the sidebar. The compact map widget now shows the selected preview, then only the game mode and view (for example, `Convoy · POINT A`), followed by MAP VIEW controls.
- Existing fallback covers and tactical map layouts remain unchanged.
- No Supabase schema migration is required.


## V14.24 locally stored, labeled map-preview images

- All 18 map-picker thumbnails are generated local files in `assets/map-previews/*.webp`. Runtime map selection no longer downloads preview images from Fandom.
- `scripts/map-preview-sources.json` records the exact 18 image URLs supplied by the project owner.
- `scripts/build_map_previews.py` downloads each source and permanently renders the map's uppercase white title, centered on the image, with a subtle dark outline for legibility.
- GitHub Actions workflow `.github/workflows/build-map-previews.yml` builds and commits the binary image assets to `main` when the source manifest changes. It can also be run manually using `workflow_dispatch`.
- The map picker no longer adds a separate HTML text overlay, preventing duplicate labels and ensuring the downloaded images themselves contain the titles.
- Existing map layouts and point-view assets remain unchanged.


## V14.25 obstacle-aware Playbook vision indicator

- Added a **VISION** tool in the Playbook drawing palette. Activate it, then drag on the map to place a vision source and set its initial direction and reach.
- Each indicator stores a circular observer origin, cone direction, viewing range, and field-of-view angle with the saved Playbook object data.
- Drag the circular origin to reposition the observer. Drag the diamond handle to rotate the cone and extend or shorten its reach. The cone redraws continuously during interaction and remains aligned with the map during pan and zoom.
- Uses a translucent radial gradient that fades toward the cone perimeter. A ray-cast visibility polygon is clipped at the first intersection with placed WALL objects, closed shape objects (rectangle, circle, diamond, triangle, and related shapes), and freehand pen strokes.
- **Raster-map limitation:** walls painted into the background map image do not contain machine-readable collision geometry. To make those specific walls occlude vision, trace them with the existing WALL tool or pen strokes. The vision cone will then clip against those placed obstructions.
- Vision indicators are part of the existing saved-play item schema and require no Supabase migration.
