/* RIVALSNOTEBOOK v13.82: keep Playbook edits in a tab-session working buffer and set requested text defaults. */
(() => {
  'use strict';
  if (window.__rnV1382WorkspaceAndTextDefaultsLoaded) return;
  window.__rnV1382WorkspaceAndTextDefaultsLoaded = true;

  const $ = id => document.getElementById(id);
  const PREFIX = 'rnV1382PlaybookWorkingDraft:';
  const DEFAULTS_MARKER = 'rnV1382TextDefaultsApplied';
  let captureBusy = false;
  let restoreQueued = false;
  let pendingSaveAsOrigin = null;

  const clone = value => {
    try { return JSON.parse(JSON.stringify(value ?? null)); }
    catch (_) { return value; }
  };
  const getState = () => {
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (_) {}
    return window.state || null;
  };
  const normalView = value => {
    const raw = String(value || '2d').trim();
    if (raw.toLowerCase() === '2d') return '2d';
    const submap = /^([1-3])-2d$/i.exec(raw);
    return submap ? (submap[1] + '-2d') : raw.toUpperCase();
  };
  const context = (playIdOverride = undefined) => {
    const current = getState();
    if (!current) return null;
    const owner = String(window.__rnCurrentUser?.id || 'local');
    const playId = playIdOverride === undefined
      ? String(current.activePlayId || '__new__')
      : String(playIdOverride || '__new__');
    const mapId = String(window.__rnGetTacticalMap?.() || '__blank__');
    const mapView = normalView(window.__rnGetTacticalMapView?.() || '2d');
    const key = PREFIX + [owner, playId, mapId, mapView].map(value => encodeURIComponent(value)).join(':');
    return {owner, playId, mapId, mapView, key};
  };

  function stashWorkingBoard(force = false) {
    if (captureBusy) return false;
    const current = getState();
    if (!current || !Array.isArray(current.playItems)) return false;
    if (!force && current.activePage !== 'playbookPage') return false;
    captureBusy = true;
    try {
      const activeEditor = window.__rnActiveTextEditor;
      const activeText = window.__rnActiveTextItem;
      if (activeEditor?.isConnected && activeText?.type === 'text') {
        // Autosave and tab snapshots must not blur the editor. Blurring here closes
        // the persistent textbox on every keystroke because input handlers call persist().
        activeText.text = String(activeEditor.value ?? activeText.text ?? '').slice(0, 240);
      }

      const ctx = context();
      if (!ctx) return false;
      if (pendingSaveAsOrigin && pendingSaveAsOrigin.key !== ctx.key) {
        removeDraftKey(pendingSaveAsOrigin.key);
        pendingSaveAsOrigin = null;
      }
      const payload = {
        version: 1,
        owner: ctx.owner,
        playId: ctx.playId,
        mapId: ctx.mapId,
        mapView: ctx.mapView,
        playName: String($('playName')?.value || current.playName || 'Untitled Play').slice(0, 70),
        playItems: clone(current.playItems),
        selectedBoardItem: current.selectedBoardItem || null,
        selectedBoardItems: Array.isArray(current.selectedBoardItems) ? current.selectedBoardItems.slice() : [],
        savedAt: Date.now()
      };
      sessionStorage.setItem(ctx.key, JSON.stringify(payload));
      return true;
    } catch (error) {
      console.warn('RIVALSNOTEBOOK working-board session save failed:', error);
      return false;
    } finally {
      captureBusy = false;
    }
  }

  function removeDraftKey(key) {
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch (_) {}
  }
  function hasDraft(ctx) {
    if (!ctx) return false;
    try { return sessionStorage.getItem(ctx.key) !== null; } catch (_) { return false; }
  }

  function scheduleRestore() {
    if (restoreQueued) return;
    restoreQueued = true;
    requestAnimationFrame(() => {
      restoreQueued = false;
      restoreWorkingBoard();
    });
  }

  function restoreWorkingBoard() {
    const current = getState();
    if (!current || current.activePage !== 'playbookPage') return false;
    const ctx = context();
    if (!ctx) return false;
    let payload = null;
    try {
      const raw = sessionStorage.getItem(ctx.key);
      if (!raw) return false;
      payload = JSON.parse(raw);
    } catch (error) {
      console.warn('RIVALSNOTEBOOK working-board session restore failed:', error);
      return false;
    }
    if (!payload || payload.version !== 1 ||
        payload.owner !== ctx.owner ||
        String(payload.playId || '__new__') !== ctx.playId ||
        String(payload.mapId || '__blank__') !== ctx.mapId ||
        normalView(payload.mapView) !== ctx.mapView ||
        !Array.isArray(payload.playItems)) return false;

    const live = JSON.stringify(current.playItems || []);
    const saved = JSON.stringify(payload.playItems);
    const selected = Array.isArray(payload.selectedBoardItems)
      ? payload.selectedBoardItems.filter(id => payload.playItems.some(item => String(item.id) === String(id)))
      : [];
    const primary = payload.selectedBoardItem &&
      payload.playItems.some(item => String(item.id) === String(payload.selectedBoardItem))
      ? String(payload.selectedBoardItem)
      : (selected[0] || null);
    const selectionDiffers =
      String(current.selectedBoardItem || '') !== String(primary || '') ||
      JSON.stringify(current.selectedBoardItems || []) !== JSON.stringify(selected);

    if (live === saved && !selectionDiffers) return false;

    current.playItems = clone(payload.playItems);
    current.playName = String(payload.playName || current.playName || 'Untitled Play').slice(0, 70);
    current.selectedBoardItem = primary;
    current.selectedBoardItems = selected;
    const nameInput = $('playName');
    if (nameInput) nameInput.value = current.playName;

    if (typeof window.__rnSetBoardSelection === 'function') {
      window.__rnSetBoardSelection(selected.length ? selected : (primary ? [primary] : []));
    } else {
      window.__rnRenderBoard?.();
    }
    window.__rnSyncToolSettingsVisibility?.();
    window.__rnRefreshSavedPlayPicker?.();
    return true;
  }

  function installWorkingBoardSession() {
    // Save As is confirmed asynchronously. Only queue the old-context cleanup after
    // the user confirms, then clear it when the Save As handler persists its new play.
    const originalDialog = window.__rnOpenPlayDialog;
    if (typeof originalDialog === 'function' && !originalDialog.__rnV1382SaveAsTracked) {
      const wrappedDialog = async function (config = {}) {
        const saveAsOrigin = config?.title === 'Save as a new play' ? context() : null;
        const answer = await originalDialog.apply(this, arguments);
        if (saveAsOrigin && answer?.ok) pendingSaveAsOrigin = saveAsOrigin;
        return answer;
      };
      wrappedDialog.__rnV1382SaveAsTracked = true;
      wrappedDialog.__rnV1382Original = originalDialog;
      window.__rnOpenPlayDialog = wrappedDialog;
    }

    const originalPersist = window.persist;
    if (typeof originalPersist === 'function' && !originalPersist.__rnV1382WorkingDraft) {
      const wrappedPersist = function (...args) {
        // Store only a temporary session copy. v13.65 still controls what is committed
        // to the saved play, local workspace, and cloud account.
        stashWorkingBoard();
        return originalPersist.apply(this, args);
      };
      wrappedPersist.__rnV1382WorkingDraft = true;
      wrappedPersist.__rnV1382Original = originalPersist;
      window.persist = wrappedPersist;
    }

    const originalSwitchPage = window.switchPage;
    if (typeof originalSwitchPage === 'function' && !originalSwitchPage.__rnV1382WorkingDraft) {
      const wrappedSwitchPage = function (pageName) {
        const current = getState();
        const previous = current?.activePage;
        if (previous === 'playbookPage' && pageName !== previous) {
          stashWorkingBoard(true);
        } else if (pageName === 'playbookPage' && previous !== 'playbookPage') {
          // A workflow can construct a new board before opening Playbook. Stash it
          // only when that target context has no previous working copy to restore.
          const targetContext = context();
          if (!hasDraft(targetContext) && current?.playItems?.length) stashWorkingBoard(true);
        }
        const result = originalSwitchPage.apply(this, arguments);
        if (pageName === 'playbookPage') scheduleRestore();
        return result;
      };
      wrappedSwitchPage.__rnV1382WorkingDraft = true;
      wrappedSwitchPage.__rnV1382Original = originalSwitchPage;
      window.switchPage = wrappedSwitchPage;
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') stashWorkingBoard();
      else if (getState()?.activePage === 'playbookPage') scheduleRestore();
    });
    window.addEventListener('pagehide', () => stashWorkingBoard());
    window.addEventListener('beforeunload', () => stashWorkingBoard());

    // Explicit Save / Load / New boundaries clear the temporary working copy only
    // after the native action succeeds. A cancelled discard prompt emits no bubble.
    const eventContexts = new WeakMap();
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest?.('#savePlayBtn,#loadPlayBtn,#newPlayBtn,#deletePlayBtn');
      if (!button) return;
      eventContexts.set(event, {
        buttonId: button.id,
        before: context(),
        selectedPlayId: String($('savedPlaySelect')?.value || '')
      });
    }, true);

    // This runs at window bubble, after v13.35's same-play discard confirmation.
    window.addEventListener('click', event => {
      const action = eventContexts.get(event);
      if (!action) return;
      const targetId = action.selectedPlayId;
      const clearContext = ctx => removeDraftKey(ctx?.key);
      queueMicrotask(() => {
        setTimeout(() => {
          const current = getState();
          if (!current) return;
          if (action.buttonId === 'savePlayBtn') {
            clearContext(action.before);
            clearContext(context());
            return;
          }
          if (action.buttonId === 'newPlayBtn') {
            clearContext(action.before);
            clearContext(context());
            return;
          }
          if (action.buttonId === 'loadPlayBtn') {
            if (!targetId || String(current.activePlayId || '') !== targetId) return;
            clearContext(action.before);
            clearContext(context());
            clearContext(context(targetId));
            return;
          }
          if (action.buttonId === 'deletePlayBtn') {
            const deletedId = targetId || String(action.before?.playId || '');
            const stillExists = (current.plays || []).some(play => String(play.id) === deletedId);
            if (deletedId && !stillExists) {
              clearContext(action.before);
              clearContext(context(deletedId));
              clearContext(context());
            }
          }
        }, 80);
      });
    });
  }

  function setTextStyleDefault(key, value) {
    try { window.__rnSetTextStyleDefault?.(key, value); } catch (_) {}
  }

  function applyTextDefaults() {
    const values = {
      fillColor:'#000000',
      borderColor:'#000000',
      textColor:'#ffffff',
      noFill:false,
      noBorder:true,
      bold:false,
      fontSize:20,
      fillOpacity:0.3,
      textAlign:'center'
    };

    try {
      localStorage.setItem('rnPlaybookTextFillColor', values.fillColor);
      localStorage.setItem('rnPlaybookTextBorderColor', values.borderColor);
      localStorage.setItem('rnPlaybookTextColor', values.textColor);
      localStorage.setItem('rnPlaybookTextNoFill', '0');
      localStorage.setItem('rnPlaybookTextNoBorder', '1');
      localStorage.setItem('rnPlaybookTextBold', '0');
      localStorage.setItem('rnPlaybookTextFontSize', '20');
      localStorage.setItem('rnPlaybookTextFillOpacity', '0.3');
      localStorage.setItem('rnPlaybookTextAlignment', 'center');
    } catch (_) {}

    Object.entries(values).forEach(([key, value]) => setTextStyleDefault(key, value));

    const setValue = (id, value) => { const input = $(id); if (input) input.value = String(value); };
    setValue('rnTextFillColor', values.fillColor);
    setValue('rnTextBorderColor', values.borderColor);
    setValue('rnTextFontColor', values.textColor);
    setValue('rnTextFontSize', values.fontSize);
    setValue('rnTextBoxFillOpacity', 30);
    const opacityOutput = $('rnTextBoxFillOpacityValue');
    if (opacityOutput) opacityOutput.textContent = '30%';

    const noFill = $('rnTextNoFill');
    const noBorder = $('rnTextNoBorder');
    if (noFill) noFill.checked = false;
    if (noBorder) noBorder.checked = true;
    $('rnTextNoFillBtn')?.setAttribute('aria-pressed', 'false');
    $('rnTextNoBorderBtn')?.setAttribute('aria-pressed', 'true');

    $('rnTextAlignmentControls')?.querySelectorAll('[data-text-align]').forEach(button => {
      const active = button.dataset.textAlign === 'center';
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    window.__rnSyncToolSettingsVisibility?.();
  }

  function installTextDefaults() {
    try {
      if (localStorage.getItem(DEFAULTS_MARKER) !== '1') {
        applyTextDefaults();
        localStorage.setItem(DEFAULTS_MARKER, '1');
      }
    } catch (_) {
      applyTextDefaults();
    }

    const defaultsButton = $('rnToolDefaultsBtn');
    if (defaultsButton && !defaultsButton.dataset.rnV1382Defaults) {
      defaultsButton.dataset.rnV1382Defaults = '1';
      defaultsButton.addEventListener('click', () => setTimeout(applyTextDefaults, 0));
    }

    // Make sure newly-created text boxes use the complete defaults, even when a
    // caller supplies only a partial text item.
    const originalNew = window.newBoardItem;
    if (typeof originalNew === 'function' && !originalNew.__rnV1382TextDefaults) {
      const wrapped = function (type, extra = {}) {
        const options = {...extra};
        if (type === 'text') {
          const defaults = window.__rnGetTextStyleDefaults?.() || {};
          if (options.fillColor == null) options.fillColor = defaults.fillColor || '#000000';
          const defaultFillOpacity = Number.isFinite(Number(defaults.fillOpacity)) ? Number(defaults.fillOpacity) : 0.3;
          // The legacy inline text creator explicitly passes 0.94 as its old default.
          if (options.fillOpacity == null || (Math.abs(Number(options.fillOpacity) - 0.94) < 0.0001 && Math.abs(defaultFillOpacity - 0.94) > 0.0001)) {
            options.fillOpacity = defaultFillOpacity;
          }
          if (options.borderColor == null) options.borderColor = defaults.borderColor || '#000000';
          if (options.textColor == null) options.textColor = defaults.textColor || '#ffffff';
          if (options.noFill == null) options.noFill = defaults.noFill === true;
          if (options.noBorder == null) options.noBorder = defaults.noBorder !== false;
          if (options.bold == null) options.bold = defaults.bold === true;
          if (options.fontSize == null) options.fontSize = Number(defaults.fontSize) || 20;
          if (options.textAlign == null) options.textAlign = defaults.textAlign || 'center';
        }
        return originalNew.call(this, type, options);
      };
      wrapped.__rnV1382TextDefaults = true;
      wrapped.__rnV1382Original = originalNew;
      window.newBoardItem = wrapped;
    }

    const applyEditorAppearance = editor => {
      const current = getState();
      const item = window.__rnActiveTextItem ||
        (current?.playItems || []).find(candidate => candidate.type === 'text' &&
          String(candidate.id) === String(current.selectedBoardItem || ''));
      if (!editor?.isConnected || item?.type !== 'text') return editor;

      const defaults = window.__rnGetTextStyleDefaults?.() || {};
      const hex = value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : '#000000';
      const rgba = (value, alpha) => {
        const color = hex(value);
        const number = parseInt(color.slice(1), 16);
        const opacity = Math.max(0, Math.min(1, Number(alpha)));
        return 'rgba(' + ((number >> 16) & 255) + ',' + ((number >> 8) & 255) + ',' + (number & 255) + ',' + opacity + ')';
      };
      const fillColor = item.fillColor || defaults.fillColor || '#000000';
      const fillOpacity = item.fillOpacity == null
        ? (Number(defaults.fillOpacity) || 0.3)
        : Number(item.fillOpacity);
      const borderColor = item.borderColor || defaults.borderColor || '#000000';
      const textColor = item.textColor || defaults.textColor || '#ffffff';
      editor.classList.toggle('rn-text-no-fill', !!item.noFill);
      editor.classList.toggle('rn-text-no-border', !!item.noBorder);
      editor.style.backgroundColor = item.noFill ? 'transparent' : rgba(fillColor, fillOpacity);
      editor.style.border = item.noBorder ? 'none' :
        Math.max(0.5, Math.min(8, Number(item.borderWidth) || 1)) + 'px solid ' +
        rgba(borderColor, item.borderOpacity == null ? 1 : Number(item.borderOpacity));
      editor.style.color = textColor;
      editor.style.fontSize = String(Number(item.fontSize) || Number(defaults.fontSize) || 20) + 'px';
      editor.style.textAlign = item.textAlign || defaults.textAlign || 'center';
      return editor;
    };

    const originalShowEditor = window.__rnShowInlineTextEditor;
    if (typeof originalShowEditor === 'function' && !originalShowEditor.__rnV1382TextDefaults) {
      const wrappedShowEditor = function () {
        return applyEditorAppearance(originalShowEditor.apply(this, arguments));
      };
      wrappedShowEditor.__rnV1382TextDefaults = true;
      wrappedShowEditor.__rnV1382Original = originalShowEditor;
      window.__rnShowInlineTextEditor = wrappedShowEditor;
    }

    const originalEditEditor = window.__rnEditBoardTextItem;
    if (typeof originalEditEditor === 'function' && !originalEditEditor.__rnV1382TextDefaults) {
      const wrappedEditEditor = function () {
        return applyEditorAppearance(originalEditEditor.apply(this, arguments));
      };
      wrappedEditEditor.__rnV1382TextDefaults = true;
      wrappedEditEditor.__rnV1382Original = originalEditEditor;
      window.__rnEditBoardTextItem = wrappedEditEditor;
    }
  }

  function install() {
    installWorkingBoardSession();
    installTextDefaults();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, {once:true});
  } else {
    install();
  }
})();