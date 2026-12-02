/* RIVALSNOTEBOOK v13.81: remove the legacy square enemy frame and mirror the selected side in A/E. */
(() => {
  'use strict';
  if (window.__rnV1381SelectionModeLoaded) return;
  window.__rnV1381SelectionModeLoaded = true;

  const STYLE_ID = 'rn-v1381-side-only-skill-icon-style';
  const $ = id => document.getElementById(id);

  function installStyles() {
    if ($(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      /* The legacy v13.21 CSS paints the red border on the entire token.
         The ID-qualified selectors deliberately outrank that later legacy rule. */
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-enemy,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-green,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-ally{' +
        'box-sizing:border-box!important;display:grid!important;place-items:center!important;' +
        'width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;' +
        'max-width:36px!important;max-height:36px!important;margin:0!important;padding:0!important;gap:0!important;' +
        'border:0!important;border-width:0!important;border-style:none!important;outline:0!important;' +
        'border-radius:50%!important;overflow:visible!important;background:transparent!important;' +
        'background-color:transparent!important;background-image:none!important;box-shadow:none!important;' +
      '}' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-enemy::before,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-enemy::after,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-green::before,' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-green::after{' +
        'content:none!important;display:none!important;border:0!important;box-shadow:none!important;' +
      '}' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only .skill-icon{' +
        'box-sizing:border-box!important;display:grid!important;place-items:center!important;' +
        'flex:0 0 36px!important;width:36px!important;height:36px!important;' +
        'min-width:36px!important;min-height:36px!important;max-width:36px!important;max-height:36px!important;' +
        'margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;' +
        'overflow:hidden!important;background:transparent!important;filter:drop-shadow(0 2px 3px #0009)!important;' +
      '}' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-enemy .skill-icon{' +
        'border:2px solid #f05a66!important;background:#4b2028e8!important;' +
        'box-shadow:0 0 0 1px #601f2b,0 3px 12px #0009!important;' +
      '}' +
      'body.playbook-mode #playBoardStage > .board-item.board-ability-token.icon-only.board-green .skill-icon{' +
        'border:2px solid #52d18c!important;background:#204a38e8!important;' +
        'box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important;' +
      '}';
    document.head.appendChild(style);
  }

  function getState() {
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (_) {}
    return window.state || null;
  }

  function getSelectedMode() {
    const current = getState();
    const stage = $('playBoardStage');
    if (!current) return 'none';

    let ids = Array.isArray(current.selectedBoardItems) ? current.selectedBoardItems.slice() : [];
    if (current.selectedBoardItem && !ids.includes(current.selectedBoardItem)) ids.unshift(current.selectedBoardItem);

    // Fall back to the rendered selection if the state selection fields are briefly stale
    // during a board render.
    if (!ids.length && stage) {
      ids = [...stage.querySelectorAll('.board-item.selected')]
        .map(element => element.dataset.boardItem)
        .filter(Boolean);
    }
    if (!ids.length) return null;

    const byId = new Map((current.playItems || []).map(item => [String(item.id), item]));
    const selected = ids.map(id => byId.get(String(id))).filter(Boolean);
    if (selected.length !== ids.length || selected.some(item => !['hero', 'ability'].includes(item.type))) {
      return 'none';
    }

    const modes = selected.map(item => {
      if (item.side === 'enemy') return 'enemy';
      if (item.side === 'ally' && item.greenBorder === true) return 'ally';
      return 'none';
    });
    return modes.every(mode => mode === modes[0]) ? modes[0] : 'none';
  }

  let syncQueued = false;
  function syncModeToSelection() {
    syncQueued = false;
    const mode = getSelectedMode();
    // An empty selection does not mean neutral mode. Keep the user's last A/E
    // placement mode so the next hero or skill placed from the roster uses it.
    if (mode === null) return;
    const setAlly = window.__rnSetGreenAllyMode;
    const setEnemy = window.__rnSetEnemyMode;

    // These setters only change the A/E placement state, not the selected board items.
    if (mode === 'ally') {
      if (typeof setEnemy === 'function') setEnemy(false);
      if (typeof setAlly === 'function') setAlly(true);
    } else if (mode === 'enemy') {
      if (typeof setAlly === 'function') setAlly(false);
      if (typeof setEnemy === 'function') setEnemy(true);
    } else {
      if (typeof setAlly === 'function') setAlly(false);
      if (typeof setEnemy === 'function') setEnemy(false);
    }
  }

  function scheduleSync() {
    if (syncQueued) return;
    syncQueued = true;
    requestAnimationFrame(syncModeToSelection);
  }

  function installSelectionObserver() {
    const board = $('playBoard');
    const stage = $('playBoardStage');
    if (stage && !stage.dataset.rnV1381ModeObserver) {
      stage.dataset.rnV1381ModeObserver = '1';
      const observer = new MutationObserver(scheduleSync);
      observer.observe(stage, {
        childList:true,
        subtree:true,
        attributes:true,
        attributeFilter:['class']
      });
    }
    if (board && !board.dataset.rnV1381ModePointerSync) {
      board.dataset.rnV1381ModePointerSync = '1';
      board.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        if (event.target instanceof Element &&
            (event.target.closest('.board-item') || event.target.closest('#playBoard'))) {
          scheduleSync();
          requestAnimationFrame(scheduleSync);
        }
      }, true);
    }
    scheduleSync();
  }

  function install() {
    installStyles();
    installSelectionObserver();

    if (document.body && !document.body.dataset.rnV1381InstallObserver) {
      document.body.dataset.rnV1381InstallObserver = '1';
      const observer = new MutationObserver(() => {
        installStyles();
        installSelectionObserver();
      });
      observer.observe(document.body, {childList:true, subtree:true});
    }

    // Keep programmatic selection (for example, selecting an item from another control)
    // in sync with the same A/E state.
    const setSelection = window.__rnSetBoardSelection;
    if (typeof setSelection === 'function' && !setSelection.__rnV1381Wrapped) {
      const wrapped = function(ids) {
        const result = setSelection.apply(this, arguments);
        scheduleSync();
        return result;
      };
      wrapped.__rnV1381Wrapped = true;
      window.__rnSetBoardSelection = wrapped;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, {once:true});
  } else {
    install();
  }
})();