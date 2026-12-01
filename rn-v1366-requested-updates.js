/* RIVALSNOTEBOOK v13.66: group selectors, team-up filter, representative heroes and icon styling. */
(() => {
  'use strict';
  if (window.__rnV1366RequestedUpdatesLoaded) return;
  window.__rnV1366RequestedUpdatesLoaded = true;

  const $ = id => document.getElementById(id);
  const appState = () => {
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
  const groupList = () => {
    const s = appState();
    return Array.isArray(s?.groups) ? s.groups : [];
  };

  function wrapGlobal(name, marker, build) {
    const original = window[name];
    if (typeof original !== 'function' || original[marker]) return;
    const wrapped = build(original);
    wrapped[marker] = true;
    wrapped.__rnV1366Original = original;
    window[name] = wrapped;
  }

  function fillGroupSelect(id, requestedValue) {
    const select = $(id);
    if (!select) return;
    const groups = groupList().slice().sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );
    const previous = String(requestedValue || select.value || '');
    const signature = groups.map(group =>
      String(group.id) + '|' + String(group.name || '') + '|' +
      (Array.isArray(group.members) ? group.members.length : 0)
    ).join('||');
    if (select.dataset.rnV1366OptionsSignature !== signature) {
      select.replaceChildren();

      const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = groups.length ? 'Select Hero Group…' : 'No Hero Groups available';
      placeholder.disabled = !groups.length;
      placeholder.selected = true;
      select.appendChild(placeholder);

      groups.forEach(group => {
        const option = document.createElement('option');
        option.value = String(group.id);
        option.textContent = String(group.name || 'Untitled Group') + ' · ' +
          (Array.isArray(group.members) ? group.members.length : 0) + ' heroes';
        select.appendChild(option);
      });
      select.dataset.rnV1366OptionsSignature = signature;
    }

    if (previous && groups.some(group => String(group.id) === previous)) select.value = previous;
    else select.value = '';
    select.hidden = false;
    select.removeAttribute('hidden');
    select.style.setProperty('display', 'block', 'important');
    select.style.setProperty('visibility', 'visible', 'important');
    select.style.setProperty('width', '100%', 'important');
    select.disabled = groups.length === 0;
  }

  function setGroupSide(typeId, wrapperId, selectId) {
    const type = $(typeId);
    const wrapper = $(wrapperId);
    const group = $(selectId);
    if (!type || !wrapper || !group) return;
    const active = type.value === 'group';
    if (active) {
      wrapper.classList.remove('hidden');
      wrapper.hidden = false;
      wrapper.style.setProperty('display', 'flex', 'important');
      fillGroupSelect(selectId);
    } else {
      wrapper.classList.add('hidden');
      wrapper.hidden = true;
      wrapper.style.removeProperty('display');
    }
  }

  function refreshGroupFormControls() {
    setGroupSide('counterSourceType', 'counterSourceGroupWrap', 'counterSourceGroup');
    setGroupSide('counterTargetType', 'counterTargetGroupWrap', 'counterTargetGroup');
    setGroupSide('comboSourceType', 'comboGroupAWrap', 'comboGroupA');
    setGroupSide('comboTargetType', 'comboGroupBWrap', 'comboGroupB');
  }

  function installGroupSelectFix() {
    wrapGlobal('populateGroupSelect', '__rnV1366VisibleGroupOptions', original => function (id, selected) {
      const result = original.apply(this, arguments);
      fillGroupSelect(id, selected);
      return result;
    });
    wrapGlobal('syncCounterForm', '__rnV1366VisibleGroupOptions', original => function () {
      const result = original.apply(this, arguments);
      refreshGroupFormControls();
      return result;
    });
    wrapGlobal('syncComboForm', '__rnV1366VisibleGroupOptions', original => function () {
      const result = original.apply(this, arguments);
      refreshGroupFormControls();
      return result;
    });

    ['openCounterEditor','openGroupRuleEditor','openIndividualFromGroup',
      'openComboEditor','openComboRuleEditor'].forEach(name => {
      wrapGlobal(name, '__rnV1366GroupRefresh', original => function () {
        const result = original.apply(this, arguments);
        refreshGroupFormControls();
        return result;
      });
    });

    document.addEventListener('change', event => {
      const target = event.target;
      if (!target || ![
        'counterSourceType','counterTargetType','comboSourceType','comboTargetType'
      ].includes(target.id)) return;
      requestAnimationFrame(refreshGroupFormControls);
    });
    refreshGroupFormControls();
  }

  function removeOfficialEditorCheckbox() {
    const input = $('comboOfficial');
    if (!input) return;
    const field = input.closest('.field');
    if (field) field.replaceWith(input);
    input.type = 'checkbox';
    input.checked = false;
    input.hidden = true;
    input.setAttribute('aria-hidden', 'true');
    input.style.setProperty('display', 'none', 'important');
  }

  function installOfficialSynergyFilter() {
    const actions = document.querySelector('#synergiesPage .rn-synergy-content-toolbar-actions');
    if (!actions) return;
    document.querySelectorAll('.rn-official-teamup-toggle').forEach(node => node.remove());

    let control = $('rnIncludeOfficialTeamups');
    if (!control) {
      const label = document.createElement('label');
      label.className = 'rn-include-official-teamups';
      label.htmlFor = 'rnIncludeOfficialTeamups';
      label.innerHTML =
        '<input type="checkbox" id="rnIncludeOfficialTeamups">' +
        '<span>Include Official Team-Ups</span>';
      const groupControl = actions.querySelector('.rn-include-group-rules');
      if (groupControl) groupControl.insertAdjacentElement('afterend', label);
      else actions.prepend(label);
      control = $('rnIncludeOfficialTeamups');
    }

    let showOfficial = true;
    try {
      const stored = localStorage.getItem('rnIncludeOfficialTeamups');
      if (stored !== null) showOfficial = stored !== '0';
    } catch (_) {}
    control.checked = showOfficial;

    if (!control.dataset.rnV1366Bound) {
      control.dataset.rnV1366Bound = '1';
      control.addEventListener('change', () => {
        try {
          localStorage.setItem('rnIncludeOfficialTeamups', control.checked ? '1' : '0');
        } catch (_) {}
        window.renderComboResults?.();
      });
    }
  }

  function installOfficialRenderFilter() {
    wrapGlobal('renderComboCards', '__rnV1366OfficialFilter', original => function (combos, containerId, label) {
      let items = combos;
      if (containerId === 'comboResults' && $('rnIncludeOfficialTeamups')?.checked === false) {
        items = (Array.isArray(combos) ? combos : []).filter(item =>
          item?.official !== true && item?.official !== 'true' && item?.isOfficial !== true &&
          item?.officialTeamUp !== true
        );
      }
      return original.call(this, items, containerId, label);
    });
  }

  function ensureGroupRepresentative(group) {
    if (!group || !Array.isArray(group.members)) return false;
    const current = String(group.representativeHero || '');
    if (current && group.members.includes(current)) return false;
    group.representativeHero = group.members[0] || '';
    return true;
  }

  function installGroupModel() {
    wrapGlobal('normalizeGroups', '__rnV1366RepresentativeHero', original => function (list) {
      const normalized = original.apply(this, arguments);
      const raw = Array.isArray(list) ? list : [];
      normalized.forEach(group => {
        const source = raw.find(item => String(item?.id || '') === String(group.id));
        const requested = String(source?.representativeHero || group.representativeHero || '');
        group.representativeHero = group.members.includes(requested)
          ? requested
          : (group.members[0] || '');
      });
      return normalized;
    });

    let changed = false;
    groupList().forEach(group => { if (ensureGroupRepresentative(group)) changed = true; });
    if (changed) window.persist?.();
  }

  function installRepresentativeHeroField() {
    const icon = $('groupIcon');
    const form = $('groupForm');
    if (!icon || !form) return;

    const iconField = icon.closest('.field');
    if (iconField) iconField.style.setProperty('display', 'none', 'important');

    let field = $('groupRepresentativeHero')?.closest('.field');
    if (!field) {
      field = document.createElement('div');
      field.className = 'field rn-group-representative-field';
      field.innerHTML =
        '<label for="groupRepresentativeHero">Representative Hero</label>' +
        '<select id="groupRepresentativeHero" aria-label="Representative Hero"></select>';
      if (iconField?.parentElement) iconField.insertAdjacentElement('afterend', field);
      else form.prepend(field);
    }

    function populateRepresentativeSelect() {
      const select = $('groupRepresentativeHero');
      if (!select) return;
      const s = appState();
      const draft = Array.isArray(s?.groupMemberDraft) ? s.groupMemberDraft : [];
      const group = groupList().find(item => String(item.id) === String(s?.editingGroup || ''));
      const remembered = String(select.value || group?.representativeHero || '');
      select.replaceChildren();

      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = draft.length ? 'Choose representative hero…' : 'Add group members first';
      select.appendChild(placeholder);

      draft.forEach(name => {
        const option = document.createElement('option');
        option.value = String(name);
        const record = heroRecord(name);
        option.textContent = String(name) + (record?.role ? ' · ' + record.role : '');
        select.appendChild(option);
      });

      const next = draft.includes(remembered) ? remembered :
        (draft.includes(group?.representativeHero) ? group.representativeHero : (draft[0] || ''));
      select.value = next;
      select.disabled = draft.length === 0;
    }

    wrapGlobal('renderGroupMembers', '__rnV1366RepresentativeHero', original => function () {
      const result = original.apply(this, arguments);
      populateRepresentativeSelect();
      return result;
    });
    wrapGlobal('openGroupForm', '__rnV1366RepresentativeHero', original => function () {
      const result = original.apply(this, arguments);
      populateRepresentativeSelect();
      return result;
    });

    document.addEventListener('submit', event => {
      const formTarget = event.target;
      if (!formTarget || formTarget.id !== 'groupForm') return;
      const s = appState();
      if (!s) return;
      const editingId = String(s.editingGroup || '');
      const name = String($('groupName')?.value || '').trim();
      const representative = String($('groupRepresentativeHero')?.value || '');
      setTimeout(() => {
        const groups = groupList();
        const group = editingId
          ? groups.find(item => String(item.id) === editingId)
          : [...groups].reverse().find(item => String(item.name || '').trim() === name);
        if (!group) return;
        group.representativeHero = group.members.includes(representative)
          ? representative
          : (group.members[0] || '');
        window.persist?.();
        window.renderGroupManager?.();
      }, 0);
    }, true);

    populateRepresentativeSelect();
  }

  function representativeForGroup(group) {
    if (!group) return null;
    const name = group.members?.includes(group.representativeHero)
      ? group.representativeHero
      : (group.members?.[0] || '');
    return heroRecord(name);
  }

  function decorateGroupCards() {
    document.querySelectorAll('#groupManagerList .group-manage-card[data-drop-group]').forEach(card => {
      const group = groupList().find(item => String(item.id) === String(card.dataset.dropGroup));
      if (!group) return;
      const record = representativeForGroup(group);
      const current = card.querySelector('.group-icon-view,.rn-group-card-portrait');
      if (!record?.img) {
        if (current?.classList.contains('group-icon-view')) current.remove();
        return;
      }
      if (current?.classList.contains('rn-group-card-portrait') &&
          current.dataset.heroName === record.name) return;

      const portrait = document.createElement('img');
      portrait.className = 'rn-group-card-portrait';
      portrait.src = record.img;
      portrait.alt = record.name;
      portrait.title = 'Representative hero: ' + record.name;
      portrait.dataset.heroName = record.name;
      portrait.loading = 'lazy';
      portrait.onerror = () => portrait.classList.add('image-missing');
      if (current) current.replaceWith(portrait);
      else card.querySelector('.group-manage-title-wrap')?.prepend(portrait);
    });
  }

  function installRepresentativeGroupVisuals() {
    wrapGlobal('selectorVisual', '__rnV1366RepresentativeHero', original => function (type, value) {
      let name = '';
      if (type === 'hero') name = String(value || '');
      else {
        const group = groupList().find(item => String(item.id) === String(value));
        name = group?.members?.includes(group?.representativeHero)
          ? group.representativeHero
          : (group?.members?.[0] || '');
      }
      const record = heroRecord(name);
      const group = type === 'group' ? groupList().find(item => String(item.id) === String(value)) : null;
      const label = type === 'hero' ? name : (group?.name || 'Deleted group');
      if (!record?.img) return original.apply(this, arguments);
      return '<span class="rn-group-side-visual" title="' + esc(label) + '">' +
        '<img loading="lazy" src="' + esc(record.img) + '" alt="' + esc(name) + '">' +
        '<span>' + esc(label) + '</span></span>';
    });

    wrapGlobal('renderGroupManager', '__rnV1366RepresentativeHero', original => function () {
      const result = original.apply(this, arguments);
      decorateGroupCards();
      refreshGroupFormControls();
      return result;
    });
    decorateGroupCards();
  }

  function installHeroIconAppearanceControls() {
    const heroToggle = $('hideHeroLabelsBtn');
    if (!heroToggle) return;

    $('rnHeroIconBorderToggle')?.remove();
    let controls = $('rnHeroIconAppearanceControls');
    if (!controls) {
      controls = document.createElement('div');
      controls.id = 'rnHeroIconAppearanceControls';
      controls.className = 'rn-hero-icon-appearance-controls';
      controls.innerHTML =
        '<button type="button" class="btn icon-action" id="rnHeroIconDefault" aria-pressed="true">DEFAULT</button>' +
        '<button type="button" class="btn icon-action" id="rnHeroIconCircular" aria-pressed="false">CIRCULAR</button>' +
        '<button type="button" class="btn icon-action" id="rnHeroIconGreenBorder" aria-pressed="false">GREEN BORDER</button>';
      heroToggle.insertAdjacentElement('afterend', controls);
    }

    let frame = 'default';
    let greenBorder = false;
    try {
      frame = localStorage.getItem('rnPlaybookHeroIconBorderStyle') === 'circular' ? 'circular' : 'default';
      greenBorder = localStorage.getItem('rnPlaybookHeroIconsGreenBorder') === '1';
    } catch (_) {}

    function iconOnly() {
      return heroToggle.getAttribute('aria-pressed') === 'true' ||
        String(heroToggle.textContent || '').trim().toUpperCase() === 'HERO ICONS ONLY';
    }

    function update() {
      const active = iconOnly();
      const defaultButton = $('rnHeroIconDefault');
      const circularButton = $('rnHeroIconCircular');
      const greenButton = $('rnHeroIconGreenBorder');
      [[defaultButton, frame === 'default'], [circularButton, frame === 'circular'], [greenButton, greenBorder]]
        .forEach(([button, selected]) => {
          if (!button) return;
          button.classList.toggle('active', selected);
          button.setAttribute('aria-pressed', String(selected));
          button.disabled = !active;
        });
      controls.classList.toggle('rn-hero-icon-controls-disabled', !active);
    }

    function saveAndRender() {
      try {
        localStorage.setItem('rnPlaybookHeroIconBorderStyle', frame);
        localStorage.setItem('rnPlaybookHeroIconsGreenBorder', greenBorder ? '1' : '0');
      } catch (_) {}
      update();
      window.renderBoard?.();
    }

    $('rnHeroIconDefault')?.addEventListener('click', () => {
      frame = 'default';
      saveAndRender();
    });
    $('rnHeroIconCircular')?.addEventListener('click', () => {
      frame = 'circular';
      saveAndRender();
    });
    $('rnHeroIconGreenBorder')?.addEventListener('click', () => {
      greenBorder = !greenBorder;
      saveAndRender();
    });
    heroToggle.addEventListener('click', () => requestAnimationFrame(update));

    wrapGlobal('renderBoardItem', '__rnV1366HeroAppearance', original => function (item) {
      const element = original.apply(this, arguments);
      if (item?.type === 'hero') {
        element.classList.toggle('hero-icon-circular', iconOnly() && frame === 'circular');
        element.classList.toggle('hero-icon-green-border', iconOnly() && greenBorder && item.side === 'ally');
      }
      return element;
    });

    if (!$('rn-v1366-hero-appearance-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1366-hero-appearance-style';
      style.textContent =
        '.rn-hero-icon-appearance-controls{display:inline-flex;align-items:center;gap:4px;margin-left:5px;flex-wrap:wrap}' +
        '.rn-hero-icon-appearance-controls .btn{min-width:64px;padding:5px 7px;font-size:8px;border:1px solid #647386;background:#303b49;color:#c7d3e0}' +
        '.rn-hero-icon-appearance-controls .btn.active{border-color:#66cba0;background:#20533f;color:#e2fff1;box-shadow:inset 0 0 0 1px #66cba055,0 0 8px #46b98530}' +
        '.rn-hero-icon-appearance-controls .btn:disabled{opacity:.56;cursor:not-allowed}' +
        '.rn-hero-icon-controls-disabled .btn.active{opacity:.7}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular{box-sizing:border-box!important;width:58px!important;height:58px!important;min-width:58px!important;min-height:58px!important;padding:0!important;gap:0!important;overflow:hidden!important;border:2px solid #d4bd64!important;border-radius:50%!important;background:#202a35!important;box-shadow:0 3px 10px #0009!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular img{position:absolute!important;inset:0!important;display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular .board-hero-fallback{top:0!important;left:0!important;right:0!important;height:100%!important;display:grid!important;place-items:center!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-enemy{border:2px solid #f05a66!important;border-radius:50%!important;background:#4b2028a8!important;box-shadow:0 0 0 1px #601f2b,0 0 10px #f05a664d!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-ally{border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-green-border{border:2px solid #52d18c!important;box-shadow:0 0 0 1px #1b5139,0 3px 12px #0009!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-green-border{border-radius:8px!important;background:#1e4838a8!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-ally.hero-icon-green-border{border-radius:50%!important;border-color:#52d18c!important;box-shadow:0 0 0 1px #1b5139,0 0 10px #52d18c55!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-only.hero-icon-circular.board-enemy img{border-radius:50%!important}';
      document.head.appendChild(style);
    }

    update();
  }

  function installStyles() {
    if ($('rn-v1366-layout-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1366-layout-style';
    style.textContent =
      '.rn-official-teamup-toggle{display:none!important}' +
      '#synergiesPage .rn-include-official-teamups{display:inline-flex;align-items:center;gap:5px;flex:0 1 auto;min-width:0;color:#bdc9d5;font-size:9px;font-weight:750;line-height:1.25;white-space:nowrap;cursor:pointer}' +
      '#synergiesPage .rn-include-official-teamups input{width:13px;height:13px;margin:0;flex:0 0 13px;accent-color:#7dbb91;cursor:pointer}' +
      '#synergiesPage .rn-synergy-content-toolbar-actions{gap:8px}' +
      '#counterForm .matchup-side .field select,#comboForm .matchup-side .field select{display:block!important;visibility:visible!important;width:100%!important;min-width:0!important;min-height:36px!important;opacity:1!important}' +
      '#counterSourceGroupWrap,#counterTargetGroupWrap,#comboGroupAWrap,#comboGroupBWrap{min-width:0}' +
      '.rn-group-representative-field select{width:100%;min-width:0}' +
      '.group-manager-list{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))!important;align-items:stretch!important;gap:10px!important}' +
      '.group-manage-card{height:100%;min-height:205px;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:10px!important;border-radius:8px!important;padding:11px!important}' +
      '.group-manage-top{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;align-items:center!important;gap:10px!important}' +
      '.group-manage-title-wrap{display:grid!important;grid-template-columns:64px minmax(0,1fr)!important;align-items:center!important;gap:10px!important}' +
      '.rn-group-card-portrait{display:block;width:64px;height:78px;object-fit:cover;object-position:center;border:1px solid #75869a;border-radius:7px;background:#222d39;box-shadow:0 3px 8px #0005}' +
      '.rn-group-card-portrait.image-missing{visibility:hidden}' +
      '.group-manage-card .group-actions{display:grid!important;grid-template-columns:1fr!important;gap:6px!important;min-width:66px!important;align-self:center!important}' +
      '.group-manage-card .group-actions .edit-btn{width:100%!important;min-width:66px!important;min-height:26px!important;text-align:center!important}' +
      '.group-manage-card .group-roles{flex:1;justify-content:flex-start;border-top:1px solid #4a5665;padding-top:7px}' +
      '.group-manage-card .group-role-row{grid-template-columns:76px minmax(0,1fr)!important;align-items:center!important}' +
      '.rn-group-side-visual{display:inline-flex;align-items:center;gap:5px;max-width:100%;min-width:0;padding:2px 5px;border:1px solid #556779;border-radius:6px;background:#263440;vertical-align:middle;color:#e2eaf2}' +
      '.rn-group-side-visual img{display:block;width:28px;height:36px;flex:0 0 28px;object-fit:cover;object-position:center;border-radius:4px;border:1px solid #71859b}' +
      '.rn-group-side-visual span{min-width:0;overflow-wrap:anywhere}' +
      '.group-rule-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px;line-height:1.5}' +
      '@media(max-width:540px){.group-manage-top{grid-template-columns:minmax(0,1fr)!important}.group-manage-card .group-actions{grid-template-columns:1fr 1fr!important}.group-manager-list{grid-template-columns:1fr!important}}';
    document.head.appendChild(style);
  }

  function install() {
    removeOfficialEditorCheckbox();
    installGroupModel();
    installGroupSelectFix();
    installRepresentativeHeroField();
    installRepresentativeGroupVisuals();
    installOfficialRenderFilter();
    installOfficialSynergyFilter();
    installHeroIconAppearanceControls();
    installStyles();
    refreshGroupFormControls();
    window.renderComboResults?.();
    window.renderGroupManager?.();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, {once:true});
  } else {
    install();
  }

  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      removeOfficialEditorCheckbox();
      installOfficialSynergyFilter();
      installStyles();
      installRepresentativeHeroField();
      decorateGroupCards();
      refreshGroupFormControls();
    });
  });
  if (document.body) observer.observe(document.body, {childList:true, subtree:true});
})();