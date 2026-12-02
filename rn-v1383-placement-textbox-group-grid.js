/* RIVALSNOTEBOOK v13.83: preserve A/E placement, repair text editing, and hold Group Rule cards to a four-card grid. */
(() => {
  'use strict';
  if (window.__rnV1383PlacementTextboxGroupGridLoaded) return;
  window.__rnV1383PlacementTextboxGroupGridLoaded = true;

  const $ = id => document.getElementById(id);
  const getState = () => {
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (_) {}
    return window.state || null;
  };
  const isPlacementItem = type => type === 'hero' || type === 'ability';

  function placementMode() {
    if (window.__rnEnemyModeActive?.() === true ||
        $('rnEnemyPlacementToggle')?.getAttribute('aria-pressed') === 'true') return 'enemy';
    if (window.__rnGreenAllyModeActive?.() === true ||
        $('rnGreenAllyPlacementToggle')?.getAttribute('aria-pressed') === 'true') return 'ally';
    return 'none';
  }

  function installPlacementDefaults() {
    const original = window.newBoardItem;
    if (typeof original !== 'function' || original.__rnV1383PlacementMode) return;
    const wrapped = function (type, extra = {}) {
      const options = {...extra};
      if (isPlacementItem(type)) {
        const mode = placementMode();
        if (mode === 'enemy') {
          options.side = 'enemy';
          options.greenBorder = false;
        } else if (mode === 'ally') {
          options.side = 'ally';
          options.greenBorder = true;
        } else {
          options.greenBorder = false;
        }
      }
      return original.call(this, type, options);
    };
    wrapped.__rnV1383PlacementMode = true;
    wrapped.__rnV1383Original = original;
    window.newBoardItem = wrapped;
  }

  function findTextItem(id = '') {
    const current = getState();
    if (!current) return null;
    const wanted = String(id || '');
    if (wanted) {
      return (current.playItems || []).find(item =>
        item?.type === 'text' && String(item.id) === wanted
      ) || null;
    }
    const selectedId = String(current.selectedBoardItem || '');
    const selected = (current.playItems || []).find(item =>
      item?.type === 'text' && String(item.id) === selectedId
    );
    if (selected) return selected;
    const active = window.__rnActiveTextItem;
    return active?.type === 'text' ? active : null;
  }

  function colorToRgba(hex, opacity) {
    const value = /^#[0-9a-f]{6}$/i.test(String(hex || '')) ? String(hex) : '#000000';
    const number = parseInt(value.slice(1), 16);
    const alpha = Math.max(0, Math.min(1, Number(opacity)));
    return 'rgba(' + ((number >> 16) & 255) + ',' +
      ((number >> 8) & 255) + ',' + (number & 255) + ',' + alpha + ')';
  }

  function attachActiveTextItem(editor, item, isNew = false) {
    if (!editor?.isConnected || item?.type !== 'text') return editor;
    if (isNew) {
      const defaults = window.__rnGetTextStyleDefaults?.() || {};
      item.fillColor = defaults.fillColor || '#000000';
      item.fillOpacity = Number.isFinite(Number(defaults.fillOpacity)) ? Number(defaults.fillOpacity) : 0.3;
      item.borderColor = defaults.borderColor || '#000000';
      item.textColor = defaults.textColor || '#ffffff';
      item.noFill = defaults.noFill === true;
      item.noBorder = defaults.noBorder !== false;
      item.bold = defaults.bold === true;
      item.fontSize = Number(defaults.fontSize) || 20;
      item.textAlign = defaults.textAlign || 'center';
    }

    window.__rnActiveTextEditor = editor;
    window.__rnActiveTextItem = item;
    editor.dataset.boardItem = String(item.id);

    const defaults = window.__rnGetTextStyleDefaults?.() || {};
    const fillColor = item.fillColor || defaults.fillColor || '#000000';
    const fillOpacity = item.fillOpacity == null
      ? (Number.isFinite(Number(defaults.fillOpacity)) ? Number(defaults.fillOpacity) : 0.3)
      : Number(item.fillOpacity);
    const borderColor = item.borderColor || defaults.borderColor || '#000000';
    const textColor = item.textColor || defaults.textColor || '#ffffff';
    const fontSize = Math.max(6, Math.min(48, Number(item.fontSize) || Number(defaults.fontSize) || 20));
    const alignment = ['left','center','right'].includes(String(item.textAlign || defaults.textAlign))
      ? String(item.textAlign || defaults.textAlign)
      : 'center';

    editor.classList.toggle('rn-text-no-fill', item.noFill === true);
    editor.classList.toggle('rn-text-no-border', item.noBorder === true);
    editor.style.setProperty('background-color',
      item.noFill === true ? 'transparent' : colorToRgba(fillColor, fillOpacity), 'important');
    editor.style.setProperty('border',
      item.noBorder === true ? 'none' :
        (Math.max(0.5, Math.min(8, Number(item.borderWidth) || 1)) + 'px solid ' +
          colorToRgba(borderColor, item.borderOpacity == null ? 1 : Number(item.borderOpacity))),
      'important');
    editor.style.setProperty('color', textColor, 'important');
    editor.style.setProperty('font-size', fontSize + 'px', 'important');
    editor.style.setProperty('text-align', alignment, 'important');

    if (!editor.dataset.rnV1383TextBound) {
      editor.dataset.rnV1383TextBound = '1';
      editor.addEventListener('input', () => {
        item.text = String(editor.value ?? '').slice(0, 240);
      });
      editor.addEventListener('blur', () => {
        if (window.__rnActiveTextEditor === editor) window.__rnActiveTextEditor = null;
        if (window.__rnActiveTextItem === item) window.__rnActiveTextItem = null;
      });
    }
    return editor;
  }

  function installNeutralIconAppearance() {
    const original = window.renderBoardItem;
    if (typeof original !== 'function' || original.__rnV1383NeutralIconAppearance) return;
    const wrapped = function (item) {
      const element = original.apply(this, arguments);
      if (isPlacementItem(item?.type) && item.side === 'ally' && item.greenBorder !== true) {
        // Ally's default, unmarked state is neutral. Only explicit A / E mode gets a frame.
        element.classList.remove('board-ally', 'board-green');
      }
      if (isPlacementItem(item?.type) && item.side === 'neutral') {
        element.classList.remove('board-ally', 'board-green', 'board-enemy');
      }
      return element;
    };
    wrapped.__rnV1383NeutralIconAppearance = true;
    wrapped.__rnV1383Original = original;
    window.renderBoardItem = wrapped;
  }

  function installTextEditorFixes() {
    const originalShow = window.__rnShowInlineTextEditor;
    if (typeof originalShow === 'function' && !originalShow.__rnV1383TextEditor) {
      const wrappedShow = function () {
        const current = getState();
        const before = new Set((current?.playItems || []).map(item => String(item.id)));
        const result = originalShow.apply(this, arguments);
        const createdItem = (current?.playItems || []).find(candidate =>
          candidate?.type === 'text' && !before.has(String(candidate.id))
        ) || null;
        const item = createdItem || findTextItem();
        const editor = result || window.__rnActiveTextEditor;
        return attachActiveTextItem(editor, item, !!createdItem);
      };
      wrappedShow.__rnV1383TextEditor = true;
      wrappedShow.__rnV1383Original = originalShow;
      window.__rnShowInlineTextEditor = wrappedShow;
    }

    const originalEdit = window.__rnEditBoardTextItem;
    if (typeof originalEdit === 'function' && !originalEdit.__rnV1383TextEditor) {
      const wrappedEdit = function (id) {
        const result = originalEdit.apply(this, arguments);
        const item = findTextItem(id);
        const editor = result || window.__rnActiveTextEditor ||
          document.querySelector('.inline-board-text-editor');
        return attachActiveTextItem(editor, item);
      };
      wrappedEdit.__rnV1383TextEditor = true;
      wrappedEdit.__rnV1383Original = originalEdit;
      window.__rnEditBoardTextItem = wrappedEdit;
    }
  }

  function installGroupRuleGrid() {
    if ($('rn-v1383-four-group-rule-cards')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1383-four-group-rule-cards';
    style.textContent =
      'body.groups-mode .group-rules-grid{' +
        'display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;' +
        'align-items:start!important;align-content:start!important;grid-auto-flow:row!important;' +
        'gap:9px!important;' +
      '}' +
      'body.groups-mode .group-rules-grid > .group-rule-card{' +
        'box-sizing:border-box!important;width:100%!important;min-width:0!important;' +
        'max-width:100%!important;justify-self:stretch!important;align-self:start!important;' +
      '}' +
      '@media(max-width:720px){body.groups-mode .group-rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;}}' +
      '@media(max-width:420px){body.groups-mode .group-rules-grid{grid-template-columns:minmax(0,1fr)!important;}}';
    document.head.appendChild(style);
  }

  function install() {
    installPlacementDefaults();
    installNeutralIconAppearance();
    installTextEditorFixes();
    installGroupRuleGrid();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, {once:true});
  } else {
    install();
  }
})();