/* RIVALSNOTEBOOK v14.17: Persistent 10-step Playbook sequence controls. */
(() => {
  'use strict';
  if (window.__rnV1412PlaybookSequenceLoaded) return;
  window.__rnV1412PlaybookSequenceLoaded = true;

  const STEP_COUNT = 10;
  const DRAFTS_KEY = 'rnPlaybookSequenceDraftsV1';
  const $ = id => document.getElementById(id);
  const appState = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };
  const clone = value => {
    try { return JSON.parse(JSON.stringify(value ?? null)); }
    catch (_) { return Array.isArray(value) ? value.slice() : value; }
  };
  const normalizeItems = value => {
    try {
      if (typeof normalizePlayItems === 'function') return normalizePlayItems(Array.isArray(value) ? value : []);
    } catch (_) {}
    return Array.isArray(value) ? clone(value) : [];
  };
  const clampStep = value => Math.max(1, Math.min(STEP_COUNT, Math.trunc(Number(value) || 1)));
  const normalizeView = value => {
    const raw = String(value || '2d').trim();
    if (raw.toLowerCase() === '2d') return '2d';
    const submap = /^([1-3])-2d$/i.exec(raw);
    if (submap) return submap[1] + '-2d';
    return raw.toUpperCase();
  };
  const boardKey = () => {
    const mapId = String(window.__rnGetTacticalMap?.() || localStorage.getItem('rnPlaybookCurrentMapId') || '') || '__blank__';
    const view = normalizeView(window.__rnGetTacticalMapView?.() || localStorage.getItem('rnPlaybookCurrentMapView') || '2d');
    return mapId + '::' + view;
  };
  const activePlay = () => {
    const s = appState();
    return (s?.plays || []).find(play => String(play.id) === String(s?.activePlayId || '')) || null;
  };

  function readDrafts() {
    try {
      const value = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (_) { return {}; }
  }
  function writeDrafts(value) {
    try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(value)); } catch (_) {}
  }
  function normalizeRecord(raw, fallbackItems) {
    const sourceSteps = Array.isArray(raw?.steps) ? raw.steps : [];
    const fallback = Array.isArray(fallbackItems) ? fallbackItems : [];
    return {
      activeStep: clampStep(raw?.activeStep),
      steps: Array.from({length:STEP_COUNT}, (_, index) => {
        if (Array.isArray(sourceSteps[index])) return normalizeItems(sourceSteps[index]);
        return index === 0 ? normalizeItems(fallback) : [];
      })
    };
  }

  let currentPlayId = '';
  let currentBoardKey = '';
  let currentContext = '';
  let record = null;
  let persisting = false;
  let pendingNewPlayTransition = false;
  let pendingLoadPlayTransition = false;

  function contextToken() {
    const play = activePlay();
    return String(play?.id || 'draft') + '::' + boardKey();
  }
  function storeRecord() {
    if (!record || !currentBoardKey) return;
    const play = activePlay();
    if (play && String(play.id) === currentPlayId) {
      if (!play.sequenceBoards || typeof play.sequenceBoards !== 'object') play.sequenceBoards = {};
      play.sequenceBoards[currentBoardKey] = clone(record);
    } else {
      const drafts = readDrafts();
      drafts[currentBoardKey] = clone(record);
      writeDrafts(drafts);
    }
  }
  function ensureContext(force = false) {
    const s = appState();
    if (!s) return false;
    const play = activePlay();
    const playId = String(play?.id || '');
    const key = boardKey();
    const token = (playId || 'draft') + '::' + key;
    if (!force && token === currentContext && record) return false;
    if (pendingLoadPlayTransition && play && token !== currentContext) {
      currentPlayId = playId;
      currentBoardKey = key;
      currentContext = token;
      record = null;
      return true;
    }

    let saved = play?.sequenceBoards?.[key] || null;
    if (!play && pendingNewPlayTransition) {
      record = normalizeRecord(null, []);
      pendingNewPlayTransition = false;
    } else {
      if (!play) saved = readDrafts()[key] || null;
      record = normalizeRecord(saved, s.playItems || []);
    }
    currentPlayId = playId;
    currentBoardKey = key;
    currentContext = token;

    if (saved) {
      s.playItems = clone(record.steps[record.activeStep - 1] || []);
      s.selectedBoardItem = null;
      s.selectedBoardItems = [];
    }
    storeRecord();
    paint();
    return true;
  }
  function captureActiveStep() {
    const s = appState();
    if (!s || !record) return;
    record.steps[record.activeStep - 1] = normalizeItems(s.playItems || []);
    storeRecord();
  }
  function clearSelectionAndRender() {
    const s = appState();
    if (s) {
      s.selectedBoardItem = null;
      s.selectedBoardItems = [];
      s.boardDrag = null;
    }
    window.__rnSetBoardSelection?.([]);
    window.__rnRenderBoard?.();
    if (typeof window.renderPlaybook === 'function') window.renderPlaybook();
  }
  function persistCurrent() {
    if (typeof window.persist === 'function') window.persist();
    else storeRecord();
  }

  function paint() {
    const grid = $('rnSequenceSteps');
    const deleteStep = $('rnDeleteSequenceStep');
    if (!grid || !record) return;
    grid.querySelectorAll('[data-sequence-step]').forEach(button => {
      const selected = Number(button.dataset.sequenceStep) === record.activeStep;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (deleteStep) deleteStep.textContent = 'Sequence Step ' + record.activeStep;
  }

  function switchStep(stepNumber) {
    const s = appState();
    if (!s || !record) return;
    captureActiveStep();
    record.activeStep = clampStep(stepNumber);
    s.playItems = clone(record.steps[record.activeStep - 1] || []);
    storeRecord();
    s.selectedBoardItem = null;
    s.selectedBoardItems = [];
    window.__rnSetBoardSelection?.([]);
    persistCurrent();
    clearSelectionAndRender();
    paint();
  }

  async function askDelete(config) {
    if (typeof window.__rnOpenPlayDialog === 'function') {
      return await window.__rnOpenPlayDialog(config);
    }
    return {ok:window.confirm(config.message || 'Delete this sequence content?')};
  }
  async function deleteEverything() {
    if (!record) return;
    const answer = await askDelete({
      title:'Delete everything in this sequence?',
      message:'This clears all ten sequence steps for the current map and saved play.',
      confirmText:'DELETE EVERYTHING',
      danger:true
    });
    if (!answer?.ok) return;
    const s = appState();
    record.steps = Array.from({length:STEP_COUNT}, () => []);
    record.activeStep = 1;
    if (s) {
      s.playItems = [];
      s.selectedBoardItem = null;
      s.selectedBoardItems = [];
    }
    storeRecord();
    persistCurrent();
    clearSelectionAndRender();
    paint();
  }
  async function deleteCurrentStep() {
    if (!record) return;
    const step = record.activeStep;
    const answer = await askDelete({
      title:'Delete this sequence step?',
      message:'Clear all board objects from Sequence Step ' + step + '? Other steps will remain unchanged.',
      confirmText:'DELETE STEP ' + step,
      danger:true
    });
    if (!answer?.ok) return;
    const s = appState();
    record.steps[step - 1] = [];
    if (s) {
      s.playItems = [];
      s.selectedBoardItem = null;
      s.selectedBoardItems = [];
    }
    storeRecord();
    persistCurrent();
    clearSelectionAndRender();
    paint();
  }

  function buildPanel() {
    const sidebar = document.querySelector('#playbookPage .playbook-tools');
    const heading = sidebar?.querySelector(':scope > .group-page-heading');
    if (!sidebar || !heading || $('rnPlaybookSequencePanel')) return;
    const panel = document.createElement('section');
    panel.id = 'rnPlaybookSequencePanel';
    panel.className = 'rn-playbook-sequence-panel';
    panel.innerHTML =
      '<div class="rn-playbook-sequence-title">Sequence</div>' +
      '<div class="rn-playbook-sequence-grid" id="rnSequenceSteps" role="group" aria-label="Sequence steps">' +
      Array.from({length:STEP_COUNT}, (_, index) =>
        '<button type="button" data-sequence-step="' + (index + 1) + '" aria-label="Sequence Step ' + (index + 1) + '">' + (index + 1) + '</button>'
      ).join('') +
      '</div>' +
      '<div class="rn-playbook-sequence-delete-title">Delete</div>' +
      '<button type="button" class="rn-sequence-delete-everything" id="rnDeleteAllSequence">Everything</button>' +
      '<button type="button" class="rn-sequence-delete-step" id="rnDeleteSequenceStep">Sequence Step 1</button>';
    sidebar.insertBefore(panel, heading);

    panel.querySelector('#rnSequenceSteps').addEventListener('click', event => {
      const button = event.target.closest('[data-sequence-step]');
      if (!button) return;
      switchStep(Number(button.dataset.sequenceStep));
    });
    $('rnDeleteAllSequence').addEventListener('click', deleteEverything);
    $('rnDeleteSequenceStep').addEventListener('click', deleteCurrentStep);
  }

  function attachDraftSequenceToSavedPlay(draftSnapshot, key) {
    const play = activePlay();
    if (!play || !draftSnapshot || !key) return;
    if (!play.sequenceBoards || typeof play.sequenceBoards !== 'object') play.sequenceBoards = {};
    play.sequenceBoards[key] = normalizeRecord(draftSnapshot, appState()?.playItems || []);
    record = play.sequenceBoards[key];
    currentPlayId = String(play.id);
    currentBoardKey = key;
    currentContext = currentPlayId + '::' + key;
    storeRecord();
    persistCurrent();
    paint();
  }

  function installPersistHook() {
    const base = window.persist;
    if (typeof base !== 'function' || base.__rnV1412SequencePersist) return;
    const wrapped = function(...args) {
      if (!persisting) {
        ensureContext();
        captureActiveStep();
      }
      persisting = true;
      try { return base.apply(this, args); }
      finally { persisting = false; }
    };
    wrapped.__rnV1412SequencePersist = true;
    wrapped.__rnSequenceOriginal = base;
    window.persist = wrapped;
  }

  function installPlayTransitionHooks() {
    const begin = window.__rnBeginBoardSetTransition;
    if (typeof begin === 'function' && !begin.__rnV1412Sequence) {
      const wrappedBegin = function(...args) {
        ensureContext();
        captureActiveStep();
        return begin.apply(this, args);
      };
      wrappedBegin.__rnV1412Sequence = true;
      window.__rnBeginBoardSetTransition = wrappedBegin;
    }
    const end = window.__rnEndBoardSetTransition;
    if (typeof end === 'function' && !end.__rnV1412Sequence) {
      const wrappedEnd = function(...args) {
        const result = end.apply(this, args);
        window.setTimeout(() => {
          if (ensureContext()) {
            window.__rnRenderBoard?.();
            paint();
          }
        }, 0);
        return result;
      };
      wrappedEnd.__rnV1412Sequence = true;
      window.__rnEndBoardSetTransition = wrappedEnd;
    }
  }

  function installTransitionButtons() {
    window.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest('#savePlayBtn,#loadPlayBtn,#newPlayBtn,#deletePlayBtn');
      if (!button) return;

      if (button.id === 'savePlayBtn' && !activePlay()) {
        ensureContext();
        captureActiveStep();
        const draftSnapshot = clone(record);
        const key = currentBoardKey;
        window.setTimeout(() => attachDraftSequenceToSavedPlay(draftSnapshot, key), 0);
        return;
      }

      if (button.id === 'newPlayBtn') {
        pendingNewPlayTransition = true;
        window.setTimeout(() => {
          const s = appState();
          if (!s || activePlay()) return;
          s.playItems = [];
          s.selectedBoardItem = null;
          s.selectedBoardItems = [];
          record = normalizeRecord(null, []);
          currentPlayId = '';
          currentBoardKey = boardKey();
          currentContext = 'draft::' + currentBoardKey;
          pendingNewPlayTransition = false;
          storeRecord();
          clearSelectionAndRender();
          persistCurrent();
          paint();
        }, 40);
        return;
      }

      if (button.id === 'loadPlayBtn') {
        pendingLoadPlayTransition = true;
        window.setTimeout(() => {
          pendingLoadPlayTransition = false;
          if (ensureContext(true)) {
            window.__rnRenderBoard?.();
            if (typeof window.renderPlaybook === 'function') window.renderPlaybook();
            paint();
          }
        }, 100);
        return;
      }

      if (button.id === 'deletePlayBtn') {
        const s = appState();
        const selectedId = String($('savedPlaySelect')?.value || s?.activePlayId || '');
        if (selectedId && selectedId === String(s?.activePlayId || '')) pendingNewPlayTransition = true;
        window.setTimeout(() => {
          const current = appState();
          if (!current?.activePlayId) {
            current.playItems = [];
            current.selectedBoardItem = null;
            current.selectedBoardItems = [];
            record = normalizeRecord(null, []);
            currentPlayId = '';
            currentBoardKey = boardKey();
            currentContext = 'draft::' + currentBoardKey;
            pendingNewPlayTransition = false;
            storeRecord();
            clearSelectionAndRender();
            persistCurrent();
            paint();
          }
        }, 60);
      }
    }, true);
  }

  function installRenderHook() {
    const base = window.renderPlaybook;
    if (typeof base !== 'function' || base.__rnV1412SequenceRender) return;
    const wrapped = function(...args) {
      const result = base.apply(this, args);
      window.setTimeout(() => {
        if (ensureContext()) {
          window.__rnRenderBoard?.();
          paint();
        }
      }, 0);
      return result;
    };
    wrapped.__rnV1412SequenceRender = true;
    wrapped.__rnSequenceOriginal = base;
    window.renderPlaybook = wrapped;
  }

  function installStyles() {
    if ($('rn-playbook-sequence-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-playbook-sequence-styles';
    style.textContent = [
      'body.playbook-mode .rn-playbook-sequence-panel{box-sizing:border-box;width:100%;min-width:0;margin:0 0 2px;padding:0 0 8px;border-bottom:1px solid #283542}',
      'body.playbook-mode .rn-playbook-sequence-title{margin:0 0 6px;color:#f1f4f7;font-size:12px;font-weight:900;line-height:1.2}',
      'body.playbook-mode .rn-playbook-sequence-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;width:100%;min-width:0}',
      'body.playbook-mode .rn-playbook-sequence-grid button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-width:0;height:30px;padding:0;border:1px solid transparent;border-radius:4px;background:#202a36;color:#f0f3f6;font:800 11px/1 Inter,ui-sans-serif,system-ui,sans-serif;cursor:pointer}',
      'body.playbook-mode .rn-playbook-sequence-grid button:hover{background:#2c4353;border-color:#496a7e}',
      'body.playbook-mode .rn-playbook-sequence-grid button.active{border-color:#347b9a;background:#347b9a;color:#fff;box-shadow:inset 0 1px 0 #ffffff20}',
      'body.playbook-mode .rn-playbook-sequence-delete-title{margin:9px 0 5px;color:#f1f4f7;font-size:11px;font-weight:900;line-height:1.2}',
      'body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-everything,body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-step{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:30px;margin:0;padding:6px 8px;border:1px solid #405a6c;border-radius:4px;font:800 9px/1.2 Inter,ui-sans-serif,system-ui,sans-serif;cursor:pointer}',
      'body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-everything{background:#34708a;color:#f5fbff}',
      'body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-step{margin-top:4px;border-color:#303846;background:#252e3a;color:#f0f3f7}',
      'body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-everything:hover{background:#3f819d}',
      'body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-step:hover{background:#303b49}',
      '@media(max-width:580px){body.playbook-mode .rn-playbook-sequence-panel{padding-bottom:6px}body.playbook-mode .rn-playbook-sequence-grid{gap:2px}body.playbook-mode .rn-playbook-sequence-grid button{height:22px;font-size:8px}body.playbook-mode .rn-playbook-sequence-title{font-size:10px}body.playbook-mode .rn-playbook-sequence-delete-title{margin:6px 0 4px;font-size:9px}body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-everything,body.playbook-mode .rn-playbook-sequence-panel .rn-sequence-delete-step{min-height:24px;padding:4px 2px;font-size:7px}}'
    ].join('');
    document.head.appendChild(style);
  }

  function boot() {
    const s = appState();
    if (!s || !$('playbookPage') || !document.querySelector('#playbookPage .playbook-tools')) return false;
    buildPanel();
    installStyles();
    installPersistHook();
    installPlayTransitionHooks();
    installTransitionButtons();
    installRenderHook();
    ensureContext(true);
    window.__rnRenderBoard?.();
    if (typeof window.renderPlaybook === 'function') window.renderPlaybook();
    return true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { if (!boot()) window.setTimeout(boot, 100); }, {once:true});
  } else {
    if (!boot()) window.setTimeout(boot, 100);
  }
})();