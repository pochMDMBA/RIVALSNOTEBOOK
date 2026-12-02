/* RIVALSNOTEBOOK v13.84: My Notebook and public Community Synergies / Counterpicker. */
(() => {
  'use strict';
  if (window.__rnV1384NotebookCommunityLoaded) return;
  window.__rnV1384NotebookCommunityLoaded = true;

  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
  const importedFilters = {synergy:false,counter_tip:false};
  const panels = {};
  const notify = message => {
    if (typeof window.toast === 'function') window.toast(message);
    else console.info('[RIVALSNOTEBOOK]',message);
  };
  const stateRef = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  };
  const localRecords = kind => {
    const s = stateRef();
    if (!s) return [];
    return kind === 'synergy' ? (s.combos || []) : (s.counterTips || []);
  };
  const communityApi = {
    isConfigured:() => !!window.__rnCommunityMatchupsApi?.isConfigured?.(),
    currentUserId:() => String(window.__rnCommunityMatchupsApi?.currentUserId?.() || ''),
    voteSummary:(kind,id) => window.__rnCommunityMatchupsApi?.voteSummary?.(kind,id) || {count:0,direction:0},
    load:(kind) => window.__rnCommunityMatchupsApi?.load?.(kind) || Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    publish:(kind,record) => window.__rnCommunityMatchupsApi?.publish?.(kind,record) || Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    vote:(kind,id) => window.__rnCommunityMatchupsApi?.vote?.(kind,id) || Promise.resolve(false)
  };

  function isCustomRecord(record,kind) {
    if (!record) return false;
    if (kind === 'synergy' && (
      record.official === true || record.official === 'true' ||
      record.isOfficial === true || record.officialTeamUp === true
    )) return false;
    if (record.importedFromCommunity) return true;
    if (String(record.submittedByEmail || '').trim() || String(record.submittedByName || '').trim()) return true;
    const id = String(record.id || '');
    const source = String(record.source || '');
    if (kind === 'synergy') {
      return /^(combo-|combo-migrated-)/i.test(id)
        || /Community edited|Community synergy|Official Team-Up · user entry/i.test(source);
    }
    return /^(tip-|override-|tip-migrated-|rn-v135-c[0-9]+)/i.test(id)
      || /^(Community edited|Individual override|Community tip|Player-submitted mechanics tip)$/i.test(source);
  }
  function getPrivateRows(kind) {
    return localRecords(kind).filter(record => isCustomRecord(record,kind))
      .filter(record => importedFilters[kind] || !record.importedFromCommunity)
      .slice().sort((a,b) => {
        const key = record => kind === 'synergy'
          ? String(record.a || '') + ' ' + String(record.b || '')
          : String(record.hero || '') + ' ' + String(record.against || '');
        return key(a).localeCompare(key(b));
      });
  }
  function recordTitle(record,kind) {
    return kind === 'synergy'
      ? String(record.a || 'Unknown hero') + ' + ' + String(record.b || 'Unknown hero')
      : String(record.hero || 'Unknown hero') + ' vs ' + String(record.against || 'Unknown target');
  }
  function recordMeta(record,kind) {
    return kind === 'synergy'
      ? String(record.strength || 'strong').toUpperCase() + ' · SYNERGY'
      : String(record.tier || 'moderate').toUpperCase() + ' COUNTERPICK';
  }
  function cardMarkup(record,kind,isPublic,row) {
    const title = escapeHtml(recordTitle(record,kind));
    const meta = escapeHtml(recordMeta(record,kind));
    const reason = escapeHtml(record.reason || 'No description provided.');
    if (!isPublic) {
      const id = escapeHtml(record.id);
      const label = record.importedFromCommunity ? 'IMPORTED FROM COMMUNITY' : 'MY NOTEBOOK';
      return '<article class="rn-notebook-card rn-notebook-private-card">' +
        '<div class="rn-notebook-card-head"><div class="rn-notebook-card-title">' + title + '</div><span class="rn-notebook-card-meta">' + meta + '</span></div>' +
        '<div class="rn-notebook-card-reason">' + reason + '</div>' +
        '<div class="rn-notebook-card-foot"><span class="rn-notebook-private-label">' + label + '</span>' +
        '<div class="rn-notebook-actions"><button type="button" class="rn-notebook-action" data-rn-action="edit" data-rn-id="' + id + '">EDIT</button>' +
        '<button type="button" class="rn-notebook-action rn-notebook-submit" data-rn-action="submit" data-rn-id="' + id + '">SUBMIT TO COMMUNITY</button></div></div></article>';
    }
    const votes = communityApi.voteSummary(kind,row.id);
    const count = Math.max(0,Math.trunc(Number(votes.count) || 0));
    const voted = Number(votes.direction) === 1;
    const mine = communityApi.currentUserId() === String(row.owner_id || '');
    const alreadyImported = localRecords(kind).some(item => String(item.communitySourceId || '') === String(row.id))
      || (mine && localRecords(kind).some(item => String(item.id || '') === String(row.source_id || '')));
    return '<article class="rn-notebook-card rn-notebook-community-card">' +
      '<div class="rn-notebook-card-head"><div class="rn-notebook-card-title">' + title + '</div><span class="rn-notebook-card-meta">' + meta + '</span></div>' +
      '<div class="rn-notebook-card-reason">' + reason + '</div>' +
      '<div class="rn-notebook-card-foot rn-notebook-community-foot">' +
      '<span class="rn-notebook-author">Submitted by ' + escapeHtml(row.submitted_by_name || 'Community member') + '</span>' +
      '<div class="rn-notebook-actions"><button type="button" class="rn-notebook-upvote ' + (voted ? 'voted' : '') +
      '" data-rn-action="vote" data-rn-id="' + escapeHtml(row.id) + '" aria-pressed="' + (voted ? 'true' : 'false') + '">▲ ' + count + ' UPVOTES</button>' +
      '<button type="button" class="rn-notebook-action rn-notebook-import" data-rn-action="import" data-rn-id="' + escapeHtml(row.id) + '"' +
      (alreadyImported ? ' disabled' : '') + '>' + (alreadyImported ? 'IN MY NOTEBOOK' : 'IMPORT TO NOTEBOOK') + '</button></div></div></article>';
  }
  function emptyMarkup(message) {
    return '<div class="rn-notebook-empty">' + message + '</div>';
  }
  function renderPanel(panel) {
    const kind = panel.dataset.rnNotebookType;
    const view = panel.dataset.rnView || 'mine';
    const isSynergy = kind === 'synergy';
    const mineTitle = isSynergy ? 'My Notebook - Synergies' : 'My Notebook - Counterpicker';
    const publicTitle = isSynergy ? 'Community Synergies - Public' : 'Community Counterpicker - Public';
    panel.querySelector('[data-rn-notebook-title]').textContent = view === 'mine' ? mineTitle : publicTitle;
    panel.querySelectorAll('[data-rn-notebook-view]').forEach(button => {
      const active = button.dataset.rnNotebookView === view;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
    });
    const filter = panel.querySelector('[data-rn-notebook-filter]');
    filter.hidden = view !== 'mine';
    filter.querySelector('input').checked = !!importedFilters[kind];
    const list = panel.querySelector('[data-rn-notebook-cards]');
    if (view === 'mine') {
      const rows = getPrivateRows(kind);
      list.innerHTML = rows.length ? rows.map(record => cardMarkup(record,kind,false,null)).join('')
        : emptyMarkup('No private entries yet. Add a ' + (kind === 'synergy' ? 'synergy' : 'counterpick') +
          ' and choose <strong>SUBMIT TO COMMUNITY</strong> when you are ready to share it.');
      return;
    }
    if (panel._rnLoading) { list.innerHTML = emptyMarkup('Loading public community entries…'); return; }
    if (panel._rnError) { list.innerHTML = emptyMarkup(escapeHtml(panel._rnError)); return; }
    const rows = (panel._rnRows || []).slice().sort((a,b) =>
      communityApi.voteSummary(kind,b.id).count - communityApi.voteSummary(kind,a.id).count
      || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    );
    list.innerHTML = rows.length ? rows.map(row => cardMarkup(row.payload || {},kind,true,row)).join('')
      : emptyMarkup('No public entries have been submitted yet. Add one to My Notebook, then choose <strong>SUBMIT TO COMMUNITY</strong>.');
  }
  function renderAll() {
    Object.values(panels).forEach(panel => { if (panel) renderPanel(panel); });
  }
  async function loadCommunity(panel) {
    const kind = panel.dataset.rnNotebookType;
    const token = (panel._rnLoadToken || 0) + 1;
    panel._rnLoadToken = token;
    panel._rnLoading = true;
    panel._rnError = '';
    renderPanel(panel);
    if (!communityApi.isConfigured()) {
      panel._rnLoading = false;
      panel._rnError = 'Community access requires a Supabase connection. Configure the project in SIGN IN to browse and vote.';
      renderPanel(panel);
      return;
    }
    try {
      const result = await communityApi.load(kind);
      if (panel._rnLoadToken !== token) return;
      if (result?.error) {
        const detail = String(result.error.message || result.error);
        panel._rnError = /community_matchups|schema cache|does not exist|PGRST205/i.test(detail)
          ? 'The public Community Synergies / Counterpicker table is not set up yet. Run supabase/migrations/20261202_community_matchups.sql in the connected Supabase project, then refresh this page.'
          : 'Could not load community entries: ' + detail;
        panel._rnRows = [];
      } else {
        panel._rnRows = Array.isArray(result?.data) ? result.data : [];
        panel._rnError = '';
      }
    } catch (error) {
      if (panel._rnLoadToken !== token) return;
      panel._rnRows = [];
      panel._rnError = 'Could not load community entries: ' + String(error?.message || error);
    }
    panel._rnLoading = false;
    renderPanel(panel);
  }
  function findPrivateRecord(kind,id) {
    return localRecords(kind).find(record => String(record.id) === String(id)) || null;
  }
  function importCommunityRecord(panel,rowId) {
    const kind = panel.dataset.rnNotebookType;
    const row = (panel._rnRows || []).find(item => String(item.id) === String(rowId));
    if (!row || !row.payload || typeof row.payload !== 'object') return;
    const s = stateRef();
    if (!s) return;
    const alreadyImported = localRecords(kind).some(item => String(item.communitySourceId || '') === String(row.id));
    if (alreadyImported) { notify('This entry is already in your notebook.'); return; }
    const copy = Object.assign({},row.payload);
    copy.id = (kind === 'synergy' ? 'combo-community-' : 'tip-community-')
      + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,8);
    copy.importedFromCommunity = true;
    copy.communitySourceId = String(row.id);
    copy.communitySubmitterName = String(row.submitted_by_name || 'Community member');
    copy.source = 'Community import';
    copy.votes = 0;
    copy.myVote = false;
    copy.myVoteDirection = 0;
    if (kind === 'synergy') {
      copy.official = false;
      s.combos = [...(s.combos || []),copy];
    } else {
      s.counterTips = [...(s.counterTips || []),copy];
    }
    window.persist?.();
    window.render?.();
    renderPanel(panel);
    notify('Imported to My Notebook. Turn on “Include Imported from Community” to display it in the private list.');
  }
  async function submitPrivateRecord(panel,id,button) {
    const kind = panel.dataset.rnNotebookType;
    const record = findPrivateRecord(kind,id);
    if (!record) { notify('This notebook entry is no longer available.'); return; }
    button.disabled = true;
    try {
      const result = await communityApi.publish(kind,record);
      if (result?.error) notify('Could not submit this entry: ' + String(result.error.message || result.error));
      else {
        notify('Submitted to the public community.');
        await loadCommunity(panel);
      }
    } catch (error) {
      notify('Could not submit this entry: ' + String(error?.message || error));
    } finally {
      button.disabled = false;
    }
  }
  async function handlePanelClick(event,panel) {
    const tab = event.target.closest('[data-rn-notebook-view]');
    if (tab) {
      panel.dataset.rnView = tab.dataset.rnNotebookView === 'community' ? 'community' : 'mine';
      renderPanel(panel);
      if (panel.dataset.rnView === 'community') await loadCommunity(panel);
      return;
    }
    const button = event.target.closest('[data-rn-action]');
    if (!button) return;
    const action = button.dataset.rnAction;
    const id = button.dataset.rnId;
    const kind = panel.dataset.rnNotebookType;
    if (action === 'edit') {
      const record = findPrivateRecord(kind,id);
      if (!record) return;
      if (kind === 'synergy') window.openComboEditor?.(record);
      else window.openCounterEditor?.(record);
    } else if (action === 'submit') {
      event.preventDefault();
      await submitPrivateRecord(panel,id,button);
    } else if (action === 'vote') {
      button.disabled = true;
      try { await communityApi.vote(kind,id); }
      catch (error) { notify('Vote failed: ' + String(error?.message || error)); }
      button.disabled = false;
      renderPanel(panel);
    } else if (action === 'import') {
      importCommunityRecord(panel,id);
    }
  }
  function createPanel(kind,mount) {
    const existing = document.querySelector('[data-rn-notebook-panel="' + kind + '"]');
    if (existing) return existing;
    const isSynergy = kind === 'synergy';
    const mineTitle = isSynergy ? 'My Notebook - Synergies' : 'My Notebook - Counterpicker';
    const publicTitle = isSynergy ? 'Community Synergies - Public' : 'Community Counterpicker - Public';
    const panel = document.createElement('section');
    panel.className = 'rn-matchup-notebook';
    panel.dataset.rnNotebookPanel = kind;
    panel.dataset.rnNotebookType = kind;
    panel.dataset.rnView = 'mine';
    panel.innerHTML =
      '<div class="rn-notebook-section-head"><div class="rn-notebook-section-title" data-rn-notebook-title>' + mineTitle + '</div>' +
      '<div class="rn-notebook-tabs" role="tablist" aria-label="' + (isSynergy ? 'Synergy notebook views' : 'Counterpicker notebook views') + '">' +
      '<button type="button" class="active" data-rn-notebook-view="mine" role="tab" aria-selected="true">' + mineTitle + '</button>' +
      '<button type="button" data-rn-notebook-view="community" role="tab" aria-selected="false">' + publicTitle + '</button></div></div>' +
      '<label class="rn-notebook-filter" data-rn-notebook-filter><input type="checkbox" data-rn-notebook-imported> <span>Include Imported from Community</span></label>' +
      '<div class="rn-notebook-cards" data-rn-notebook-cards></div>';
    mount.insertAdjacentElement('afterend',panel);
    panel.addEventListener('click',event => handlePanelClick(event,panel));
    panel.addEventListener('change',event => {
      const input = event.target.closest('[data-rn-notebook-imported]');
      if (!input) return;
      importedFilters[kind] = !!input.checked;
      renderPanel(panel);
    });
    return panel;
  }
  function installStyles() {
    if ($('rn-v1384-notebook-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1384-notebook-styles';
    style.textContent =
      '.rn-matchup-notebook{margin:14px 0 8px;padding:12px;border:1px solid #4d5d6a;border-radius:8px;background:linear-gradient(145deg,#202c36,#293641);min-width:0}' +
      '.rn-notebook-section-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:9px;margin-bottom:9px}' +
      '.rn-notebook-section-title{font-size:13px;font-weight:950;letter-spacing:.035em;color:#f0d98c}' +
      '.rn-notebook-tabs{display:flex;flex-wrap:wrap;gap:5px;min-width:0}' +
      '.rn-notebook-tabs button{min-height:28px;padding:5px 8px;border:1px solid #536574;border-radius:5px;background:#202b35;color:#b8c6d1;font-size:8px;font-weight:900;letter-spacing:.035em;cursor:pointer}' +
      '.rn-notebook-tabs button.active{border-color:#d5b75d;background:#4a432e;color:#ffe9a4;box-shadow:inset 0 0 0 1px #e0c35b22}' +
      '.rn-notebook-filter{display:flex;align-items:center;gap:6px;margin:0 0 9px;color:#bdcbd5;font-size:9px;font-weight:750;cursor:pointer}' +
      '.rn-notebook-filter[hidden]{display:none!important}.rn-notebook-filter input{accent-color:#dfc26d}' +
      '.rn-notebook-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:8px;align-content:start}' +
      '.rn-notebook-card{display:flex;flex-direction:column;gap:8px;min-width:0;min-height:150px;padding:10px;border:1px solid #526372;border-radius:7px;background:linear-gradient(145deg,#35434f,#26323d);box-shadow:0 3px 10px #0003}' +
      '.rn-notebook-card-head{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}' +
      '.rn-notebook-card-title{font-size:11px;font-weight:950;line-height:1.3;color:#f1f5f8;overflow-wrap:anywhere}' +
      '.rn-notebook-card-meta{font-size:7px;font-weight:900;letter-spacing:.08em;color:#d8c47b}' +
      '.rn-notebook-card-reason{flex:1;min-width:0;color:#c9d5dd;font-size:9px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}' +
      '.rn-notebook-card-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:7px;margin-top:auto;padding-top:8px;border-top:1px solid #4c5c68}' +
      '.rn-notebook-private-label{font-size:7px;font-weight:900;letter-spacing:.07em;color:#91a6b5}' +
      '.rn-notebook-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px;margin-left:auto}' +
      '.rn-notebook-action{min-height:25px;padding:5px 7px;border:1px solid #657887;border-radius:4px;background:#304451;color:#e4edf3;font-size:7px;font-weight:950;letter-spacing:.04em;cursor:pointer}' +
      '.rn-notebook-submit,.rn-notebook-import{border-color:#65aa90;background:#214b40;color:#d7fff0}' +
      '.rn-notebook-action:disabled,.rn-notebook-upvote:disabled{opacity:.55;cursor:default}' +
      '.rn-notebook-upvote{min-height:26px;padding:5px 8px;border:1px solid #b69a4c;border-radius:999px;background:#51452a;color:#ffe7a0;font-size:8px;font-weight:950;cursor:pointer}' +
      '.rn-notebook-upvote.voted{border-color:#77d6c5;background:#1d625b;color:#eafffb}' +
      '.rn-notebook-community-foot{align-items:flex-end}' +
      '.rn-notebook-author{display:block;max-width:45%;margin-right:auto;color:#9eb2c0;font-size:8px;font-weight:750;line-height:1.35;overflow-wrap:anywhere}' +
      '.rn-notebook-empty{grid-column:1/-1;padding:14px;border:1px dashed #586a78;border-radius:6px;background:#2c3944;color:#c0ccd5;font-size:9px;line-height:1.5}' +
      '#groupsPage #groupRulesManagerList .group-rules-grid,#groupsPage #groupSynergyRulesManagerList .group-rules-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:start!important;align-content:start!important;grid-auto-flow:row!important;gap:9px!important}' +
      '#groupsPage #groupRulesManagerList .group-rules-grid>.group-rule-card,#groupsPage #groupSynergyRulesManagerList .group-rules-grid>.group-rule-card{box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;justify-self:stretch!important;align-self:start!important}' +
      '@media(max-width:720px){#groupsPage #groupRulesManagerList .group-rules-grid,#groupsPage #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}' +
      '@media(max-width:420px){#groupsPage #groupRulesManagerList .group-rules-grid,#groupsPage #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:minmax(0,1fr)!important}}' +
      '@media(max-width:600px){.rn-notebook-section-head{align-items:flex-start;flex-direction:column}.rn-notebook-author{max-width:100%;width:100%}.rn-notebook-community-foot{align-items:flex-start}.rn-notebook-community-foot .rn-notebook-actions{width:100%;margin-left:0}}';
    document.head.appendChild(style);
  }
  function install() {
    if (!$('rn-v1383-four-group-rule-cards')) return false;
    installStyles();
    const counter = $('counterResults');
    const synergy = $('comboResults');
    if (!counter || !synergy) return false;
    panels.counter_tip = createPanel('counter_tip',counter);
    panels.synergy = createPanel('synergy',synergy);
    renderAll();
    return true;
  }
  function boot() {
    if (!install()) window.setTimeout(boot,120);
  }
  boot();

  const priorRender = window.render;
  if (typeof priorRender === 'function' && !priorRender.__rnV1384NotebookRender) {
    const wrapped = function() {
      const result = priorRender.apply(this,arguments);
      renderAll();
      return result;
    };
    wrapped.__rnV1384NotebookRender = true;
    window.render = wrapped;
  }
  window.addEventListener('rn-account-state-changed',() => {
    renderAll();
    Object.values(panels).forEach(panel => {
      if (panel?.dataset.rnView === 'community') loadCommunity(panel);
    });
  });
  window.addEventListener('rn-community-matchups-changed',() => {
    Object.values(panels).forEach(panel => {
      if (panel?.dataset.rnView === 'community') loadCommunity(panel);
    });
  });
})();