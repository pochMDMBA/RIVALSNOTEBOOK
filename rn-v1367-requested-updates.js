/* RIVALSNOTEBOOK v13.67: balanced rule cards, per-rule representative heroes, unified icon frame toggle and Ally modifier. */
(() => {
  'use strict';
  if (window.__rnV1367RequestedUpdatesLoaded) return;
  window.__rnV1367RequestedUpdatesLoaded = true;

  const $ = id => document.getElementById(id);
  const s = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
  const heroRecord = name => {
    try { if (typeof hero === 'function') return hero(name) || null; } catch (_) {}
    try {
      if (typeof HEROES !== 'undefined') return HEROES.find(item => item.name === name) || null;
    } catch (_) {}
    return null;
  };
  const groups = () => Array.isArray(s()?.groups) ? s().groups : [];
  const wrapGlobal = (name, marker, build) => {
    const original = window[name];
    if (typeof original !== 'function' || original[marker]) return;
    const wrapped = build(original);
    wrapped[marker] = true;
    wrapped.__rnV1367Original = original;
    window[name] = wrapped;
  };
  const selectedHeroForSide = (rule, side) => {
    const type = rule[side + 'Type'];
    const value = String(rule[side + 'Value'] || '');
    if (type === 'hero') return value;
    const group = groups().find(item => String(item.id) === value);
    if (!group) return '';
    const saved = String(rule[side + 'RepresentativeHero'] || '');
    if (group.members?.includes(saved)) return saved;
    return group.members?.[0] || '';
  };
  const groupNameForSide = (rule, side) => {
    const type = rule[side + 'Type'];
    const value = String(rule[side + 'Value'] || '');
    if (type === 'hero') return value || 'Choose hero';
    return groups().find(item => String(item.id) === value)?.name || 'Deleted group';
  };

  /* Store the selected portrait independently on each reusable rule. The
     shared group-level representative remains unchanged. */
  function normalizeRepresentative(rule, raw, side) {
    const type = rule[side + 'Type'];
    const value = String(rule[side + 'Value'] || '');
    if (type === 'hero') {
      rule[side + 'RepresentativeHero'] = value;
      return;
    }
    const group = groups().find(item => String(item.id) === value);
    if (!group) {
      rule[side + 'RepresentativeHero'] = '';
      return;
    }
    const requested = String(raw?.[side + 'RepresentativeHero'] || rule[side + 'RepresentativeHero'] || '');
    rule[side + 'RepresentativeHero'] = group.members?.includes(requested)
      ? requested
      : (group.members?.[0] || '');
  }

  function installRepresentativeRulePersistence() {
    wrapGlobal('normalizeGroupRules', '__rnV1367RepresentativeRuleData', original => function (list) {
      const raw = Array.isArray(list) ? list : [];
      const normalized = original.apply(this, arguments);
      normalized.forEach(rule => {
        const source = raw.find(item => String(item?.id || '') === String(rule.id));
        normalizeRepresentative(rule, source, 'source');
        normalizeRepresentative(rule, source, 'target');
      });
      return normalized;
    });
    wrapGlobal('normalizeComboRules', '__rnV1367RepresentativeRuleData', original => function (list) {
      const raw = Array.isArray(list) ? list : [];
      const normalized = original.apply(this, arguments);
      normalized.forEach(rule => {
        const source = raw.find(item => String(item?.id || '') === String(rule.id));
        normalizeRepresentative(rule, source, 'source');
        normalizeRepresentative(rule, source, 'target');
      });
      return normalized;
    });

    const current = s();
    if (!current) return;
    let changed = false;
    (current.groupRules || []).forEach(rule => {
      const before = JSON.stringify([rule.sourceRepresentativeHero, rule.targetRepresentativeHero]);
      normalizeRepresentative(rule, rule, 'source');
      normalizeRepresentative(rule, rule, 'target');
      if (before !== JSON.stringify([rule.sourceRepresentativeHero, rule.targetRepresentativeHero])) changed = true;
    });
    (current.comboRules || []).forEach(rule => {
      const before = JSON.stringify([rule.sourceRepresentativeHero, rule.targetRepresentativeHero]);
      normalizeRepresentative(rule, rule, 'source');
      normalizeRepresentative(rule, rule, 'target');
      if (before !== JSON.stringify([rule.sourceRepresentativeHero, rule.targetRepresentativeHero])) changed = true;
    });
    if (changed) window.persist?.();
  }

  /* Add a portrait selector for each side of the rule modal. A Hero side is
     fixed to that hero; a Group side can pick any member of that group. */
  function ensureRepresentativeEditor(formId, config) {
    const form = $(formId);
    if (!form) return null;
    let panel = $(config.panelId);
    if (panel) return panel;

    panel = document.createElement('div');
    panel.id = config.panelId;
    panel.className = 'rn-rule-representative-editor';
    panel.innerHTML =
      '<div class="rn-rule-representative-editor-heading">REPRESENTATIVE HERO PORTRAITS</div>' +
      '<div class="rn-rule-representative-editor-grid">' +
        '<label class="rn-rule-representative-field" for="' + config.sourceId + '">' +
          '<span>' + esc(config.sourceLabel) + '</span>' +
          '<span class="rn-rule-representative-control">' +
            '<img class="rn-rule-representative-preview" id="' + config.sourceId + 'Preview" alt="">' +
            '<select id="' + config.sourceId + '"></select>' +
          '</span>' +
        '</label>' +
        '<label class="rn-rule-representative-field" for="' + config.targetId + '">' +
          '<span>' + esc(config.targetLabel) + '</span>' +
          '<span class="rn-rule-representative-control">' +
            '<img class="rn-rule-representative-preview" id="' + config.targetId + 'Preview" alt="">' +
            '<select id="' + config.targetId + '"></select>' +
          '</span>' +
        '</label>' +
      '</div>';

    const anchor = $(config.expansionId);
    if (anchor) anchor.insertAdjacentElement('afterend', panel);
    else form.querySelector('.matchup-grid')?.insertAdjacentElement('afterend', panel);

    return panel;
  }

  const repForms = {
    counter: {
      formId:'counterForm', panelId:'rnCounterRepresentativeEditor',
      expansionId:'counterExpansionHelp',
      sourceId:'rnCounterSourceRepresentative', targetId:'rnCounterTargetRepresentative',
      sourceType:'counterSourceType', targetType:'counterTargetType',
      sourceValueHero:'counterHero', targetValueHero:'counterAgainst',
      sourceValueGroup:'counterSourceGroup', targetValueGroup:'counterTargetGroup',
      sourceLabel:'Counterpick side portrait', targetLabel:'Against side portrait',
      editKey:'editingCounterRule', collection:'groupRules'
    },
    synergy: {
      formId:'comboForm', panelId:'rnSynergyRepresentativeEditor',
      expansionId:'comboExpansionHelp',
      sourceId:'rnSynergySourceRepresentative', targetId:'rnSynergyTargetRepresentative',
      sourceType:'comboSourceType', targetType:'comboTargetType',
      sourceValueHero:'comboHeroA', targetValueHero:'comboHeroB',
      sourceValueGroup:'comboGroupA', targetValueGroup:'comboGroupB',
      sourceLabel:'Teammate A portrait', targetLabel:'Teammate B portrait',
      editKey:'editingComboRule', collection:'comboRules'
    }
  };

  function sideValue(config, side) {
    const groupSide = $(config[side + 'Type'])?.value === 'group';
    return String($(groupSide ? config[side + 'ValueGroup'] : config[side + 'ValueHero'])?.value || '');
  }

  function fillRepresentativeSelect(config, side, preferred) {
    const select = $(config[side + 'Id']);
    if (!select) return '';
    const type = $(config[side + 'Type'])?.value || 'hero';
    const value = sideValue(config, side);
    const previous = preferred !== undefined ? String(preferred) : String(select.value || '');
    const options = [];

    if (type === 'hero') {
      if (value) options.push({name:value, role:heroRecord(value)?.role || ''});
    } else {
      const group = groups().find(item => String(item.id) === value);
      (group?.members || []).forEach(name => {
        options.push({name, role:heroRecord(name)?.role || ''});
      });
    }

    select.replaceChildren();
    if (!options.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = type === 'group' ? 'Select a group with members' : 'Choose a hero first';
      select.appendChild(option);
      select.disabled = true;
      const preview = $(config[side + 'Id'] + 'Preview');
      if (preview) { preview.removeAttribute('src'); preview.alt = ''; }
      return '';
    }

    options.forEach(item => {
      const option = document.createElement('option');
      option.value = item.name;
      option.textContent = item.name + (item.role ? ' · ' + item.role : '');
      select.appendChild(option);
    });

    const fallback = options[0].name;
    const chosen = options.some(item => item.name === previous) ? previous : fallback;
    select.value = chosen;
    select.disabled = type === 'hero' || options.length === 1;
    const preview = $(config[side + 'Id'] + 'Preview');
    const record = heroRecord(chosen);
    if (preview) {
      if (record?.img) preview.src = record.img;
      else preview.removeAttribute('src');
      preview.alt = chosen;
      preview.title = chosen;
    }
    return chosen;
  }

  function refreshRepresentativeEditor(kind, preferred = {}) {
    const config = repForms[kind];
    if (!config || !$(config.formId)) return;
    const panel = ensureRepresentativeEditor(config.formId, config);
    if (!panel) return;
    const groupMode = $(config.sourceType)?.value === 'group' || $(config.targetType)?.value === 'group';
    const editingId = String(s()?.[config.editKey] || '');
    panel.hidden = !groupMode && !editingId && s()?.rnGroupRuleMode !== kind;
    panel.style.display = panel.hidden ? 'none' : 'block';

    fillRepresentativeSelect(config, 'source',
      Object.prototype.hasOwnProperty.call(preferred, 'source') ? preferred.source : undefined);
    fillRepresentativeSelect(config, 'target',
      Object.prototype.hasOwnProperty.call(preferred, 'target') ? preferred.target : undefined);

    [config.sourceId, config.targetId].forEach(id => {
      const select = $(id);
      if (!select || select.dataset.rnV1367PreviewBound) return;
      select.dataset.rnV1367PreviewBound = '1';
      select.addEventListener('change', () => {
        const preview = $(id + 'Preview');
        const record = heroRecord(select.value);
        if (preview) {
          if (record?.img) preview.src = record.img;
          else preview.removeAttribute('src');
          preview.alt = select.value;
          preview.title = select.value;
        }
      });
    });
  }

  function installRepresentativeRuleEditors() {
    Object.entries(repForms).forEach(([kind, config]) => {
      document.addEventListener('change', event => {
        if (!event.target || ![
          config.sourceType, config.targetType,
          config.sourceValueGroup, config.targetValueGroup,
          config.sourceValueHero, config.targetValueHero
        ].includes(event.target.id)) return;
        requestAnimationFrame(() => refreshRepresentativeEditor(kind));
      });
    });

    wrapGlobal('syncCounterForm', '__rnV1367RepEditor', original => function () {
      const result = original.apply(this, arguments);
      refreshRepresentativeEditor('counter');
      return result;
    });
    wrapGlobal('syncComboForm', '__rnV1367RepEditor', original => function () {
      const result = original.apply(this, arguments);
      refreshRepresentativeEditor('synergy');
      return result;
    });

    wrapGlobal('openGroupRuleEditor', '__rnV1367RepEditor', original => function (rule) {
      const result = original.apply(this, arguments);
      refreshRepresentativeEditor('counter', {
        source:rule?.sourceRepresentativeHero || '',
        target:rule?.targetRepresentativeHero || ''
      });
      return result;
    });
    wrapGlobal('openComboRuleEditor', '__rnV1367RepEditor', original => function (rule) {
      const result = original.apply(this, arguments);
      refreshRepresentativeEditor('synergy', {
        source:rule?.sourceRepresentativeHero || '',
        target:rule?.targetRepresentativeHero || ''
      });
      return result;
    });

    Object.entries(repForms).forEach(([kind, config]) => {
      document.addEventListener('submit', event => {
        const form = event.target;
        if (!form || form.id !== config.formId) return;
        const state = s();
        if (!state) return;

        const sourceType = $(config.sourceType)?.value || 'hero';
        const targetType = $(config.targetType)?.value || 'hero';
        const sourceValue = sideValue(config, 'source');
        const targetValue = sideValue(config, 'target');
        const sourceRepresentativeHero = String($(config.sourceId)?.value || '');
        const targetRepresentativeHero = String($(config.targetId)?.value || '');
        const reason = String($(kind === 'counter' ? 'counterReason' : 'comboReason')?.value || '').trim();
        const editId = String(state[config.editKey] || '');
        const before = new Set((state[config.collection] || []).map(item => String(item.id)));

        setTimeout(() => {
          const collection = s()?.[config.collection] || [];
          let rule = editId ? collection.find(item => String(item.id) === editId) : null;
          if (!rule) {
            rule = [...collection].reverse().find(item =>
              !before.has(String(item.id)) &&
              item.sourceType === sourceType && item.targetType === targetType &&
              String(item.sourceValue) === sourceValue &&
              String(item.targetValue) === targetValue &&
              String(item.reason || '').trim() === reason
            );
          }
          if (!rule) return;
          const raw = {sourceRepresentativeHero, targetRepresentativeHero};
          normalizeRepresentative(rule, raw, 'source');
          normalizeRepresentative(rule, raw, 'target');
          window.persist?.();
          if (kind === 'counter') window.renderGroupManager?.();
          else window.renderGroupSynergyRules?.();
        }, 0);
      }, true);
    });

    refreshRepresentativeEditor('counter');
    refreshRepresentativeEditor('synergy');
  }

  /* Rebuild rule headings as a balanced two-sided matchup. The existing card
     body, moderation metadata and Edit/Delete controls remain in place. */
  function sideMarkup(rule, side) {
    const type = rule[side + 'Type'];
    const name = groupNameForSide(rule, side);
    const portraitName = selectedHeroForSide(rule, side);
    const record = heroRecord(portraitName);
    const memberLine = type === 'group'
      ? '<span class="rn-rule-side-representative">REP · ' + esc(portraitName || 'Not selected') + '</span>'
      : '<span class="rn-rule-side-representative">HERO</span>';
    return '<div class="rn-rule-side" title="' + esc(name + (portraitName ? ' · ' + portraitName : '')) + '">' +
      (record?.img
        ? '<img class="rn-rule-side-portrait" loading="lazy" src="' + esc(record.img) + '" alt="' + esc(portraitName) + '">'
        : '<div class="rn-rule-side-placeholder">?</div>') +
      '<span class="rn-rule-side-name">' + esc(name) + '</span>' +
      memberLine +
    '</div>';
  }

  function decorateRuleCard(card, rule, kind) {
    if (!card || !rule) return;
    card.classList.add('rn-balanced-group-rule-card');
    const source = sideMarkup(rule, 'source');
    const target = sideMarkup(rule, 'target');
    const separator = kind === 'counter' ? '→' : '+';
    const signature = JSON.stringify([
      rule.id, rule.sourceType, rule.sourceValue, rule.sourceRepresentativeHero,
      rule.targetType, rule.targetValue, rule.targetRepresentativeHero,
      rule.tier, rule.strength, !!rule.official
    ]);
    /* Check before removing the current heading. The MutationObserver calls this
       repeatedly, and the previous order blanked otherwise-unchanged cards. */
    if (card.dataset.rnV1367RuleSignature === signature &&
        card.querySelector('.rn-rule-matchup-heading')) return;
    const oldTitle = card.querySelector('.group-rule-title');
    oldTitle?.remove();
    card.querySelector('.rn-rule-matchup-heading')?.remove();
    let badge = '';
    if (kind === 'counter') {
      const tier = (typeof TIER !== 'undefined' && TIER[rule.tier]) ? TIER[rule.tier] : {label:'Counter',weight:1};
      badge = '<span class="rn-rule-strength-badge rn-rule-counter-strength">' +
        Math.round(Number(tier.weight) * 100) + ' POINTS</span>';
    } else {
      const info = typeof synergyStrengthInfo === 'function'
        ? synergyStrengthInfo(rule) : {key:'strong',label:'Strong',points:100};
      badge = '<span class="rn-rule-strength-badge rn-rule-synergy-strength strength-' +
        esc(info.key) + '">' + Number(info.points) + ' POINTS</span>' +
        (rule.official ? '<span class="rn-rule-official-badge">OFFICIAL</span>' : '');
    }

    const heading = document.createElement('div');
    heading.className = 'rn-rule-matchup-heading';
    heading.innerHTML =
      '<div class="rn-rule-matchup-sides">' +
        source +
        '<span class="rn-rule-matchup-separator" aria-hidden="true">' + separator + '</span>' +
        target +
      '</div>' +
      '<div class="rn-rule-matchup-badges">' + badge + '</div>';
    card.prepend(heading);
    card.dataset.rnV1367RuleSignature = signature;
  }

  function rebuildRuleCards() {
    const state = s();
    if (!state) return;
    document.querySelectorAll('#groupRulesManagerList .group-rule-card').forEach(card => {
      const button = card.querySelector('[data-edit-group-rule]');
      const rule = (state.groupRules || []).find(item => String(item.id) === String(button?.dataset.editGroupRule || ''));
      if (rule) decorateRuleCard(card, rule, 'counter');
    });
    document.querySelectorAll('#groupSynergyRulesManagerList .group-rule-card').forEach(card => {
      const button = card.querySelector('[data-edit-group-synergy]');
      const rule = (state.comboRules || []).find(item => String(item.id) === String(button?.dataset.editGroupSynergy || ''));
      if (rule) decorateRuleCard(card, rule, 'synergy');
    });
  }

  function installBalancedRuleCards() {
    wrapGlobal('renderGroupManager', '__rnV1367BalancedRuleCards', original => function () {
      const result = original.apply(this, arguments);
      rebuildRuleCards();
      return result;
    });
    wrapGlobal('renderGroupSynergyRules', '__rnV1367BalancedRuleCards', original => function () {
      const result = original.apply(this, arguments);
      rebuildRuleCards();
      return result;
    });
    rebuildRuleCards();
  }

  function installCircularFrameToggle() {
    window.__rnDisableLegacyHeroBorderToggle = true;
    const roleFilters = $('heroRoleFilters');
    if (!roleFilters) return;
    $('hideHeroLabelsBtn')?.remove();
    $('rnHeroIconBorderToggle')?.remove();
    $('rnHeroIconDefault')?.remove();
    $('rnHeroIconAppearanceControls')?.remove();

    const key = 'rnPlaybookHeroIconBorderStyle';
    let circular = false;
    try { circular = localStorage.getItem(key) === 'circular'; } catch (_) {}

    let button = $('rnHeroIconFrameToggle');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.id = 'rnHeroIconFrameToggle';
      button.className = 'btn icon-action rn-hero-icon-frame-toggle';
      button.title = 'Toggle circular / default portrait framing';
      roleFilters.appendChild(button);
    }

    function update() {
      button.textContent = circular ? 'CIRCULAR' : 'DEFAULT';
      button.classList.toggle('active', circular);
      button.setAttribute('aria-pressed', String(circular));
      button.title = circular
        ? 'Circular portrait crop is active. Click to restore the default frame.'
        : 'Default portrait frame is active. Click to use circular crops.';
    }
    button.addEventListener('click', () => {
      circular = !circular;
      try { localStorage.setItem(key, circular ? 'circular' : 'default'); } catch (_) {}
      update();
      window.renderBoard?.();
    });

    wrapGlobal('renderBoardItem', '__rnV1367CircularFrame', original => function (item) {
      const element = original.apply(this, arguments);
      if (item?.type === 'hero' || item?.type === 'ability') {
        element.classList.toggle('hero-icon-circular', circular);
      }
      element.classList.remove('hero-icon-green-border');
      return element;
    });

    if (!$('rn-v1367-circular-frame-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1367-circular-frame-style';
      style.textContent =
        '.rn-hero-icon-frame-toggle{min-width:67px!important;padding:5px 7px!important;font-size:8px!important;border:1px solid #647386!important;background:#303b49!important;color:#c7d3e0!important;white-space:nowrap!important}' +
        '.rn-hero-icon-frame-toggle.active{border-color:#66cba0!important;background:#20533f!important;color:#e2fff1!important;box-shadow:inset 0 0 0 1px #66cba055,0 0 8px #46b98530!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-circular img{object-fit:cover!important;object-position:center!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular{box-sizing:border-box!important;width:58px!important;height:58px!important;min-width:58px!important;min-height:58px!important;padding:0!important;gap:0!important;overflow:hidden!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular img{position:absolute!important;inset:0!important;display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular .board-hero-fallback{top:0!important;left:0!important;right:0!important;height:100%!important;display:grid!important;place-items:center!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-ability-token.hero-icon-circular .skill-icon{overflow:hidden!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-ability-token.hero-icon-circular .skill-icon img{width:100%!important;height:100%!important;object-fit:cover!important;border-radius:50%!important}' +
      'body.playbook-mode .board-item.board-ability-token.board-enemy.hero-icon-circular{border-radius:50%!important;overflow:hidden!important}' +
      'body.playbook-mode .board-item.board-ability-token.board-enemy.hero-icon-circular .skill-icon{border-radius:50%!important;overflow:hidden!important}' +
      'body.playbook-mode .board-item.board-ability-token.board-enemy.hero-icon-circular .skill-icon img,body.playbook-mode .board-item.board-ability-token.board-enemy.hero-icon-circular .skill-icon svg{border-radius:50%!important}';
      document.head.appendChild(style);
    }
    update();
  }

  /* Green Ally mode mirrors the Enemy modifier. It changes existing selected
     or clicked icons and makes newly-added hero/skill items green allies. */
  function installGreenAllyModifier() {
    const roleFilters = $('heroRoleFilters');
    const board = $('playBoard');
    if (!roleFilters || !board) return;
    const key = 'rnPlaybookGreenAllyMode';
    let greenMode = false;
    let suppressGreenResetFromEnemy = false;
    try {
      greenMode = localStorage.getItem(key) === '1' ||
        localStorage.getItem('rnPlaybookHeroIconsGreenBorder') === '1';
    } catch (_) {}

    let button = $('rnGreenAllyPlacementToggle');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.id = 'rnGreenAllyPlacementToggle';
      button.textContent = 'A';
      button.title = 'Ally modifier: mark selected or clicked hero/skill icons green, and place new icons as green allies';
      button.setAttribute('aria-label', 'Ally modifier');
      roleFilters.appendChild(button);
    }
    const enemyButton = $('rnEnemyPlacementToggle');
    if (enemyButton && button.parentElement === roleFilters && button.nextElementSibling !== enemyButton) {
      enemyButton.insertAdjacentElement('beforebegin', button);
    }

    function selectedBoardIds() {
      const state = s();
      const ids = new Set(Array.isArray(state?.selectedBoardItems) ? state.selectedBoardItems : []);
      if (state?.selectedBoardItem) ids.add(state.selectedBoardItem);
      return ids;
    }
    function applyGreenModeToSelection() {
      const ids = selectedBoardIds();
      let changed = false;
      (s()?.playItems || []).forEach(item => {
        if (ids.has(item.id) && (item.type === 'hero' || item.type === 'ability')) {
          if ((item.side !== 'ally' || item.greenBorder !== true)) { item.side = 'ally'; item.greenBorder = true; changed = true; }
        }
      });
      if (changed) {
        window.renderBoard?.();
        window.persist?.();
      }
    }
    function clearGreenModeFromSelection() {
      const ids = selectedBoardIds();
      let changed = false;
      (s()?.playItems || []).forEach(item => {
        if (ids.has(item.id) && (item.type === 'hero' || item.type === 'ability') &&
            item.side === 'ally' && item.greenBorder === true) {
          item.greenBorder = false;
          changed = true;
        }
      });
      if (changed) { window.renderBoard?.(); window.persist?.(); }
    }

    function syncButton() {
      button.setAttribute('aria-pressed', String(greenMode));
      button.classList.toggle('active', greenMode);
      button.textContent = 'A';
      button.title = greenMode
        ? 'Ally modifier is active. New or clicked icons become green allies.'
        : 'Ally modifier: mark selected or clicked hero/skill icons green, and place new icons as green allies';
      button.setAttribute('aria-label', 'Ally modifier');
    }

    if (!button.dataset.rnV1367Bound) {
      button.dataset.rnV1367Bound = '1';
      button.addEventListener('click', () => {
        if (greenMode) {
          greenMode = false;
          clearGreenModeFromSelection();
        } else {
          if (typeof window.__rnEnemyModeActive === 'function' && window.__rnEnemyModeActive() && enemyButton) {
            enemyButton.click();
          }
          greenMode = true;
          applyGreenModeToSelection();
        }
        try { localStorage.setItem(key, greenMode ? '1' : '0'); } catch (_) {}
        syncButton();
        if (greenMode) applyGreenModeToSelection();
        toast(greenMode ? 'Ally modifier enabled' : 'Ally modifier disabled');
      });
    }

    if (enemyButton && !enemyButton.dataset.rnGreenMutualBound) {
      enemyButton.dataset.rnGreenMutualBound = '1';
      enemyButton.addEventListener('click', () => {
        if (suppressGreenResetFromEnemy || !greenMode) return;
        greenMode = false;
        clearGreenModeFromSelection();
        try { localStorage.setItem(key, '0'); } catch (_) {}
        syncButton();
      }, true);
    }

    const originalNewBoardItem = window.newBoardItem;
    if (typeof originalNewBoardItem === 'function' && !originalNewBoardItem.__rnV1367GreenAlly) {
      const wrapped = function (type, extra = {}) {
        const options = {...extra};
        if (greenMode && (type === 'hero' || type === 'ability')) { options.side = 'ally'; options.greenBorder = true; }
        return originalNewBoardItem.call(this, type, options);
      };
      wrapped.__rnV1367GreenAlly = true;
      window.newBoardItem = wrapped;
    }

    if (!board.dataset.rnV1367GreenAllyBound) {
      board.dataset.rnV1367GreenAllyBound = '1';
      board.addEventListener('pointerdown', event => {
        if (!greenMode || event.button !== 0) return;
        const element = event.target.closest?.('.board-item');
        if (!element) return;
        const item = (s()?.playItems || []).find(candidate => String(candidate.id) === String(element.dataset.boardItem));
        if (!item || !['hero','ability'].includes(item.type) || (item.side === 'ally' && item.greenBorder === true)) return;
        item.side = 'ally';
        item.greenBorder = true;
        element.classList.add('board-green');
        element.classList.remove('board-enemy','board-ally');
        const label = element.querySelector('.board-side-label');
        if (label) label.textContent = 'ALLY';
        window.persist?.();
      }, true);
    }

    wrapGlobal('renderBoardItem', '__rnV1367GreenAllyRender', original => function (item) {
      const element = original.apply(this, arguments);
      if (item && (item.type === 'hero' || item.type === 'ability')) {
        element.classList.toggle('board-green', item.side === 'ally' && item.greenBorder === true);
        element.classList.toggle('board-enemy', item.side === 'enemy');
        element.classList.toggle('board-ally', item.side === 'ally');
        if (item.type === 'hero' && item.side === 'ally' && item.greenBorder === true) {
          let label = element.querySelector('.board-side-label');
          if (!label) {
            label = document.createElement('span');
            label.className = 'board-side-label';
            element.appendChild(label);
          }
          label.textContent = 'ALLY';
        }
      }
      return element;
    });

    if (!$('rn-v1367-green-ally-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1367-green-ally-style';
      style.textContent =
        'body.playbook-mode .hero-role-filters #rnGreenAllyPlacementToggle{flex:0 0 22px!important;width:22px!important;min-width:22px!important;max-width:22px!important;height:22px!important;min-height:22px!important;padding:0!important;border-radius:50%!important;display:inline-grid!important;place-items:center!important;font-size:10px!important;font-weight:950!important;line-height:1!important;background:#203a2e!important;border:1px solid #5d9475!important;color:#bcebd0!important}' +
        'body.playbook-mode .hero-role-filters #rnGreenAllyPlacementToggle.active{color:#fff!important;background:linear-gradient(145deg,#2e9b68,#17633f)!important;border-color:#8cf0bd!important;box-shadow:0 0 0 2px #52d18c44,0 0 10px #52d18c66!important}' +
        'body.playbook-mode .board-item.board-green{box-sizing:border-box!important;border:2px solid #52d18c!important;background:#204a38!important;box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important}' +
        'body.playbook-mode .board-item.board-hero.board-green .board-hero-name{color:#e0ffef!important}' +
        'body.playbook-mode .board-item.board-hero.board-green .board-side-label{background:#1f6545!important;border-color:#6adba0!important;color:#e4fff1!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.board-green{border:2px solid #52d18c!important;border-radius:8px!important;background:#1e4838a8!important;box-shadow:0 0 0 1px #1b5139,0 0 10px #52d18c55!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-green{border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.board-enemy.hero-icon-circular{border:2px solid #f05a66!important;border-radius:50%!important;background:#4b2028a8!important;box-shadow:0 0 0 1px #601f2b,0 0 10px #f05a664d!important}' +
        'body.playbook-mode .board-item.board-ability-token.board-green{border:2px solid #52d18c!important;background:#204a38e8!important;box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important}' +
        'body.playbook-mode .board-item.board-ability-token.board-green.icon-only{border:2px solid #52d18c!important;border-radius:7px!important;background:#1e4838a8!important;box-shadow:0 0 0 1px #1b5139,0 0 10px #52d18c55!important}';
      document.head.appendChild(style);
    }

    if (greenMode && typeof window.__rnEnemyModeActive === 'function' &&
        window.__rnEnemyModeActive() && enemyButton) {
      suppressGreenResetFromEnemy = true;
      enemyButton.click();
      suppressGreenResetFromEnemy = false;
      applyGreenModeToSelection();
    }
    syncButton();
    window.__rnGreenAllyModeActive = () => greenMode;
  }

  function installStyles() {
    if ($('rn-v1367-balanced-rule-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1367-balanced-rule-style';
    style.textContent =
      '.rn-rule-representative-editor{margin:8px 0 12px;padding:9px 10px;border:1px solid #465c6d;border-radius:7px;background:#1c2a36}' +
      '.rn-rule-representative-editor[hidden]{display:none!important}' +
      '.rn-rule-representative-editor-heading{margin:0 0 7px;color:#dce8f1;font-size:9px;font-weight:950;letter-spacing:.07em}' +
      '.rn-rule-representative-editor-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}' +
      '.rn-rule-representative-field{display:block;min-width:0;color:#c5d1dc;font-size:9px;font-weight:800}' +
      '.rn-rule-representative-control{display:flex;align-items:center;gap:7px;margin-top:5px;min-width:0}' +
      '.rn-rule-representative-control select{flex:1 1 auto;min-width:0;width:100%}' +
      '.rn-rule-representative-preview{display:block;flex:0 0 36px;width:36px;height:44px;object-fit:cover;object-position:center;border:1px solid #647b91;border-radius:5px;background:#24313e}' +
      '.rn-rule-representative-preview:not([src]){visibility:hidden}' +
      '.group-rules-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr))!important;align-items:stretch!important;gap:9px!important}' +
      '.group-rules-grid .group-rule-card{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;min-width:0!important;height:100%!important;min-height:0!important;padding:10px!important;margin:0!important;gap:9px!important;overflow:hidden!important;border-radius:8px!important}' +
      '.rn-rule-matchup-heading{display:flex;flex-direction:column;gap:7px;width:100%;min-width:0}' +
      '.rn-rule-matchup-sides{display:grid;grid-template-columns:minmax(0,1fr) 22px minmax(0,1fr);align-items:center;gap:5px;width:100%;min-width:0}' +
      '.rn-rule-side{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:5px;min-width:0;width:100%;text-align:center}' +
      '.rn-rule-side-portrait,.rn-rule-side-placeholder{display:grid;place-items:center;width:50px;height:60px;max-width:100%;object-fit:cover;object-position:center;border:1px solid #63798e;border-radius:7px;background:#24313e;color:#cbd8e3;font-size:16px;font-weight:900;box-shadow:0 3px 8px #0004}' +
      '.rn-rule-side-name{display:block;max-width:100%;font-size:10px;font-weight:950;line-height:1.25;color:#f1f5f8;white-space:normal;overflow-wrap:break-word;word-break:normal;text-align:center}' +
      '.rn-rule-side-representative{display:block;max-width:100%;color:#aebdca;font-size:8px;font-weight:750;line-height:1.25;white-space:normal;overflow-wrap:break-word;word-break:normal;text-align:center}' +
      '.rn-rule-matchup-separator{display:flex;align-items:center;justify-content:center;color:#f0d66d;font-size:16px;font-weight:950;line-height:1}' +
      '.rn-rule-matchup-badges{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;min-height:19px}' +
      '.rn-rule-strength-badge,.rn-rule-official-badge,.rn-rule-community-badge{display:inline-flex;align-items:center;justify-content:center;min-height:19px;padding:3px 7px;border-radius:5px;font-size:8px;font-weight:950;line-height:1.2;white-space:nowrap}' +
      '.rn-rule-counter-strength{background:#4c432d;border:1px solid #a88c4e;color:#f7e0a3}' +
      '.rn-rule-synergy-strength{background:#254a3d;border:1px solid #579a78;color:#b9f0d1}' +
      '.rn-rule-official-badge{background:#533a32;border:1px solid #a16e52;color:#ffd7bd}' +
      '.rn-rule-community-badge{background:#303f4c;border:1px solid #64788d;color:#c9d8e6}' +
      '.group-rules-grid .group-rule-detail{min-width:0;flex:1 1 auto;line-height:1.45;overflow-wrap:break-word;word-break:normal}' +
      '.group-rules-grid .group-actions{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:auto!important;padding-top:5px;border-top:1px solid #465360}' +
      '@media(max-width:560px){.rn-rule-representative-editor-grid{grid-template-columns:minmax(0,1fr)}.rn-rule-matchup-sides{grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr)}.rn-rule-side-portrait,.rn-rule-side-placeholder{width:43px;height:54px}}';
    document.head.appendChild(style);
  }

  function install() {
    installRepresentativeRulePersistence();
    installRepresentativeRuleEditors();
    installBalancedRuleCards();
    installCircularFrameToggle();
    installGreenAllyModifier();
    installStyles();
    rebuildRuleCards();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();

  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!$('rnHeroIconFrameToggle')) installCircularFrameToggle();
      if (!$('rnGreenAllyPlacementToggle')) installGreenAllyModifier();
      if (!$('rn-v1367-balanced-rule-style')) installStyles();
      rebuildRuleCards();
    });
  });
  if (document.body) observer.observe(document.body, {childList:true, subtree:true});
})();