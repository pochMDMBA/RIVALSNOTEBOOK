/* RIVALSNOTEBOOK v13.69: consolidated text controls, character formatting, neutral hero icons and visible group rules. */
(() => {
  'use strict';
  if (window.__rnV1369RequestedUpdatesLoaded) return;
  window.__rnV1369RequestedUpdatesLoaded = true;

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
    wrapped.__rnV1369Original = original;
    window[name] = wrapped;
  };
  const persist = () => {
    try {
      if (typeof window.persist === 'function') window.persist();
      else if (typeof window.__rnPersistBoard === 'function') window.__rnPersistBoard();
    } catch (error) { console.warn('RIVALSNOTE v13.69 save failed', error); }
  };
  const textTypes = ['text', 'number'];

  /* Text-character formatting is stored on the text item as a sparse per-character
     array. Existing item-level styles remain the default for every character. */
  function cleanCharStyle(value) {
    if (!value || typeof value !== 'object') return null;
    const out = {};
    if (/^#[0-9a-f]{6}$/i.test(String(value.color || ''))) out.color = String(value.color);
    if (typeof value.bold === 'boolean') out.bold = value.bold;
    if (Number.isFinite(Number(value.fontSize)) && Number(value.fontSize) >= 6 && Number(value.fontSize) <= 48) {
      out.fontSize = Number(value.fontSize);
    }
    return Object.keys(out).length ? out : null;
  }
  function normalizeCharStyles(item) {
    const length = String(item?.text ?? '').length;
    const source = Array.isArray(item?.textCharStyles) ? item.textCharStyles : [];
    const styles = Array.from({length}, (_, index) => cleanCharStyle(source[index]));
    item.textCharStyles = styles.some(Boolean) ? styles : [];
    return item.textCharStyles;
  }
  function syncCharStylesAfterEdit(item, nextText) {
    const oldText = String(item.text ?? '');
    const newText = String(nextText ?? '').slice(0, 240);
    if (oldText === newText) return;
    const oldStyles = normalizeCharStyles(item);
    let prefix = 0;
    while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix++;
    let suffix = 0;
    while (suffix < oldText.length - prefix && suffix < newText.length - prefix &&
           oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]) suffix++;
    const styles = Array.from({length:newText.length}, () => null);
    for (let index = 0; index < prefix; index++) styles[index] = oldStyles[index] || null;
    for (let index = 0; index < suffix; index++) {
      styles[newText.length - 1 - index] = oldStyles[oldText.length - 1 - index] || null;
    }
    const inherited = prefix > 0 ? oldStyles[prefix - 1] : (suffix > 0 ? oldStyles[oldText.length - suffix] : null);
    for (let index = prefix; index < newText.length - suffix; index++) styles[index] = inherited ? {...inherited} : null;
    item.textCharStyles = styles.some(Boolean) ? styles : [];
    item.text = newText;
  }
  function setCharProperty(item, start, end, property, value) {
    const text = String(item.text ?? '');
    const styles = normalizeCharStyles(item).slice();
    for (let index = Math.max(0, start); index < Math.min(text.length, end); index++) {
      const next = {...(styles[index] || {})};
      next[property] = value;
      styles[index] = cleanCharStyle(next);
    }
    item.textCharStyles = styles.some(Boolean) ? styles : [];
  }
  function clearCharProperty(item, property) {
    const styles = normalizeCharStyles(item).map(style => {
      if (!style || !Object.prototype.hasOwnProperty.call(style, property)) return style;
      const next = {...style};
      delete next[property];
      return cleanCharStyle(next);
    });
    item.textCharStyles = styles.some(Boolean) ? styles : [];
  }

  function selectedTextItems() {
    const current = stateRef();
    if (!current) return [];
    const ids = new Set(Array.isArray(current.selectedBoardItems) ? current.selectedBoardItems.map(String) : []);
    if (current.selectedBoardItem != null) ids.add(String(current.selectedBoardItem));
    return (current.playItems || []).filter(item => textTypes.includes(item?.type) && ids.has(String(item.id)));
  }
  function activeEditorContext() {
    const editor = window.__rnActiveTextEditor;
    const item = window.__rnActiveTextItem;
    if (editor?.isConnected && item && textTypes.includes(item.type)) {
      const text = String(editor.value ?? item.text ?? '');
      const start = Math.max(0, Math.min(text.length, Number(editor.selectionStart) || 0));
      const end = Math.max(start, Math.min(text.length, Number(editor.selectionEnd) || 0));
      return {editor, item, text, start, end, partial:start < end && !(start === 0 && end === text.length)};
    }
    return null;
  }
  function applyTextModifier(property, value, storageKey) {
    const context = activeEditorContext();
    const targets = context ? [context.item] : selectedTextItems();
    const isPartial = !!context?.partial;

    const itemProperty = property === 'color' ? 'textColor' : property;
    const defaultProperty = property === 'color' ? 'textColor' : property;
    if (!isPartial) {
      try { window.__rnSetTextStyleDefault?.(defaultProperty, value); } catch (_) {}
      if (storageKey) {
        try { localStorage.setItem(storageKey, String(property === 'bold' ? (value ? '1' : '0') : value)); } catch (_) {}
      }
    }

    targets.forEach(item => {
      if (isPartial && item === context.item) {
        setCharProperty(item, context.start, context.end, property, value);
      } else {
        item[itemProperty] = value;
        clearCharProperty(item, property);
      }
    });

    if (context?.editor?.isConnected && !isPartial) {
      if (property === 'color') context.editor.style.color = String(value);
      if (property === 'bold') context.editor.style.fontWeight = value ? '800' : '400';
      if (property === 'fontSize') context.editor.style.fontSize = String(value) + 'px';
    }
    if (!context && targets.length) window.__rnRenderBoard?.();
    if (!context) window.__rnSyncToolSettingsVisibility?.();
    persist();
    syncTextModifierControls();
  }

  function effectiveCharacterStyle(item, index) {
    const charStyle = Array.isArray(item.textCharStyles) ? item.textCharStyles[index] : null;
    const result = {};
    if (charStyle && Object.prototype.hasOwnProperty.call(charStyle, 'color')) result.color = charStyle.color;
    if (charStyle && Object.prototype.hasOwnProperty.call(charStyle, 'bold')) result.bold = charStyle.bold;
    if (charStyle && Object.prototype.hasOwnProperty.call(charStyle, 'fontSize')) result.fontSize = charStyle.fontSize;
    return result;
  }
  function renderCharacterRuns(element, item) {
    if (!element || !item || !textTypes.includes(item.type)) return;
    const text = String(item.text ?? (item.type === 'number' ? item.number : '') ?? '');
    const styles = normalizeCharStyles(item);
    element.style.fontWeight = item.bold ? '800' : '400';
    if (Number.isFinite(Number(item.fontSize)) && Number(item.fontSize) >= 6) element.style.fontSize = String(item.fontSize) + 'px';
    if (!styles.some(Boolean)) return;

    const selectionHandles = [...element.children].filter(node =>
      node.matches('.rotate-pivot, .resize-handle, .board-item-selected-label')
    );
    selectionHandles.forEach(node => node.remove());
    element.replaceChildren();
    let start = 0;
    while (start < text.length) {
      const style = effectiveCharacterStyle(item, start);
      let end = start + 1;
      while (end < text.length && JSON.stringify(effectiveCharacterStyle(item, end)) === JSON.stringify(style)) end++;
      const part = text.slice(start, end);
      if (!Object.keys(style).length) {
        element.appendChild(document.createTextNode(part));
      } else {
        const span = document.createElement('span');
        span.textContent = part;
        if (Object.prototype.hasOwnProperty.call(style, 'color')) span.style.color = style.color;
        if (Object.prototype.hasOwnProperty.call(style, 'bold')) span.style.fontWeight = style.bold ? '800' : '400';
        if (Object.prototype.hasOwnProperty.call(style, 'fontSize')) span.style.fontSize = String(style.fontSize) + 'px';
        element.appendChild(span);
      }
      start = end;
    }
    selectionHandles.forEach(node => element.appendChild(node));
  }

  function attachTextEditor(editor, item) {
    if (!editor || !item || !textTypes.includes(item.type) || editor.dataset.rnV1369CharacterStyles) return;
    editor.dataset.rnV1369CharacterStyles = '1';
    normalizeCharStyles(item);
    editor.addEventListener('input', () => syncCharStylesAfterEdit(item, editor.value), true);
    editor.addEventListener('blur', () => {
      if (window.__rnActiveTextEditor === editor) window.__rnActiveTextEditor = null;
      if (window.__rnActiveTextItem === item) window.__rnActiveTextItem = null;
    }, true);
  }

  /* Save rich character styles through every future workspace / play normalization. */
  wrapGlobal('normalizePlayItems', '__rnV1369CharacterStylePersistence', original => function (list) {
    const raw = Array.isArray(list) ? list : [];
    const result = original.apply(this, arguments);
    const byId = new Map(raw.filter(Boolean).map(item => [String(item.id), item]));
    return result.map(item => {
      const source = byId.get(String(item.id));
      if (source && Array.isArray(source.textCharStyles)) item.textCharStyles = source.textCharStyles;
      if (textTypes.includes(item.type)) normalizeCharStyles(item);
      return item;
    });
  });
  wrapGlobal('renderBoardItem', '__rnV1369CharacterStyleRender', original => function (item) {
    const element = original.apply(this, arguments);
    renderCharacterRuns(element, item);
    return element;
  });
  wrapGlobal('__rnShowInlineTextEditor', '__rnV1369CharacterStyleEditor', original => function () {
    const editor = original.apply(this, arguments);
    attachTextEditor(editor, window.__rnActiveTextItem);
    return editor;
  });
  wrapGlobal('__rnEditBoardTextItem', '__rnV1369CharacterStyleEditor', original => function (id) {
    const editor = original.apply(this, arguments);
    const item = (stateRef()?.playItems || []).find(candidate => String(candidate.id) === String(id));
    attachTextEditor(editor, item);
    return editor;
  });

  /* Keep the text editor alive when its formatting toolbar is used. The next click
     outside these controls still blurs and commits the edit normally. */
  let keepEditorOnToolbarBlur = false;
  document.addEventListener('pointerdown', event => {
    const editor = window.__rnActiveTextEditor;
    const target = event.target;
    keepEditorOnToolbarBlur = !!target?.closest?.(
      '#rnTextStyleControls, #rnTextFontSizeControl, #rnTextAlignmentControls'
    );
    const clickedEditor = !!(editor?.isConnected && (target === editor || editor.contains(target)));
    if (!keepEditorOnToolbarBlur && !clickedEditor && editor?.isConnected &&
        document.activeElement !== editor) {
      /* A toolbar click suppressed the original blur. Commit it on the next
         outside click, even though the textarea is no longer focused. */
      editor.dispatchEvent(new Event('blur'));
    }
  }, true);
  document.addEventListener('focusin', event => {
    if (!keepEditorOnToolbarBlur) return;
    const editor = window.__rnActiveTextEditor;
    const target = event.target;
    const inToolbar = !!target?.closest?.(
      '#rnTextStyleControls, #rnTextFontSizeControl, #rnTextAlignmentControls'
    );
    const inEditor = !!(editor?.isConnected && (target === editor || editor.contains(target)));
    if (!inToolbar && !inEditor) {
      keepEditorOnToolbarBlur = false;
      if (editor?.isConnected) editor.dispatchEvent(new Event('blur'));
    }
  }, true);
  document.addEventListener('blur', event => {
    if (!keepEditorOnToolbarBlur || !event.target?.classList?.contains('inline-board-text-editor')) return;
    event.stopPropagation();
    event.stopImmediatePropagation();
  }, true);

  function syncTextModifierControls() {
    const context = activeEditorContext();
    const item = context?.item || selectedTextItems()[0];
    const boldButton = $('rnTextBoldBtn');
    if (boldButton) {
      const bold = context?.partial
        ? Array.from({length:context.end-context.start}, (_,offset) => {
            const override = effectiveCharacterStyle(item, context.start + offset).bold;
            return typeof override === 'boolean' ? override : !!item.bold;
          }).every(Boolean)
        : !!item?.bold;
      boldButton.classList.toggle('active', bold);
      boldButton.setAttribute('aria-pressed', String(bold));
    }
    const colorInput = $('rnTextFontColor');
    if (colorInput && item) {
      const selectedColor = context?.partial
        ? effectiveCharacterStyle(item, context.start).color
        : item.textColor;
      if (selectedColor && /^#[0-9a-f]{6}$/i.test(String(selectedColor))) colorInput.value = selectedColor;
    }
    const sizeInput = $('rnTextFontSize');
    if (sizeInput && item && !context?.partial && Number(item.fontSize) >= 6) sizeInput.value = String(item.fontSize);
  }

  function installCharacterModifiers() {
    const colorInput = $('rnTextFontColor');
    if (colorInput && !colorInput.dataset.rnV1369CharacterModifier) {
      colorInput.dataset.rnV1369CharacterModifier = '1';
      colorInput.addEventListener('input', event => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        applyTextModifier('color', colorInput.value, 'rnPlaybookTextColor');
      }, true);
    }

    const boldButton = $('rnTextBoldBtn');
    if (boldButton && !boldButton.dataset.rnV1369CharacterModifier) {
      boldButton.dataset.rnV1369CharacterModifier = '1';
      boldButton.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const context = activeEditorContext();
        const item = context?.item || selectedTextItems()[0];
        let current = !!(window.__rnGetTextStyleDefaults?.() || {}).bold;
        if (context?.partial) {
          const values = Array.from({length:context.end-context.start}, (_,offset) => {
            const override = effectiveCharacterStyle(item, context.start + offset).bold;
            return typeof override === 'boolean' ? override : !!item.bold;
          });
          current = values.length > 0 && values.every(Boolean);
        } else if (item) current = !!item.bold;
        applyTextModifier('bold', !current, 'rnPlaybookTextBold');
      }, true);
    }

    const sizeInput = $('rnTextFontSize');
    if (sizeInput && !sizeInput.dataset.rnV1369CharacterModifier) {
      sizeInput.dataset.rnV1369CharacterModifier = '1';
      const handleSize = event => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const size = Math.max(6, Math.min(48, Math.round(Number(sizeInput.value) || 12)));
        sizeInput.value = String(size);
        applyTextModifier('fontSize', size, 'rnPlaybookTextFontSize');
      };
      sizeInput.addEventListener('input', handleSize, true);
      sizeInput.addEventListener('change', handleSize, true);
    }

    [['rnTextFontSizeMinus', -1], ['rnTextFontSizePlus', 1]].forEach(([id, delta]) => {
      const button = $(id);
      if (!button || button.dataset.rnV1369CharacterModifier) return;
      button.dataset.rnV1369CharacterModifier = '1';
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const input = $('rnTextFontSize');
        const size = Math.max(6, Math.min(48, (Number(input?.value) || 12) + delta));
        if (input) input.value = String(size);
        applyTextModifier('fontSize', size, 'rnPlaybookTextFontSize');
      }, true);
    });
    syncTextModifierControls();
  }

  /* One combined no-box action replaces the two separate slash buttons while
     retaining the existing checkbox handlers and saved defaults. */
  function installCombinedNoBoxControl() {
    const panel = $('rnTextStyleControls');
    if (panel?.dataset.rnV1369BoxInstalled) return;
    const noFillButton = $('rnTextNoFillBtn');
    const noBorderButton = $('rnTextNoBorderBtn');
    const noFill = $('rnTextNoFill');
    const noBorder = $('rnTextNoBorder');
    if (!panel || !noFillButton || !noBorderButton || !noFill || !noBorder) return;

    panel.dataset.rnV1369BoxInstalled = '1';
    noFillButton.style.setProperty('display', 'none', 'important');
    noBorderButton.style.setProperty('display', 'none', 'important');
    let combined = $('rnTextNoBoxBtn');
    if (!combined) {
      combined = document.createElement('button');
      combined.type = 'button';
      combined.id = 'rnTextNoBoxBtn';
      combined.className = 'rn-text-action-btn rn-text-icon-btn rn-text-no-box-btn';
      combined.title = 'Toggle no fill and no border together';
      combined.setAttribute('aria-label', 'Toggle no fill and no border');
      combined.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="3.5" width="17" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 19 19 5" fill="none" stroke="#e14d58" stroke-width="2.8" stroke-linecap="round"/></svg>';
      panel.appendChild(combined);
      combined.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        const next = !(noFill.checked && noBorder.checked);
        noFill.checked = next;
        noBorder.checked = next;
        noFill.dispatchEvent(new Event('change', {bubbles:true}));
        noBorder.dispatchEvent(new Event('change', {bubbles:true}));
        syncCombinedNoBoxControl();
      });
    }
    function syncCombinedNoBoxControl() {
      const active = !!noFill.checked && !!noBorder.checked;
      combined.classList.toggle('active', active);
      combined.setAttribute('aria-pressed', String(active));
      combined.title = active ? 'No fill and no border are active. Click to restore both.' : 'Remove both fill and border';
    }
    combined.addEventListener('pointerdown', () => { keepEditorOnToolbarBlur = true; }, true);
    document.addEventListener('change', event => {
      if (event.target === noFill || event.target === noBorder) syncCombinedNoBoxControl();
    });
    wrapGlobal('__rnSyncToolSettingsVisibility', '__rnV1369NoBoxSync', original => function () {
      const result = original.apply(this, arguments);
      syncCombinedNoBoxControl();
      return result;
    });
    syncCombinedNoBoxControl();
    if (!$('rn-v1369-no-box-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1369-no-box-style';
      style.textContent =
        'body.playbook-mode #rnTextStyleControls #rnTextNoBoxBtn{grid-column:1 / span 2!important;justify-self:center!important;align-self:center!important;display:grid!important;place-items:center!important;width:34px!important;min-width:34px!important;height:26px!important;min-height:26px!important;margin:2px auto 0!important;padding:3px!important;border:1px solid #718596!important;border-radius:5px!important;background:#273b49!important;color:#e7eef3!important;cursor:pointer!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextNoBoxBtn svg{display:block!important;width:18px!important;height:18px!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextNoBoxBtn.active{border-color:#e2c75d!important;background:#4b442d!important;color:#fff0a5!important;box-shadow:0 0 0 1px #e2c75d55!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextNoBoxBtn{grid-row:2!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextAlignmentControls{grid-column:1/-1!important;grid-row:3!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextNoBoxBtn:focus-visible{outline:2px solid #e2c75d!important;outline-offset:2px!important}';
      document.head.appendChild(style);
    }
  }

  /* Alignment controls use full-size, distinct alignment glyphs with no heading. */
  function fixAlignmentIcons() {
    const controls = $('rnTextAlignmentControls');
    if (!controls) return;
    controls.querySelector('.rn-text-alignment-label')?.remove();
    const paths = {
      left:'M4 4h16M4 8h10M4 12h16M4 16h10M4 20h16',
      center:'M4 4h16M7 8h10M4 12h16M7 16h10M4 20h16',
      right:'M4 4h16M10 8h10M4 12h16M10 16h10M4 20h16'
    };
    controls.querySelectorAll('[data-text-align]').forEach(button => {
      const alignment = button.dataset.textAlign;
      if (!paths[alignment]) return;
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[alignment] + '"/></svg>';
      button.setAttribute('aria-label', 'Align text ' + alignment);
      button.title = 'Align ' + alignment;
    });
    if (!$('rn-v1369-alignment-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1369-alignment-style';
      style.textContent =
        'body.playbook-mode #rnTextStyleControls #rnTextAlignmentControls{grid-template-columns:minmax(0,1fr)!important;gap:0!important;padding:6px 7px!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextAlignmentControls .rn-text-alignment-buttons{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important;width:100%!important;min-width:0!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextAlignmentControls .rn-text-align-btn{width:100%!important;min-width:0!important;height:30px!important;padding:3px!important}' +
        'body.playbook-mode #rnTextStyleControls #rnTextAlignmentControls .rn-text-align-btn svg{width:21px!important;height:21px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.8!important;stroke-linecap:round!important;stroke-linejoin:round!important}';
      document.head.appendChild(style);
    }
  }

  /* Only an explicitly selected modifier receives color. Ordinary allied heroes
     stay neutral, while Enemy and Green Ally selections keep their red/green edge. */
  function applyHeroModifierAppearance(item, element) {
    if (!item || item.type !== 'hero' || !element) return;
    const green = item.side === 'ally' && item.greenBorder === true;
    const red = item.side === 'enemy';
    element.classList.toggle('board-green', green);
    element.classList.toggle('board-enemy', red);
    element.classList.toggle('board-ally', green);
    if (!green && !red) {
      ['border','border-color','background','background-color','box-shadow'].forEach(property => element.style.removeProperty(property));
      element.classList.remove('board-green', 'board-enemy', 'board-ally');
      return;
    }
    if (green) {
      element.style.setProperty('border', '2px solid #52d18c', 'important');
      element.style.setProperty('border-radius', element.classList.contains('hero-icon-circular') ? '50%' : '7px', 'important');
      element.style.setProperty('background', '#1e4838a8', 'important');
      element.style.setProperty('box-shadow', '0 0 0 1px #17492f,0 3px 12px #0009', 'important');
    } else {
      element.style.setProperty('border', '2px solid #f05a66', 'important');
      element.style.setProperty('border-radius', element.classList.contains('hero-icon-circular') ? '50%' : '7px', 'important');
      element.style.setProperty('background', '#4b2028a8', 'important');
      element.style.setProperty('box-shadow', '0 0 0 1px #601f2b,0 0 10px #f05a664d', 'important');
    }
  }
  wrapGlobal('renderBoardItem', '__rnV1369HeroModifierAppearance', original => function (item) {
    const element = original.apply(this, arguments);
    applyHeroModifierAppearance(item, element);
    return element;
  });
  function syncHeroModifierAppearance() {
    const current = stateRef();
    const stage = $('playBoardStage') || $('playBoard');
    if (!current || !stage) return;
    const items = new Map((current.playItems || []).map(item => [String(item.id), item]));
    stage.querySelectorAll('.board-item.board-hero[data-board-item]').forEach(element => {
      applyHeroModifierAppearance(items.get(String(element.dataset.boardItem)), element);
    });
  }

  /* Keep the complete Group Counter Rules and Group Synergy Rules expanded on
     first render. Users may still collapse an individual card manually. */
  function expandGroupRules() {
    document.querySelectorAll(
      '#groupRulesManagerList details.group-rule-expandable, #groupSynergyRulesManagerList details.group-rule-expandable'
    ).forEach(card => { if (!card.open) card.open = true; });
    document.querySelectorAll('.rn-rule-side-portrait, .rn-rule-side-placeholder').forEach(portrait => {
      portrait.style.setProperty('width', '34px', 'important');
      portrait.style.setProperty('height', '40px', 'important');
      portrait.style.setProperty('min-width', '34px', 'important');
      portrait.style.setProperty('min-height', '40px', 'important');
    });
    document.querySelectorAll('.rn-rule-side-representative').forEach(label => {
      const current = String(label.textContent || '');
      const cleaned = current.replace(/^REP\s*·\s*/i, '').trim();
      // Avoid a child-list mutation when the label is already normalized.
      if (current !== cleaned) label.textContent = cleaned;
    });
  }
  function installGroupRuleVisibility() {
    const counter = $('groupRulesManagerList');
    const synergy = $('groupSynergyRulesManagerList');
    if (!counter || !synergy || counter.dataset.rnV1369Installed) return;
    counter.dataset.rnV1369Installed = '1';
    const style = document.createElement('style');
    style.id = 'rn-v1369-group-rule-preview-style';
    style.textContent =
      '.rn-rule-side-portrait,.rn-rule-side-placeholder{width:34px!important;height:40px!important;min-width:34px!important;min-height:40px!important;border-radius:5px!important}' +
      '.rn-rule-side-representative{display:block!important;font-size:7px!important;line-height:1.1!important}' +
      '.rn-rule-side{gap:3px!important}' +
      '.rn-rule-matchup-sides{gap:3px!important}';
    document.head.appendChild(style);

    const observer = new MutationObserver(() => requestAnimationFrame(expandGroupRules));
    observer.observe(counter, {childList:true, subtree:true});
    observer.observe(synergy, {childList:true, subtree:true});
    expandGroupRules();
  }

  /* Layer ordering is represented by playItems array order. Inline !important z-index
     makes the visual stack move even while the selected object has its highlight. */
  function installImmediateLayerControls() {
    const hint = $('boardSelectionHint');
    if (!hint || hint.dataset.rnV1369LayerInstalled) return;
    hint.dataset.rnV1369LayerInstalled = '1';
    document.querySelector('.rn-playbook-layer-controls')?.remove();
    const old = $('rnMoveBoardItemUp');
    old?.closest('.rn-live-layer-controls')?.remove();

    const row = document.createElement('div');
    row.className = 'rn-playbook-layer-controls rn-live-layer-controls';
    row.innerHTML =
      '<button type="button" class="btn" id="rnV1369MoveUp" title="Bring the selected element forward one layer">MOVE UP</button>' +
      '<button type="button" class="btn" id="rnV1369MoveDown" title="Send the selected element backward one layer">MOVE DOWN</button>';
    hint.insertAdjacentElement('afterend', row);

    const items = () => Array.isArray(stateRef()?.playItems) ? stateRef().playItems : [];
    function selectedIndex() {
      const current = stateRef();
      if (!current) return -1;
      const id = current.selectedBoardItem || (Array.isArray(current.selectedBoardItems) ? current.selectedBoardItems.at(-1) : '');
      return items().findIndex(item => String(item.id) === String(id || ''));
    }
    function renderOrder(highlightId) {
      const stage = $('playBoardStage') || $('playBoard');
      if (!stage) return;
      const list = items();
      const nodes = new Map([...stage.querySelectorAll('.board-item[data-board-item]')]
        .map(node => [String(node.dataset.boardItem), node]));
      list.forEach((item, index) => {
        const node = nodes.get(String(item.id));
        if (!node) return;
        node.style.setProperty('z-index', String(10 + index), 'important');
        if (String(item.id) === String(highlightId || '')) {
          node.classList.remove('rn-layer-live-update');
          void node.offsetWidth;
          node.classList.add('rn-layer-live-update');
        }
      });
      /* Position and z-index follow the playItems order; do not move overlay DOM nodes. */
    }
    function syncButtons() {
      const index = selectedIndex();
      const up = $('rnV1369MoveUp');
      const down = $('rnV1369MoveDown');
      if (up) up.disabled = index < 0 || index >= items().length - 1;
      if (down) down.disabled = index <= 0;
    }
    function move(delta) {
      const current = stateRef();
      const list = items();
      const index = selectedIndex();
      const next = index + delta;
      if (!current || index < 0 || next < 0 || next >= list.length) return;
      const moved = list.splice(index, 1)[0];
      list.splice(next, 0, moved);
      current.selectedBoardItem = moved.id;
      current.selectedBoardItems = [moved.id];
      if (typeof window.__rnSetBoardSelection === 'function') window.__rnSetBoardSelection([moved.id]);
      const renderer = window.__rnRenderBoard || window.renderBoard;
      if (typeof renderer === 'function') renderer();
      renderOrder(moved.id);
      syncButtons();
      persist();
    }

    $('rnV1369MoveUp').addEventListener('click', () => move(1));
    $('rnV1369MoveDown').addEventListener('click', () => move(-1));
    document.addEventListener('click', syncButtons, true);
    document.addEventListener('pointerup', syncButtons, true);
    const stage = $('playBoardStage') || $('playBoard');
    if (stage) {
      const observer = new MutationObserver(() => {
        requestAnimationFrame(() => { renderOrder(''); syncButtons(); });
      });
      observer.observe(stage, {childList:true, subtree:true});
    }
    wrapGlobal('__rnRenderBoard', '__rnV1369LayerOrderSync', original => function () {
      const result = original.apply(this, arguments);
      requestAnimationFrame(() => { renderOrder(''); syncButtons(); });
      return result;
    });
    wrapGlobal('renderBoard', '__rnV1369LayerOrderSync', original => function () {
      const result = original.apply(this, arguments);
      requestAnimationFrame(() => { renderOrder(''); syncButtons(); });
      return result;
    });
    renderOrder('');
    syncButtons();

    if (!$('rn-v1369-layer-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1369-layer-style';
      style.textContent =
        '.rn-live-layer-controls{display:flex;gap:6px;margin:6px 0 8px}' +
        '.rn-live-layer-controls .btn{flex:1 1 0;min-width:0;padding:5px 4px;font-size:7px;font-weight:900;white-space:nowrap;line-height:1;letter-spacing:0;overflow:hidden;text-overflow:clip}' +
        '.rn-live-layer-controls .btn:disabled{opacity:.4;cursor:not-allowed}' +
        '.rn-layer-live-update{animation:rnLayerLiveUpdate .48s ease-out}' +
        '@keyframes rnLayerLiveUpdate{0%{filter:brightness(1.8)}100%{filter:brightness(1)}}';
      document.head.appendChild(style);
    }
  }

  function install() {
    installCharacterModifiers();
    installCombinedNoBoxControl();
    fixAlignmentIcons();
    installGroupRuleVisibility();
    installImmediateLayerControls();
    syncHeroModifierAppearance();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();

  let retries = 0;
  const lateInstall = () => {
    if (!$('rnTextAlignmentControls') || !$('rnTextNoFillBtn') || !$('groupRulesManagerList') || !$('boardSelectionHint')) {
      if (retries++ < 25) setTimeout(lateInstall, 160);
      return;
    }
    installCharacterModifiers();
    installCombinedNoBoxControl();
    fixAlignmentIcons();
    installGroupRuleVisibility();
    installImmediateLayerControls();
    syncHeroModifierAppearance();
  };
  setTimeout(lateInstall, 200);
})();

/* Load v13.70 interaction and preview fixes after the v13.69 late UI setup. */
(() => {
  if (window.__rnV1370FixLoader) return;
  window.__rnV1370FixLoader = true;
  setTimeout(() => {
    const script = document.createElement('script');
    script.src = './rn-v1370-requested-fixes.js?v=1383';
    script.async = false;
    script.onerror = () => console.error('RIVALSNOTEBOOK v13.70 requested fixes could not be loaded.');
    document.head.appendChild(script);
  }, 260);
})();
