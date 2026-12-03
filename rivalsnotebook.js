/* RIVALSNOTEBOOK cloud, community and collaboration layer.
 * Browser uses only the Supabase publishable/anon key. Database security is enforced by RLS.
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const CLIENT_ID = (crypto.randomUUID ? crypto.randomUUID() : `rn-${Date.now()}-${Math.random()}`);
  const LOCAL_CONFIG_KEY = 'rivalsnotebook-supabase-config';
  const pendingImportKey = (userId) => `rivalsnotebook-pending-import:${userId}`;
  const accountBackupKey = (userId) => `rivalsnotebook-account-backup:${userId}`;
  const GROUP_VOTE_REFRESH_MS = 1000;

  let sb = null;
  let currentUser = null;
  let currentProfile = null;
  window.__rnCurrentUser = null;
  let authSubscription = null;
  let workspaceTimer = null;
  let notebookTimer = null;
  let workspaceSaveQueue = Promise.resolve();
  let workspaceSaveRevision = 0;
  let workspaceMutationRevision = 0;
  let applyingRemote = false;
  let activeNotebook = null;
  let notebookChannel = null;
  let voteChannel = null;
  let groupChannel = null;
  let matchupChannel = null;
  let communityCommentsChannel = null;
  let knownVotes = new Map();
  let myVotes = new Set();
  let myVoteDirections = new Map();
  let communityGroups = [];
  let myCommunityGroupVotes = new Set();
  let groupView = 'mine';
  let remoteUpdatePending = false;
  let previousSessionUserId = null;
  let pendingLocalImport = null;
  let supabaseSdkLoadPromise = null;
  let lastVisibleRefreshAt = 0;
  let visibleRefreshBusy = false;

  // Cloud features are optional at startup. Load the Supabase UMD SDK asynchronously so a
  // slow or blocked CDN never prevents the local Counterpicker / Synergies / Playbook UI from rendering.
  function ensureSupabaseSdk() {
    if (window.supabase?.createClient) return Promise.resolve(true);
    if (supabaseSdkLoadPromise) return supabaseSdkLoadPromise;
    supabaseSdkLoadPromise = new Promise(resolve => {
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        supabaseSdkLoadPromise = null;
        resolve(!!ok && !!window.supabase?.createClient);
      };
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
      const timer = setTimeout(() => finish(false), 8000);
      document.head.appendChild(script);
    });
    return supabaseSdkLoadPromise;
  }

  const getConfig = () => {
    let local = {};
    try { local = JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || '{}'); } catch (_) {}
    const fileConfig = window.RIVALSNOTEBOOK_CONFIG || {};
    return {
      supabaseUrl: String(local.supabaseUrl || fileConfig.supabaseUrl || '').trim(),
      supabaseAnonKey: String(local.supabaseAnonKey || fileConfig.supabaseAnonKey || '').trim()
    };
  };
  const hasConfig = () => {
    const c = getConfig();
    return /^https:\/\/.+/.test(c.supabaseUrl) && !!c.supabaseAnonKey;
  };
  const message = (text, good = false) => {
    const el = $('rnAuthMessage');
    if (el) { el.textContent = text || ''; el.style.color = good ? '#8fe0c7' : '#f0d47c'; }
  };
  const showModal = (id) => $(id)?.classList.add('open');
  const hideModal = (id) => $(id)?.classList.remove('open');
  const makeId = (prefix = 'rn') => `${prefix}-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  const safeClone = (value) => JSON.parse(JSON.stringify(value ?? null));
  function databaseErrorHelp(error) {
    const raw = String(error?.message || error || 'Unknown database error');
    const missingTable = error?.code === 'PGRST205' || /could not find the table .*schema cache/i.test(raw);
    if (!missingTable) return raw;
    return raw + '\n\nDATABASE SETUP REQUIRED\n1. Confirm config.js points to the same Supabase project where you will run the SQL.\n2. In that project SQL Editor, run the complete supabase/schema.sql file, or the focused supabase/migrations/20261202_user_workspace_recovery.sql if only account-workspace persistence is missing.\n3. In Integrations → Data API → Settings, make sure public is listed under Exposed schemas. If an Exposed tables list is shown, enable user_workspaces, notebooks and community_groups.\n4. Run supabase/verify_schema.sql to check the tables and refresh the schema cache.\n5. Confirm public.user_workspaces, public.notebooks and public.community_groups all exist before retrying.';
  }

  function installModals() {
    if (!$('rnAuthModal')) {
      const auth = document.createElement('div');
      auth.className = 'rn-modal-layer'; auth.id = 'rnAuthModal';
      auth.innerHTML = `
        <section class="rn-modal" role="dialog" aria-modal="true" aria-labelledby="rnAuthTitle">
          <div class="rn-modal-head"><h2 id="rnAuthTitle">YOUR RIVALSNOTEBOOK ACCOUNT</h2><button class="rn-modal-close" type="button" data-rn-close="rnAuthModal" aria-label="Close">×</button></div>
          <p class="rn-modal-copy">Sign in to sync your private workspace, vote in the community, publish hero groups, and collaborate on shared tactical notebooks.</p>
          <div class="rn-field"><label for="rnEmail">EMAIL</label><input id="rnEmail" type="email" autocomplete="email" placeholder="you@example.com"></div>
          <div class="rn-field"><label for="rnPassword">PASSWORD</label><input id="rnPassword" type="password" autocomplete="current-password" placeholder="At least 8 characters"></div>
          <div class="rn-field rn-signup-display-name-row" id="rnSignUpDisplayNameRow">
            <label for="rnSignUpDisplayName">DISPLAY NAME</label>
            <input id="rnSignUpDisplayName" type="text" maxlength="48" autocomplete="nickname" placeholder="Choose a unique display name">
            <p class="rn-profile-name-note" id="rnSignUpDisplayNameNote">Unique across all accounts. You can change it every 14 days.</p>
          </div>
          <div class="rn-profile-display-name-row hidden" id="rnProfileDisplayNameRow">
            <div class="rn-field">
              <label for="rnProfileDisplayName">DISPLAY NAME</label>
              <input id="rnProfileDisplayName" type="text" maxlength="48" autocomplete="nickname" placeholder="Your account display name">
              <p class="rn-profile-name-note" id="rnProfileDisplayNameNote">Loading your account profile…</p>
            </div>
            <button class="btn primary" type="button" id="rnSaveDisplayNameBtn">SAVE NAME</button>
          </div>
          <div class="rn-modal-actions"><button class="btn primary" type="button" id="rnSignInBtn">SIGN IN</button><button class="btn" type="button" id="rnSignUpBtn">CREATE ACCOUNT</button></div>
          <div class="rn-modal-actions"><button class="btn danger hidden" type="button" id="rnSignOutBtn">SIGN OUT</button></div>
          <div class="rn-modal-message" id="rnAuthMessage" role="status" aria-live="polite"></div>
          <details class="rn-config-box" id="rnConfigDetails">
            <summary>CONNECT SUPABASE PROJECT</summary>
            <p class="rn-modal-copy" style="margin-top:8px">This is separate from your account email and password. Copy the Project URL and publishable key (or legacy anon key) from your Supabase project. Never paste a service-role key here.</p>
            <div class="rn-field"><label for="rnSupabaseUrl">PROJECT URL</label><input id="rnSupabaseUrl" type="url" placeholder="https://your-project.supabase.co"></div>
            <div class="rn-field"><label for="rnSupabaseKey">PUBLISHABLE / ANON KEY</label><input id="rnSupabaseKey" type="password" autocomplete="off" placeholder="sb_publishable_… or eyJ…"></div>
            <div class="rn-modal-actions"><button class="btn primary" type="button" id="rnSaveConfigBtn">SAVE CONNECTION</button></div>
          </details>
        </section>`;
      document.body.appendChild(auth);
    }
    if (!$('rnShareModal')) {
      const share = document.createElement('div');
      share.className = 'rn-modal-layer'; share.id = 'rnShareModal';
      share.innerHTML = `
        <section class="rn-modal" role="dialog" aria-modal="true" aria-labelledby="rnShareTitle">
          <div class="rn-modal-head"><h2 id="rnShareTitle">LIVE COLLABORATIVE NOTEBOOK</h2><button class="rn-modal-close" type="button" data-rn-close="rnShareModal" aria-label="Close">×</button></div>
          <p class="rn-modal-copy">Create a private invitation link. Anyone you share it with can sign in, join this notebook, and edit the tactical board. Changes are synced live through Supabase Realtime.</p>
          <div class="rn-modal-actions"><button class="btn primary" type="button" id="rnCreateShareBtn">CREATE SHARE LINK</button><button class="btn" type="button" id="rnCopyShareBtn" disabled>COPY LINK</button></div>
          <div class="rn-field" style="margin-top:10px"><label for="rnShareUrl">INVITATION LINK</label><input id="rnShareUrl" type="text" readonly placeholder="Create a link to begin…"></div>
          <div class="rn-share-note" id="rnShareMessage">Your private My Groups and account data stay private. This shared notebook contains the current Playbook name and whiteboard objects.</div>
        </section>`;
      document.body.appendChild(share);
    }
    document.querySelectorAll('[data-rn-close]').forEach(btn => btn.addEventListener('click', () => hideModal(btn.dataset.rnClose)));
    document.querySelectorAll('.rn-modal-layer').forEach(layer => layer.addEventListener('click', e => { if (e.target === layer) layer.classList.remove('open'); }));
    $('rnAuthBtn')?.addEventListener('click', () => { refreshAuthModal(); showModal('rnAuthModal'); });
    $('rnShareBtn')?.addEventListener('click', () => {
      if (!currentUser) { showModal('rnAuthModal'); message('Sign in first to create or join a shared notebook.'); return; }
      const url = $('rnShareUrl');
      if (activeNotebook?.token && url) { url.value = shareUrl(activeNotebook.token); $('rnCopyShareBtn').disabled = false; }
      showModal('rnShareModal');
    });
    $('rnSignInBtn')?.addEventListener('click', signIn);
    $('rnSignUpBtn')?.addEventListener('click', signUp);
    $('rnSaveDisplayNameBtn')?.addEventListener('click', saveDisplayName);
    $('rnSignOutBtn')?.addEventListener('click', signOut);
    $('rnSaveConfigBtn')?.addEventListener('click', saveConfigFromModal);
    $('rnCreateShareBtn')?.addEventListener('click', createShareLink);
    $('rnCopyShareBtn')?.addEventListener('click', copyShareLink);
    $('rnPassword')?.addEventListener('keydown', e => { if (e.key === 'Enter') signIn(); });
    refreshAuthModal();
  }

  function refreshAuthModal() {
    const config = getConfig();
    if ($('rnSupabaseUrl') && !$('rnSupabaseUrl').value) $('rnSupabaseUrl').value = config.supabaseUrl;
    if ($('rnSupabaseKey') && !$('rnSupabaseKey').value) $('rnSupabaseKey').value = config.supabaseAnonKey;
    $('rnSignOutBtn')?.classList.toggle('hidden', !currentUser);
    $('rnSignInBtn')?.classList.toggle('hidden', !!currentUser);
    $('rnSignUpBtn')?.classList.toggle('hidden', !!currentUser);
    $('rnSignUpDisplayNameRow')?.classList.toggle('hidden', !!currentUser);
    $('rnProfileDisplayNameRow')?.classList.toggle('hidden', !currentUser);
    $('rnEmail')?.toggleAttribute('disabled', !!currentUser);
    $('rnPassword')?.toggleAttribute('disabled', !!currentUser);
    if ($('rnEmail') && currentUser) $('rnEmail').value = currentUser.email || '';
    const canonicalName = String(currentProfile?.display_name || currentUser?.user_metadata?.display_name || '');
    const profileInput = $('rnProfileDisplayName');
    const profileSave = $('rnSaveDisplayNameBtn');
    const profileNote = $('rnProfileDisplayNameNote');
    if (profileInput && currentUser) {
      profileInput.value = canonicalName;
      profileInput.disabled = !currentProfile || currentProfile.can_change !== true;
    }
    if (profileSave && currentUser) profileSave.disabled = !currentProfile || currentProfile.can_change !== true;
    if (profileNote && currentUser) {
      if (!currentProfile) profileNote.textContent = 'Your account display name is loading. Try again in a moment.';
      else if (currentProfile.can_change) profileNote.textContent = 'Your display name is unique to this account. You may change it once every 14 days.';
      else {
        const nextDate = currentProfile.next_change_at ? new Date(currentProfile.next_change_at) : null;
        profileNote.textContent = nextDate && !Number.isNaN(nextDate.getTime())
          ? 'You can change your display name again on ' + nextDate.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}) + '.'
          : 'You can change your display name once every 14 days.';
      }
    }
    const details = $('rnConfigDetails');
    if (details) details.open = !hasConfig();
    if (!hasConfig()) message('Account registration is blocked until Supabase is connected. Scroll down to CONNECT SUPABASE PROJECT, enter the project URL and publishable/anon key, then select SAVE CONNECTION.');
    else if (!currentUser) message('Sign in or create an account to enable cross-device sync and community voting.');
    else message(`Signed in as ${currentUser.email || 'RivalsNotebook member'}.`, true);
  }

  function saveConfigFromModal() {
    const supabaseUrl = String($('rnSupabaseUrl')?.value || '').trim().replace(/\/$/, '');
    const supabaseAnonKey = String($('rnSupabaseKey')?.value || '').trim();
    if (!/^https:\/\/.+/.test(supabaseUrl) || !supabaseAnonKey) { message('Enter a valid HTTPS project URL and publishable/anon key.'); return; }
    if (/service_role/i.test(supabaseAnonKey)) { message('Do not use a service-role key in the browser. Use the publishable/anon key.'); return; }
    localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify({supabaseUrl, supabaseAnonKey}));
    message('Connection saved. Reloading the app to initialize Supabase…', true);
    setTimeout(() => location.reload(), 350);
  }

  async function initializeSupabase() {
    if (!hasConfig()) { setLiveStatus('BACKEND NOT CONFIGURED', ''); return false; }
    const sdkReady = await ensureSupabaseSdk();
    if (!sdkReady) {
      setLiveStatus('CLOUD SDK UNAVAILABLE', '');
      message('The local notebook is available, but the Supabase SDK could not be reached. Check your connection and refresh to retry cloud sync.');
      return false;
    }
    const config = getConfig();
    try {
      sb = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      const { data: { session }, error } = await sb.auth.getSession();
      if (error) throw error;
      if (authSubscription) authSubscription.unsubscribe();
      const { data } = sb.auth.onAuthStateChange((_event, nextSession) => {
        // Defer database work outside Supabase's auth callback transaction.
        setTimeout(() => handleSession(nextSession).catch(err => console.warn('RIVALSNOTEBOOK auth sync:', err)), 0);
      });
      authSubscription = data.subscription;
      await handleSession(session);
      return true;
    } catch (err) {
      console.error('Supabase initialization failed:', err);
      setLiveStatus('CONNECTION ERROR', '');
      message(`Could not connect to Supabase: ${err.message || err}`);
      return false;
    }
  }

  function accountDisplayLabel(user = currentUser, limit = 15) {
    const metadata = user?.user_metadata || {};
    const email = String(user?.email || '').trim();
    const candidate = metadata.display_name || metadata.username || metadata.user_name
      || metadata.preferred_username || metadata.full_name || metadata.name
      || email.split('@')[0] || 'ACCOUNT';
    return String(candidate).trim().slice(0,limit).toUpperCase() || 'ACCOUNT';
  }

  function syncPlaybookAccountControls() {
    const status = $('rnPlaybookLiveStatus');
    if (status) {
      const main = $('rnLiveStatus');
      status.textContent = main?.textContent || (activeNotebook ? 'LIVE NOTEBOOK' : currentUser ? 'ACCOUNT SYNC' : 'LOCAL MODE');
      status.classList.toggle('connected', !!currentUser);
      status.classList.toggle('collab', !!activeNotebook);
    }
    const auth = $('rnPlaybookAuthBtn');
    if (auth) auth.textContent = currentUser ? accountDisplayLabel(currentUser,12) : 'SIGN IN';
  }
  function setLiveStatus(label, mode = '') {
    const el = $('rnLiveStatus');
    if (el) { el.textContent = label; el.classList.remove('connected', 'collab'); if (mode) el.classList.add(mode); }
    syncPlaybookAccountControls();
  }
  function updateAccountButton() {
    const button = $('rnAuthBtn');
    if (button) button.textContent = currentUser ? accountDisplayLabel(currentUser,15) : 'SIGN IN';
    if (!currentUser) setLiveStatus(hasConfig() ? 'PRIVATE WORKSPACE' : 'LOCAL WORKSPACE');
    else setLiveStatus('ACCOUNT SYNC ON', 'connected');
    syncPlaybookAccountControls();
  }

  function workspaceRecordsForStorage(records, defaults, normalizer) {
    const normalizedDefaults = normalizer(defaults);
    // Include both the original bundled wording and known automatic migration
    // variants, so migrated starter rows are still recognized as bundled data.
    const migratedDefaults = typeof window.rnMergeBuiltInRecords === 'function'
      ? window.rnMergeBuiltInRecords(defaults, normalizedDefaults, normalizer, [])
      : normalizedDefaults;
    const bundledFingerprintsById = new Map();
    const fingerprint = record => {
      const copy = {...(record || {})};
      // Vote data is global / account-derived, so it should never make a bundled
      // public record look like a private notebook edit.
      delete copy.votes;
      delete copy.myVote;
      delete copy.myVoteDirection;
      return JSON.stringify(Object.keys(copy).sort().map(key => [key, copy[key]]));
    };
    [...(normalizedDefaults || []), ...(migratedDefaults || [])].forEach(record => {
      if (!record?.id) return;
      const id = String(record.id);
      if (!bundledFingerprintsById.has(id)) bundledFingerprintsById.set(id, new Set());
      bundledFingerprintsById.get(id).add(fingerprint(record));
    });
    return (Array.isArray(records) ? records : []).filter(record => {
      if (!record || !record.id) return false;
      const bundledFingerprints = bundledFingerprintsById.get(String(record.id));
      // Persist newly-authored entries and genuine edits to a bundled entry only.
      return !bundledFingerprints || !bundledFingerprints.has(fingerprint(record));
    });
  }

  const NOTEBOOK_CONTENT_RESET_VERSION = 'v13.99-20261202';
  function notebookContentResetKey(userId) {
    return 'rn-notebook-content-reset:' + String(userId || '');
  }
  function sanitizeNotebookCardSnapshot(snapshot) {
    const next = snapshot && typeof snapshot === 'object' ? {...snapshot} : {};
    next.counterTips = [];
    next.combos = (Array.isArray(next.combos) ? next.combos : []).filter(record => {
      const id = String(record?.id || '');
      const source = String(record?.source || '').trim().toLowerCase();
      return /^r11-b\d+$/i.test(id) ||
        record?.official === true || record?.official === 'true' ||
        record?.isOfficial === true || record?.officialTeamUp === true ||
        /^official team-up\b/i.test(source) ||
        /marvel rivals official team-up page/i.test(source);
    });
    next.deletedCounterTipIds = [];
    next.deletedComboIds = [];
    return next;
  }

  function workspaceSnapshot() {
    const playbook = window.__rnGetPlaybookPersistSnapshot?.() || {};
    return {
      schemaVersion: 1, syncRevision:workspaceMutationRevision,
      enemy: safeClone(state.enemy || []), ally: safeClone(state.ally || []),
      counterTips: safeClone(workspaceRecordsForStorage(state.counterTips, DEFAULT_COUNTER_TIPS, normalizeTips)),
      combos: safeClone(workspaceRecordsForStorage(state.combos, DEFAULT_COMBOS, normalizeCombos)),
      deletedCounterTipIds: safeClone(state.deletedCounterTipIds || []), deletedComboIds: safeClone(state.deletedComboIds || []),
      groups: safeClone(state.groups || []), groupRules: safeClone(state.groupRules || []),
      comboRules: safeClone(state.comboRules || []), plays: safeClone(playbook.plays || state.plays || []),
      activePlayId: Object.prototype.hasOwnProperty.call(playbook, 'activePlayId') ? playbook.activePlayId : (state.activePlayId || null),
      playName: playbook.playName || state.playName || 'Untitled Play',
      playItems: safeClone(playbook.playItems || state.playItems || []),
      pendingPocketLink: safeClone(state.pendingPocketLink || null)
    };
  }
  function notebookSnapshot() {
    const playbook = window.__rnGetPlaybookPersistSnapshot?.() || {};
    return {
      schemaVersion: 1, clientId: CLIENT_ID, savedAt: new Date().toISOString(),
      playName: playbook.playName || state.playName || 'Untitled Play',
      activePlayId: Object.prototype.hasOwnProperty.call(playbook, 'activePlayId') ? playbook.activePlayId : (state.activePlayId || null),
      plays: safeClone(playbook.plays || state.plays || []),
      playItems: safeClone(playbook.playItems || state.playItems || [])
    };
  }
  function applyWorkspaceSnapshot(data, shouldRender = true) {
    if (!data || typeof data !== 'object') return;
    applyingRemote = true;
    try {
      if (Number.isFinite(Number(data.syncRevision))) workspaceMutationRevision=Number(data.syncRevision)||0;
      if (Array.isArray(data.enemy)) state.enemy = data.enemy.filter(n => HEROES.some(h => h.name === n));
      if (Array.isArray(data.ally)) state.ally = data.ally.filter(n => HEROES.some(h => h.name === n));
      state.deletedCounterTipIds = Array.isArray(data.deletedCounterTipIds) ? [...new Set(data.deletedCounterTipIds.map(String).filter(Boolean))] : [];
      state.deletedComboIds = Array.isArray(data.deletedComboIds) ? [...new Set(data.deletedComboIds.map(String).filter(Boolean))] : [];
      if (Array.isArray(data.counterTips)) state.counterTips = window.rnMergeBuiltInRecords(DEFAULT_COUNTER_TIPS, data.counterTips, normalizeTips, state.deletedCounterTipIds);
      if (Array.isArray(data.combos)) state.combos = window.rnMergeBuiltInRecords(DEFAULT_COMBOS, data.combos, normalizeCombos, state.deletedComboIds);
      if (Array.isArray(data.groups)) state.groups = normalizeGroups(data.groups);
      if (Array.isArray(data.groupRules)) state.groupRules = normalizeGroupRules(data.groupRules);
      if (Array.isArray(data.comboRules)) state.comboRules = normalizeComboRules(data.comboRules);
      if (Array.isArray(data.plays)) state.plays = normalizePlays(data.plays);
      if (Object.prototype.hasOwnProperty.call(data, 'activePlayId')) state.activePlayId = data.activePlayId || null;
      if (typeof data.playName === 'string') state.playName = data.playName.slice(0, 70) || 'Untitled Play';
      if (Array.isArray(data.playItems)) state.playItems = normalizePlayItems(data.playItems);
      if (data.pendingPocketLink && typeof data.pendingPocketLink === 'object') state.pendingPocketLink = data.pendingPocketLink;
      if (shouldRender) { render(); if (typeof renderPlaybook === 'function') renderPlaybook(); if (typeof renderGroupManager === 'function') renderGroupManager(); }
    } finally { applyingRemote = false; }
  }
  function hasLocalWorkspaceContent(snapshot = workspaceSnapshot()) {
    const builtTips = new Set(DEFAULT_COUNTER_TIPS.map(x => x.id));
    const builtCombos = new Set(DEFAULT_COMBOS.map(x => x.id));
    return !!((snapshot.groups || []).length || (snapshot.groupRules || []).length || (snapshot.comboRules || []).length ||
      (snapshot.plays || []).length || (snapshot.playItems || []).length || (snapshot.enemy || []).length || (snapshot.ally || []).length ||
      (snapshot.counterTips || []).some(x => !builtTips.has(x.id)) || (snapshot.combos || []).some(x => !builtCombos.has(x.id)) ||
      (snapshot.deletedCounterTipIds || []).length || (snapshot.deletedComboIds || []).length);
  }
  function emptyWorkspaceSnapshot() {
    return {
      schemaVersion: 1, syncRevision:0, enemy: [], ally: [], counterTips: [], combos: [],
      deletedCounterTipIds: [], deletedComboIds: [],
      groups: [], groupRules: [], comboRules: [], plays: [], activePlayId: null, playName: 'Untitled Play', playItems: [], pendingPocketLink: null
    };
  }
  function readPendingLocalImport(userId) {
    try {
      const raw = localStorage.getItem(pendingImportKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) { return null; }
  }
  function storePendingLocalImport(userId, snapshot) {
    try { localStorage.setItem(pendingImportKey(userId), JSON.stringify(snapshot)); } catch (_) {}
  }
  function clearPendingLocalImport(userId) {
    try { localStorage.removeItem(pendingImportKey(userId)); } catch (_) {}
  }
  function readAccountBackup(userId) {
    if (!userId) return null;
    try {
      const parsed = JSON.parse(localStorage.getItem(accountBackupKey(userId)) || 'null');
      if (parsed?.data && typeof parsed.data === 'object') return parsed;
      if (parsed && typeof parsed === 'object' && parsed.schemaVersion) {
        return {userId, data:parsed, modifiedAt:null};
      }
    } catch (_) {}
    return null;
  }
  function storeAccountBackup(userId, snapshot) {
    if (!userId || !snapshot || typeof snapshot !== 'object') return false;
    try {
      localStorage.setItem(accountBackupKey(userId), JSON.stringify({
        schemaVersion:1, userId, modifiedAt:new Date().toISOString(), data:snapshot
      }));
      return true;
    } catch (error) {
      console.warn('RIVALSNOTEBOOK local account backup:', error);
      return false;
    }
  }
  function clearAccountBackup(userId) {
    try { if (userId) localStorage.removeItem(accountBackupKey(userId)); } catch (_) {}
  }
  async function importLocalWorkspace() {
    if (!currentUser || !pendingLocalImport) return;
    if (!confirm('Import this browser data into your account? This will replace the current private workspace stored in that account.')) return;
    const local = pendingLocalImport;
    applyWorkspaceSnapshot(local);
    persist();
    clearTimeout(workspaceTimer);
    const saved = await saveWorkspaceNow(local);
    if (!saved) {
      pendingLocalImport = local;
      refreshAuthModal();
      message('The local copy is restored on this device, but the cloud save failed. Fix the database connection before retrying the import.');
      return;
    }
    clearPendingLocalImport(currentUser.id);
    clearAccountBackup(currentUser.id);
    pendingLocalImport = null;
    refreshAuthModal();
    message('This browser workspace has been imported into your account.', true);
    toast('Local workspace imported');
  }
  async function loadWorkspace() {
    if (!sb || !currentUser) return false;
    const userId = currentUser.id;
    const resetKey = notebookContentResetKey(userId);
    let resetPending = false;
    try { resetPending = localStorage.getItem(resetKey) !== NOTEBOOK_CONTENT_RESET_VERSION; } catch (_) { resetPending = true; }
    const rawLocalBackup = readAccountBackup(userId);
    const localBackup = resetPending && rawLocalBackup?.data
      ? {...rawLocalBackup,data:sanitizeNotebookCardSnapshot(rawLocalBackup.data)}
      : rawLocalBackup;
    const { data, error } = await sb.from('user_workspaces').select('data,updated_at').eq('user_id', userId).maybeSingle();
    if (error) {
      console.warn('Workspace load:', error);
      const localState = workspaceSnapshot();
      const rawPending = readPendingLocalImport(userId);
      const safePending = resetPending && rawPending ? sanitizeNotebookCardSnapshot(rawPending) : rawPending;
      const fallback = localBackup?.data || safePending ||
        (hasLocalWorkspaceContent(localState) ? (resetPending ? sanitizeNotebookCardSnapshot(localState) : localState) : null);
      if (fallback && hasLocalWorkspaceContent(fallback)) {
        pendingLocalImport = fallback;
        storeAccountBackup(userId, fallback);
        storePendingLocalImport(userId, fallback);
        applyWorkspaceSnapshot(fallback);
        setLiveStatus(error.code === 'PGRST205' ? 'DATABASE SETUP REQUIRED' : 'LOCAL BACKUP RESTORED', '');
        refreshAuthModal();
        message((error.code === 'PGRST205'
          ? 'The Supabase user_workspaces table is missing or not exposed. Your local workspace has been preserved on this device. Run the focused account-workspace SQL migration linked in the release notes, then sign in again and import the recovered copy.'
          : 'Cloud workspace loading failed. Your local workspace has been preserved on this device. The remote version was not applied.') + '\n\n' + databaseErrorHelp(error));
      } else {
        setLiveStatus(error.code === 'PGRST205' ? 'DATABASE SETUP REQUIRED' : 'WORKSPACE LOAD ISSUE','');
        message(databaseErrorHelp(error));
      }
      return false;
    }

    const rawPendingImport = readPendingLocalImport(userId);
    const savedPendingImport = resetPending && rawPendingImport
      ? sanitizeNotebookCardSnapshot(rawPendingImport)
      : rawPendingImport;
    if (data?.data && Object.keys(data.data).length) {
      const localRevision=Number(localBackup?.data?.syncRevision)||0;
      const cloudRevision=Number(data?.data?.syncRevision)||0;
      const hasRevisionMarker=!!(localBackup?.data&&Object.prototype.hasOwnProperty.call(localBackup.data,'syncRevision'));
      const backupIsNewer=!!(
        localBackup?.data &&
        (hasRevisionMarker
          ? (localRevision>cloudRevision ||
             (localRevision===cloudRevision && localBackup.modifiedAt &&
              Date.parse(localBackup.modifiedAt)>Date.parse(data.updated_at||'1970-01-01T00:00:00Z')))
          : (localBackup.modifiedAt &&
             Date.parse(localBackup.modifiedAt)>Date.parse(data.updated_at||'1970-01-01T00:00:00Z')))
      );
      if (backupIsNewer) {
        pendingLocalImport = null;
        const backupSnapshot = resetPending
          ? sanitizeNotebookCardSnapshot(localBackup.data)
          : localBackup.data;
        applyWorkspaceSnapshot(backupSnapshot);
        setLiveStatus('LOCAL BACKUP RECOVERED', '');
        const recovered = await saveWorkspaceNow(backupSnapshot);
        if (recovered && resetPending) {
          try { localStorage.setItem(resetKey, NOTEBOOK_CONTENT_RESET_VERSION); } catch (_) {}
          clearAccountBackup(userId);
          clearPendingLocalImport(userId);
        }
        refreshAuthModal();
        if (recovered) message(resetPending
          ? 'Notebook tips and submitted Synergies were cleared. Your other workspace data was preserved.'
          : 'Your latest local changes were recovered and synchronized to your account.', true);
        else message('Your latest local changes were recovered on this device. Cloud synchronization is still having trouble; the local recovery copy has been kept.');
        return true;
      }
      pendingLocalImport = savedPendingImport;
      const cloudSnapshot = resetPending
        ? sanitizeNotebookCardSnapshot(data.data)
        : data.data;
      applyWorkspaceSnapshot(cloudSnapshot);
      clearAccountBackup(userId);

      if (resetPending) {
        const resetSaved = await saveWorkspaceNow();
        if (resetSaved) {
          try { localStorage.setItem(resetKey, NOTEBOOK_CONTENT_RESET_VERSION); } catch (_) {}
          clearAccountBackup(userId);
          clearPendingLocalImport(userId);
          pendingLocalImport = null;
        }
      } else {
        // Clean legacy bundled reference rows from older account workspaces.
        // Only exact, unmodified bundled rows are removed; private entries and
        // user-edited overrides are retained.
        const storedTips = Array.isArray(data.data.counterTips) ? data.data.counterTips : [];
        const storedCombos = Array.isArray(data.data.combos) ? data.data.combos : [];
        const hasBundledRows =
          workspaceRecordsForStorage(storedTips, DEFAULT_COUNTER_TIPS, normalizeTips).length < storedTips.length ||
          workspaceRecordsForStorage(storedCombos, DEFAULT_COMBOS, normalizeCombos).length < storedCombos.length;
        if (hasBundledRows) await saveWorkspaceNow();
      }
    } else {
      // Never replace a recoverable account backup with an empty starter workspace.
      const recoverable = localBackup?.data && hasLocalWorkspaceContent(localBackup.data)
        ? (resetPending ? sanitizeNotebookCardSnapshot(localBackup.data) : localBackup.data) : null;
      const local = savedPendingImport || recoverable || workspaceSnapshot();
      pendingLocalImport = hasLocalWorkspaceContent(local) ? local : null;
      if (pendingLocalImport) storePendingLocalImport(userId, pendingLocalImport);
      if (recoverable) {
        applyWorkspaceSnapshot(recoverable);
        if (resetPending) {
          const resetSaved = await saveWorkspaceNow();
          if (resetSaved) {
            try { localStorage.setItem(resetKey, NOTEBOOK_CONTENT_RESET_VERSION); } catch (_) {}
            clearAccountBackup(userId);
            clearPendingLocalImport(userId);
            pendingLocalImport = null;
          }
          refreshAuthModal();
          return resetSaved;
        }
        setLiveStatus('LOCAL BACKUP RECOVERED', '');
        refreshAuthModal();
        message('Your local account backup was restored because the cloud workspace is empty. Import it to save it to this account.');
        return true;
      }
      applyWorkspaceSnapshot(resetPending ? sanitizeNotebookCardSnapshot(emptyWorkspaceSnapshot()) : emptyWorkspaceSnapshot());
      const initialized = await saveWorkspaceNow();
      if (initialized && resetPending) {
        try { localStorage.setItem(resetKey, NOTEBOOK_CONTENT_RESET_VERSION); } catch (_) {}
        clearAccountBackup(userId);
        clearPendingLocalImport(userId);
        pendingLocalImport = null;
      }
    }
    refreshAuthModal();
    if (pendingLocalImport) message('Local data is available on this browser for this account. Import it only if it belongs to you.', true);
    return true;
  }
  async function saveWorkspaceNow(snapshotOverride = null) {
    if (!sb || !currentUser || applyingRemote) return false;
    const userId = currentUser.id;
    const snapshot = safeClone(snapshotOverride || workspaceSnapshot());
    // Also sanitize snapshots supplied by local-backup recovery so bundled
    // starter records are not written back into private account storage.
    if (Array.isArray(snapshot.counterTips)) {
      snapshot.counterTips = workspaceRecordsForStorage(snapshot.counterTips, DEFAULT_COUNTER_TIPS, normalizeTips);
    }
    if (Array.isArray(snapshot.combos)) {
      snapshot.combos = workspaceRecordsForStorage(snapshot.combos, DEFAULT_COMBOS, normalizeCombos);
    }
    const revision = ++workspaceSaveRevision;
    const write = async () => {
      if (!sb || !currentUser || currentUser.id !== userId) return false;
      const payload = { user_id:userId, data:snapshot, updated_at:new Date().toISOString() };
      try {
        const { error } = await sb.from('user_workspaces').upsert(payload, { onConflict:'user_id' });
        if (error) {
          console.warn('Workspace save:', error);
          if (revision === workspaceSaveRevision && (Number(snapshot.syncRevision) || 0) === workspaceMutationRevision) {
            storeAccountBackup(userId, snapshot);
            setLiveStatus(error.code === 'PGRST205' ? 'DATABASE SETUP REQUIRED' : 'SYNC ISSUE', '');
            message(databaseErrorHelp(error) + '\n\nYour latest changes are kept locally and will be retried.');
          }
          return false;
        }
        if (revision === workspaceSaveRevision && (Number(snapshot.syncRevision) || 0) === workspaceMutationRevision) {
          clearAccountBackup(userId);
          setLiveStatus('ACCOUNT SYNC ON', 'connected');
        }
        return true;
      } catch (error) {
        console.warn('Workspace save:', error);
        if (revision === workspaceSaveRevision && (Number(snapshot.syncRevision) || 0) === workspaceMutationRevision) {
          storeAccountBackup(userId, snapshot);
          setLiveStatus('SYNC ISSUE', '');
          message((error?.message || 'Workspace save failed.') + '\n\nYour latest changes are kept locally and will be retried.');
        }
        return false;
      }
    };
    const pending = workspaceSaveQueue.then(write, write);
    workspaceSaveQueue = pending.catch(() => false);
    return await pending;
  }
  function scheduleCloudSave() {
    if (!sb || !currentUser || applyingRemote) return;
    clearTimeout(workspaceTimer);
    workspaceTimer = setTimeout(() => saveWorkspaceNow().catch(err => console.warn(err)), 300);
    if (activeNotebook) {
      clearTimeout(notebookTimer);
      notebookTimer = setTimeout(() => saveNotebookNow().catch(err => console.warn(err)), 500);
    }
  }
  window.__rnFlushWorkspaceSave = async () => {
    clearTimeout(workspaceTimer);
    return await saveWorkspaceNow();
  };
  window.addEventListener('pagehide', () => {
    if (!sb || !currentUser || applyingRemote) return;
    clearTimeout(workspaceTimer);
    const snapshot = workspaceSnapshot();
    storeAccountBackup(currentUser.id, snapshot);
    saveWorkspaceNow(snapshot).catch(error => console.warn('RIVALSNOTEBOOK final workspace save:', error));
  });

  async function handleSession(session) {
    const nextUser = session?.user || null;
    const nextUserId = nextUser?.id || null;
    const accountChanged = !!previousSessionUserId && previousSessionUserId !== nextUserId;
    if ((accountChanged || (!nextUserId && previousSessionUserId)) && currentUser?.id) {
      // Keep the outgoing account's state before the signed-out UI is cleared.
      const outgoingUserId = currentUser.id;
      const outgoingSnapshot = workspaceSnapshot();
      storeAccountBackup(outgoingUserId, outgoingSnapshot);
      clearTimeout(workspaceTimer);
      await saveWorkspaceNow(outgoingSnapshot);
      pendingLocalImport = null;
      applyWorkspaceSnapshot(emptyWorkspaceSnapshot());
      applyingRemote = true;
      try { persist(); } finally { applyingRemote = false; }
    }
    previousSessionUserId = nextUserId;
    currentUser = nextUser;
    currentProfile = null;
    if (currentUser && sb) {
      try {
        const {data:profileData,error:profileError} = await sb.rpc('get_my_display_name');
        if (profileError) throw profileError;
        currentProfile = Array.isArray(profileData) ? (profileData[0] || null) : profileData;
        if (currentProfile?.display_name) {
          currentUser = {
            ...currentUser,
            user_metadata:{...(currentUser.user_metadata || {}),display_name:currentProfile.display_name}
          };
        }
      } catch (profileError) {
        console.warn('RIVALSNOTEBOOK profile load:',profileError);
      }
    }
    window.__rnCurrentUser = currentUser;
    updateAccountButton(); refreshAuthModal();
    window.dispatchEvent(new CustomEvent('rn-account-state-changed', {detail:{signedIn:!!currentUser}}));
    if (!currentUser || !sb) {
      if (notebookChannel && sb) { await sb.removeChannel(notebookChannel); notebookChannel = null; }
      activeNotebook = null;
      refreshAuthModal();
      return;
    }
    await loadWorkspace();
    await refreshCommunityVotes(false);
    if (groupView === 'community') await loadCommunityGroups();
    const token = new URLSearchParams(location.search).get('notebook');
    if (token && !activeNotebook) await joinNotebookByToken(token);
    syncPlaybookAccountControls();
  }

  function requireAccount(actionText = 'continue') {
    if (!hasConfig() || !sb) {
      showModal('rnAuthModal'); message(`Connect a Supabase project to ${actionText}.`); return false;
    }
    if (!currentUser) {
      showModal('rnAuthModal'); message(`Sign in to ${actionText}.`); return false;
    }
    return true;
  }
  function promptSupabaseConnection(actionText) {
    showModal('rnAuthModal');
    const details = $('rnConfigDetails');
    if (details) details.open = true;
    if (!hasConfig()) {
      message(`Before you ${actionText}, connect RIVALSNOTEBOOK to Supabase. Your email, display name and password above are account details. In CONNECT SUPABASE PROJECT below, enter the Supabase Project URL and publishable/anon key, then select SAVE CONNECTION. The app will reload; then try again.`);
    } else {
      message(`Supabase settings are present, but the client is not connected. Check the project URL and publishable/anon key, then refresh before you ${actionText}.`);
    }
    if (details) {
      details.scrollIntoView({block:'nearest',behavior:'smooth'});
      const url = $('rnSupabaseUrl');
      const key = $('rnSupabaseKey');
      (url && !url.value.trim() ? url : key).focus({preventScroll:true});
    }
  }
  async function signIn() {
    if (!sb) { promptSupabaseConnection('sign in'); return; }
    const email = String($('rnEmail')?.value || '').trim();
    const password = String($('rnPassword')?.value || '');
    if (!email || !password) { message('Enter your email and password.'); return; }
    const button = $('rnSignInBtn'); if (button) button.disabled = true;
    const { error } = await sb.auth.signInWithPassword({email, password});
    if (button) button.disabled = false;
    if (error) { message(error.message); return; }
    message('Signed in. Loading your workspace…', true);
  }
  async function signUp() {
    if (!sb) { promptSupabaseConnection('create your account'); return; }
    const email = String($('rnEmail')?.value || '').trim();
    const password = String($('rnPassword')?.value || '');
    const displayName = String($('rnSignUpDisplayName')?.value || '').trim().slice(0,48);
    if (!email || password.length < 8) { message('Enter a valid email and a password with at least 8 characters.'); return; }
    if (!displayName) { message('Choose a display name for your account.'); $('rnSignUpDisplayName')?.focus(); return; }
    const button = $('rnSignUpBtn'); if (button) button.disabled = true;
    try {
      const {data:available,error:availabilityError} = await sb.rpc('is_display_name_available',{p_display_name:displayName});
      if (availabilityError) { message('Could not verify that display name. Please try again.'); return; }
      if (available !== true) { message('That display name is already taken. Choose another name.'); $('rnSignUpDisplayName')?.focus(); return; }
      const { data, error } = await sb.auth.signUp({email, password, options:{data:{display_name:displayName}}});
      if (error) { message(error.message); return; }
      if (data.session) message('Account created. Your workspace is being initialized.', true);
      else message('Account created. Check your email for the confirmation link, then sign in.', true);
    } catch (error) {
      message(error?.message || 'Could not create the account. Please try again.');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function saveDisplayName() {
    if (!sb || !currentUser) { message('Sign in first to change your display name.'); return; }
    const displayName = String($('rnProfileDisplayName')?.value || '').trim().slice(0,48);
    if (!displayName) { message('Enter a display name before saving.'); $('rnProfileDisplayName')?.focus(); return; }
    const button = $('rnSaveDisplayNameBtn');
    if (button) button.disabled = true;
    try {
      const {data,error} = await sb.rpc('set_my_display_name',{p_display_name:displayName});
      if (error) { message(error.message || 'Could not save the display name.'); return; }
      const profile = Array.isArray(data) ? data[0] : data;
      if (!profile?.display_name) { message('The database did not confirm the display-name update.'); return; }
      currentProfile = profile;
      const metadata = {...(currentUser.user_metadata || {}), display_name:profile.display_name};
      currentUser = {...currentUser,user_metadata:metadata};
      window.__rnCurrentUser = currentUser;
      // Keep Auth metadata aligned for older clients; the profile table remains authoritative.
      try {
        const authUpdate = await sb.auth.updateUser({data:metadata});
        if (!authUpdate.error && authUpdate.data?.user) currentUser = authUpdate.data.user;
        window.__rnCurrentUser = currentUser;
      } catch (syncError) {
        console.warn('RIVALSNOTEBOOK display-name metadata sync:',syncError);
      }
      updateAccountButton();
      refreshAuthModal();
      window.dispatchEvent(new CustomEvent('rn-account-state-changed',{detail:{signedIn:true,profileUpdated:true}}));
      message('Display name saved. New submissions will use this name.',true);
    } catch (error) {
      message(error?.message || 'Could not save the display name. Please try again.');
    } finally {
      if (button) button.disabled = !currentProfile || currentProfile.can_change !== true;
    }
  }
  async function signOut() {
    if (!sb) return;
    if (currentUser?.id) {
      const userId = currentUser.id;
      const snapshot = workspaceSnapshot();
      // Keep a per-account local recovery copy until the database confirms the write.
      storeAccountBackup(userId, snapshot);
      clearTimeout(workspaceTimer);
      const saved = await saveWorkspaceNow(snapshot);
      if (!saved) {
        message('Cloud save failed. Your latest workspace has been kept as a local recovery copy for this account. You can sign out safely, but cloud sync must be repaired before it is stored online.');
      }
    }
    const { error } = await sb.auth.signOut();
    if (error) { message(error.message); return; }
    hideModal('rnAuthModal'); toast('Signed out');
  }

  // Global vote totals are public; individual vote rows remain private to their owner.
  function voteKey(type, id) { return `${type}::${id}`; }
  function applyVoteTotals() {
    (state.counterTips || []).forEach(item => {
      const key = voteKey('counter_tip', item.id);
      item.votes = knownVotes.get(key) || 0;
      item.myVoteDirection = myVoteDirections.get(key) || 0;
      item.myVote = item.myVoteDirection !== 0;
    });
    (state.combos || []).forEach(item => {
      const key = voteKey('synergy', item.id);
      item.votes = knownVotes.get(key) || 0;
      item.myVoteDirection = myVoteDirections.get(key) || 0;
      item.myVote = item.myVoteDirection !== 0;
    });
    (state.groupRules || []).forEach(rule => {
      rule.votesByPair ||= {};
      rule.myVotesByPair ||= {};
      rule.voteDirectionsByPair ||= {};
      const sources = groupMembers(rule.sourceType, rule.sourceValue);
      const targets = groupMembers(rule.targetType, rule.targetValue);
      sources.forEach(source => targets.forEach(target => {
        const pair = `${source}|||${target}`;
        const id = `${rule.id}::${pair}`;
        const key = voteKey('group_counter', id);
        const direction = myVoteDirections.get(key) || 0;
        rule.votesByPair[pair] = knownVotes.get(key) || 0;
        if (direction) {
          rule.myVotesByPair[pair] = true;
          rule.voteDirectionsByPair[pair] = direction;
        } else {
          delete rule.myVotesByPair[pair];
          delete rule.voteDirectionsByPair[pair];
        }
      }));
    });
    (state.comboRules || []).forEach(rule => {
      rule.votesByPair ||= {};
      rule.myVotesByPair ||= {};
      rule.voteDirectionsByPair ||= {};
      const sources = groupMembers(rule.sourceType, rule.sourceValue);
      const targets = groupMembers(rule.targetType, rule.targetValue);
      sources.forEach(source => targets.forEach(target => {
        const pair = [source, target].sort((a,b)=>String(a).localeCompare(String(b))).join('|||');
        const id = `${rule.id}::${pair}`;
        const key = voteKey('group_synergy', id);
        const direction = myVoteDirections.get(key) || 0;
        rule.votesByPair[pair] = knownVotes.get(key) || 0;
        if (direction) {
          rule.myVotesByPair[pair] = true;
          rule.voteDirectionsByPair[pair] = direction;
        } else {
          delete rule.myVotesByPair[pair];
          delete rule.voteDirectionsByPair[pair];
        }
      }));
    });
  }

  async function refreshCommunityVotes(shouldRender = true) {
    if (!sb) return false;
    const totals = await sb.from('community_vote_totals').select('content_type,content_id,vote_count');
    if (totals.error) { console.warn('Community vote totals:', totals.error); return false; }
    knownVotes = new Map((totals.data || []).map(row => [
      voteKey(row.content_type, row.content_id),
      Number(row.vote_count) || 0
    ]));
    myVotes = new Set();
    myVoteDirections = new Map();
    if (currentUser) {
      let own = await sb.from('community_votes')
        .select('content_type,content_id,vote_value')
        .eq('user_id', currentUser.id);
      if (own.error && /vote_value|column .* does not exist|schema cache/i.test(String(own.error.message || ''))) {
        // Compatibility before the supplied migration is applied: existing records
        // are all treated as upvotes, and the user can still remove an old upvote.
        own = await sb.from('community_votes')
          .select('content_type,content_id')
          .eq('user_id', currentUser.id);
        if (!own.error) (own.data || []).forEach(row => {
          const key = voteKey(row.content_type, row.content_id);
          myVotes.add(key);
          myVoteDirections.set(key, 1);
        });
      } else if (!own.error) {
        (own.data || []).forEach(row => {
          const key = voteKey(row.content_type, row.content_id);
          const direction = Number(row.vote_value) === -1 ? -1 : 1;
          myVotes.add(key);
          myVoteDirections.set(key, direction);
        });
      } else {
        console.warn('Community vote ownership:', own.error);
      }
    }
    applyVoteTotals();
    if (shouldRender) render();
    return true;
  }

  async function toggleCommunityVote(type, id, requestedDirection = 1) {
    if (!requireAccount('vote in the community')) return;
    const direction = Number(requestedDirection) === -1 ? -1 : 1;
    const { data: existing, error: readError } = await sb.from('community_votes')
      .select('id,vote_value')
      .eq('content_type', type)
      .eq('content_id', String(id))
      .eq('user_id', currentUser.id)
      .maybeSingle();

    if (readError && /vote_value|column .* does not exist|schema cache/i.test(String(readError.message || ''))) {
      if (direction === -1) {
        toast('Downvotes require the community voting migration. Run supabase/migrations/20261126_community_vote_directions.sql in Supabase SQL Editor.');
        return;
      }
      const legacy = await sb.from('community_votes')
        .select('id')
        .eq('content_type', type)
        .eq('content_id', String(id))
        .eq('user_id', currentUser.id)
        .maybeSingle();
      if (legacy.error) { toast(`Could not check vote: ${databaseErrorHelp(legacy.error)}`); return; }
      const result = legacy.data
        ? await sb.from('community_votes').delete().eq('id', legacy.data.id)
        : await sb.from('community_votes').insert({content_type:type, content_id:String(id), user_id:currentUser.id});
      if (result.error) { toast(`Vote failed: ${databaseErrorHelp(result.error)}`); return; }
    } else {
      if (readError) { toast(`Could not check vote: ${databaseErrorHelp(readError)}`); return; }
      let result;
      if (existing && Number(existing.vote_value) === direction) {
        result = await sb.from('community_votes').delete().eq('id', existing.id);
      } else if (existing) {
        result = await sb.from('community_votes').update({vote_value:direction}).eq('id', existing.id);
      } else {
        result = await sb.from('community_votes').insert({
          content_type:type,
          content_id:String(id),
          user_id:currentUser.id,
          vote_value:direction
        });
      }
      if (result.error) {
        if (/vote_value|column .* does not exist|schema cache/i.test(String(result.error.message || ''))) {
          toast('Run supabase/migrations/20261126_community_vote_directions.sql in Supabase SQL Editor to enable downvotes.');
        } else toast(`Vote failed: ${databaseErrorHelp(result.error)}`);
        return;
      }
    }
    await refreshCommunityVotes(false);
    render();
  }

  window.__rnIsSignedIn = () => !!currentUser;
  window.__rnRequireCommunityAccount = actionText => requireAccount(actionText || 'vote in the community');
  window.__rnShowCommunityAuth = actionText => {
    showModal('rnAuthModal');
    message(`Sign in or create an account to ${actionText || 'vote in the community'}.`);
    return false;
  };
  window.__rnVoteCommunity = (type, id, direction) => toggleCommunityVote(type, id, direction);

  // Shared Supabase API for the Synergy and Counterpicker public notebooks.
  function communitySubmitterDisplayName() {
    const metadata = currentUser?.user_metadata || {};
    const email = String(currentUser?.email || '').trim();
    const candidate = currentProfile?.display_name || metadata.display_name || metadata.displayName || metadata.username
      || metadata.user_name || metadata.preferred_username || metadata.full_name
      || metadata.name || email.split('@')[0] || 'Community member';
    return String(candidate).trim().slice(0,48) || 'Community member';
  }
  window.__rnCommunityMatchupsApi = {
    isConfigured: () => !!(hasConfig() && sb),
    currentUserId: () => String(currentUser?.id || ''),
    isAdmin: () => !!currentUser && String(currentUser.email || '').trim().toLowerCase() === 'pocholoansay@gmail.com',
    load: async kind => {
      if (!sb) return {data:null,error:{message:'Connect a Supabase project to browse the public community directory.'}};
      await refreshCommunityVotes(false);
      return await sb.from('community_matchups')
        .select('id,owner_id,content_type,source_id,payload,submitted_by_name,created_at,updated_at')
        .eq('content_type',kind)
        .order('created_at',{ascending:false})
        .limit(300);
    },
    deletePublished: async (kind, record) => {
      if (!record || !['synergy','counter_tip'].includes(kind)) return {ok:false,deleted:false,error:{message:'The Community entry is invalid.'}};
      if (!sb || !currentUser) {
        return {ok:false,deleted:false,error:{message:'Sign in and reconnect before deleting a Community entry.'}};
      }
      const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const threadId=String(record.communityThreadKey||'').replace(/^community-matchup:/,'');
      const communityId=[record.communityMatchupId,record.communitySourceId,record.id,threadId]
        .map(value=>String(value||'').trim()).find(value=>uuidPattern.test(value)) || '';
      if(!communityId)return {ok:false,deleted:false,error:{message:'The public Community submission ID is missing.'}};
      // RLS authorizes the owner or an authenticated Community admin.
      const result=await sb.from('community_matchups').delete()
        .eq('id',communityId)
        .eq('content_type',kind)
        .select('id');
      if(result.error)return {ok:false,deleted:false,error:result.error};
      const deleted=Array.isArray(result.data)&&result.data.length>0;
      if(deleted){
        await refreshCommunityVotes(false);
        window.dispatchEvent(new Event('rn-community-matchups-changed'));
        window.dispatchEvent(new Event('rn-community-comments-changed'));
      }
      return deleted
        ? {ok:true,deleted:true}
        : {ok:false,deleted:false,error:{message:'The submission may already be deleted, or your account does not have permission to delete it.'}};
    },
    publish: async (kind, record) => {
      if (!requireAccount('submit to the community')) {
        return {data:null,error:{message:'Sign in is required to submit to the community.'}};
      }
      if (!['synergy','counter_tip'].includes(kind) || !record?.id) {
        return {data:null,error:{message:'The notebook entry is missing a valid record ID or content type.'}};
      }
      const payload = JSON.parse(JSON.stringify(record));
      ['votes','myVote','myVoteDirection','importedFromCommunity','communitySourceId',
        'communitySubmitterName','communityMatchupId','communityThreadKey','submittedByName','submittedByEmail'].forEach(key => { delete payload[key]; });
      const row = {
        owner_id:currentUser.id,
        content_type:kind,
        source_id:String(record.id),
        payload,
        submitted_by_name:communitySubmitterDisplayName(),
        updated_at:new Date().toISOString()
      };
      return await sb.from('community_matchups')
        .upsert(row,{onConflict:'owner_id,content_type,source_id'})
        .select('id,owner_id,content_type,source_id,payload,submitted_by_name,created_at,updated_at')
        .single();
    },
    voteSummary: (kind,id) => ({
      count:Number(knownVotes.get(voteKey(kind,id)) || 0),
      direction:Number(myVoteDirections.get(voteKey(kind,id)) || 0)
    }),
    vote: async (kind,id) => {
      if (!requireAccount('upvote a community entry')) return false;
      await toggleCommunityVote(kind,id,1);
      return true;
    },
    refreshVotes: async () => await refreshCommunityVotes(false)
  };

  function ensureCommunityCommentsRealtime() {
    if (!sb || communityCommentsChannel) return;
    communityCommentsChannel = sb.channel('rn-community-matchup-comments')
      .on('postgres_changes', {
        event:'*',
        schema:'public',
        table:'community_matchup_comments'
      }, () => {
        window.dispatchEvent(new Event('rn-community-comments-changed'));
      })
      .subscribe();
  }

  // Public discussion for community matchups. Legacy thread aliases are read into
  // the canonical Community thread so comments created before card linking are not lost.
  window.__rnCommunityCommentsApi = {
    isConfigured: () => !!(hasConfig() && sb),
    isSignedIn: () => !!currentUser,
    load: async (threadKey, legacyThreadKeys = []) => {
      ensureCommunityCommentsRealtime();
      if (!sb) return {data:null,error:{message:'Connect a Supabase project to load community comments.'}};
      const canonical=String(threadKey || '').trim().slice(0,500);
      const keys=[...new Set([canonical,...(legacyThreadKeys||[]).map(x=>String(x||'').trim().slice(0,500))].filter(Boolean))];
      if (!canonical) return {data:null,error:{message:'The discussion thread is missing.'}};
      const result=await sb.from('community_matchup_comments')
        .select('id,thread_key,author_name,body,created_at')
        .in('thread_key',keys)
        .order('created_at',{ascending:true})
        .limit(500);
      if(result.error)return result;
      return {data:(result.data||[]).map(row=>({...row,can_delete:false})),error:null};
    },
    loadOwnedIds: async threadKeys => {
      ensureCommunityCommentsRealtime();
      if(!sb)return {data:null,error:{message:'Connect a Supabase project to check comment ownership.'}};
      if(!currentUser)return {data:[],error:null};
      const keys=[...new Set((threadKeys||[]).map(value=>String(value||'').trim()).filter(Boolean))];
      if(!keys.length)return {data:[],error:null};
      let result=await sb.rpc('my_community_matchup_comment_ids',{p_thread_keys:keys});
      if(result.error&&keys.length===1){
        result=await sb.rpc('my_community_matchup_comment_ids',{p_thread_key:keys[0]});
      }
      if(result.error)return {data:null,error:result.error};
      return {data:(result.data||[]).map(row=>String(row.comment_id||row.id||'')),error:null};
    },
    loadCounts: async threadKeys => {
      ensureCommunityCommentsRealtime();
      if (!sb) return {data:null,error:{message:'Connect a Supabase project to load community comment counts.'}};
      const keys=[...new Set((threadKeys||[]).map(value=>String(value||'').trim()).filter(Boolean))];
      const counts=Object.fromEntries(keys.map(key=>[key,0]));
      if(!keys.length)return {data:counts,error:null};
      const result=await sb.from('community_matchup_comments').select('thread_key').in('thread_key',keys);
      if(result.error)return {data:null,error:result.error};
      (result.data||[]).forEach(row=>{
        const key=String(row.thread_key||'');
        if(Object.prototype.hasOwnProperty.call(counts,key))counts[key]+=1;
      });
      return {data:counts,error:null};
    },
    add: async (threadKey, body) => {
      ensureCommunityCommentsRealtime();
      if (!requireAccount('comment on a community entry')) {
        return {data:null,error:{message:'Sign in is required to comment.'}};
      }
      const thread=String(threadKey||'').trim().slice(0,500);
      const message=String(body||'').trim().slice(0,500);
      if(!thread||!message)return {data:null,error:{message:'Write a comment before posting.'}};
      const result=await sb.from('community_matchup_comments').insert({
        thread_key:thread,owner_id:currentUser.id,
        author_name:communitySubmitterDisplayName(),body:message
      }).select('id,thread_key,author_name,body,created_at').single();
      if(!result.error)window.dispatchEvent(new Event('rn-community-comments-changed'));
      return result;
    },
    remove: async commentId => {
      ensureCommunityCommentsRealtime();
      if(!requireAccount('delete your comment'))return {data:null,error:{message:'Sign in is required to delete a comment.'}};
      const id=String(commentId||'').trim();
      if(!id)return {data:null,error:{message:'The comment ID is missing.'}};
      const result=await sb.from('community_matchup_comments').delete()
        .eq('id',id).select('id').maybeSingle();
      if(!result.error&&result.data?.id)window.dispatchEvent(new Event('rn-community-comments-changed'));
      return result;
    }
  };

  // Replace browser-local counters with account-backed directional community votes.
  window.voteItem = async function(kind, id) {
    const list = kind === 'counter' ? state.counterTips : state.combos;
    if (!list?.some(item => item.id === id)) return;
    await toggleCommunityVote(kind === 'counter' ? 'counter_tip' : 'synergy', id, 1);
  };
  window.voteGroupPair = async function(ruleId, key) {
    await toggleCommunityVote('group_counter', `${ruleId}::${key}`, 1);
  };
  window.voteComboPair = async function(ruleId, key) {
    await toggleCommunityVote('group_synergy', `${ruleId}::${key}`, 1);
  };

  // Public group directory and private-to-public publishing.
  function installGroupSwitch() {
    const panel = document.querySelector('#groupsPage .group-browser-panel');
    const heading = panel?.querySelector('.group-page-heading');
    if (!panel || !heading || $('rnGroupViewTabs')) return;
    const tabs = document.createElement('div'); tabs.id = 'rnGroupViewTabs'; tabs.className = 'rn-group-view-tabs';
    tabs.innerHTML = '<button type="button" data-group-view="mine" class="active">MY GROUPS <span>· PRIVATE</span></button><button type="button" data-group-view="community">COMMUNITY GROUPS <span>· PUBLIC</span></button>';
    heading.insertAdjacentElement('afterend', tabs);
    tabs.addEventListener('click', e => {
      const button = e.target.closest('[data-group-view]'); if (!button) return;
      setGroupView(button.dataset.groupView);
    });
    $('groupManagerList')?.addEventListener('click', onGroupListClick);
  }
  function setGroupView(view) {
    groupView = view === 'community' ? 'community' : 'mine';
    const page = $('groupsPage');
    page?.classList.toggle('rn-community-view', groupView === 'community');
    document.querySelectorAll('#rnGroupViewTabs [data-group-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.groupView === groupView));
    if (groupView === 'mine') {
      // Route through the shared renderer so the active Group card-layout wrapper
      // also runs after the private list is rebuilt.
      if (typeof window.renderGroupManager === 'function') window.renderGroupManager();
      else renderMyGroups();
    } else {
      renderCommunityGroups();
      loadCommunityGroups().catch(err => console.warn(err));
    }
  }
  function communityGroupSnapshot(group) {
    return {
      name:String(group?.name||'').trim(),
      icon:String(group?.icon||'✦'),
      description:String(group?.description||'').trim(),
      members:(Array.isArray(group?.members)?group.members:[]).map(String)
    };
  }
  function sameCommunityGroupSnapshot(group,snapshot) {
    if(!snapshot||typeof snapshot!=='object')return false;
    const current=communityGroupSnapshot(group);
    const saved=communityGroupSnapshot(snapshot);
    return current.name===saved.name&&current.icon===saved.icon&&current.description===saved.description
      &&current.members.join('|')===saved.members.join('|');
  }
  function renderMyGroups() {
    baseRenderGroupManager();
    const cards = document.querySelectorAll('#groupManagerList .group-manage-card[data-drop-group]');
    cards.forEach(card => {
      const group = (state.groups || []).find(g => String(g.id) === String(card.dataset.dropGroup));
      const actions = card.querySelector('.group-actions');
      if (!group || !actions) return;
      let status=actions.querySelector('.rn-group-community-status');
      let button=actions.querySelector('[data-rn-publish-group]');
      const fromCommunity=!!group.importedFromCommunity&&sameCommunityGroupSnapshot(group,group.communityImportSnapshot);
      const alreadySubmitted=!!group.communityPublishedSnapshot&&sameCommunityGroupSnapshot(group,group.communityPublishedSnapshot);
      if(fromCommunity||alreadySubmitted){
        button?.remove();
        if(!status){
          status=document.createElement('span');
          status.className='rn-group-community-status';
          actions.appendChild(status);
        }
        status.textContent=fromCommunity?'FROM COMMUNITY':'SUBMITTED TO COMMUNITY';
        status.title=fromCommunity?'Imported from Community Groups. Edit this group to publish your own version.':'This version has already been submitted. Edit it to submit an update.';
        return;
      }
      status?.remove();
      if(button)return;
      button = document.createElement('button'); button.type = 'button'; button.className = 'edit-btn rn-publish-group';
      button.dataset.rnPublishGroup = group.id; button.textContent = 'SUBMIT TO COMMUNITY'; button.title = 'Publish this private or edited group to Community Groups';
      actions.appendChild(button);
    });
  }
  const baseRenderGroupManager = window.renderGroupManager || (() => {});
  window.renderGroupManager = function() { if (groupView === 'community') renderCommunityGroups(); else renderMyGroups(); };
  function renderCommunityGroups() {
    const container = $('groupManagerList'); if (!container) return;
    if (!hasConfig() || !sb) {
      container.innerHTML = '<div class="rn-community-empty"><strong>Community Groups need a Supabase connection.</strong><br>Connect the project in SIGN IN to browse and vote on public hero groups. My Groups remain available privately.</div>'; return;
    }
    if (!communityGroups.length) {
      container.innerHTML = '<div class="rn-community-empty">No public groups have been submitted yet. Create a private group, then choose <strong>SUBMIT TO COMMUNITY</strong> to publish a copy.</div>'; return;
    }
    const sorted = [...communityGroups].sort((a,b) => (Number(b.vote_count)||0) - (Number(a.vote_count)||0) || String(a.name).localeCompare(String(b.name)));
    container.innerHTML = `<div class="rn-community-toolbar"><span><strong>PUBLIC DIRECTORY</strong> · ${sorted.length} groups</span><button class="btn" type="button" id="rnRefreshCommunityGroups">REFRESH</button></div><div class="rn-community-grid">${sorted.map(group => {
      const memberNames = Array.isArray(group.members) ? group.members : [];
      const memberHtml = memberNames.map(name => {
        const h = HEROES.find(hero => hero.name === name);
        return `<span class="rn-community-member">${h?.img ? `<img src="${escapeHtml(h.img)}" alt="" loading="lazy">` : ''}${escapeHtml(name)}</span>`;
      }).join('');
      const voted = myCommunityGroupVotes.has(group.id);
      const alreadySaved = (state.groups || []).some(g => g.name.toLowerCase() === String(group.name).toLowerCase() && g.members.join('|') === memberNames.join('|'));
      const iconKey = typeof window.normalizeIcon === 'function'
        ? window.normalizeIcon(String(group.icon || 'layers'))
        : String(group.icon || 'layers');
      const iconMarkup = typeof window.iconSvg === 'function'
        ? window.iconSvg(iconKey, 'group-svg-icon')
        : escapeHtml(group.icon || '✦');
      return `<article class="rn-community-card" data-rn-community-group="${escapeHtml(group.id)}"><div class="rn-community-card-head"><span class="rn-community-icon">${iconMarkup}</span><div class="rn-community-title"><strong>${escapeHtml(group.name)}</strong><small>${memberNames.length} HEROES · ${escapeHtml(new Date(group.created_at).toLocaleDateString())}</small></div></div><div class="rn-community-description">${escapeHtml(group.description || 'No description provided.')}</div><div class="rn-community-members">${memberHtml || '<span class="rn-community-member">No members</span>'}</div><div class="rn-community-card-foot"><button type="button" class="rn-group-vote ${voted?'voted':''}" data-rn-vote-group="${escapeHtml(group.id)}" title="${voted?'Remove your upvote':'Upvote this public group'}">▲ ${Number(group.vote_count)||0} UPVOTES</button><button type="button" class="btn" data-rn-add-group="${escapeHtml(group.id)}" ${alreadySaved?'disabled':''}>${alreadySaved?'IN MY GROUPS':'＋ ADD TO MY GROUPS'}</button></div></article>`;
    }).join('')}</div>`;
    $('rnRefreshCommunityGroups')?.addEventListener('click', () => loadCommunityGroups());
  }
  async function loadCommunityGroups() {
    if (!sb) return;
    const { data, error } = await sb.from('community_groups').select('id,owner_id,source_group_id,name,icon,description,members,vote_count,created_at').order('vote_count', {ascending:false}).limit(200);
    if (error) { console.warn('Community groups:', error); $('groupManagerList').innerHTML = `<div class="rn-community-empty"><strong>Unable to load public groups</strong><br><span style="white-space:pre-line">${escapeHtml(databaseErrorHelp(error))}</span></div>`; return; }
    communityGroups = data || [];
    myCommunityGroupVotes = new Set();
    if (currentUser) {
      const { data: votes, error: voteError } = await sb.from('community_group_votes').select('group_id').eq('user_id', currentUser.id);
      if (!voteError) (votes || []).forEach(row => myCommunityGroupVotes.add(row.group_id));
    }
    if (groupView === 'community') renderCommunityGroups();
  }
  async function publishPrivateGroup(groupId) {
    if (!requireAccount('submit a group to Community Groups')) return;
    // Publish a detached snapshot. Community submission must never mutate the private
    // group object (especially its name/icon) or reuse an editor draft by reference.
    const source = (state.groups || []).find(item => String(item.id) === String(groupId));
    if (!source) { toast('This private group is no longer available. Refresh My Groups and try again.'); return; }
    const group = {
      id: String(source.id),
      name: String(source.name || '').trim(),
      icon: String(source.icon || '✦'),
      description: String(source.description || ''),
      members: Array.isArray(source.members) ? [...source.members] : []
    };
    if (!group.name || !group.members.length) { toast('Add a group name and at least one hero before submitting.'); return; }
    const payload = {
      owner_id: currentUser.id, source_group_id: group.id,
      name: group.name, icon: group.icon, description: group.description,
      members: group.members
    };
    const { error } = await sb.from('community_groups').upsert(payload, {onConflict:'owner_id,source_group_id'});
    if (error) { toast(`Could not publish group: ${databaseErrorHelp(error)}`); return; }
    // Verify the in-memory private source is unchanged before refreshing public data.
    const stillPrivate = (state.groups || []).find(item => String(item.id) === group.id);
    if (stillPrivate) {
      if (stillPrivate.name !== group.name || stillPrivate.icon !== group.icon) {
        console.warn('Private group metadata changed during community publish; keeping the original saved values.');
        stillPrivate.name = group.name; stillPrivate.icon = group.icon;
      }
      stillPrivate.communityPublishedSnapshot = communityGroupSnapshot(stillPrivate);
      if (typeof persist === 'function') persist();
    }
    await loadCommunityGroups(); toast('Group submitted to the community'); setGroupView('community');
  }
  async function toggleCommunityGroupVote(groupId) {
    if (!requireAccount('upvote a Community Group')) return;
    const { data: existing, error: readError } = await sb.from('community_group_votes').select('id').eq('group_id',groupId).eq('user_id',currentUser.id).maybeSingle();
    if (readError) { toast(`Could not check vote: ${databaseErrorHelp(readError)}`); return; }
    const result = existing
      ? await sb.from('community_group_votes').delete().eq('id',existing.id)
      : await sb.from('community_group_votes').insert({group_id:groupId,user_id:currentUser.id});
    if (result.error) { toast(`Vote failed: ${databaseErrorHelp(result.error)}`); return; }
    await loadCommunityGroups();
  }
  function addCommunityGroupToMine(groupId) {
    const group = communityGroups.find(g => g.id === groupId); if (!group) return;
    const members = (Array.isArray(group.members) ? group.members : []).filter(name => HEROES.some(h => h.name === name));
    const nameExists = (state.groups || []).some(g => g.name.toLowerCase() === String(group.name).toLowerCase());
    const name = nameExists ? `${group.name} (Community)` : group.name;
    const imported=normalizeGroups([{id:makeId('group'),name,icon:group.icon||'✦',description:group.description||'',members}])[0];
    if(!imported){toast('This Community Group has no valid hero members.');return;}
    imported.importedFromCommunity=true;
    imported.communitySourceId=String(group.id);
    imported.communityImportSnapshot=communityGroupSnapshot(imported);
    state.groups = normalizeGroups([...(state.groups || []), imported]);
    persist(); renderGroupManager(); toast('Added to My Groups'); setGroupView('mine');
  }
  function onGroupListClick(e) {
    const publish = e.target.closest('[data-rn-publish-group]');
    const vote = e.target.closest('[data-rn-vote-group]');
    const add = e.target.closest('[data-rn-add-group]');
    if (publish) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      publishPrivateGroup(publish.dataset.rnPublishGroup); return;
    }
    if (vote) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      toggleCommunityGroupVote(vote.dataset.rnVoteGroup); return;
    }
    if (add) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      addCommunityGroupToMine(add.dataset.rnAddGroup); return;
    }
  }

  // Notebook links invite signed-in accounts to one shared tactical board.
  function shareUrl(token) {
    const url = new URL(location.href); url.searchParams.set('notebook', token); return url.toString();
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Link copied'); }
    catch (_) { const input = $('rnShareUrl'); if (input) { input.focus(); input.select(); document.execCommand('copy'); toast('Link copied'); } }
  }
  async function copyShareLink() { const value = $('rnShareUrl')?.value; if (value) await copyText(value); }
  async function createShareLink() {
    if (!requireAccount('create a collaborative notebook')) return;
    if (activeNotebook?.token) {
      $('rnShareUrl').value = shareUrl(activeNotebook.token); $('rnCopyShareBtn').disabled = false; $('rnShareMessage').textContent = 'This notebook is already shared. Send the same link to more collaborators.'; return;
    }
    const { data, error } = await sb.rpc('create_notebook_for_current_user', {
      p_title: state.playName || 'RivalsNotebook',
      p_data: notebookSnapshot()
    });
    if (error) {
      const setup = error.code === 'PGRST202' || error.code === '42883'
        ? ' The account-aware database function is not installed yet. Run supabase/migrations/20261202_create_notebook_rpc.sql in the connected Supabase project.'
        : '';
      $('rnShareMessage').textContent = `Could not create notebook: ${databaseErrorHelp(error)}${setup}`;
      return;
    }
    const created = Array.isArray(data) ? data[0] : data;
    if (!created?.id || !created?.share_token) {
      $('rnShareMessage').textContent = 'Could not create notebook: the database did not return a notebook ID and invitation token. Check the create_notebook_for_current_user function and try again.';
      return;
    }
    activeNotebook = {id:created.id,token:created.share_token};
    await connectNotebookRealtime();
    $('rnShareUrl').value = shareUrl(created.share_token); $('rnCopyShareBtn').disabled = false;
    $('rnShareMessage').textContent = 'Link created. Friends can open it, sign in, and join this live board. My Groups remain private.';
    setLiveStatus('LIVE NOTEBOOK READY','collab');
  }
  async function joinNotebookByToken(token) {
    if (!sb || !currentUser || !token) return;
    if (activeNotebook?.token === token) return;
    try {
      const { data: notebookId, error: joinError } = await sb.rpc('join_notebook_by_token', {p_share_token:token});
      if (joinError) throw joinError;
      const { data, error } = await sb.from('notebooks').select('id,title,share_token,data').eq('id',notebookId).single();
      if (error) throw error;
      activeNotebook = {id:data.id,token:data.share_token};
      applyNotebookSnapshot(data.data);
      await connectNotebookRealtime();
      setLiveStatus('LIVE COLLABORATION ON','collab');
      if ($('rnShareUrl')) $('rnShareUrl').value = shareUrl(token);
      if ($('rnShareMessage')) $('rnShareMessage').textContent = `Joined “${data.title || 'Shared Notebook'}”. Changes to the tactical whiteboard sync live.`;
      toast('Joined shared notebook');
    } catch (err) {
      console.error('Notebook join:', err);
      toast(`Could not join notebook: ${databaseErrorHelp(err)}`);
    }
  }
  function applyNotebookSnapshot(data) {
    if (!data || data.clientId === CLIENT_ID) return;
    applyingRemote = true;
    try {
      if (typeof data.playName === 'string') state.playName = data.playName || 'Untitled Play';
      if (Array.isArray(data.plays)) state.plays = normalizePlays(data.plays);
      if (Object.prototype.hasOwnProperty.call(data, 'activePlayId')) state.activePlayId = data.activePlayId || null;
      if (Array.isArray(data.playItems)) state.playItems = normalizePlayItems(data.playItems);
      if (typeof renderPlaybook === 'function') renderPlaybook();
      setLiveStatus('LIVE UPDATE RECEIVED','collab');
    } finally { applyingRemote = false; }
  }
  async function connectNotebookRealtime() {
    if (!sb || !activeNotebook) return;
    if (notebookChannel) { await sb.removeChannel(notebookChannel); notebookChannel = null; }
    const channel = sb.channel(`rivalsnotebook:${activeNotebook.id}`, {config:{presence:{key:currentUser.id}}});
    channel.on('postgres_changes', {event:'UPDATE',schema:'public',table:'notebooks',filter:`id=eq.${activeNotebook.id}`}, payload => {
      const next = payload.new?.data;
      if (!applyingRemote && next?.clientId !== CLIENT_ID) applyNotebookSnapshot(next);
    });
    channel.on('presence', {event:'sync'}, () => {
      const presence = channel.presenceState();
      const online = Object.keys(presence).length;
      setLiveStatus(`LIVE · ${online} ONLINE`, 'collab');
    });
    channel.subscribe(async status => {
      if (status === 'SUBSCRIBED') {
        await channel.track({user_id:currentUser.id,display_name:String(currentUser.email||'Member').split('@')[0],joined_at:new Date().toISOString()});
      }
    });
    notebookChannel = channel;
  }
  async function saveNotebookNow() {
    if (!sb || !currentUser || !activeNotebook || applyingRemote) return;
    const payload = notebookSnapshot();
    const {error} = await sb.from('notebooks').update({title:state.playName||'RivalsNotebook',data:payload,updated_at:new Date().toISOString()}).eq('id',activeNotebook.id);
    if (error) { console.warn('Notebook save:',error); setLiveStatus(error.code === 'PGRST205' ? 'DATABASE SETUP REQUIRED' : 'COLLAB SYNC ISSUE',''); message(databaseErrorHelp(error)); }
  }

  // Extend the app's existing local persistence with account and shared-notebook saves.
  const originalPersist = window.persist;
  if (typeof originalPersist === 'function') {
    window.persist = function() {
      originalPersist();
      if (!applyingRemote) {
        workspaceMutationRevision += 1;
        if (sb && currentUser) storeAccountBackup(currentUser.id, workspaceSnapshot());
        scheduleCloudSave();
      }
    };
  }

  function installCommunityRibbons() {
    $('rnCounterRibbon')?.remove();
    $('rnSynergyRibbon')?.remove();
  }

  function installPlaybookAccountControls() {
    const topbar = document.querySelector('#playbookPage .playbook-topbar');
    const exit = $('exitPlaybookBtn');
    if (!topbar || !exit || $('rnPlaybookAccountActions')) return;
    const actions = document.createElement('div');
    actions.className = 'rn-playbook-account-actions';
    actions.id = 'rnPlaybookAccountActions';
    actions.innerHTML = '<span id="rnPlaybookLiveStatus" class="rn-live-status">LOCAL WORKSPACE</span><button class="btn rn-playbook-share" type="button" id="rnPlaybookShareBtn">COLLABORATE</button><button class="btn rn-playbook-auth" type="button" id="rnPlaybookAuthBtn">SIGN IN</button>';
    topbar.insertBefore(actions, exit);
    $('rnPlaybookShareBtn')?.addEventListener('click', () => $('rnShareBtn')?.click());
    $('rnPlaybookAuthBtn')?.addEventListener('click', () => $('rnAuthBtn')?.click());
    syncPlaybookAccountControls();
  }

  // Keyboard and zoom UI compatibility: prevent tool clicks being absorbed by drawing listeners.
  function protectBoardControls() {
    const board = $('playBoard');
    const controls = document.querySelector('.board-surface-zoom');
    if (!board || !controls || controls.dataset.rnProtected) return;
    controls.dataset.rnProtected = '1';
    // Rebind the original controls after removing their earlier listeners, and call
    // the actual zoom closure so pan offsets, limits and the zoom label stay in sync.
    ['boardZoomOutBtn','boardZoomInBtn'].forEach(id => {
      const oldButton = $(id); if (!oldButton) return;
      const button = oldButton.cloneNode(true); oldButton.replaceWith(button);
      button.addEventListener('pointerdown', e => e.stopPropagation());
      button.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        const current = typeof window.__rnGetBoardZoom === 'function' ? window.__rnGetBoardZoom() : .65;
        if (typeof window.__rnSetBoardZoom === 'function') window.__rnSetBoardZoom(current + (id === 'boardZoomInBtn' ? .1 : -.1));
      });
    });
    controls.addEventListener('pointerdown', e => e.stopPropagation());
    // Capturing board handler guarantees zoom chrome never starts a marquee or pen stroke.
    board.addEventListener('pointerdown', e => { if (e.target.closest('.board-surface-zoom')) e.stopPropagation(); }, true);
  }

  // Initial app-level visual changes and data hydration.
  installModals();
  installGroupSwitch();
  installCommunityRibbons();
  installPlaybookAccountControls();
  protectBoardControls();
  const originalSwitchPage = window.switchPage;
  if (typeof originalSwitchPage === 'function') {
    window.switchPage = function(pageName) {
      const previousPage = state.activePage;
      originalSwitchPage(pageName);
      if (pageName === 'groupsPage' && previousPage !== pageName) renderGroupManager();
      if (pageName === 'synergiesPage' && previousPage !== pageName) {
        // Refresh vote data without calling the full app render. A full render
        // switches to the active page again, which used to start another refresh.
        refreshCommunityVotes(false).then(refreshed => {
          if (refreshed && state.activePage === 'synergiesPage') renderComboResults();
        }).catch(error => console.warn('Synergies vote refresh:', error));
      }
    };
  }
  const startup = async () => {
    if (hasConfig()) {
      const ok = await initializeSupabase();
      if (ok) {
        await refreshCommunityVotes(false);
        installVoteRealtime();
      }
    } else {
      updateAccountButton();
    }
    if (groupView === 'mine') {
      if (typeof window.renderGroupManager === 'function') window.renderGroupManager();
      else renderMyGroups();
    }
    const shareToken = new URLSearchParams(location.search).get('notebook');
    if (shareToken && !currentUser) { showModal('rnAuthModal'); message('Sign in to join the shared notebook.'); }
  };
  function installVoteRealtime() {
    if (!sb || voteChannel) return;
    voteChannel = sb.channel('rivalsnotebook:community-votes')
      .on('postgres_changes',{event:'*',schema:'public',table:'community_vote_totals'},()=>refreshCommunityVotes(true))
      .subscribe();
    groupChannel = sb.channel('rivalsnotebook:community-groups')
      .on('postgres_changes',{event:'*',schema:'public',table:'community_groups'},()=>{ if (groupView==='community') loadCommunityGroups(); })
      .subscribe();
    matchupChannel = sb.channel('rivalsnotebook:community-matchups')
      .on('postgres_changes',{event:'*',schema:'public',table:'community_matchups'},()=>window.dispatchEvent(new CustomEvent('rn-community-matchups-changed')))
      .subscribe();
  }

  function installVisibleAppRefresh() {
    if (window.__rnVisibleAppRefreshInstalled) return;
    window.__rnVisibleAppRefreshInstalled = true;
    const refreshOnResume = async () => {
      if (document.visibilityState === 'hidden' || visibleRefreshBusy) return;
      const now = Date.now();
      if (now - lastVisibleRefreshAt < 10000) return;
      lastVisibleRefreshAt = now;
      visibleRefreshBusy = true;
      try {
        // Refresh vote totals after a long background interval without rebuilding
        // the active Community notebook or resetting its loaded rows.
        if (sb) await refreshCommunityVotes(false);
      } catch (error) {
        console.warn('RIVALSNOTEBOOK resume refresh:', error);
      } finally {
        visibleRefreshBusy = false;
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshOnResume();
    });
  }
  installVisibleAppRefresh();
  startup().catch(err => { console.error('RIVALSNOTEBOOK startup:',err); setLiveStatus('CLOUD SYNC ERROR',''); });
})();


/* Load Playbook patches in dependency order after the inline notebook UI is ready. */
(() => {
  if (window.__rnV1334PatchLoader) return;
  window.__rnV1334PatchLoader = true;
  const v1334 = document.createElement('script');
  v1334.src = './rn-v1334-playbook-upgrades.js?v=1378';
  v1334.async = false;
  v1334.onerror = () => console.error('RIVALSNOTEBOOK v13.34 Playbook upgrades could not be loaded.');
  v1334.onload = () => {
    const v1335 = document.createElement('script');
    v1335.src = './rn-v1335-regression-fixes.js?v=1378';
    v1335.async = false;
    v1335.onerror = () => console.error('RIVALSNOTEBOOK v13.35 regression fixes could not be loaded.');
    v1335.onload = () => {
      const v1337 = document.createElement('script');
      v1337.src = './rn-v1337-community-voting.js?v=1378';
      v1337.async = false;
      v1337.onerror = () => console.error('RIVALSNOTEBOOK v13.37 community voting UI could not be loaded.');
      v1337.onload = () => {
        const v1338 = document.createElement('script');
        v1338.src = './rn-v1338-pairing-attribution.js?v=1378';
        v1338.async = false;
        v1338.onerror = () => console.error('RIVALSNOTEBOOK v13.38 pairing and attribution updates could not be loaded.');
        v1338.onload = () => {
          const v1344 = document.createElement('script');
          v1344.src = './rn-v1344-ui-updates.js?v=1378';
          v1344.async = false;
          v1344.onerror = () => console.error('RIVALSNOTEBOOK v13.60 UI updates could not be loaded.');
          v1344.onload = () => {
            const v1365 = document.createElement('script');
            v1365.src = './rn-v1365-requested-updates.js?v=1378';
            v1365.async = false;
            v1365.onerror = () => console.error('RIVALSNOTEBOOK v13.65 requested updates could not be loaded.');
            v1365.onload = () => {
              const v1366 = document.createElement('script');
              v1366.src = './rn-v1366-requested-updates.js?v=1378';
              v1366.async = false;
              v1366.onerror = () => console.error('RIVALSNOTEBOOK v13.66 requested updates could not be loaded.');
              v1366.onload = () => {
                const v1367 = document.createElement('script');
                v1367.src = './rn-v1367-requested-updates.js?v=1378';
                v1367.async = false;
                v1367.onerror = () => console.error('RIVALSNOTEBOOK v13.67 requested updates could not be loaded.');
                v1367.onload = () => {
                  const v1368 = document.createElement('script');
                  v1368.src = './rn-v1368-requested-updates.js?v=1383';
                  v1368.async = false;
                  v1368.onerror = () => console.error('RIVALSNOTEBOOK v13.68 requested updates could not be loaded.');
                  document.head.appendChild(v1368);
                };
                document.head.appendChild(v1367);
              };
              document.head.appendChild(v1366);
            };
            document.head.appendChild(v1365);
          };
          document.head.appendChild(v1344);
        };
        document.head.appendChild(v1338);
      };
      document.head.appendChild(v1337);
    };
    document.head.appendChild(v1335);
  };
  document.head.appendChild(v1334);
})();
