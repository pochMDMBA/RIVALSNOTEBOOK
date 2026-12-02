/* RIVALSNOTEBOOK v13.85: notebook views integrated into the existing Synergies and Counterpicker card areas. */
(() => {
  'use strict';
  if (window.__rnV1385IntegratedNotebookTabsLoaded) return;
  window.__rnV1385IntegratedNotebookTabsLoaded = true;

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
  const stateRef = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };
  const importedFilters = {synergy:false,counter_tip:false};
  const panels = {};
  const notify = message => {
    if (typeof window.toast === 'function') window.toast(message);
    else console.info('[RIVALSNOTEBOOK]',message);
  };
  const communityApi = {
    isConfigured:() => !!window.__rnCommunityMatchupsApi?.isConfigured?.(),
    currentUserId:() => String(window.__rnCommunityMatchupsApi?.currentUserId?.() || ''),
    voteSummary:(kind,id) => window.__rnCommunityMatchupsApi?.voteSummary?.(kind,id) || {count:0,direction:0},
    load:kind => window.__rnCommunityMatchupsApi?.load?.(kind) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    publish:(kind,record) => window.__rnCommunityMatchupsApi?.publish?.(kind,record) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    vote:(kind,id) => window.__rnCommunityMatchupsApi?.vote?.(kind,id) || Promise.resolve(false)
  };
  const localRecords = kind => {
    const s = stateRef();
    if (!s) return [];
    return kind === 'synergy' ? (s.combos || []) : (s.counterTips || []);
  };
  function selectedHeroes(kind) {
    const s = stateRef();
    return kind === 'synergy' ? (s?.ally || []) : (s?.enemy || []);
  }
  function hasSelectedHero(kind) {
    return selectedHeroes(kind).length > 0;
  }
  function matchesSelectedHero(record,kind) {
    const selected = new Set(selectedHeroes(kind).map(name => String(name).toLowerCase()));
    if (!selected.size) return false;
    if (kind === 'synergy') {
      return selected.has(String(record?.a || '').toLowerCase())
        || selected.has(String(record?.b || '').toLowerCase());
    }
    return selected.has(String(record?.against || '').toLowerCase());
  }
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
  function recordTitle(record,kind) {
    return kind === 'synergy'
      ? String(record.a || 'Unknown hero') + ' + ' + String(record.b || 'Unknown hero')
      : String(record.hero || 'Unknown hero') + ' vs ' + String(record.against || 'Unknown target');
  }
  function privateRows(kind) {
    return localRecords(kind)
      .filter(record => isCustomRecord(record,kind))
      .filter(record => importedFilters[kind] || !record.importedFromCommunity)
      .filter(record => matchesSelectedHero(record,kind))
      .slice()
      .sort((a,b) => recordTitle(a,kind).localeCompare(recordTitle(b,kind)));
  }
  function recordMeta(record,kind) {
    return kind === 'synergy'
      ? String(record.strength || 'strong').toUpperCase() + ' · SYNERGY'
      : String(record.tier || 'moderate').toUpperCase() + ' COUNTERPICK';
  }
  function privateCard(record,kind) {
    const id = esc(record.id);
    const label = record.importedFromCommunity ? 'IMPORTED FROM COMMUNITY' : 'MY NOTEBOOK';
    return '<article class="rn-notebook-card rn-notebook-private-card">' +
      '<div class="rn-notebook-card-head"><div class="rn-notebook-card-title">' + esc(recordTitle(record,kind)) + '</div>' +
      '<span class="rn-notebook-card-meta">' + esc(recordMeta(record,kind)) + '</span></div>' +
      '<div class="rn-notebook-card-reason">' + esc(record.reason || 'No description provided.') + '</div>' +
      '<div class="rn-notebook-card-foot"><span class="rn-notebook-private-label">' + label + '</span>' +
      '<div class="rn-notebook-actions"><button type="button" class="rn-notebook-action" data-rn-action="edit" data-rn-id="' + id + '">EDIT</button>' +
      '<button type="button" class="rn-notebook-action rn-notebook-submit" data-rn-action="submit" data-rn-id="' + id + '">SUBMIT TO COMMUNITY</button></div></div></article>';
  }
  function alreadyImported(row,kind) {
    const mine = communityApi.currentUserId() === String(row.owner_id || '');
    return localRecords(kind).some(record => String(record.communitySourceId || '') === String(row.id))
      || (mine && localRecords(kind).some(record => String(record.id || '') === String(row.source_id || '')));
  }
  function communityCard(row,kind) {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
    const summary = communityApi.voteSummary(kind,row.id);
    const count = Math.max(0,Math.trunc(Number(summary.count) || 0));
    const voted = Number(summary.direction) === 1;
    const imported = alreadyImported(row,kind);
    return '<article class="rn-notebook-card rn-notebook-community-card">' +
      '<div class="rn-notebook-card-head"><div class="rn-notebook-card-title">' + esc(recordTitle(payload,kind)) + '</div>' +
      '<span class="rn-notebook-card-meta">' + esc(recordMeta(payload,kind)) + '</span></div>' +
      '<div class="rn-notebook-card-reason">' + esc(payload.reason || 'No description provided.') + '</div>' +
      '<div class="rn-notebook-card-foot rn-notebook-community-foot">' +
      '<span class="rn-notebook-author">Submitted by ' + esc(row.submitted_by_name || 'Community member') + '</span>' +
      '<div class="rn-notebook-actions"><button type="button" class="rn-notebook-upvote ' + (voted ? 'voted' : '') +
      '" data-rn-action="vote" data-rn-id="' + esc(row.id) + '" aria-pressed="' + (voted ? 'true' : 'false') + '">▲ ' + count + ' UPVOTES</button>' +
      '<button type="button" class="rn-notebook-action rn-notebook-import" data-rn-action="import" data-rn-id="' + esc(row.id) + '"' +
      (imported ? ' disabled' : '') + '>' + (imported ? 'IN MY NOTEBOOK' : 'IMPORT TO NOTEBOOK') + '</button></div></div></article>';
  }
  function emptyMarkup(message) {
    return '<div class="rn-notebook-empty">' + message + '</div>';
  }
  function mountFor(kind) {
    return kind === 'synergy' ? $('comboResults') : $('counterResults');
  }
  function relatedHeader(mount) {
    return mount?.previousElementSibling || null;
  }
  function ensureMount(kind) {
    const mount = mountFor(kind);
    if (!mount) return null;
    const panel = panels[kind] || (panels[kind] = {
      kind, mount, view:'mine', rows:[], loading:false, error:'', loadToken:0
    });
    panel.mount = mount;
    if (mount.dataset.rnV1385Events !== '1') {
      mount.dataset.rnV1385Events = '1';
      mount.addEventListener('click',event => handleClick(event,panel));
      mount.addEventListener('change',event => {
        if (!event.target.closest('[data-rn-notebook-imported]')) return;
        importedFilters[kind] = !!event.target.checked;
        renderPanel(panel);
      });
    }
    return panel;
  }
  function renderPanel(panel) {
    const {kind,mount,view} = panel;
    const header = relatedHeader(mount);
    const selected = hasSelectedHero(kind);
    mount.hidden = !selected;
    mount.style.display = selected ? '' : 'none';
    if (header) header.style.display = selected ? '' : 'none';
    if (!selected) {
      mount.innerHTML = '';
      return;
    }
    const isSynergy = kind === 'synergy';
    const communityLabel = isSynergy ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER';
    const viewTabs =
      '<div class="rn-notebook-inline-head"><div class="rn-notebook-tabs" role="tablist" aria-label="' +
      (isSynergy ? 'Synergies' : 'Counterpicker') + ' views">' +
      '<button type="button" class="' + (view === 'mine' ? 'active' : '') + '" data-rn-notebook-view="mine" role="tab" aria-selected="' + (view === 'mine') + '">MY NOTEBOOK</button>' +
      '<button type="button" class="' + (view === 'community' ? 'active' : '') + '" data-rn-notebook-view="community" role="tab" aria-selected="' + (view === 'community') + '">' + communityLabel + '</button></div>' +
      '<label class="rn-notebook-filter"' + (view !== 'mine' ? ' hidden' : '') + '><input type="checkbox" data-rn-notebook-imported ' +
      (importedFilters[kind] ? 'checked' : '') + '> <span>Include Imported from Community</span></label></div>';
    let cards = '';
    if (view === 'mine') {
      const rows = privateRows(kind);
      cards = rows.length ? rows.map(record => privateCard(record,kind)).join('')
        : emptyMarkup('No notebook entries match the selected hero' + (kind === 'synergy' ? ' lineup.' : ' matchup.'));
    } else if (panel.loading) {
      cards = emptyMarkup('Loading public community entries…');
    } else if (panel.error) {
      cards = emptyMarkup(esc(panel.error));
    } else {
      const rows = (panel.rows || []).filter(row => matchesSelectedHero(row.payload || {},kind))
        .slice().sort((a,b) =>
          Number(communityApi.voteSummary(kind,b.id).count) - Number(communityApi.voteSummary(kind,a.id).count)
          || String(a.created_at || '').localeCompare(String(b.created_at || ''))
        );
      cards = rows.length ? rows.map(row => communityCard(row,kind)).join('')
        : emptyMarkup('No community entries match the selected hero' + (kind === 'synergy' ? ' lineup.' : ' matchup.'));
    }
    mount.innerHTML = viewTabs + '<div class="rn-notebook-cards" data-rn-notebook-cards>' + cards + '</div>';
  }
  function renderAll() {
    ['counter_tip','synergy'].forEach(kind => {
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
    });
  }
  async function loadCommunity(panel) {
    const token = ++panel.loadToken;
    panel.loading = true;
    panel.error = '';
    renderPanel(panel);
    if (!communityApi.isConfigured()) {
      panel.loading = false;
      panel.error = 'Connect a Supabase project in SIGN IN to browse and vote in the public community.';
      renderPanel(panel);
      return;
    }
    try {
      const result = await communityApi.load(panel.kind);
      if (panel.loadToken !== token) return;
      if (result?.error) {
        const detail = String(result.error.message || result.error);
        panel.error = /community_matchups|schema cache|does not exist|PGRST205/i.test(detail)
          ? 'The community matchup table is not set up yet. Run supabase/migrations/20261202_community_matchups.sql in the connected Supabase project, then refresh.'
          : 'Could not load community entries: ' + detail;
        panel.rows = [];
      } else {
        panel.rows = Array.isArray(result?.data) ? result.data : [];
        panel.error = '';
      }
    } catch (error) {
      if (panel.loadToken !== token) return;
      panel.rows = [];
      panel.error = 'Could not load community entries: ' + String(error?.message || error);
    }
    panel.loading = false;
    renderPanel(panel);
  }
  function findPrivateRecord(kind,id) {
    return localRecords(kind).find(record => String(record.id) === String(id)) || null;
  }
  function importCommunityRecord(panel,rowId) {
    const row = (panel.rows || []).find(item => String(item.id) === String(rowId));
    if (!row || !row.payload || typeof row.payload !== 'object') return;
    if (alreadyImported(row,panel.kind)) { notify('This entry is already in your notebook.'); renderPanel(panel); return; }
    const s = stateRef();
    if (!s) return;
    const copy = Object.assign({},row.payload);
    copy.id = (panel.kind === 'synergy' ? 'combo-community-' : 'tip-community-')
      + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,8);
    copy.importedFromCommunity = true;
    copy.communitySourceId = String(row.id);
    copy.communitySubmitterName = String(row.submitted_by_name || 'Community member');
    copy.source = 'Community import';
    copy.votes = 0;
    copy.myVote = false;
    copy.myVoteDirection = 0;
    if (panel.kind === 'synergy') {
      copy.official = false;
      s.combos = [...(s.combos || []),copy];
    } else {
      s.counterTips = [...(s.counterTips || []),copy];
    }
    window.persist?.();
    window.render?.();
    renderPanel(panel);
    notify('Imported to My Notebook. Enable Include Imported from Community to display it.');
  }
  async function submitPrivateRecord(panel,id,button) {
    const record = findPrivateRecord(panel.kind,id);
    if (!record) { notify('This notebook entry is no longer available.'); return; }
    button.disabled = true;
    try {
      const result = await communityApi.publish(panel.kind,record);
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
  async function handleClick(event,panel) {
    const tab = event.target.closest('[data-rn-notebook-view]');
    if (tab) {
      panel.view = tab.dataset.rnNotebookView === 'community' ? 'community' : 'mine';
      renderPanel(panel);
      if (panel.view === 'community') await loadCommunity(panel);
      return;
    }
    const button = event.target.closest('[data-rn-action]');
    if (!button) return;
    const action = button.dataset.rnAction;
    const id = button.dataset.rnId;
    if (action === 'edit') {
      const record = findPrivateRecord(panel.kind,id);
      if (!record) return;
      if (panel.kind === 'synergy') window.openComboEditor?.(record);
      else window.openCounterEditor?.(record);
    } else if (action === 'submit') {
      event.preventDefault();
      await submitPrivateRecord(panel,id,button);
    } else if (action === 'vote') {
      button.disabled = true;
      try {
        await communityApi.vote(panel.kind,id);
        if (panel.view === 'community') await loadCommunity(panel);
      } catch (error) {
        notify('Vote failed: ' + String(error?.message || error));
      } finally {
        button.disabled = false;
        renderPanel(panel);
      }
    } else if (action === 'import') {
      importCommunityRecord(panel,id);
    }
  }
  function installStyles() {
    if ($('rn-v1385-integrated-notebook-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1385-integrated-notebook-styles';
    style.textContent =
      '.rn-notebook-inline-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:0 0 9px}' +
      '.rn-notebook-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0}' +
      '.rn-notebook-tabs button{min-height:27px;padding:5px 9px;border:1px solid #536574;border-radius:5px;background:#202b35;color:#b8c6d1;font-size:8px;font-weight:900;letter-spacing:.045em;cursor:pointer}' +
      '.rn-notebook-tabs button.active{border-color:#d5b75d;background:#4a432e;color:#ffe9a4;box-shadow:inset 0 0 0 1px #e0c35b22}' +
      '.rn-notebook-filter{display:flex;align-items:center;gap:6px;margin:0;color:#bdcbd5;font-size:9px;font-weight:750;cursor:pointer}' +
      '.rn-notebook-filter[hidden]{display:none!important}.rn-notebook-filter input{accent-color:#dfc26d}' +
      '.rn-notebook-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:8px;align-content:start}' +
      '.rn-notebook-card{display:flex;flex-direction:column;gap:8px;min-width:0;min-height:140px;padding:10px;border:1px solid #526372;border-radius:7px;background:linear-gradient(145deg,#35434f,#26323d);box-shadow:0 3px 10px #0003}' +
      '.rn-notebook-card-head{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}' +
      '.rn-notebook-card-title{font-size:11px;font-weight:950;line-height:1.3;color:#f1f5f8;overflow-wrap:anywhere}' +
      '.rn-notebook-card-meta{font-size:7px;font-weight:900;letter-spacing:.08em;color:#d8c47b}' +
      '.rn-notebook-card-reason{flex:1;min-width:0;color:#c9d5dd;font-size:9px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}' +
      '.rn-notebook-card-foot{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:7px;margin-top:auto;padding-top:8px;border-top:1px solid #4c5c68}' +
      '.rn-notebook-private-label{font-size:7px;font-weight:900;letter-spacing:.07em;color:#91a6b5}' +
      '.rn-notebook-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px;margin-left:auto}' +
      '.rn-notebook-action{min-height:25px;padding:5px 7px;border:1px solid #657887;border-radius:4px;background:#304451;color:#e4edf3;font-size:7px;font-weight:950;letter-spacing:.04em;cursor:pointer}' +
      '.rn-notebook-submit,.rn-notebook-import{border-color:#65aa90;background:#214b40;color:#d7fff0}' +
      '.rn-notebook-action:disabled,.rn-notebook-upvote:disabled{opacity:.55;cursor:default}' +
      '.rn-notebook-upvote{min-height:26px;padding:5px 8px;border:1px solid #b69a4c;border-radius:999px;background:#51452a;color:#ffe7a0;font-size:8px;font-weight:950;cursor:pointer}' +
      '.rn-notebook-upvote.voted{border-color:#77d6c5;background:#1d625b;color:#eafffb}' +
      '.rn-notebook-community-foot{align-items:flex-end}' +
      '.rn-notebook-author{display:block;max-width:45%;margin-right:auto;color:#9eb2c0;font-size:8px;font-weight:750;line-height:1.35;overflow-wrap:anywhere}' +
      '.rn-notebook-empty{grid-column:1/-1;padding:12px;border:1px dashed #586a78;border-radius:6px;background:#2c3944;color:#c0ccd5;font-size:9px;line-height:1.5}' +
      '@media(max-width:600px){.rn-notebook-inline-head{align-items:flex-start;flex-direction:column}.rn-notebook-author{max-width:100%;width:100%}.rn-notebook-community-foot{align-items:flex-start}.rn-notebook-community-foot .rn-notebook-actions{width:100%;margin-left:0}}';
    document.head.appendChild(style);
  }
  function wrapRenderer(name,kind) {
    const original = window[name];
    if (typeof original !== 'function' || original.__rnV1385IntegratedNotebook) return;
    const wrapped = function() {
      const result = original.apply(this,arguments);
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
      return result;
    };
    wrapped.__rnV1385IntegratedNotebook = true;
    window[name] = wrapped;
  }
  function install() {
    if (!$('rn-v1383-four-group-rule-cards')) return false;
    installStyles();
    if (!$('counterResults') || !$('comboResults')) return false;
    ensureMount('counter_tip');
    ensureMount('synergy');
    const groupRuleFilter = document.querySelector('.rn-include-group-rules');
    if (groupRuleFilter) groupRuleFilter.style.display = 'none';
    const synergyCount = $('synergyCount');
    if (synergyCount) synergyCount.style.display = 'none';
    wrapRenderer('renderCounterResults','counter_tip');
    wrapRenderer('renderComboResults','synergy');
    const priorRender = window.render;
    if (typeof priorRender === 'function' && !priorRender.__rnV1385IntegratedNotebook) {
      const wrapped = function() {
        const result = priorRender.apply(this,arguments);
        renderAll();
        return result;
      };
      wrapped.__rnV1385IntegratedNotebook = true;
      window.render = wrapped;
    }
    renderAll();
    return true;
  }
  function boot() {
    if (!install()) window.setTimeout(boot,120);
  }
  boot();

  window.addEventListener('rn-account-state-changed',() => {
    renderAll();
    Object.values(panels).forEach(panel => {
      if (panel?.view === 'community') loadCommunity(panel);
    });
  });
  window.addEventListener('rn-community-matchups-changed',() => {
    Object.values(panels).forEach(panel => {
      if (panel?.view === 'community') loadCommunity(panel);
    });
  });
})();