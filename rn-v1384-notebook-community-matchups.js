/* RIVALSNOTEBOOK v13.88: shared comments and live community actions in My Notebook. */
(() => {
  'use strict';
  if (window.__rnV1388NativeNotebookTabsLoaded) return;
  window.__rnV1388NativeNotebookTabsLoaded = true;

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
  // Capture the app's original renderers before wrapping them below.
  const nativeRenderers = {
    synergy: window.renderComboResults,
    counter_tip: window.renderCounterResults
  };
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
      ? String(record.a || '') + ' ' + String(record.b || '')
      : String(record.hero || '') + ' ' + String(record.against || '');
  }
  function privateRows(kind) {
    return localRecords(kind)
      .filter(record => isCustomRecord(record,kind))
      .filter(record => importedFilters[kind] || !record.importedFromCommunity)
      .filter(record => matchesSelectedHero(record,kind))
      .slice()
      .sort((a,b) => recordTitle(a,kind).localeCompare(recordTitle(b,kind)));
  }
  function communityRows(panel) {
    return (panel.rows || [])
      .filter(row => matchesSelectedHero(row.payload || {},panel.kind))
      .slice()
      .sort((a,b) =>
        Number(communityApi.voteSummary(panel.kind,b.id).count) - Number(communityApi.voteSummary(panel.kind,a.id).count)
        || String(a.created_at || '').localeCompare(String(b.created_at || ''))
      );
  }
  function normalizeCommunityRecord(row,kind) {
    const payload = row.payload && typeof row.payload === 'object' ? Object.assign({},row.payload) : {};
    const votes = communityApi.voteSummary(kind,row.id);
    payload.id = String(row.id);
    payload.communityThreadKey = 'community-matchup:' + String(row.id);
    payload.votes = Math.max(0,Math.trunc(Number(votes.count) || 0));
    payload.myVote = Number(votes.direction) === 1;
    payload.myVoteDirection = Number(votes.direction) || 0;
    payload.source = String(row.submitted_by_name || 'Community member');
    payload.sourceUrl = '';
    payload.official = false;
    payload.isOfficial = false;
    return payload;
  }
  function mountFor(kind) {
    return kind === 'synergy' ? $('comboResults') : $('counterResults');
  }
  function relatedHeader(mount) {
    return mount?.previousElementSibling || null;
  }
  function makeButton(action,id,label,extraClass) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rn-notebook-inline-action' + (extraClass ? ' ' + extraClass : '');
    button.dataset.rnAction = action;
    button.dataset.rnId = String(id);
    button.textContent = label;
    return button;
  }
  function importedLocalId(kind,rowId) {
    return (kind === 'synergy' ? 'combo-community-' : 'tip-community-') + String(rowId);
  }
  function alreadyImported(row,kind) {
    const mine = communityApi.currentUserId() === String(row.owner_id || '');
    const uniqueId = importedLocalId(kind,row.id);
    return localRecords(kind).some(record =>
      String(record.communitySourceId || '') === String(row.id)
      || String(record.id || '') === uniqueId
    ) || (mine && localRecords(kind).some(record => String(record.id || '') === String(row.source_id || '')));
  }
  function publishedRowForPrivateRecord(panel,recordId,record) {
    const sourceId=String(record?.communitySourceId||record?.communityMatchupId||'');
    const ownerId=communityApi.currentUserId();
    return (panel.rows||[]).find(row =>
      String(row.content_type||panel.kind)===String(panel.kind) &&
      ((sourceId && String(row.id)===sourceId) ||
       (ownerId && String(row.owner_id)===ownerId && String(row.source_id)===String(recordId)))
    ) || null;
  }
  function bindCommunityThread(card,row) {
    if(!card||!row?.id)return;
    const key='community-matchup:'+String(row.id);
    const toggle=card.querySelector('[data-community-comment-toggle]');
    if(toggle) {
      toggle.setAttribute('data-community-comment-toggle',key);
      toggle.setAttribute('aria-expanded',String(card.querySelector('[data-community-comment-panel]')?.hidden===false));
    }
    const panel=card.querySelector('[data-community-comment-panel]');
    if(panel) {
      panel.setAttribute('data-community-comment-panel',key);
      panel.setAttribute('data-comment-thread',key);
    }
  }
  function moveSynergySubmitter(card,actionHost,record,row) {
    if(!actionHost)return;
    let byline=card.querySelector('.rn-post-header .rn-post-byline,.rn-post-byline');
    if(!byline) {
      byline=document.createElement('div');
      byline.className='rn-post-byline';
    }
    byline.classList.add('rn-notebook-synergy-submitter');
    byline.textContent='Submitted by ' + String(record?.submittedByName || record?.communitySubmitterName || row?.submitted_by_name || 'Community member').trim();
    actionHost.insertAdjacentElement('afterend',byline);
  }
  function addToNotebookButton(row,kind) {
    const imported = alreadyImported(row,kind);
    const button = makeButton('import',row.id,'ADD TO MY NOTEBOOK','rn-notebook-import');
    button.dataset.rnAlreadyImported = imported ? 'true' : 'false';
    if (imported) {
      button.classList.add('already-in-notebook');
      button.title = 'Already in My Notebook. Click to see a reminder.';
    }
    return button;
  }
  function communityVoteButton(row,kind) {
    const vote = communityApi.voteSummary(kind,row.id);
    const button = makeButton('vote',row.id,'▲ ' + Math.max(0,Math.trunc(Number(vote.count)||0)) + ' UPVOTES','rn-notebook-upvote');
    button.setAttribute('aria-pressed',String(Number(vote.direction) === 1));
    if (Number(vote.direction) === 1) button.classList.add('voted');
    return button;
  }
  function decorateSynergyCards(panel,rows,isCommunity) {
    const mount=panel.mount;
    const rowById=new Map(rows.map(row=>[String(row.id),row]));
    mount.querySelectorAll('.synergy-post,.synergy-match-card').forEach(card=>{
      const idButton=card.querySelector('[data-edit-combo],[data-vote-combo]');
      const id=String(idButton?.dataset.editCombo||idButton?.dataset.voteCombo||'');
      const actionHost=card.querySelector('.rn-post-actions')||card.querySelector('.combo-foot .reason-actions');
      if(!id||!actionHost)return;
      if(isCommunity){
        const row=rowById.get(id);
        if(!row)return;
        card.querySelectorAll('[data-vote-combo],[data-edit-combo],[data-edit-combo-rule]').forEach(button=>button.remove());
        actionHost.insertBefore(communityVoteButton(row,panel.kind),actionHost.firstChild);
        if(!actionHost.querySelector('[data-rn-action="import"]'))actionHost.appendChild(addToNotebookButton(row,panel.kind));
        bindCommunityThread(card,row);
        moveSynergySubmitter(card,actionHost,null,row);
        return;
      }
      const record=findPrivateRecord(panel.kind,id);
      if(!record)return;
      const published=publishedRowForPrivateRecord(panel,id,record);
      if(published){
        actionHost.querySelectorAll('[data-vote-combo]').forEach(button=>button.remove());
        if(!actionHost.querySelector('[data-rn-action="vote"]'))actionHost.insertBefore(communityVoteButton(published,panel.kind),actionHost.firstChild);
        bindCommunityThread(card,published);
      }
      if(!actionHost.querySelector('[data-rn-action="submit"]')){
        const submitButton=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
        const editButton=actionHost.querySelector('[data-edit-combo]');
        if(editButton)editButton.insertAdjacentElement('afterend',submitButton);
        else actionHost.appendChild(submitButton);
      }
      moveSynergySubmitter(card,actionHost,record,published);
    });
  }
  function decorateCounterCards(panel,rows,isCommunity) {
    const mount = panel.mount;
    const rowById = new Map(rows.map(row => [String(row.id),row]));
    mount.querySelectorAll('.counter-post,.pick-card.counter-suggestion').forEach(card => {
      const postActions = card.querySelector('.rn-post-actions');
      if (isCommunity && postActions) {
        const legacyPostVote = postActions.querySelector('[data-vote-counter],[data-vote-groupcounter]');
        const topId = legacyPostVote?.dataset.voteCounter || '';
        const topRow = rowById.get(String(topId));
        legacyPostVote?.remove();
        if (topRow) postActions.insertBefore(communityVoteButton(topRow,panel.kind),postActions.firstChild);
      }

      card.querySelectorAll('.reason').forEach(reason => {
        const legacyVote = reason.querySelector('[data-vote-counter],[data-vote-groupcounter]');
        const editButton = reason.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        const id = editButton?.dataset.editCounter || legacyVote?.dataset.voteCounter || '';
        const row = rowById.get(String(id));
        const host = reason.querySelector('.reason-bottom-actions') || reason;
        if (isCommunity) {
          reason.querySelectorAll('[data-vote-counter],[data-vote-groupcounter],[data-edit-counter],[data-edit-generated-counter]').forEach(button => button.remove());
          if (!row || host.querySelector('[data-rn-action="import"]')) return;
          if (legacyVote) host.appendChild(communityVoteButton(row,panel.kind));
          host.appendChild(addToNotebookButton(row,panel.kind));
          return;
        }
        if (!id || host.querySelector('[data-rn-action="submit"]')) return;
        const submitButton = makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
        const currentEdit = host.querySelector('[data-edit-counter]');
        if (currentEdit) currentEdit.insertAdjacentElement('afterend',submitButton);
        else host.appendChild(submitButton);
      });
    });
  }
  function decorateCounterCards(panel,rows,isCommunity) {
    const mount=panel.mount;
    const rowById=new Map(rows.map(row=>[String(row.id),row]));
    mount.querySelectorAll('.counter-post,.pick-card.counter-suggestion').forEach(card=>{
      const postActions=card.querySelector('.rn-post-actions');
      const topVote=postActions?.querySelector('[data-vote-counter],[data-vote-groupcounter]');
      const topId=String(topVote?.dataset.voteCounter||'');
      const topRecord=!isCommunity&&topId?findPrivateRecord(panel.kind,topId):null;
      const topRow=isCommunity?rowById.get(topId):(topRecord?publishedRowForPrivateRecord(panel,topId,topRecord):null);
      if(isCommunity){
        topVote?.remove();
        if(topRow&&postActions)postActions.insertBefore(communityVoteButton(topRow,panel.kind),postActions.firstChild);
      }else if(topRow){
        topVote?.remove();
        if(postActions&&!postActions.querySelector('[data-rn-action="vote"]'))postActions.insertBefore(communityVoteButton(topRow,panel.kind),postActions.firstChild);
        bindCommunityThread(card,topRow);
        const byline=card.querySelector('.rn-counter-submitted-by');
        if(byline)byline.textContent='Submitted by '+String(topRecord?.submittedByName||topRecord?.communitySubmitterName||topRow.submitted_by_name||'Community member');
      }

      card.querySelectorAll('.reason').forEach(reason=>{
        const legacyVote=reason.querySelector('[data-vote-counter],[data-vote-groupcounter]');
        const editButton=reason.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        const id=String(editButton?.dataset.editCounter||legacyVote?.dataset.voteCounter||'');
        const host=reason.querySelector('.reason-bottom-actions')||reason;
        if(!id)return;
        if(isCommunity){
          reason.querySelectorAll('[data-vote-counter],[data-vote-groupcounter],[data-edit-counter],[data-edit-generated-counter]').forEach(button=>button.remove());
          const row=rowById.get(id);
          if(!row||host.querySelector('[data-rn-action="import"]'))return;
          if(legacyVote)host.appendChild(communityVoteButton(row,panel.kind));
          host.appendChild(addToNotebookButton(row,panel.kind));
          return;
        }
        const record=findPrivateRecord(panel.kind,id);
        const published=record?publishedRowForPrivateRecord(panel,id,record):null;
        if(published&&legacyVote){
          legacyVote.remove();
          if(!host.querySelector('[data-rn-action="vote"]'))host.appendChild(communityVoteButton(published,panel.kind));
        }
        if(!host.querySelector('[data-rn-action="submit"]')){
          const submit=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
          const currentEdit=host.querySelector('[data-edit-counter]');
          if(currentEdit)currentEdit.insertAdjacentElement('afterend',submit);
          else host.appendChild(submit);
        }
      });
    });
  }
  function renderUsingNativeCards(panel,rows,isCommunity) {
    const s = stateRef();
    const renderer = nativeRenderers[panel.kind];
    if (!s || typeof renderer !== 'function') {
      panel.mount.innerHTML = '<div class="empty-state">The original card renderer is not available. Refresh the page.</div>';
      return;
    }
    const saved = {
      combos:s.combos,
      counterTips:s.counterTips,
      comboRules:s.comboRules,
      groupRules:s.groupRules
    };
    const records = isCommunity ? rows.map(row => normalizeCommunityRecord(row,panel.kind)) : rows;
    try {
      if (panel.kind === 'synergy') {
        s.combos = records;
        s.comboRules = [];
      } else {
        s.counterTips = records;
        s.groupRules = [];
      }
      renderer.call(window);
    } catch (error) {
      console.error('[RIVALSNOTEBOOK] Native card rendering failed',error);
      panel.mount.innerHTML = '<div class="empty-state">Could not display these entries. Refresh the page and try again.</div>';
    } finally {
      s.combos = saved.combos;
      s.counterTips = saved.counterTips;
      s.comboRules = saved.comboRules;
      s.groupRules = saved.groupRules;
    }
    if (panel.kind === 'synergy') decorateSynergyCards(panel,rows,isCommunity);
    else decorateCounterCards(panel,rows,isCommunity);
    window.__rnRefreshCommunityCommentCounts?.(panel.mount);
  }
  function updateTabBar(panel) {
    const isSynergy = panel.kind === 'synergy';
    const communityLabel = isSynergy ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER';
    panel.bar.querySelectorAll('[data-rn-notebook-view]').forEach(button => {
      const active = button.dataset.rnNotebookView === panel.view;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
    });
    const filter = panel.bar.querySelector('[data-rn-notebook-filter]');
    if (filter) {
      filter.hidden = panel.view !== 'mine';
      const input = filter.querySelector('input');
      if (input) input.checked = !!importedFilters[panel.kind];
    }
    const communityButton = panel.bar.querySelector('[data-rn-notebook-view="community"]');
    if (communityButton) communityButton.textContent = communityLabel;
  }
  function ensureMount(kind) {
    const mount = mountFor(kind);
    if (!mount) return null;
    const panel = panels[kind] || (panels[kind] = {
      kind, mount, view:'mine', rows:[], loading:false, error:'', loadToken:0, bar:null, header:null
    });
    panel.mount = mount;
    if (!panel.header) panel.header = relatedHeader(mount);
    if (!panel.bar) {
      panel.bar = document.createElement('div');
      panel.bar.className = 'rn-notebook-inline-head';
      panel.bar.innerHTML =
        '<div class="rn-notebook-tabs" role="tablist" aria-label="' +
        (kind === 'synergy' ? 'Synergies' : 'Counterpicker') + ' views">' +
        '<button type="button" class="active" data-rn-notebook-view="mine" role="tab" aria-selected="true">MY NOTEBOOK</button>' +
        '<button type="button" data-rn-notebook-view="community" role="tab" aria-selected="false">' +
        (kind === 'synergy' ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER') + '</button></div>' +
        '<label class="rn-notebook-filter" data-rn-notebook-filter><input type="checkbox" data-rn-notebook-imported> <span>Include Imported from Community</span></label>';
      panel.bar.addEventListener('click',async event => {
        const tab = event.target.closest('[data-rn-notebook-view]');
        if (!tab) return;
        panel.view = tab.dataset.rnNotebookView === 'community' ? 'community' : 'mine';
        updateTabBar(panel);
        renderPanel(panel);
        if (panel.view === 'community') await loadCommunity(panel);
      });
      panel.bar.addEventListener('change',event => {
        if (!event.target.closest('[data-rn-notebook-imported]')) return;
        importedFilters[kind] = !!event.target.checked;
        renderPanel(panel);
      });
    }
    if (panel.bar.parentElement !== mount.parentElement) mount.parentElement.insertBefore(panel.bar,mount);
    return panel;
  }
  function renderPanel(panel) {
    const {kind,mount,bar,header,view} = panel;
    const selected = hasSelectedHero(kind);
    if (!selected) {
      mount.hidden = true;
      mount.style.display = 'none';
      mount.innerHTML = '';
      bar.hidden = true;
      bar.style.display = 'none';
      if (header) header.style.display = 'none';
      return;
    }
    mount.hidden = false;
    mount.style.display = '';
    bar.hidden = false;
    bar.style.display = '';
    if (header) header.style.display = '';
    // The existing toolbar controls duplicate these tab actions and stay out of the way.
    document.querySelectorAll('.rn-include-group-rules,#synergyCount').forEach(node => { node.style.display = 'none'; });
    updateTabBar(panel);
    if (view === 'mine') {
      const rows = privateRows(kind);
      renderUsingNativeCards(panel,rows,false);
      return;
    }
    if (panel.loading) {
      mount.innerHTML = '<div class="empty-state">Loading public community entries…</div>';
      return;
    }
    if (panel.error) {
      mount.innerHTML = '<div class="empty-state">' + esc(panel.error) + '</div>';
      return;
    }
    const rows = communityRows(panel);
    if (!rows.length) {
      mount.innerHTML = '<div class="empty-state">No community entries match the selected hero' +
        (kind === 'synergy' ? ' lineup.' : ' matchup.') + '</div>';
      return;
    }
    renderUsingNativeCards(panel,rows,true);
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
    if (alreadyImported(row,panel.kind)) { notify('Already in My Notebook.'); return; }
    const s = stateRef();
    if (!s) return;
    const copy = Object.assign({},row.payload);
    copy.id = importedLocalId(panel.kind,row.id);
    copy.importedFromCommunity = true;
    copy.communitySourceId = String(row.id);
    copy.communityMatchupId = String(row.id);
    copy.communityThreadKey = 'community-matchup:' + String(row.id);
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
    notify('Added to My Notebook. Enable Include Imported from Community to display it.');
  }
  async function submitPrivateRecord(panel,id,button) {
    const record = findPrivateRecord(panel.kind,id);
    if (!record) { notify('This notebook entry is no longer available.'); return; }
    button.disabled = true;
    try {
      const result = await communityApi.publish(panel.kind,record);
      if (result?.error) notify('Could not submit this entry: ' + String(result.error.message || result.error));
      else {
        if(result?.data?.id) {
          record.communityMatchupId=String(result.data.id);
          record.communityThreadKey='community-matchup:'+String(result.data.id);
          window.persist?.();
        }
        await loadCommunity(panel);
        notify('Submitted to the public community.');
      }
    } catch (error) {
      notify('Could not submit this entry: ' + String(error?.message || error));
    } finally {
      button.disabled = false;
    }
  }
  async function handleAction(event,panel) {
    const button = event.target.closest('[data-rn-action]');
    if (!button) return;
    const action = button.dataset.rnAction;
    const id = button.dataset.rnId;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
    if (action === 'submit') {
      await submitPrivateRecord(panel,id,button);
    } else if (action === 'import') {
      importCommunityRecord(panel,id);
    } else if (action === 'vote') {
      button.disabled = true;
      try {
        await communityApi.vote(panel.kind,id);
        await loadCommunity(panel);
      } catch (error) {
        notify('Vote failed: ' + String(error?.message || error));
      } finally {
        button.disabled = false;
        renderPanel(panel);
      }
    }
  }
  function installStyles() {
    if ($('rn-v1388-native-notebook-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1388-native-notebook-styles';
    style.textContent =
      '.rn-notebook-inline-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:0 0 9px}' +
      '.rn-notebook-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0}' +
      '.rn-notebook-tabs button{min-height:27px;padding:5px 9px;border:1px solid #536574;border-radius:5px;background:#202b35;color:#b8c6d1;font-size:8px;font-weight:900;letter-spacing:.045em;cursor:pointer}' +
      '.rn-notebook-tabs button.active{border-color:#d5b75d;background:#4a432e;color:#ffe9a4;box-shadow:inset 0 0 0 1px #e0c35b22}' +
      '.rn-notebook-filter{display:flex;align-items:center;gap:6px;margin:0;color:#bdcbd5;font-size:9px;font-weight:750;cursor:pointer}' +
      '.rn-notebook-filter[hidden]{display:none!important}.rn-notebook-filter input{accent-color:#dfc26d}' +
      '.rn-notebook-inline-action{display:inline-flex;align-items:center;justify-content:center;min-height:24px;margin:2px 3px 2px 0;padding:4px 7px;border:1px solid #657887;border-radius:5px;background:#304451;color:#e4edf3;font-size:7px;font-weight:950;letter-spacing:.035em;line-height:1.2;cursor:pointer;white-space:normal}' +
      '.rn-notebook-inline-action:disabled{opacity:.55;cursor:default}' +
      '.rn-notebook-inline-action.rn-notebook-submit,.rn-notebook-inline-action.rn-notebook-import{border-color:#65aa90;background:#214b40;color:#d7fff0}' +
      '.rn-notebook-inline-action.rn-notebook-upvote{border-color:#b69a4c;background:#51452a;color:#ffe7a0;border-radius:999px}' +
      '.rn-notebook-inline-action.rn-notebook-upvote.voted{border-color:#77d6c5;background:#1d625b;color:#eafffb}' +
      '.rn-notebook-filter[hidden]{display:none!important}' +
      '.rn-notebook-inline-head[hidden]{display:none!important}' +
      '.rn-notebook-inline-action.rn-notebook-import.already-in-notebook{border-color:#7d927e;background:#35483d;color:#d5e6d6;opacity:.92}' +
      '.rn-notebook-synergy-submitter{display:flex!important;align-items:center!important;gap:4px!important;flex-wrap:wrap!important;margin:4px 0 0!important;padding:4px 0 0!important;border-top:1px solid #344451!important;color:#aebbc7!important;font-size:8px!important;line-height:1.3!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:start!important;align-content:start!important;justify-items:stretch!important;gap:8px!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid>.group-rule-card,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid>.group-rule-card{box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;justify-self:stretch!important;align-self:start!important}' +
      '@media(max-width:900px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}' +
      '@media(max-width:520px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:minmax(0,1fr)!important}}';
    document.head.appendChild(style);
  }
  function wrapRenderer(name,kind) {
    const original = window[name];
    if (typeof original !== 'function' || original.__rnV1388NativeNotebook) return;
    const wrapped = function() {
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
    };
    wrapped.__rnV1388NativeNotebook = true;
    wrapped.__rnNativeOriginal = original;
    window[name] = wrapped;
  }
  function install() {
    if (typeof nativeRenderers.synergy !== 'function' || typeof nativeRenderers.counter_tip !== 'function') return false;
    installStyles();
    if (!$('counterResults') || !$('comboResults')) return false;
    ['counter_tip','synergy'].forEach(kind => {
      const panel = ensureMount(kind);
      if (panel && !panel.mount.__rnV1388ClickHandler) {
        panel.mount.__rnV1388ClickHandler = true;
        panel.mount.addEventListener('click',event => handleAction(event,panel),true);
      }
    });
    wrapRenderer('renderCounterResults','counter_tip');
    wrapRenderer('renderComboResults','synergy');
    renderAll();
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel); });
    return true;
  }
  function boot() {
    if (!install()) window.setTimeout(boot,120);
  }
  boot();

  const priorRender = window.render;
  if (typeof priorRender === 'function' && !priorRender.__rnV1388NativeNotebookRender) {
    const wrapped = function() {
      const result = priorRender.apply(this,arguments);
      renderAll();
      return result;
    };
    wrapped.__rnV1388NativeNotebookRender = true;
    window.render = wrapped;
  }
  window.addEventListener('rn-account-state-changed',() => {
    renderAll();
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel); });
  });
  window.addEventListener('rn-community-matchups-changed',() => {
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel); });
  });
})();