/* RIVALSNOTEBOOK v13.68: immediate layer reorder, Green icon-only styling and text alignment. */
(() => {
  'use strict';
  if (window.__rnV1368RequestedUpdatesLoaded) return;
  window.__rnV1368RequestedUpdatesLoaded = true;

  const $ = id => document.getElementById(id);
  const stateRef = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  };
  const wrapGlobal = (name, marker, build) => {
    const original = window[name];
    if (typeof original !== 'function' || original[marker]) return;
    const wrapped = build(original);
    wrapped[marker] = true;
    wrapped.__rnV1368Original = original;
    window[name] = wrapped;
  };

  /* The representative hero is a property of each reusable rule side, not of
     the shared Hero Group itself. Restore the regular group editor and cards. */
  function removeGroupLevelRepresentativeUI() {
    $('groupRepresentativeHero')?.closest('.rn-group-representative-field')?.remove();
    document.querySelectorAll('.rn-group-representative-field').forEach(node => node.remove());
    const icon = $('groupIcon');
    const iconField = icon?.closest('.field');
    if (iconField) {
      iconField.hidden = false;
      iconField.classList.remove('hidden');
      iconField.style.removeProperty('display');
      iconField.style.removeProperty('visibility');
    }
    document.querySelectorAll('#groupManagerList .rn-group-card-portrait').forEach(node => node.remove());
    document.querySelectorAll('.rn-group-side-visual').forEach(node => node.replaceWith(document.createTextNode(node.textContent || '')));
  }

  function installGroupEditorCleanup() {
    removeGroupLevelRepresentativeUI();
    wrapGlobal('openGroupForm', '__rnV1368NoGroupRepresentativeField', original => function () {
      const result = original.apply(this, arguments);
      removeGroupLevelRepresentativeUI();
      return result;
    });
    wrapGlobal('renderGroupManager', '__rnV1368NoGroupRepresentativeCard', original => function () {
      const result = original.apply(this, arguments);
      removeGroupLevelRepresentativeUI();
      return result;
    });
  }

  /* Reliable immediate z-order changes. The model order, rendered DOM order and
     explicit z-index are updated together so overlapping objects move at once. */
  function installLiveLayerControls() {
    const hint = $('boardSelectionHint');
    if (!hint) return;

    document.querySelector('.rn-playbook-layer-controls')?.remove();
    const row = document.createElement('div');
    row.className = 'rn-playbook-layer-controls rn-live-layer-controls';
    row.innerHTML =
      '<button type="button" class="btn" id="rnMoveBoardItemUp" title="Bring the selected element forward one layer" aria-label="Move selected element up">MOVE UP</button>' +
      '<button type="button" class="btn" id="rnMoveBoardItemDown" title="Send the selected element backward one layer" aria-label="Move selected element down">MOVE DOWN</button>';
    hint.insertAdjacentElement('afterend', row);

    const getItems = () => Array.isArray(stateRef()?.playItems) ? stateRef().playItems : [];
    const getIndex = () => {
      const current = stateRef();
      return getItems().findIndex(item => String(item.id) === String(current?.selectedBoardItem || ''));
    };

    function paintLayerOrder(highlightId = '') {
      const stage = $('playBoardStage') || $('playBoard');
      if (!stage) return;
      const items = getItems();
      const nodes = new Map(
        [...stage.querySelectorAll('.board-item[data-board-item]')].map(node => [String(node.dataset.boardItem), node])
      );

      items.forEach((item, index) => {
        const node = nodes.get(String(item.id));
        if (!node) return;
        node.style.zIndex = String(10 + index);
        if (String(item.id) === String(highlightId)) {
          node.classList.remove('rn-layer-live-update');
          void node.offsetWidth;
          node.classList.add('rn-layer-live-update');
        }
      });

      /* DOM order is the visual stacking order used by the board renderer. */
      items.forEach(item => {
        const node = nodes.get(String(item.id));
        if (node && node.parentElement === stage) stage.appendChild(node);
      });
    }

    function updateButtons() {
      const index = getIndex();
      const up = $('rnMoveBoardItemUp');
      const down = $('rnMoveBoardItemDown');
      if (up) up.disabled = index < 0 || index >= getItems().length - 1;
      if (down) down.disabled = index <= 0;
    }

    function move(delta) {
      const current = stateRef();
      const items = getItems();
      if (!current) return;
      const index = getIndex();
      const next = index + delta;
      if (index < 0 || next < 0 || next >= items.length) return;

      const moved = items[index];
      items[index] = items[next];
      items[next] = moved;
      current.selectedBoardItem = String(moved.id);
      current.selectedBoardItems = [String(moved.id)];

      if (typeof window.__rnSetBoardSelection === 'function') {
        window.__rnSetBoardSelection([String(moved.id)]);
      } else if (typeof window.__rnRenderBoard === 'function') {
        window.__rnRenderBoard();
      } else if (typeof window.renderBoard === 'function') {
        window.renderBoard();
      }

      paintLayerOrder(moved.id);
      requestAnimationFrame(() => {
        paintLayerOrder(moved.id);
        updateButtons();
      });
      window.persist?.();
    }

    $('rnMoveBoardItemUp').addEventListener('click', () => move(1));
    $('rnMoveBoardItemDown').addEventListener('click', () => move(-1));

    wrapGlobal('__rnRenderBoard', '__rnV1368LayerButtonSync', original => function () {
      const result = original.apply(this, arguments);
      requestAnimationFrame(() => { paintLayerOrder(); updateButtons(); });
      return result;
    });
    wrapGlobal('renderBoard', '__rnV1368LayerButtonSync', original => function () {
      const result = original.apply(this, arguments);
      requestAnimationFrame(() => { paintLayerOrder(); updateButtons(); });
      return result;
    });

    document.addEventListener('click', updateButtons, true);
    document.addEventListener('pointerup', updateButtons, true);
    paintLayerOrder();
    updateButtons();
  }

  /* Re-apply the Green Ally border after every board render. This also fixes the
     icon-only path, where legacy hero-token styles had greater specificity. */
  function applyGreenBorderToElement(item, element) {
    if (!item || !element || !['hero', 'ability'].includes(item.type)) return;
    const active = item.side === 'ally' && item.greenBorder === true;
    element.classList.toggle('board-green', active);
    if (!active) {
      element.style.removeProperty('border'); element.style.removeProperty('box-shadow');
      if (item.type === 'hero') {
        if (element.classList.contains('hero-icon-only')) { element.style.removeProperty('border-radius'); element.style.removeProperty('background'); }
        const sideLabel=element.querySelector('.board-side-label');
        if(sideLabel){sideLabel.style.removeProperty('background');sideLabel.style.removeProperty('border-color');sideLabel.style.removeProperty('color');}
      } else {
        element.style.removeProperty('background-color');
        const logo=element.querySelector('.skill-icon');
        if(logo){logo.style.removeProperty('overflow');logo.style.removeProperty('border-radius');}
      }
      return;
    }

    element.style.setProperty('border', '2px solid #52d18c', 'important');
    element.style.setProperty('box-shadow', '0 0 0 1px #17492f, 0 3px 12px #0009', 'important');
    if (item.type === 'hero') {
      const circular = element.classList.contains('hero-icon-circular');
      if (element.classList.contains('hero-icon-only')) {
        element.style.setProperty('border-radius', circular ? '50%' : '8px', 'important');
        element.style.setProperty('background', '#1e4838a8', 'important');
      }
      const sideLabel = element.querySelector('.board-side-label');
      if (sideLabel) {
        sideLabel.style.setProperty('background', '#1f6545', 'important');
        sideLabel.style.setProperty('border-color', '#6adba0', 'important');
        sideLabel.style.setProperty('color', '#e4fff1', 'important');
      }
    } else {
      element.style.setProperty('background-color', '#204a38e8', 'important');
      const logo = element.querySelector('.skill-icon');
      if (logo && element.classList.contains('hero-icon-circular')) {
        logo.style.setProperty('overflow', 'hidden', 'important');
        logo.style.setProperty('border-radius', '50%', 'important');
      }
    }
  }

  function syncGreenBorderToBoard() {
    const current = stateRef();
    const stage = $('playBoardStage') || $('playBoard');
    if (!current || !stage) return;
    const items = new Map((current.playItems || []).map(item => [String(item.id), item]));
    stage.querySelectorAll('.board-item[data-board-item]').forEach(element => {
      applyGreenBorderToElement(items.get(String(element.dataset.boardItem)), element);
    });
  }

  function installGreenIconOnlyStyling() {
    wrapGlobal('renderBoardItem', '__rnV1368GreenIconOnly', original => function (item) {
      const element = original.apply(this, arguments);
      applyGreenBorderToElement(item, element);
      return element;
    });
    wrapGlobal('__rnRenderBoard', '__rnV1368GreenRenderSync', original => function () {
      const result = original.apply(this, arguments);
      syncGreenBorderToBoard();
      return result;
    });
    wrapGlobal('renderBoard', '__rnV1368GreenRenderSync', original => function () {
      const result = original.apply(this, arguments);
      syncGreenBorderToBoard();
      return result;
    });

    const stage = $('playBoardStage') || $('playBoard');
    if (stage && !stage.dataset.rnV1368GreenSync) {
      stage.dataset.rnV1368GreenSync = '1';
      const observer = new MutationObserver(() => requestAnimationFrame(syncGreenBorderToBoard));
      observer.observe(stage, {childList:true, subtree:true});
      stage.addEventListener('pointerup', () => requestAnimationFrame(syncGreenBorderToBoard), true);
      stage.addEventListener('click', () => requestAnimationFrame(syncGreenBorderToBoard), true);
    }

    if (!$('rn-v1368-green-icon-only-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1368-green-icon-only-style';
      style.textContent =
        'body.playbook-mode .board-item.board-hero.board-green,' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.board-green,' +
        'body.playbook-mode .board-item.board-hero.hero-icon-circular.board-green{' +
          'border:2px solid #52d18c!important;' +
          'box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important;' +
        '}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.board-green{' +
          'background:#1e4838a8!important;' +
        '}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-green{' +
          'border-radius:50%!important;border-color:#52d18c!important;' +
          'box-shadow:0 0 0 1px #17492f,0 0 10px #52d18c66!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.board-green{' +
          'border:2px solid #52d18c!important;background:#204a38e8!important;' +
          'box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.board-green.icon-only{' +
          'border:2px solid #52d18c!important;border-radius:7px!important;' +
          'background:#1e4838a8!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.board-green.hero-icon-circular,' +
        'body.playbook-mode .board-item.board-ability-token.board-green.hero-icon-circular .skill-icon,' +
        'body.playbook-mode .board-item.board-ability-token.board-green.hero-icon-circular .skill-icon img{' +
          'border-radius:50%!important;' +
        '}';
      document.head.appendChild(style);
    }
    syncGreenBorderToBoard();
  }

  /* Add icon-only Left / Center / Right controls to the existing Text settings.
     Alignment is stored on each text item and also used as the new-text default. */
  function installTextAlignmentTools() {
    const panel = $('rnTextStyleControls');
    if (!panel) return;

    const defaultKey = 'rnPlaybookTextAlignment';
    const valid = value => ['left', 'center', 'right'].includes(String(value)) ? String(value) : 'left';
    const getDefault = () => {
      try { return valid(localStorage.getItem(defaultKey) || 'left'); } catch (_) { return 'left'; }
    };
    let defaultAlignment = getDefault();

    wrapGlobal('__rnGetTextStyleDefaults', '__rnV1368TextAlignmentDefaults', original => function () {
      return {...(original.apply(this, arguments) || {}), textAlign:getDefault()};
    });
    wrapGlobal('__rnSetTextStyleDefault', '__rnV1368TextAlignmentDefaults', original => function (key, value) {
      if (key === 'textAlign') {
        defaultAlignment = valid(value);
        try { localStorage.setItem(defaultKey, defaultAlignment); } catch (_) {}
        syncAlignmentButtons();
        return;
      }
      return original.apply(this, arguments);
    });
    wrapGlobal('newBoardItem', '__rnV1368TextAlignmentDefaults', original => function (type, extra = {}) {
      const options = {...extra};
      if (type === 'text' && !Object.prototype.hasOwnProperty.call(options, 'textAlign')) {
        options.textAlign = getDefault();
      }
      return original.call(this, type, options);
    });
    wrapGlobal('normalizePlayItems', '__rnV1368TextAlignmentDefaults', original => function (list) {
      return original.apply(this, arguments).map(item => {
        if (item?.type === 'text') item.textAlign = valid(item.textAlign || 'left');
        return item;
      });
    });
    wrapGlobal('renderBoardItem', '__rnV1368TextAlignmentStyle', original => function (item) {
      const element = original.apply(this, arguments);
      if (item?.type === 'text') element.style.textAlign = valid(item.textAlign || 'left');
      return element;
    });
    wrapGlobal('__rnShowInlineTextEditor', '__rnV1368TextAlignmentStyle', original => function () {
      const editor = original.apply(this, arguments);
      const item = window.__rnActiveTextItem;
      if (editor && item?.type === 'text') editor.style.textAlign = valid(item.textAlign || getDefault());
      return editor;
    });
    wrapGlobal('__rnEditBoardTextItem', '__rnV1368TextAlignmentStyle', original => function (id) {
      const editor = original.apply(this, arguments);
      const item = (stateRef()?.playItems || []).find(candidate => String(candidate.id) === String(id));
      if (editor && item?.type === 'text') editor.style.textAlign = valid(item.textAlign || getDefault());
      return editor;
    });

    let controls = $('rnTextAlignmentControls');
    if (!controls) {
      controls = document.createElement('div');
      controls.id = 'rnTextAlignmentControls';
      controls.className = 'rn-text-alignment-controls';
      controls.innerHTML =
        '<span class="rn-text-alignment-label">ALIGNMENT</span>' +
        '<div class="rn-text-alignment-buttons">' +
          '<button type="button" class="rn-text-align-btn" data-text-align="left" title="Align left" aria-label="Align text left">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 9h11M4 13h16M4 17h11M4 21h16"/></svg>' +
          '</button>' +
          '<button type="button" class="rn-text-align-btn" data-text-align="center" title="Align center" aria-label="Align text center">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M7 9h10M4 13h16M7 17h10M4 21h16"/></svg>' +
          '</button>' +
          '<button type="button" class="rn-text-align-btn" data-text-align="right" title="Align right" aria-label="Align text right">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M9 9h11M4 13h16M9 17h11M4 21h16"/></svg>' +
          '</button>' +
        '</div>';
      panel.appendChild(controls);
    }

    function selectedTextItems() {
      const current = stateRef();
      if (!current) return [];
      const ids = new Set(Array.isArray(current.selectedBoardItems) ? current.selectedBoardItems.map(String) : []);
      if (current.selectedBoardItem) ids.add(String(current.selectedBoardItem));
      return (current.playItems || []).filter(item => item?.type === 'text' && ids.has(String(item.id)));
    }

    function currentAlignment() {
      const active = window.__rnActiveTextItem;
      if (active?.type === 'text') return valid(active.textAlign || getDefault());
      const selected = selectedTextItems();
      if (selected.length) return valid(selected[0].textAlign || getDefault());
      return getDefault();
    }

    function syncAlignmentButtons() {
      const alignment = currentAlignment();
      controls.querySelectorAll('[data-text-align]').forEach(button => {
        const active = button.dataset.textAlign === alignment;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }

    controls.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest('[data-text-align]') : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      const alignment = valid(button.dataset.textAlign);
      defaultAlignment = alignment;
      try { localStorage.setItem(defaultKey, alignment); } catch (_) {}

      const current = stateRef();
      const targets = selectedTextItems();
      const active = window.__rnActiveTextItem;
      if (active?.type === 'text' && !targets.some(item => String(item.id) === String(active.id))) {
        targets.push(active);
      }
      targets.forEach(item => { item.textAlign = alignment; });

      const activeEditor = window.__rnActiveTextEditor;
      if (activeEditor?.isConnected && active?.type === 'text') {
        active.textAlign = alignment;
        activeEditor.style.textAlign = alignment;
      }

      const stage = $('playBoardStage') || $('playBoard');
      targets.forEach(item => {
        const node = stage?.querySelector('.board-item[data-board-item="' + CSS.escape(String(item.id)) + '"]');
        if (node) node.style.textAlign = alignment;
      });

      syncAlignmentButtons();
      window.__rnSyncToolSettingsVisibility?.();
      if (!(activeEditor?.isConnected)) window.__rnRenderBoard?.();
      window.persist?.();
    });

    wrapGlobal('__rnSyncToolSettingsVisibility', '__rnV1368TextAlignmentSync', original => function () {
      const result = original.apply(this, arguments);
      syncAlignmentButtons();
      return result;
    });

    document.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('.board-item.board-text')) {
        requestAnimationFrame(syncAlignmentButtons);
      }
    });
    document.addEventListener('focusin', event => {
      if (event.target instanceof Element && event.target.classList.contains('inline-board-text-editor')) {
        requestAnimationFrame(syncAlignmentButtons);
      }
    });

    if (!$('rn-v1368-text-alignment-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1368-text-alignment-style';
      style.textContent =
        '#rnTextStyleControls .rn-text-alignment-controls{grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px;margin-top:3px;padding:7px 8px;border:1px solid #3d5869;border-radius:6px;background:#1c2a36}' +
        '#rnTextStyleControls .rn-text-alignment-label{color:#cfe0e9;font-size:8px;font-weight:950;letter-spacing:.07em;white-space:nowrap}' +
        '#rnTextStyleControls .rn-text-alignment-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;min-width:0}' +
        '#rnTextStyleControls .rn-text-align-btn{display:grid;place-items:center;min-width:0;height:27px;padding:3px;border:1px solid #536d7f;border-radius:4px;background:#263b4b;color:#e9f2f7;cursor:pointer}' +
        '#rnTextStyleControls .rn-text-align-btn svg{display:block;width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}' +
        '#rnTextStyleControls .rn-text-align-btn.active{border-color:#e4c75c;background:#4a442e;color:#fff0a5;box-shadow:0 0 0 1px #e4c75c55}' +
        '#rnTextStyleControls .rn-text-align-btn:focus-visible{outline:2px solid #e4c75c;outline-offset:2px}';
      document.head.appendChild(style);
    }

    syncAlignmentButtons();
  }

  function install() {
    installGroupEditorCleanup();
    installLiveLayerControls();
    installGreenIconOnlyStyling();
    installTextAlignmentTools();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();

  /* The toolkit and board are created late during startup in some cached sessions. */
  setTimeout(() => {
    if (!$('rnMoveBoardItemUp')) installLiveLayerControls();
    if (!$('rnTextAlignmentControls')) installTextAlignmentTools();
    removeGroupLevelRepresentativeUI();
    syncGreenBorderToBoard();
  }, 180);
})();

/* Load the v13.69 requested UI and Playbook fixes after the existing v13.68 layer. */
(() => {
  if (window.__rnV1369PatchLoader) return;
  window.__rnV1369PatchLoader = true;
  document.title = String(document.title || '').replace(/v13\.68/i, 'v13.69');
  const script = document.createElement('script');
  script.src = './rn-v1369-requested-updates.js?v=1383';
  script.async = false;
  script.onerror = () => console.error('RIVALSNOTEBOOK v13.69 requested updates could not be loaded.');
  document.head.appendChild(script);
})();
