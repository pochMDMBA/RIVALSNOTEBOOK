/* RIVALSNOTEBOOK v14.07: Synergies-first landing page and Community-first notebook tabs. */
(() => {
  'use strict';
  if (window.__rnV1396NativeNotebookTabsLoaded) return;
  window.__rnV1396NativeNotebookTabsLoaded = true;

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
  const stateRef = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };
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
    isAdmin:() => !!window.__rnCommunityMatchupsApi?.isAdmin?.(),
    voteSummary:(kind,id) => window.__rnCommunityMatchupsApi?.voteSummary?.(kind,id) || {count:0,direction:0},
    load:kind => window.__rnCommunityMatchupsApi?.load?.(kind) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    publish:(kind,record) => window.__rnCommunityMatchupsApi?.publish?.(kind,record) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    deletePublished:(kind,record) => window.__rnCommunityMatchupsApi?.deletePublished?.(kind,record) ||
      Promise.resolve({ok:true,deleted:false}),
    vote:(kind,id) => window.__rnCommunityMatchupsApi?.vote?.(kind,id) || Promise.resolve(false)
  };
  window.__rnDeletePublishedCommunityRecord = (kind,record) => communityApi.deletePublished(kind,record);

  const localRecords = kind => {
    const s = stateRef();
    if (!s) return [];
    return kind === 'synergy' ? (s.combos || []) : (s.counterTips || []);
  };

  const OFFICIAL_TEAMUP_ABILITY_DETAILS = Object.freeze({
    'r11-b42': {
      title: 'METALLIC CHAOS (Magneto)',
      base: 'Summons a Chaos Greatsword that deals damage to enemies in front.',
      enhanced: 'When teaming up with Scarlet Witch, Magnetic Cannon becomes a charged ability. Charging consumes passive energy, and each energy segment consumed fires a Chaos Greatsword that deals damage to enemies.'
    },
    'r11-b85': {
      title: 'FAVORABLE ODDS (Gambit)',
      base: 'Throw two magnetic playing cards forward. Upon hitting the environment or a character, the two cards magnetically repel and unfurl, spinning in place for a duration. They heal allies they hit, while damaging and launching enemies.',
      enhanced: 'When teaming up with Magneto, after the duration ends, the magnetic poles of the two cards reverse. They violently slam back together and explode, providing an extra burst of healing to allies and damage to enemies.'
    }
  });
  function officialTeamupAbilityDetails(record) {
    if (!isOfficialTeamUp(record)) return null;
    return OFFICIAL_TEAMUP_ABILITY_DETAILS[String(record?.id || '')] || null;
  }
  function applyOfficialTeamupDescriptions(records) {
    (Array.isArray(records) ? records : []).forEach(record => {
      const details = officialTeamupAbilityDetails(record);
      if (!details) return;
      record.reason = details.title + '\nBase Effect: ' + details.base + '\nEnhanced Effect: ' + details.enhanced;
    });
  }
  function renderOfficialTeamupAbilityDescription(card,record) {
    if (!card || !isOfficialTeamUp(record)) return;
    const description = card.querySelector('.rn-post-description .combo-reason,.combo-reason');
    if (!description) return;
    description.classList.add('rn-official-teamup-ability');
    const details = officialTeamupAbilityDetails(record);
    if (details) {
      description.innerHTML =
        '<div class="rn-official-teamup-name">' + esc(details.title) + '</div>' +
        '<div class="rn-official-teamup-effect"><strong>Base Effect:</strong> ' + esc(details.base) + '</div>' +
        '<div class="rn-official-teamup-effect"><strong>Enhanced Effect:</strong> ' + esc(details.enhanced) + '</div>';
    } else {
      description.textContent = 'Open Marvel’s official Team-Up database for this ability’s complete Base Effect and Enhanced Effect.';
    }
    const link = document.createElement('a');
    link.className = 'rn-official-teamup-source-link';
    link.href = String(record.sourceUrl || 'https://www.marvelrivals.com/heroes/teamup.html');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'VIEW OFFICIAL ABILITY DETAILS';
    description.appendChild(link);
  }
  function cleanSubmitterName(value) {
    return String(value || '').trim().replace(/^submitted by\s*/i,'').trim();
  }
  function makeSubmittedToCommunityStatus() {
    const status = document.createElement('span');
    status.className = 'rn-notebook-submitted-status';
    status.textContent = '[Submitted to Community]';
    return status;
  }
  function renderCounterSubmitter(reason,host,record) {
    if (!reason) return;
    const oldLabels = [...reason.querySelectorAll(
      '.rn-submitted-by,.rn-notebook-counter-submitter,.rn-counter-submitted-by'
    )];
    const storedName = cleanSubmitterName(
      record?.submittedByName || record?.communitySubmitterName || record?.sourceSubmitterName
    );
    const visibleName = oldLabels.map(node => cleanSubmitterName(node.textContent)).find(Boolean) || '';
    oldLabels.forEach(node => node.remove());
    const name = storedName || visibleName;
    if (!name) return;
    const byline = document.createElement('div');
    byline.className = 'rn-notebook-counter-submitter';
    byline.textContent = 'Submitted by ' + name;
    const footer = reason.querySelector('.rn-matchup-community-actions') || host;
    if (footer && footer.parentElement === reason) footer.insertAdjacentElement('afterend',byline);
    else reason.appendChild(byline);
  }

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
  const bundledDefaultMaps = {synergy:null,counter_tip:null};
  function bundledDefaultMap(kind) {
    if (bundledDefaultMaps[kind]) return bundledDefaultMaps[kind];
    const defaults = kind === 'synergy' ? DEFAULT_COMBOS : DEFAULT_COUNTER_TIPS;
    const normalizer = kind === 'synergy' ? normalizeCombos : normalizeTips;
    const normalized = normalizer(defaults);
    const migrated = typeof window.rnMergeBuiltInRecords === 'function'
      ? window.rnMergeBuiltInRecords(defaults, normalized, normalizer, [])
      : normalized;
    const map = new Map();
    [...(normalized || []), ...(migrated || [])].forEach(record => {
      if (!record?.id) return;
      const id = String(record.id);
      if (!map.has(id)) map.set(id,new Set());
      map.get(id).add(recordFingerprint(record));
    });
    bundledDefaultMaps[kind] = map;
    return map;
  }
  function recordFingerprint(record) {
    const copy = {...(record || {})};
    delete copy.votes;
    delete copy.myVote;
    delete copy.myVoteDirection;
    return JSON.stringify(Object.keys(copy).sort().map(key => [key, copy[key]]));
  }
  function isBundledDefaultRecord(record,kind) {
    const fingerprints = bundledDefaultMap(kind).get(String(record?.id || ''));
    return !!fingerprints && fingerprints.has(recordFingerprint(record));
  }
  function isChangedBundledDefaultRecord(record,kind) {
    const fingerprints = bundledDefaultMap(kind).get(String(record?.id || ''));
    return !!fingerprints && !fingerprints.has(recordFingerprint(record));
  }
  function isOfficialTeamUp(record) {
    if (!record) return false;
    const id = String(record.id || '').trim();
    const source = String(record.source || '').trim();
    return record.official === true || record.official === 'true' ||
      record.isOfficial === true || record.officialTeamUp === true ||
      /^r11-b\d+$/i.test(id) ||
      /^official team-up\b/i.test(source) ||
      /marvel rivals official team-up page/i.test(source);
  }
  function privateRows(kind) {
    return localRecords(kind)
      .filter(record => String(record.source || '') !== 'Player-submitted mechanics tip')
      .filter(record => !/^rn-v135-c\d+$/i.test(String(record.id || '')))
      .filter(record => !isBundledDefaultRecord(record,kind))
      .filter(record => isCustomRecord(record,kind) || isChangedBundledDefaultRecord(record,kind))
      .filter(record => matchesSelectedHero(record,kind))
      .slice()
      .sort((a,b) => recordTitle(a,kind).localeCompare(recordTitle(b,kind)));
  }
  function legacyCommunityRows(kind) {
    // Community tabs now show only rows explicitly published to the shared
    // Community directory. Bundled legacy creator examples are not submissions.
    return [];
  }
  function combineCommunityRows(kind,remoteRows) {
    const rows = Array.isArray(remoteRows) ? remoteRows.slice() : [];
    const sourceIds = new Set(rows.flatMap(row => [
      String(row?.source_id || ''),
      String(row?.payload?.id || '')
    ]).filter(Boolean));
    legacyCommunityRows(kind).forEach(row => {
      if (!sourceIds.has(String(row.source_id))) rows.push(row);
    });
    return rows;
  }
  function communityRows(panel) {
    return (panel.rows || [])
      .filter(row => !(panel.kind === 'synergy' && isOfficialTeamUp(row.payload || {})))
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
  function canDeleteSubmission(row) {
    if (!row?.id) return false;
    const own = communityApi.currentUserId();
    return (!!own && own === String(row.owner_id || '')) || communityApi.isAdmin();
  }
  function appendSubmissionDeleteButton(host,row) {
    if (!host || !canDeleteSubmission(row) || host.querySelector('[data-rn-action="delete-submission"]')) return;
    const button = makeButton('delete-submission',row.id,'DELETE SUBMISSION','rn-notebook-delete');
    button.title = 'Delete this public Community submission';
    host.appendChild(button);
  }
  function makeNotebookCommentsReadOnly(card) {
    if (!card) return;
    card.querySelectorAll('[data-community-comment-panel]').forEach(panel => {
      panel.setAttribute('data-community-comment-readonly','true');
      panel.querySelector('[data-community-comment-form]')?.remove();
      panel.querySelectorAll('[data-community-comment-delete]').forEach(button => button.remove());
    });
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
  function identityText(value) {
    return String(value ?? '').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  }
  function samePublishedContent(kind,record,row) {
    const payload=row?.payload&&typeof row.payload==='object'?row.payload:{};
    if(kind==='synergy') {
      const localPair=[identityText(record?.a),identityText(record?.b)].sort().join('|||');
      const publicPair=[identityText(payload.a),identityText(payload.b)].sort().join('|||');
      return !!(identityText(record?.a)&&identityText(record?.b))
        && localPair===publicPair
        && identityText(record?.reason)===identityText(payload.reason);
    }
    return identityText(record?.hero)===identityText(payload.hero)
      && identityText(record?.against)===identityText(payload.against)
      && identityText(record?.tier)===identityText(payload.tier)
      && identityText(record?.reason)===identityText(payload.reason);
  }
  function publishedRowForPrivateRecord(panel,recordId,record) {
    const id=String(record?.id||recordId||'');
    const prefix=panel.kind==='synergy'?'combo-community-':'tip-community-';
    const idCommunity=id.startsWith(prefix)?id.slice(prefix.length):'';
    const sourceId=String(record?.communitySourceId||record?.communityMatchupId||idCommunity||'');
    const ownerId=communityApi.currentUserId();
    const rows=(panel.rows||[]).filter(row=>String(row.content_type||panel.kind)===String(panel.kind));
    const direct=rows.find(row =>
      (sourceId && String(row.id)===sourceId) ||
      (ownerId && String(row.owner_id)===ownerId && String(row.source_id)===String(recordId))
    );
    if(direct)return direct;
    // Legacy local copies may not retain the Community UUID. Only link an
    // exact content match from this same account when the match is unique.
    if(!ownerId||!record)return null;
    const matches=rows.filter(row=>
      String(row.owner_id)===ownerId && samePublishedContent(panel.kind,record,row)
    );
    if(matches.length!==1)return null;
    const match=matches[0];
    record.communityMatchupId=String(match.id);
    record.communitySourceId=String(match.id);
    record.communityThreadKey='community-matchup:'+String(match.id);
    window.persist?.();
    return match;
  }
  function bindCommunityThread(card,row,kind,record=null,additionalRows=[]) {
    if(!card||!row?.id)return;
    const key='community-matchup:'+String(row.id);
    const toggle=card.querySelector('[data-community-comment-toggle]');
    const panel=card.querySelector('[data-community-comment-panel]');
    const aliases=new Set();
    const addAlias=value=>{
      const alias=String(value||'').trim().slice(0,500);
      if(alias&&alias!==key)aliases.add(alias);
    };
    addAlias(toggle?.getAttribute('data-community-comment-toggle'));
    addAlias(record?.communityThreadKey);
    const relatedTargets=new Set();
    (additionalRows||[]).forEach(relatedRow=>{
      if(!relatedRow?.id)return;
      addAlias('community-matchup:'+String(relatedRow.id));
      if(relatedRow.source_id)addAlias('community-matchup:'+String(relatedRow.source_id));
      const payload=relatedRow.payload&&typeof relatedRow.payload==='object'?relatedRow.payload:{};
      if(kind==='counter_tip'){
        const relatedHero=String(payload.hero||'').trim();
        const against=String(payload.against||'').trim();
        if(relatedHero&&against){addAlias('counter:'+relatedHero+':'+against);relatedTargets.add(against);}
      }else{
        addAlias('synergy:'+String(relatedRow.id));
        if(relatedRow.source_id)addAlias('synergy:'+String(relatedRow.source_id));
      }
    });
    const sourceId=String(row.source_id||'');
    if(kind==='synergy'){
      addAlias('synergy:'+String(row.id));
      if(sourceId)addAlias('synergy:'+sourceId);
      if(record?.id)addAlias('synergy:'+String(record.id));
    }else{
      const heroName=String(card.getAttribute('data-counter-suggestion')||record?.hero||row.payload?.hero||'').trim();
      const targets=[...card.querySelectorAll('.rn-post-target-chip')].map(chip=>
        String(chip.lastElementChild?.textContent||'').trim()
      ).filter(Boolean).sort((a,b)=>a.localeCompare(b));
      if(heroName&&targets.length)addAlias('counter:'+heroName+':'+targets.join('|'));
      if(heroName&&relatedTargets.size)addAlias('counter:'+heroName+':'+[...new Set([...targets,...relatedTargets])].sort((a,b)=>a.localeCompare(b)).join('|'));
      if(heroName&&record?.against)addAlias('counter:'+heroName+':'+String(record.against));
      if(heroName&&row.payload?.against)addAlias('counter:'+heroName+':'+String(row.payload.against));
    }
    const aliasValue=JSON.stringify([...aliases]);
    const appState=stateRef();
    const openThreads=Array.isArray(appState?.openCommunityCommentThreads)?appState.openCommunityCommentThreads:[];
    const wasOpen=!!panel&&(!panel.hidden||openThreads.includes(key)||[...aliases].some(alias=>openThreads.includes(alias)));
    if(wasOpen&&panel){
      panel.hidden=false;
      appState.openCommunityCommentThreads=[...new Set([...openThreads,key])];
    }
    if(toggle){
      toggle.setAttribute('data-community-comment-toggle',key);
      toggle.setAttribute('data-comment-thread-aliases',aliasValue);
      toggle.setAttribute('aria-expanded',String(panel?.hidden===false));
    }
    if(panel){
      panel.setAttribute('data-community-comment-panel',key);
      panel.setAttribute('data-comment-thread',key);
      panel.setAttribute('data-comment-thread-aliases',aliasValue);
      const form=panel.querySelector('[data-community-comment-form]');
      if(form){
        form.setAttribute('data-comment-thread',key);
        form.setAttribute('data-comment-thread-aliases',aliasValue);
      }
    }
  }
  function moveSynergySubmitter(card,actionHost,record,row) {
    if(!card||!actionHost)return;
    // The native card header may already display an attribution, and older versions
    // could leave an additional attribution element behind. Remove all of them first.
    card.querySelectorAll(
      '.rn-post-byline,.rn-submitted-by,.rn-counter-submitted-by,.rn-post-source-attribution'
    ).forEach(node=>node.remove());

    const rawName = row
      ? row.submitted_by_name
      : (record?.submittedByName || record?.communitySubmitterName || '');
    const name = String(rawName || 'Community member').trim();
    const byline = document.createElement('div');
    byline.className = 'rn-post-byline rn-notebook-synergy-submitter';
    byline.textContent = 'Submitted by ' + name;
    byline.setAttribute('data-rn-submitter-line','true');
    const actionRow=card.querySelector('.rn-post-actions')||actionHost;
    actionRow.insertAdjacentElement('afterend',byline);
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
    const vote=communityApi.voteSummary(kind,row.id);
    const direction=Number(vote.direction)===1;
    const count=Math.max(0,Math.trunc(Number(vote.count)||0));
    const button=document.createElement('button');
    button.type='button';
    button.className='vote-btn rn-post-vote'+(direction?' voted':'');
    button.dataset.rnAction='vote';
    button.dataset.rnId=String(row.id);
    button.setAttribute('aria-pressed',String(direction));
    button.title=direction?'Remove your upvote':'Upvote this community entry';
    button.textContent='▲ '+count;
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

      const nativeVote=card.querySelector('[data-vote-combo]');
      if(isCommunity){
        const row=rowById.get(id);
        if(!row)return;
        card.querySelectorAll('[data-edit-combo],[data-edit-combo-rule],[data-vote-combo-rule]').forEach(button=>button.remove());
        card.querySelectorAll('.rn-notebook-upvote').forEach(button=>button.remove());

        // The native Synergies renderer already places the directional up/down
        // vote stack and comments together in .rn-synergy-community-actions.
        // The old decorator added a second one-button vote into .rn-post-actions.
        // Keep the existing vote stack as the only voting control.
        const description=card.querySelector('.rn-post-description');
        let communityRow=card.querySelector('.rn-synergy-community-actions,.rn-matchup-community-actions');
        const legacy=!!row.legacyBundled;

        let importButton=card.querySelector('[data-rn-action="import"]');
        if(!importButton)importButton=addToNotebookButton(row,panel.kind);

        let deleteButton=card.querySelector('[data-rn-action="delete-submission"]');
        if(!legacy){
          if(!deleteButton){
            const temporaryHost=document.createElement('div');
            appendSubmissionDeleteButton(temporaryHost,row);
            deleteButton=temporaryHost.querySelector('[data-rn-action="delete-submission"]');
          }
        }else{
          deleteButton?.remove();
          deleteButton=null;
        }

        // Place import/delete controls immediately under the description, as in
        // Community Counterpicker, rather than in the header/actions line.
        let submissionActions=card.querySelector('.rn-synergy-community-submit-actions');
        if(!submissionActions){
          submissionActions=document.createElement('div');
          submissionActions.className='rn-synergy-community-submit-actions';
        }
        submissionActions.replaceChildren();
        if(importButton)submissionActions.appendChild(importButton);
        if(deleteButton)submissionActions.appendChild(deleteButton);
        if(description){
          description.insertAdjacentElement('afterend',submissionActions);
        }else if(communityRow){
          communityRow.insertAdjacentElement('beforebegin',submissionActions);
        }else{
          card.appendChild(submissionActions);
        }

        // Move points out of the coloured badge and into the bottom vote row as
        // simple text, matching the Community Counterpicker contribution label.
        const pointNode=actionHost.querySelector('.rn-post-points')
          ||communityRow?.querySelector('.rn-post-points,.rn-synergy-contribution-points');
        const pointText=String(pointNode?.textContent||'').replace(/\s+/g,' ').trim();
        pointNode?.remove();
        communityRow?.querySelectorAll('.rn-synergy-community-points').forEach(node=>node.remove());
        if(!legacy&&!communityRow){
          communityRow=document.createElement('div');
          communityRow.className='rn-matchup-community-actions rn-synergy-community-actions';
          card.appendChild(communityRow);
        }
        if(!legacy&&communityRow){
          const hasDirectionalStack=!!communityRow.querySelector('.rn-reddit-vote-stack,[data-rn-vote-direction],.rn-reddit-vote');
          if(!hasDirectionalStack){
            communityRow.insertBefore(communityVoteButton(row,panel.kind),communityRow.firstChild);
          }
          if(pointText){
            const points=document.createElement('span');
            points.className='rn-synergy-community-points';
            points.textContent=pointText;
            communityRow.appendChild(points);
          }
        }else if(legacy){
          card.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
        }

        moveSynergySubmitter(card,actionHost,null,row);
        // Remove the old header-level controls, including the duplicate upvote.
        actionHost.querySelectorAll(
          '[data-rn-action="vote"],[data-vote-combo],[data-vote-combo-rule],.rn-post-vote,.vote-btn,.rn-reddit-vote-stack'
        ).forEach(node=>node.remove());
        actionHost.remove();

        // Keep the public comment panel immediately after the vote row so its
        // existing Community toggle continues to target the correct discussion.
        const commentPanel=communityRow?.nextElementSibling?.matches?.('[data-community-comment-panel]')
          ?communityRow.nextElementSibling
          :card.querySelector('[data-community-comment-panel]');
        const submitter=card.querySelector('.rn-notebook-synergy-submitter');
        if(submitter){
          if(commentPanel)commentPanel.insertAdjacentElement('afterend',submitter);
          else if(communityRow)communityRow.insertAdjacentElement('afterend',submitter);
        }
        if(!legacy)bindCommunityThread(card,row,panel.kind,null);
        return;
      }

      const record=findPrivateRecord(panel.kind,id);
      if(!record)return;
      if(isOfficialTeamUp(record)){
        card.querySelectorAll(
          '[data-edit-combo],[data-edit-combo-rule],[data-vote-combo],[data-vote-combo-rule],' +
          '[data-rn-action="submit"],[data-rn-action="vote"],[data-community-comment-toggle],' +
          '[data-community-comment-panel],.rn-notebook-upvote'
        ).forEach(button=>button.remove());
        card.querySelectorAll('.rn-post-byline,.rn-submitted-by,.rn-post-source-attribution')
          .forEach(node=>node.remove());
        return;
      }
      makeNotebookCommentsReadOnly(card);
      const published=publishedRowForPrivateRecord(panel,id,record);
      card.querySelectorAll('.rn-notebook-upvote').forEach(button=>button.remove());
      if(published){
        const sharedVote=communityVoteButton(published,panel.kind);
        if(nativeVote)nativeVote.replaceWith(sharedVote);
        else if(!actionHost.querySelector('[data-rn-action="vote"]'))actionHost.insertBefore(sharedVote,actionHost.firstChild);
        bindCommunityThread(card,published,panel.kind,record);
      }

      let editButton=card.querySelector('.rn-post-category-edit [data-edit-combo],.rn-post-category-edit [data-edit-combo-rule]');
      if(!editButton) editButton=card.querySelector('[data-edit-combo],.edit-btn');
      let submitButton=card.querySelector('[data-rn-action="submit"]');
      const existingSubmitButtons=[...card.querySelectorAll('[data-rn-action="submit"]')];
      existingSubmitButtons.slice(1).forEach(button=>button.remove());
      let submittedStatus=card.querySelector('.rn-notebook-submitted-status');

      if(published){
        existingSubmitButtons.forEach(button=>button.remove());
        if(!submittedStatus) submittedStatus=makeSubmittedToCommunityStatus();
      }else{
        submittedStatus?.remove();
        if(!submitButton) submitButton=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
      }

      if(editButton){
        let actionPair=card.querySelector('.rn-notebook-synergy-edit-actions');
        if(!actionPair){
          actionPair=document.createElement('span');
          actionPair.className='rn-notebook-synergy-edit-actions';
          editButton.insertAdjacentElement('beforebegin',actionPair);
        }
        actionPair.replaceChildren(published ? submittedStatus : submitButton,editButton);
      }else{
        actionHost.appendChild(published ? submittedStatus : submitButton);
      }
      moveSynergySubmitter(card,actionHost,record,published);
    });
  }
  function decorateCounterCards(panel,rows,isCommunity) {
    const mount=panel.mount;
    const rowById=new Map(rows.map(row=>[String(row.id),row]));
    mount.querySelectorAll('.counter-post,.pick-card.counter-suggestion').forEach(card=>{
      const postActions=card.querySelector('.rn-post-actions');
      const topVote=postActions?.querySelector('[data-vote-counter],[data-vote-groupcounter]');
      const topId=String(topVote?.getAttribute('data-vote-counter')||'');
      const topRecord=!isCommunity&&topId?findPrivateRecord(panel.kind,topId):null;
      const topRow=isCommunity?(topId?rowById.get(topId):null):(topRecord?publishedRowForPrivateRecord(panel,topId,topRecord):null);
      const cardHero=String(card.getAttribute('data-counter-suggestion')||'').trim();
      const cardTargets=[...card.querySelectorAll('.rn-post-target-chip')].map(chip=>
        String(chip.lastElementChild?.textContent||'').trim()
      ).filter(Boolean);
      const selectedTargets=new Set((stateRef()?.enemy||[]).map(identityText));
      const relatedRows=(panel.rows||[]).filter(row=>{
        const payload=row?.payload&&typeof row.payload==='object'?row.payload:{};
        return String(row.content_type||panel.kind)===String(panel.kind)
          && identityText(payload.hero)===identityText(cardHero)
          && (selectedTargets.has(identityText(payload.against))
            || cardTargets.some(target=>identityText(target)===identityText(payload.against)));
      });
      const threadRow=topRow||relatedRows[0]||null;

      if(isCommunity){
        topVote?.remove();
        const liveTopRow = topRow && !topRow.legacyBundled
          ? topRow
          : relatedRows.find(row => !row.legacyBundled) || null;
        if(liveTopRow&&postActions)postActions.insertBefore(communityVoteButton(liveTopRow,panel.kind),postActions.firstChild);
        if(liveTopRow)bindCommunityThread(card,liveTopRow,panel.kind,null,relatedRows.filter(row => !row.legacyBundled));
        else card.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
      }else{
        makeNotebookCommentsReadOnly(card);
        if(topRow&&postActions){
          const sharedVote=communityVoteButton(topRow,panel.kind);
          if(topVote)topVote.replaceWith(sharedVote);
          else if(!postActions.querySelector('[data-rn-action="vote"]'))postActions.insertBefore(sharedVote,postActions.firstChild);
        }
        if(threadRow)bindCommunityThread(card,threadRow,panel.kind,topRecord,relatedRows);
      }

      card.querySelectorAll('.reason').forEach(reason=>{
        const legacyVotes=[...reason.querySelectorAll('[data-vote-counter],[data-vote-groupcounter]')];
        const editButton=reason.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        const id=String(editButton?.getAttribute('data-edit-counter')||legacyVotes[0]?.getAttribute('data-vote-counter')||'');
        const host=reason.querySelector('.reason-bottom-actions')||reason.querySelector('.reason-bottom-row')||reason;
        const reasonActions=reason.querySelector('.reason-actions');
        if(!id)return;

        if(isCommunity){
          const row=rowById.get(id);
          legacyVotes.forEach(button=>button.remove());
          reason.querySelectorAll('[data-edit-counter],[data-edit-generated-counter]').forEach(button=>button.remove());
          if(!row)return;
          if(row.legacyBundled){
            reason.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
            if(!host.querySelector('[data-rn-action="import"]'))host.appendChild(addToNotebookButton(row,panel.kind));
            return;
          }
          // The card header already carries the top matchup's vote control.
          if(reasonActions&&String(row.id)!==String(topRow?.id||'')){
            reasonActions.appendChild(communityVoteButton(row,panel.kind));
          }
          if(!host.querySelector('[data-rn-action="import"]'))host.appendChild(addToNotebookButton(row,panel.kind));
          appendSubmissionDeleteButton(host,row);
          const submitter = String(row.submitted_by_name || row.payload?.submittedByName || 'Community member').trim();
          let byline = reason.querySelector(':scope > .rn-notebook-counter-submitter');
          if (!byline) {
            byline = document.createElement('div');
            byline.className = 'rn-notebook-counter-submitter';
            const actions = reason.querySelector('.reason-bottom-actions');
            if (actions) reason.insertBefore(byline,actions);
            else reason.appendChild(byline);
          }
          byline.textContent = 'Submitted by ' + (submitter || 'Community member');
          return;
        }

        const record=findPrivateRecord(panel.kind,id);
        if(!record)return;
        renderCounterSubmitter(reason,host,record);
        const published=publishedRowForPrivateRecord(panel,id,record);
        if(published){
          // Keep one upvote control per public submission UUID in the rendered card.
          if(String(published.id)===String(topRow?.id||'')){
            legacyVotes.forEach(button=>button.remove());
          }else if(reasonActions){
            const sharedVote=communityVoteButton(published,panel.kind);
            if(legacyVotes[0])legacyVotes[0].replaceWith(sharedVote);
            else reasonActions.appendChild(sharedVote);
            legacyVotes.slice(1).forEach(button=>button.remove());
          }
          host.querySelectorAll('[data-rn-action="submit"],.rn-notebook-submitted-status').forEach(node=>node.remove());
          const status=makeSubmittedToCommunityStatus();
          const currentEdit=host.querySelector('[data-edit-counter],[data-edit-generated-counter]');
          if(currentEdit) currentEdit.insertAdjacentElement('beforebegin',status);
          else host.appendChild(status);
          return;
        }
        host.querySelectorAll('.rn-notebook-submitted-status').forEach(node=>node.remove());
        let submit=host.querySelector('[data-rn-action="submit"]');
        if(!submit) submit=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
        const currentEdit=host.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        if(currentEdit) currentEdit.insertAdjacentElement('beforebegin',submit);
        else if(!host.contains(submit)) host.appendChild(submit);
      });
    });
  }
  function renderPrivateSynergyGroups(panel,privateRecords,officialRecords,cardRenderer) {
    const records = [...privateRecords,...officialRecords];
    if (!records.length) {
      return window.rnEmptyRecommendationColumns?.(
        'synergy',
        'Your My Notebook is empty. Add a synergy or select an allied hero to see Official Team-Ups.'
      ) || '<div class="empty-state">Your My Notebook is empty. Add a synergy or select an allied hero to see Official Team-Ups.</div>';
    }
    if (typeof cardRenderer !== 'function') {
      return '<div class="empty-state">The original Synergy card renderer is not available. Refresh the page.</div>';
    }

    const staging = document.createElement('div');
    const stagingList = document.createElement('div');
    stagingList.className = 'combo-list rn-notebook-private-synergy-staging';
    staging.appendChild(stagingList);

    const selected = new Set(selectedHeroes('synergy').map(identityText));
    const entriesByCard = new Map();

    records.forEach(record => {
      const holder = document.createElement('div');
      holder.innerHTML = String(cardRenderer(record) || '');
      const card = holder.querySelector('.synergy-post,.synergy-match-card');
      if (!card) return;
      if (isOfficialTeamUp(record)) renderOfficialTeamupAbilityDescription(card,record);

      const a = String(record.a || '').trim();
      const b = String(record.b || '').trim();
      const aSelected = selected.has(identityText(a));
      const bSelected = selected.has(identityText(b));
      if (!a || !b || (!aSelected && !bSelected)) return;

      const teamMember = bSelected && !aSelected ? b : a;
      const suggestion = bSelected && !aSelected ? a : b;
      card.dataset.rnSynergyTeamMember = teamMember;
      card.dataset.rnSynergySuggestion = suggestion;
      card.dataset.rnSynergyContributionPoints = String(
        typeof synergyPoints === 'function'
          ? Math.max(0,Math.round(Number(synergyPoints(record)) || 0))
          : Math.max(0,Math.round(Number(record.points) || 0))
      );
      card.dataset.rnOfficialTeamup = isOfficialTeamUp(record) ? 'true' : 'false';
      stagingList.appendChild(card);
      entriesByCard.set(card,{record,teamMember,suggestion});
    });

    // Apply the normal My Notebook actions to ordinary entries before their
    // pair cards are grouped into suggested-hero cards.
    decorateSynergyCards(
      {kind:'synergy',mount:staging,rows:panel.rows || []},
      privateRecords,
      false
    );

    // Official built-ins share the same grouped-card layout, but are strictly
    // read-only and never expose Community, vote, comment, edit or submit actions.
    for (const [card,entryData] of entriesByCard) {
      if (!isOfficialTeamUp(entryData.record)) continue;
      card.querySelectorAll(
        '.rn-notebook-inline-action,[data-rn-action],' +
        '.vote-btn,.rn-post-vote,.rn-reddit-vote-stack,[data-rn-vote-direction],' +
        '[data-vote-combo],[data-vote-combo-rule],[data-edit-combo],[data-edit-combo-rule],' +
        '.edit-btn,[data-community-comment-toggle],[data-community-comment-panel],' +
        '.rn-post-comment-toggle,.rn-notebook-synergy-submitter,.rn-submitted-by'
      ).forEach(node => node.remove());
      card.querySelectorAll('.rn-synergy-community-actions,.rn-matchup-community-actions').forEach(row => {
        [...row.children].forEach(child => {
          if (!child.classList.contains('rn-post-points')) child.remove();
        });
      });
      card.querySelectorAll('.rn-post-byline,.rn-post-source-attribution')
        .forEach(node => node.remove());
    }

    const groups = new Map();
    for (const [card,entryData] of entriesByCard) {
      const key = identityText(entryData.suggestion);
      if (!key) continue;
      const points = Math.max(0,Math.round(Number(card.dataset.rnSynergyContributionPoints) || 0));
      if (!groups.has(key)) {
        groups.set(key,{
          suggestion:entryData.suggestion,
          entries:[],
          totalPoints:0,
          firstCard:card
        });
      }
      const group = groups.get(key);
      group.entries.push({card,record:entryData.record,teamMember:entryData.teamMember,points});
      group.totalPoints += points;
    }

    const roles = ['Vanguard','Duelist','Strategist'];
    const byRole = new Map(roles.map(role => [role,[]]));
    const roleForSuggestion = name => {
      const suggestedRole = hero(name)?.role;
      if (typeof roleColumnForRole === 'function') return roleColumnForRole(suggestedRole);
      const normalized = String(suggestedRole || '').toLowerCase();
      return normalized === 'vanguard' ? 'Vanguard' :
        (normalized === 'strategist' || normalized === 'support') ? 'Strategist' : 'Duelist';
    };
    [...groups.values()].forEach(group => {
      const role = roleForSuggestion(group.suggestion);
      (byRole.get(role) || byRole.get('Duelist')).push(group);
    });

    const compareGroups = (a,b) =>
      b.totalPoints - a.totalPoints ||
      String(a.suggestion).localeCompare(String(b.suggestion));
    byRole.forEach(roleGroups => {
      roleGroups.sort(compareGroups);
      roleGroups.forEach(group => group.entries.sort((a,b) =>
        b.points - a.points || String(a.teamMember).localeCompare(String(b.teamMember))
      ));
    });

    const avatarFor = (_card,_index,name,className) => {
      // Resolve portraits from the actual hero name. Pair-array position changes
      // when the selected ally is record.b, so positional cloning can show the
      // wrong portrait for both the suggested hero and the selected teammate.
      const result = document.createElement('span');
      result.className = 'rn-post-pair-avatar ' + className;
      const itemHero = hero(name);
      if (itemHero?.img) {
        const image = document.createElement('img');
        image.src = itemHero.img;
        image.alt = '';
        image.loading = 'lazy';
        image.onerror = function(){ this.parentElement.classList.add('broken'); this.remove(); };
        result.appendChild(image);
      }
      const initials = String(name || '?').split(/\s+/).map(word => word[0]).slice(0,2).join('');
      const fallback = document.createElement('span');
      fallback.textContent = initials;
      result.appendChild(fallback);
      return result;
    };

    const columns = roles.map(role => {
      const groupsForRole = byRole.get(role) || [];
      const roleClass = typeof roleColumnClass === 'function' ? roleColumnClass(role) : role.toLowerCase();
      const stack = document.createElement('div');
      stack.className = 'rn-role-card-stack';

      if (!groupsForRole.length) {
        const empty = document.createElement('div');
        empty.className = 'rn-role-empty';
        empty.textContent = 'No suggestions';
        stack.appendChild(empty);
      }

      groupsForRole.forEach(group => {
        const parent = document.createElement('article');
        parent.className = 'combo-card synergy-match-card rn-reddit-post rn-synergy-suggestion-post';
        parent.dataset.suggestionHero = group.suggestion;

        const header = document.createElement('div');
        header.className = 'rn-synergy-suggestion-header';
        header.appendChild(avatarFor(group.firstCard,1,group.suggestion,'rn-synergy-suggestion-avatar'));

        const title = document.createElement('div');
        title.className = 'rn-synergy-suggestion-title';
        title.textContent = group.suggestion;
        header.appendChild(title);

        const meta = document.createElement('div');
        meta.className = 'rn-synergy-header-meta';
        const total = document.createElement('span');
        total.className = 'rn-post-points rn-synergy-total-points';
        const totalValue = document.createElement('strong');
        totalValue.textContent = String(group.totalPoints);
        const totalLabel = document.createElement('span');
        totalLabel.textContent = 'PTS';
        total.append(totalValue,totalLabel);
        meta.appendChild(total);

        const hide = document.createElement('button');
        hide.type = 'button';
        hide.className = 'rn-synergy-collapse-control';
        hide.setAttribute('aria-expanded','true');
        hide.title = 'Hide teammate synergy details';
        hide.textContent = 'HIDE';
        meta.appendChild(hide);
        header.appendChild(meta);
        parent.appendChild(header);

        const list = document.createElement('div');
        list.className = 'rn-synergy-team-list';

        group.entries.forEach(item => {
          const card = item.card;
          const entry = document.createElement('section');
          entry.className = 'rn-synergy-team-entry';
          if (isOfficialTeamUp(item.record)) entry.classList.add('rn-official-teamup-entry');

          const entryHeader = document.createElement('div');
          entryHeader.className = 'rn-synergy-team-entry-header';
          let categoryEdit = card.querySelector('.rn-post-actions .rn-post-category-edit');
          if (!categoryEdit) {
            categoryEdit = document.createElement('span');
            categoryEdit.className = 'rn-post-category-edit';
          }
          if (!isOfficialTeamUp(item.record)) {
            const editButton = categoryEdit.querySelector('[data-edit-combo],[data-edit-combo-rule],.edit-btn');
            const submittedStatus = card.querySelector('.rn-notebook-submitted-status');
            const submitButton = card.querySelector('[data-rn-action="submit"]')
              || (!submittedStatus ? makeButton('submit',item.record.id,'SUBMIT TO COMMUNITY','rn-notebook-submit') : null);
            let actionPair = categoryEdit.querySelector('.rn-notebook-synergy-edit-actions');
            if (!actionPair) {
              actionPair = document.createElement('span');
              actionPair.className = 'rn-notebook-synergy-edit-actions';
              categoryEdit.appendChild(actionPair);
            }
            actionPair.replaceChildren();
            if (submittedStatus) actionPair.appendChild(submittedStatus);
            else if (submitButton) actionPair.appendChild(submitButton);
            if (editButton) actionPair.appendChild(editButton);
          }
          entryHeader.appendChild(categoryEdit);

          const identity = document.createElement('div');
          identity.className = 'rn-synergy-team-identity';
          const withLabel = document.createElement('span');
          withLabel.className = 'reason-vs rn-synergy-with-label';
          withLabel.textContent = 'WITH';
          identity.appendChild(withLabel);
          identity.appendChild(avatarFor(card,0,item.teamMember,'rn-synergy-team-avatar'));
          const teammateName = document.createElement('strong');
          teammateName.className = 'rn-synergy-team-name';
          teammateName.textContent = item.teamMember;
          identity.appendChild(teammateName);
          entryHeader.appendChild(identity);
          entry.appendChild(entryHeader);

          const description = card.querySelector('.rn-post-description');
          if (description) {
            description.querySelector('.rn-post-section-label')?.remove();
            description.classList.add('rn-synergy-entry-description');
            entry.appendChild(description);
          }

          const submittedBy = card.querySelector('.rn-notebook-synergy-submitter,.rn-submitted-by');
          const originalActions = card.querySelector('.rn-post-actions');
          const communityRow = card.querySelector('.rn-synergy-community-actions,.rn-matchup-community-actions');
          const pointsNode = originalActions?.querySelector('.rn-post-points');
          if (pointsNode && communityRow && !communityRow.contains(pointsNode)) {
            pointsNode.classList.add('rn-synergy-contribution-points');
            communityRow.appendChild(pointsNode);
          }
          if (communityRow) entry.appendChild(communityRow);
          // Keep the submitter attribution after the vote / comment-count row.
          if (submittedBy) {
            submittedBy.classList.add('rn-synergy-submitted-by');
            entry.appendChild(submittedBy);
          }

          const commentPanel = communityRow?.nextElementSibling?.matches?.('[data-community-comment-panel]')
            ? communityRow.nextElementSibling
            : card.querySelector('[data-community-comment-panel]');
          if (commentPanel && !isOfficialTeamUp(item.record)) entry.appendChild(commentPanel);

          const pocketFooter = card.querySelector('.combo-foot');
          if (pocketFooter) {
            pocketFooter.classList.add('rn-synergy-entry-footer');
            entry.appendChild(pocketFooter);
          }

          list.appendChild(entry);
        });

        parent.appendChild(list);
        stack.appendChild(parent);
      });

      const column = document.createElement('section');
      column.className = 'rn-role-column rn-synergy-role-column';
      column.dataset.role = role.toLowerCase();
      const heading = document.createElement('div');
      heading.className = 'rn-role-column-head';
      const pill = document.createElement('span');
      pill.className = 'role-pill ' + roleClass;
      pill.textContent = role;
      const count = document.createElement('span');
      count.className = 'rn-role-column-count';
      count.textContent = groupsForRole.length + (groupsForRole.length === 1 ? ' PICK' : ' PICKS');
      heading.append(pill,count);
      column.append(heading,stack);
      return column;
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'rn-role-columns rn-synergy-columns rn-synergy-role-columns';
    columns.forEach(column => wrapper.appendChild(column));

    const help = document.createElement('div');
    help.className = 'small-help';
    help.textContent = 'Suggested heroes are grouped by role and ranked by their combined synergy points. Official Team-Ups are included in the same cards and use a 100-point base; each upvote adds 5 points.';

    staging.replaceChildren(wrapper,help);
    return staging.innerHTML;
  }

  function applyGroupCounterRulesFilter(panel) {
    const include = $('rnIncludeGroupCounterRules')?.checked !== false;
    const root = panel?.mount;
    if (!root) return;
    root.querySelectorAll('.reason').forEach(reason => {
      const isGroupRule = !!reason.querySelector('[data-vote-groupcounter],[data-edit-generated-counter]');
      reason.classList.toggle('rn-notebook-group-rule-hidden',isGroupRule && !include);
    });
    root.querySelectorAll('.pick-card').forEach(card => {
      const reasons = [...card.querySelectorAll('.reason')];
      if (reasons.length) card.classList.toggle('rn-notebook-group-rule-hidden',reasons.every(reason =>
        reason.classList.contains('rn-notebook-group-rule-hidden')
      ));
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

    // In My Notebook, standard and Official Team-Up entries are rendered together
    // as suggested-hero cards with shared role columns.
    const isPrivateSynergy = panel.kind === 'synergy' && !isCommunity;
    if (isPrivateSynergy) applyOfficialTeamupDescriptions(saved.combos || []);
    const officialControl = document.getElementById('rnIncludeOfficialTeamups');
    const showOfficial = !officialControl || officialControl.checked;
    const officialTeamUps = isPrivateSynergy && showOfficial
      ? (saved.combos || []).filter(isOfficialTeamUp)
      : [];
    const expandedGroupSynergies = isPrivateSynergy &&
      document.getElementById('rnIncludeGroupSynergyRules')?.checked !== false &&
      typeof window.expandComboRules === 'function'
        ? window.expandComboRules(s.ally || [])
        : [];
    const privateSynergies = isPrivateSynergy
      ? [...records.filter(record => !isOfficialTeamUp(record)), ...expandedGroupSynergies]
      : records;

    if (isPrivateSynergy) {
      const selected = new Set((s.ally || []).map(identityText));
      const relevantOfficial = officialTeamUps.filter(record =>
        selected.has(identityText(record.a)) || selected.has(identityText(record.b))
      );
      panel.mount.innerHTML = renderPrivateSynergyGroups(
        panel,
        privateSynergies,
        relevantOfficial,
        window.comboCardHtml
      );
    } else {
      try {
        if (panel.kind === 'synergy') {
          s.combos = records.filter(record => !isOfficialTeamUp(record));
          s.comboRules = isCommunity ? [] : saved.comboRules;
        } else {
          s.counterTips = records;
          s.groupRules = isCommunity ? [] : saved.groupRules;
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
    }

    if (panel.kind === 'synergy' && !isPrivateSynergy) decorateSynergyCards(panel,rows,isCommunity);
    else if (panel.kind !== 'synergy') decorateCounterCards(panel,rows,isCommunity);
    if (panel.kind === 'counter_tip' && !isCommunity) applyGroupCounterRulesFilter(panel);
    window.__rnRefreshCommunityCommentCounts?.(panel.mount);
    window.__rnLoadOpenCommunityComments?.(panel.mount);
  }
  function updateTabBar(panel) {
    const isSynergy = panel.kind === 'synergy';
    const communityLabel = isSynergy ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER';
    panel.bar.querySelectorAll('[data-rn-notebook-view]').forEach(button => {
      const active = button.dataset.rnNotebookView === panel.view;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
    });
    const counterGroupLabel = panel.bar.querySelector('.rn-include-group-counter-rules');
    if (counterGroupLabel) counterGroupLabel.hidden = panel.view !== 'mine';
    if (panel.kind === 'synergy') {
      const synergyGroupLabel = $('rnIncludeGroupSynergyRules')?.closest('label');
      if (synergyGroupLabel) synergyGroupLabel.style.display = panel.view === 'mine' ? 'inline-flex' : 'none';
    }
    const communityButton = panel.bar.querySelector('[data-rn-notebook-view="community"]');
    if (communityButton) communityButton.textContent = communityLabel;
  }
  function ensureMount(kind) {
    const mount = mountFor(kind);
    if (!mount) return null;
    const panel = panels[kind] || (panels[kind] = {
      kind, mount, view:'community', rows:[], rowsLoaded:false, loading:false, error:'', loadToken:0, bar:null, header:null
    });
    panel.mount = mount;
    if (!panel.header) panel.header = relatedHeader(mount);
    if (!panel.bar) {
      panel.bar = document.createElement('div');
      panel.bar.className = 'rn-notebook-inline-head';
      panel.bar.innerHTML =
        '<div class="rn-notebook-tabs" role="tablist" aria-label="' +
        (kind === 'synergy' ? 'Synergies' : 'Counterpicker') + ' views">' +
        '<button type="button" class="active" data-rn-notebook-view="community" role="tab" aria-selected="true">' +
        (kind === 'synergy' ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER') + '</button>' +
        '<button type="button" data-rn-notebook-view="mine" role="tab" aria-selected="false">MY NOTEBOOK</button></div>';
      panel.bar.addEventListener('click',async event => {
        const tab = event.target.closest('[data-rn-notebook-view]');
        if (!tab) return;
        panel.view = tab.dataset.rnNotebookView === 'community' ? 'community' : 'mine';
        updateTabBar(panel);
        renderPanel(panel);
        if (panel.view === 'community') await loadCommunity(panel);
      });

    }
    if (panel.kind === 'counter_tip') {
      let groupToggle = $('rnIncludeGroupCounterRules');
      let groupLabel = groupToggle?.closest('label');
      if (!groupToggle) {
        groupLabel = document.createElement('label');
        groupLabel.className = 'rn-include-group-counter-rules';
        groupLabel.innerHTML = '<input type="checkbox" id="rnIncludeGroupCounterRules" checked><span>Include Group Rules</span>';
        groupToggle = groupLabel.querySelector('input');
      }
      if (groupLabel && groupLabel.parentElement !== panel.bar) panel.bar.appendChild(groupLabel);
      if (groupToggle && !groupToggle.dataset.rnNotebookCounterRuleBound) {
        groupToggle.dataset.rnNotebookCounterRuleBound = '1';
        groupToggle.addEventListener('change',() => { const live=panels.counter_tip; if(live) renderPanel(live); });
      }
    }
    if (panel.bar.parentElement !== mount.parentElement) mount.parentElement.insertBefore(panel.bar,mount);
    return panel;
  }
  function renderPanel(panel) {
    const {kind,mount,bar,header,view} = panel;
    const selected = hasSelectedHero(kind);

    // Keep recommendation headings, filters, add actions and notebook tabs visible
    // even when the user has cleared the relevant hero lineup.
    mount.hidden = false;
    mount.style.display = '';
    bar.hidden = false;
    bar.style.display = '';
    if (header) header.style.display = '';
    updateTabBar(panel);

    if (!selected) {
      const message = kind === 'synergy'
        ? '<strong>Select an allied hero to begin.</strong><br>Choose an allied hero to see matching saved and Community synergies.'
        : '<strong>Select an enemy hero to begin.</strong><br>Choose an enemy hero to see matching saved and Community counter picks.';
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,message)
        || '<div class="empty-state">' + message + '</div>';
      return;
    }

    // Keep Group Rules controls available in My Notebook. Only the duplicate count
    // is suppressed by the inline notebook tabs.
    document.querySelectorAll('#synergyCount').forEach(node => { node.style.display = 'none'; });
    if (view === 'mine') {
      const rows = privateRows(kind);
      renderUsingNativeCards(panel,rows,false);
      return;
    }
    if (panel.loading) {
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,'Loading public community entries…')
        || '<div class="empty-state">Loading public community entries…</div>';
      return;
    }
    if (panel.error) {
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,esc(panel.error))
        || '<div class="empty-state">' + esc(panel.error) + '</div>';
      return;
    }
    const rows = communityRows(panel);
    if (!rows.length) {
      const message = 'No community entries match the selected hero' +
        (kind === 'synergy' ? ' lineup.' : ' matchup.');
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,message)
        || '<div class="empty-state">' + message + '</div>';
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
  async function loadCommunity(panel,force=false) {
    if (!panel) return;
    if (panel.loading && !force) return;
    if (panel.loading && force) { panel.loadToken++; panel.loading = false; }
    if (panel.rowsLoaded && !force) {
      renderPanel(panel);
      return;
    }
    const token = ++panel.loadToken;
    panel.loading = true;
    panel.error = '';
    renderPanel(panel);
    if (!communityApi.isConfigured()) {
      panel.rows = combineCommunityRows(panel.kind,[]);
      panel.rowsLoaded = true;
      panel.loading = false;
      panel.error = panel.rows.length
        ? ''
        : 'Community features are temporarily unavailable. Please try again later.';
      renderPanel(panel);
      return;
    }
    try {
      const result = await communityApi.load(panel.kind);
      if (panel.loadToken !== token) return;
      if (result?.error) {
        const detail = String(result.error.message || result.error);
        console.warn('[RIVALSNOTEBOOK] Community submissions could not be loaded:', detail);
        panel.error = 'Community submissions are temporarily unavailable. Please refresh and try again.';
        panel.rows = [];
      } else {
        panel.rows = combineCommunityRows(panel.kind,Array.isArray(result?.data) ? result.data : []);
        panel.error = '';
      }
    } catch (error) {
      if (panel.loadToken !== token) return;
      console.warn('[RIVALSNOTEBOOK] Community loading failed:', error);
      panel.rows = combineCommunityRows(panel.kind,[]);
      panel.error = panel.rows.length
        ? ''
        : 'Community submissions are temporarily unavailable. Please refresh and try again.';
    }
    panel.rowsLoaded = !panel.error;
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
    notify('Added to My Notebook.');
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
        await loadCommunity(panel,true);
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
    } else if (action === 'delete-submission') {
      const row=(panel.rows||[]).find(item=>String(item.id)===String(id));
      if(!row){notify('This Community submission could not be found. Refresh the directory and try again.');return;}
      if(!canDeleteSubmission(row)){notify('You can only delete your own Community submissions.');return;}
      if(!window.confirm('Delete this Community submission? Its Community discussion and votes will also be removed. Your My Notebook copy will remain.'))return;
      button.disabled=true;
      try{
        const result=await communityApi.deletePublished(panel.kind,row);
        if(result?.error)notify('Could not delete this submission: '+String(result.error.message||result.error));
        else if(!result?.deleted)notify('The submission was not deleted. It may already be gone or you may not have permission.');
        else {notify('Community submission deleted.');await loadCommunity(panel,true);}
      }catch(error){
        notify('Could not delete this submission: '+String(error?.message||error));
      }finally{
        button.disabled=false;
      }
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
  function installNotebookStatusStyles() {
    if ($('rn-v1407-notebook-status-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1406-notebook-status-styles';
    style.textContent =
      '.rn-notebook-submitted-status{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:23px!important;padding:4px 7px!important;border:1px solid #6a9c89!important;border-radius:5px!important;background:#213c35!important;color:#c8f0de!important;font-size:7px!important;font-weight:900!important;line-height:1.2!important;white-space:nowrap!important}' +
      '.rn-notebook-counter-submitter{display:block!important;box-sizing:border-box!important;width:100%!important;margin:4px 0 0!important;padding:4px 0 0!important;border-top:1px solid #344451!important;color:#96a8b9!important;font-size:8px!important;font-weight:750!important;line-height:1.3!important;text-align:left!important}' +
      '.rn-official-teamup-ability{display:block!important;white-space:normal!important;color:#d6e0e8!important;font-size:9px!important;line-height:1.45!important}' +
      '.rn-official-teamup-name{display:block!important;margin:0 0 6px!important;color:#f1d98b!important;font-size:10px!important;font-weight:950!important;letter-spacing:.025em!important}' +
      '.rn-official-teamup-effect{display:block!important;margin:5px 0 0!important;color:#d6e0e8!important}' +
      '.rn-official-teamup-effect strong{color:#f4f6f8!important;font-weight:900!important}' +
      '.rn-official-teamup-source-link{display:inline-flex!important;margin-top:7px!important;color:#95d8e5!important;font-size:8px!important;font-weight:900!important;letter-spacing:.035em!important;text-decoration:none!important}' +
      '.rn-official-teamup-source-link:hover{text-decoration:underline!important}';
    document.head.appendChild(style);
  }
  function installStyles() {
    if ($('rn-v1396-native-notebook-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1407-synergy-corrections-styles';
    style.textContent =
      '.rn-notebook-inline-head{box-sizing:border-box!important;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:0 0 9px;padding-top:0!important;border-top:0!important}' +
      '.rn-notebook-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0}' +
      '.rn-notebook-tabs button{min-height:27px;padding:5px 9px;border:1px solid #536574;border-radius:5px;background:#202b35;color:#b8c6d1;font-size:8px;font-weight:900;letter-spacing:.045em;cursor:pointer}' +
      '.rn-notebook-tabs button.active{border-color:#d5b75d;background:#4a432e;color:#ffe9a4;box-shadow:inset 0 0 0 1px #e0c35b22}' +
      '.rn-notebook-filter{display:flex;align-items:center;gap:6px;margin:0;color:#bdcbd5;font-size:9px;font-weight:750;cursor:pointer}' +
      '.rn-notebook-filter[hidden]{display:none!important}.rn-notebook-filter input{accent-color:#dfc26d}' +
      '.rn-notebook-inline-action{display:inline-flex;align-items:center;justify-content:center;min-height:24px;margin:2px 3px 2px 0;padding:4px 7px;border:1px solid #657887;border-radius:5px;background:#304451;color:#e4edf3;font-size:7px;font-weight:950;letter-spacing:.035em;line-height:1.2;cursor:pointer;white-space:normal}' +
      '.rn-notebook-inline-action:disabled{opacity:.55;cursor:default}' +
      '.rn-notebook-inline-action.rn-notebook-delete{border-color:#a85a5a;background:#522f35;color:#ffe3e5}' +
      '.rn-notebook-inline-action.rn-notebook-submit,.rn-notebook-inline-action.rn-notebook-import{border-color:#65aa90;background:#214b40;color:#d7fff0}' +
      '.rn-notebook-synergy-edit-actions{display:inline-flex!important;flex-direction:row!important;direction:ltr!important;align-items:center!important;justify-content:flex-start!important;flex-wrap:nowrap!important;gap:5px!important;vertical-align:middle!important}' +
      '.rn-notebook-synergy-edit-actions>.edit-btn{order:1!important}' +
      '.rn-notebook-synergy-edit-actions>.rn-notebook-submit,.rn-notebook-synergy-edit-actions>.rn-notebook-submitted-status{order:0!important}' +
      '.rn-notebook-synergy-edit-actions .edit-btn,.rn-notebook-synergy-edit-actions .rn-notebook-submit{display:inline-flex!important;align-items:center!important;white-space:nowrap!important;margin:0!important}' +
      '.rn-notebook-filter[hidden]{display:none!important}' +
      '.rn-notebook-inline-head[hidden]{display:none!important}' +
      '#counterPage .rn-notebook-group-rule-hidden{display:none!important}' +
      '.rn-notebook-inline-action.rn-notebook-import.already-in-notebook{border-color:#7d927e;background:#35483d;color:#d5e6d6;opacity:.92}' +
      '#synergiesPage .synergy-post .rn-post-category-edit{display:inline-flex!important;align-items:center!important;gap:5px!important;flex-wrap:nowrap!important;white-space:nowrap!important}' +
      '#synergiesPage .synergy-post .rn-post-category-edit .rn-notebook-submit{margin:0!important;min-height:23px!important;padding:4px 8px!important;white-space:nowrap!important}' +
      '#synergiesPage .synergy-post .rn-post-actions{align-items:center!important}' +
      '#synergiesPage .rn-synergy-community-submit-actions{display:flex!important;align-items:center!important;justify-content:flex-start!important;flex-wrap:wrap!important;gap:6px!important;width:100%!important;margin:6px 0 0!important;padding:0!important}' +
      '#synergiesPage .rn-synergy-community-submit-actions .rn-notebook-inline-action{min-height:24px!important;margin:0!important;padding:5px 9px!important}' +
      '#synergiesPage .rn-synergy-community-actions .rn-synergy-community-points{display:inline!important;flex:0 0 auto!important;margin:0 0 0 auto!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:#f0d98a!important;font-size:8px!important;font-weight:950!important;line-height:1.2!important;white-space:nowrap!important}' +
      '.rn-notebook-synergy-submitter{display:block!important;box-sizing:border-box!important;width:100%!important;margin:4px 0 0!important;padding:4px 0 0!important;border-top:1px solid #344451!important;color:#aebbc7!important;font-size:8px!important;line-height:1.3!important;text-align:left!important}' +
      '#synergiesPage #allyLineup .team-slot.filled{overflow:visible!important}' +
      '#synergiesPage #allyLineup .team-slot.filled .slot-portrait{flex:0 0 40px!important;width:39px!important;height:40px!important}' +
      '#synergiesPage #allyLineup .team-slot.filled .slot-name{display:block!important;visibility:visible!important;opacity:1!important;position:static!important;flex:0 0 auto!important;margin:0!important;max-width:calc(100% - 4px)!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;font-size:8px!important;line-height:1.05!important;color:#f1f3f6!important;text-align:center!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;flex-wrap:nowrap!important;width:100%!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header>.rn-post-category-edit{order:0!important;flex:0 0 auto!important;margin:0 auto 0 0!important;text-align:left!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header>.rn-synergy-team-identity{order:1!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-end!important;gap:6px!important;flex:0 1 auto!important;margin-left:auto!important;text-align:right!important;min-width:0!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-identity .rn-synergy-team-name{white-space:nowrap!important;text-align:right!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:start!important;align-content:start!important;justify-items:stretch!important;gap:8px!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid>.group-rule-card,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid>.group-rule-card{box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;justify-self:stretch!important;align-self:start!important}' +
      '@media(max-width:900px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}' +
      '@media(max-width:520px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:minmax(0,1fr)!important}}' +
      '#synergiesPage .rn-synergy-content-toolbar{display:flex!important;align-items:center!important;justify-content:space-between!important;flex-wrap:nowrap!important;gap:12px!important;min-height:34px!important}' +
      '#synergiesPage .rn-synergy-content-toolbar-title{display:flex!important;align-items:center!important;align-self:center!important;margin:0!important;padding:0!important;line-height:1.2!important;white-space:nowrap!important}' +
      '#synergiesPage .rn-synergy-content-toolbar-actions,#synergiesPage #synergyAddMount{display:flex!important;align-items:center!important;align-self:center!important;gap:8px!important;margin:0 0 0 auto!important;min-width:0!important}' +
      '#synergiesPage #synergyAddMount>label{display:inline-flex!important;align-items:center!important;align-self:center!important;margin:0!important;line-height:1.1!important}' +
      '#synergiesPage #synergyAddMount>label input{margin:0!important;align-self:center!important}' +
      '#synergiesPage #synergyAddMount>button{align-self:center!important;margin:0!important}' +
      '@media(max-width:1050px){#synergiesPage .rn-synergy-content-toolbar{flex-wrap:wrap!important}#synergiesPage .rn-synergy-content-toolbar-actions,#synergiesPage #synergyAddMount{justify-content:flex-start!important;margin-left:0!important}}';
    document.head.appendChild(style);
  }
  function wrapRenderer(name,kind) {
    const original = window[name];
    if (typeof original !== 'function' || original.__rnV1396NativeNotebook) return;
    const wrapped = function() {
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
    };
    wrapped.__rnV1396NativeNotebook = true;
    wrapped.__rnNativeOriginal = original;
    window[name] = wrapped;
  }
  function installSynergyAllySlotLabels() {
    const lineup = $('allyLineup');
    if (!lineup) return;
    // This is a one-pass correction only. slotHtml() already includes the
    // hero name on every subsequent lineup render. Observing childList here
    // would observe our own text-node replacement and repeatedly re-render,
    // locking the browser when a hero is selected.
    lineup.querySelectorAll('.team-slot.filled[data-hero]').forEach(slot => {
      const name = String(slot.getAttribute('data-hero') || '').trim();
      if (!name) return;
      let label = slot.querySelector(':scope > .slot-name');
      if (!label) {
        label = document.createElement('span');
        label.className = 'slot-name';
        slot.appendChild(label);
      }
      if (label.textContent !== name) label.textContent = name;
      label.hidden = false;
    });
  }
  function install() {
    if (typeof nativeRenderers.synergy !== 'function' || typeof nativeRenderers.counter_tip !== 'function') return false;
    installStyles();
    installNotebookStatusStyles();
    installSynergyAllySlotLabels();
    if (!$('counterResults') || !$('comboResults')) return false;
    ['counter_tip','synergy'].forEach(kind => {
      const panel = ensureMount(kind);
      if (panel && !panel.mount.__rnV1396ClickHandler) {
        panel.mount.__rnV1396ClickHandler = true;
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
  if (typeof priorRender === 'function' && !priorRender.__rnV1396NativeNotebookRender) {
    const wrapped = function() {
      const result = priorRender.apply(this,arguments);
      renderAll();
      return result;
    };
    wrapped.__rnV1396NativeNotebookRender = true;
    window.render = wrapped;
  }
  window.addEventListener('rn-account-state-changed',() => {
    Object.values(panels).forEach(panel => {
      if (panel) { panel.rowsLoaded = false; loadCommunity(panel,true); }
    });
    renderAll();
  });
  window.addEventListener('rn-community-matchups-changed',() => {
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel,true); });
  });
})();