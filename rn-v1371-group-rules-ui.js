/* RIVALSNOTEBOOK v13.71: Group Rule preview actions, points labels and form sequence. */
(() => {
  'use strict';
  if (window.__rnV1371GroupRulesLoaded) return;
  window.__rnV1371GroupRulesLoaded = true;
  document.title = String(document.title || '').replace(/v13\.70/i, 'v13.71');

  const $ = id => document.getElementById(id);
  const appState = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return null;
  };
  const layouts = new Map();

  function rememberOriginalLayout(kind, form, fields) {
    let record = layouts.get(kind);
    if (!record) {
      record = [];
      layouts.set(kind, record);
    }
    fields.forEach(element => {
      if (!element || record.some(entry => entry.element === element)) return;
      if (!element.parentNode) return;
      const marker = document.createComment('rn-v1371-original-' + kind + '-' + record.length);
      element.parentNode.insertBefore(marker, element);
      record.push({element, marker});
    });
    return record;
  }

  function restoreOriginalLayout(kind) {
    const record = layouts.get(kind) || [];
    record.forEach(({element,marker}) => {
      if (marker?.parentNode && element?.isConnected) marker.parentNode.insertBefore(element, marker.nextSibling);
    });
  }

  function fieldFor(id) {
    return $(id)?.closest('.field, .icon-select-field') || null;
  }

  function setFieldLabel(id, label) {
    const field = fieldFor(id);
    const labelNode = field?.querySelector('label');
    if (!labelNode) return;
    if (!labelNode.dataset.rnV1371OriginalLabel) labelNode.dataset.rnV1371OriginalLabel = labelNode.textContent;
    labelNode.textContent = label;
  }

  function restoreFieldLabel(id) {
    const labelNode = fieldFor(id)?.querySelector('label');
    if (labelNode?.dataset.rnV1371OriginalLabel) {
      labelNode.textContent = labelNode.dataset.rnV1371OriginalLabel;
    }
  }

  function updateStrengthOptions(kind) {
    if (kind === 'counter') {
      const select = $('counterTier');
      if (select) {
        const labels = {
          hard:'Hard counter · 100 POINTS',
          moderate:'Moderate counter · 70 POINTS',
          soft:'Soft counter · 40 POINTS'
        };
        [...select.options].forEach(option => {
          if (labels[option.value]) option.textContent = labels[option.value];
        });
      }
      setFieldLabel('counterTier', 'Counter Strength');
    } else {
      const select = $('comboStrength');
      if (select) {
        const labels = {
          strong:'Strong · 100 POINTS',
          moderate:'Moderate · 70 POINTS',
          situational:'Situational · 40 POINTS'
        };
        [...select.options].forEach(option => {
          if (labels[option.value]) option.textContent = labels[option.value];
        });
      }
      setFieldLabel('comboStrength', 'Synergy Strength');
    }
  }

  function hideSynergyIconInGroupMode(groupMode) {
    const iconSelect = $('comboIcon');
    const field = iconSelect?.closest('.icon-select-field') || iconSelect?.closest('.field');
    if (!field) return;
    field.hidden = !!groupMode;
    field.style.display = groupMode ? 'none' : '';
    if (groupMode && iconSelect) iconSelect.value = 'sparkles';
  }

  function applyFormLayout(kind) {
    const form = $(kind === 'counter' ? 'counterForm' : 'comboForm');
    const stateNow = appState();
    if (!form || !stateNow) return;
    const isGroupMode = stateNow.rnGroupRuleMode === kind;
    const isOpen = $(kind === 'counter' ? 'counterModal' : 'comboModal')?.classList.contains('open');
    const panel = $(kind === 'counter' ? 'rnCounterRepresentativeEditor' : 'rnSynergyRepresentativeEditor');
    const expansion = $(kind === 'counter' ? 'counterExpansionHelp' : 'comboExpansionHelp');
    const strength = fieldFor(kind === 'counter' ? 'counterTier' : 'comboStrength');
    const reason = fieldFor(kind === 'counter' ? 'counterReason' : 'comboReason');
    const pocket = fieldFor(kind === 'counter' ? 'counterPocketPlay' : 'comboPocketPlay');
    const iconField = kind === 'synergy' ? fieldFor('comboIcon') : null;
    const sourceType = $(kind === 'counter' ? 'counterSourceType' : 'comboSourceType');
    const targetType = $(kind === 'counter' ? 'counterTargetType' : 'comboTargetType');
    const groupSelected = sourceType?.value === 'group' || targetType?.value === 'group';
    const editingId = kind === 'counter' ? stateNow.editingCounterRule : stateNow.editingComboRule;

    if (panel && expansion && panel.parentNode !== form) expansion.insertAdjacentElement('afterend', panel);

    const originals = kind === 'counter'
      ? [strength, pocket, reason]
      : [iconField, pocket, reason, strength];
    rememberOriginalLayout(kind, form, originals);

    if (isGroupMode) {
      if (panel) {
        panel.hidden = false;
        panel.style.display = 'block';
        panel.setAttribute('aria-label', 'Representative Hero Portraits');
      }
      if (expansion && panel && panel.previousElementSibling !== expansion) expansion.insertAdjacentElement('afterend', panel);
      if (panel && strength) panel.insertAdjacentElement('afterend', strength);
      if (strength && reason) strength.insertAdjacentElement('afterend', reason);
      if (reason && pocket) reason.insertAdjacentElement('afterend', pocket);
      if (kind === 'synergy') hideSynergyIconInGroupMode(true);
      setFieldLabel(kind === 'counter' ? 'counterReason' : 'comboReason', 'Description');
      setFieldLabel(kind === 'counter' ? 'counterPocketPlay' : 'comboPocketPlay', 'Pocket Strat (Optional)');
      updateStrengthOptions(kind);
    } else {
      restoreOriginalLayout(kind);
      if (panel) {
        panel.hidden = !groupSelected && !editingId;
        panel.style.display = panel.hidden ? 'none' : 'block';
      }
      if (kind === 'synergy') hideSynergyIconInGroupMode(false);
      restoreFieldLabel(kind === 'counter' ? 'counterReason' : 'comboReason');
      restoreFieldLabel(kind === 'counter' ? 'counterPocketPlay' : 'comboPocketPlay');
      updateStrengthOptions(kind);
    }

    if (isOpen && kind === 'synergy') {
      const official = $('comboOfficial');
      if (official) official.checked = false;
    }
  }

  function applyBothForms() {
    applyFormLayout('counter');
    applyFormLayout('synergy');
  }

  function wrap(name, marker) {
    const original = window[name];
    if (typeof original !== 'function' || original[marker]) return;
    const wrapped = function () {
      const result = original.apply(this, arguments);
      requestAnimationFrame(applyBothForms);
      return result;
    };
    wrapped[marker] = true;
    window[name] = wrapped;
  }

  [
    'openGroupRuleEditor','openComboRuleEditor','openCounterEditor','openComboEditor',
    'syncCounterForm','syncComboForm'
  ].forEach(name => wrap(name, '__rnV1371GroupFormLayout'));

  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('.rn-group-rule-switch')) {
      requestAnimationFrame(() => requestAnimationFrame(applyBothForms));
    }
  }, true);
  document.addEventListener('change', event => {
    if (['counterSourceType','counterTargetType','comboSourceType','comboTargetType'].includes(event.target?.id)) {
      requestAnimationFrame(applyBothForms);
    }
  }, true);

  /* The rule header is a compact, clickable preview. Use a clear VIEW / HIDE
     affordance at the lower-right instead of the detached plus/minus glyph. */
  function installPreviewStyle() {
    if ($('rn-v1371-group-rule-preview-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1371-group-rule-preview-style';
    style.textContent =
      'body.groups-mode .group-rule-expandable{position:relative!important;overflow:hidden!important}' +
      'body.groups-mode .group-rule-expandable>.group-rule-summary{position:relative!important;display:block!important;box-sizing:border-box!important;min-height:150px!important;padding:0 9px 38px!important;list-style:none!important;cursor:pointer!important}' +
      'body.groups-mode .group-rule-expandable>.group-rule-summary::-webkit-details-marker{display:none!important}' +
      'body.groups-mode .group-rule-expandable>.group-rule-summary:after{content:"VIEW"!important;position:absolute!important;right:9px!important;bottom:8px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;min-width:48px!important;height:22px!important;margin:0!important;padding:0 9px!important;border:1px solid #6c8798!important;border-radius:5px!important;background:#263e4d!important;color:#e3edf4!important;font-size:8px!important;font-weight:950!important;letter-spacing:.05em!important;line-height:1!important}' +
      'body.groups-mode .group-rule-expandable[open]>.group-rule-summary:after{content:"HIDE"!important;border-color:#e1c65d!important;background:#4b432e!important;color:#ffe8a0!important}' +
      'body.groups-mode .group-rule-expandable>.group-rule-summary>.rn-rule-matchup-heading{box-sizing:border-box!important;width:100%!important;padding-top:11px!important;padding-bottom:4px!important}' +
      'body.groups-mode .group-rule-expandable .rn-rule-matchup-heading{gap:8px!important}' +
      'body.groups-mode .group-rule-expandable .rn-rule-side{padding-top:4px!important}' +
      'body.groups-mode .group-rule-expandable .rn-rule-side-portrait{margin-top:2px!important}' +
      'body.groups-mode .rn-rule-community-badge{display:none!important}' +
      'body.groups-mode .rn-rule-matchup-badges{gap:5px!important}' +
      'body.groups-mode .rn-rule-counter-strength,body.groups-mode .rn-rule-synergy-strength{letter-spacing:.03em!important}';
    document.head.appendChild(style);
  }

  function syncPreviewDetails() {
    document.querySelectorAll('#groupRulesManagerList details.group-rule-expandable,#groupSynergyRulesManagerList details.group-rule-expandable').forEach(card => {
      const summary = card.querySelector(':scope > summary');
      const heading = card.querySelector('.rn-rule-matchup-heading');
      if (summary && heading && !summary.contains(heading)) summary.prepend(heading);
      if (heading) heading.querySelectorAll('.rn-rule-side-representative').forEach(label => label.remove());
      if (!card.dataset.rnV1371PreviewDefaulted) {
        card.open = false;
        card.dataset.rnV1371PreviewDefaulted = '1';
      }
    });
  }

  function installPreviewToggle() {
    const counter = $('groupRulesManagerList');
    const synergy = $('groupSynergyRulesManagerList');
    if (!counter || !synergy || counter.dataset.rnV1371PreviewInstalled) return;
    counter.dataset.rnV1371PreviewInstalled = '1';
    const observer = new MutationObserver(() => requestAnimationFrame(syncPreviewDetails));
    observer.observe(counter,{childList:true,subtree:true});
    observer.observe(synergy,{childList:true,subtree:true});
    syncPreviewDetails();
  }

  function install() {
    applyBothForms();
    installPreviewStyle();
    installPreviewToggle();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();

  let tries = 0;
  function lateInstall() {
    applyBothForms();
    installPreviewStyle();
    installPreviewToggle();
    if ((!$('rnCounterRepresentativeEditor') || !$('rnSynergyRepresentativeEditor') ||
         !$('groupRulesManagerList') || !$('groupSynergyRulesManagerList')) && tries++ < 25) {
      setTimeout(lateInstall,160);
    }
  }
  setTimeout(lateInstall,220);
})();

/* Load the v13.73 final interaction fixes after all earlier Playbook / Groups patches. */
(() => {
  if (window.__rnV1373FinalPolishLoader) return;
  window.__rnV1373FinalPolishLoader = true;
  setTimeout(() => {
    const script = document.createElement('script');
    script.src = './rn-v1372-final-polish.js?v=1375';
    script.async = false;
    script.onerror = () => console.error('RIVALSNOTEBOOK v13.73 final polish could not be loaded.');
    document.head.appendChild(script);
  }, 260);
})();