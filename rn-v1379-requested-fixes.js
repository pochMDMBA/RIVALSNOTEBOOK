/* RIVALSNOTEBOOK v13.79: logo-sized skill tokens and reliable Hero Group selection. */
(() => {
  'use strict';
  if (window.__rnV1379RequestedFixesLoaded) return;
  window.__rnV1379RequestedFixesLoaded = true;

  const $ = id => document.getElementById(id);
  const appState = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  };

  function installLogoOnlySkillBounds() {
    if (!$('rn-v1379-logo-only-skill-bounds-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1379-logo-only-skill-bounds-style';
      style.textContent =
        'body.playbook-mode .board-item.board-ability-token.icon-only,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only.board-green,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only.board-enemy{' +
          'box-sizing:border-box!important;display:grid!important;place-items:center!important;' +
          'width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;' +
          'max-width:36px!important;max-height:36px!important;padding:0!important;gap:0!important;' +
          'overflow:visible!important;border:0!important;border-radius:50%!important;' +
          'background:transparent!important;box-shadow:none!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .skill-icon{' +
          'box-sizing:border-box!important;display:grid!important;place-items:center!important;' +
          'flex:0 0 36px!important;width:36px!important;height:36px!important;' +
          'min-width:36px!important;min-height:36px!important;max-width:36px!important;max-height:36px!important;' +
          'margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;' +
          'overflow:hidden!important;background:transparent!important;filter:drop-shadow(0 2px 3px #0009)!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .skill-icon img,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .skill-icon svg{' +
          'display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;' +
          'object-fit:cover!important;border-radius:50%!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only.board-green .skill-icon{' +
          'border:2px solid #52d18c!important;background:#204a38e8!important;' +
          'box-shadow:0 0 0 1px #17492f,0 3px 12px #0009!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only.board-enemy .skill-icon{' +
          'border:2px solid #f05a66!important;background:#4b2028e8!important;' +
          'box-shadow:0 0 0 1px #601f2b,0 3px 12px #0009!important;' +
        '}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .ability-token-key,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .ability-token-name,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .ability-token-hero,' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .board-item-selected-label{' +
          'display:none!important;' +
        '}';
      document.head.appendChild(style);
    }

    /* Some earlier ally/enemy handlers wrote the border inline on the entire
       token. Remove those overrides so the new CSS can frame only .skill-icon. */
    const rootProperties = [
      'width','height','min-width','min-height','max-width','max-height',
      'padding','border','border-radius','background','background-color','box-shadow'
    ];
    function normalizeToken(element) {
      if (!element?.matches?.('.board-item.board-ability-token.icon-only')) return;
      rootProperties.forEach(property => {
        if (element.style.getPropertyValue(property)) element.style.removeProperty(property);
      });
      const logo = element.querySelector('.skill-icon');
      if (logo) {
        ['border','background','background-color','box-shadow'].forEach(property => {
          if (logo.style.getPropertyValue(property)) logo.style.removeProperty(property);
        });
      }
    }
    function normalizeAll() {
      document.querySelectorAll('#playBoardStage .board-item.board-ability-token.icon-only')
        .forEach(normalizeToken);
    }

    let frameQueued = false;
    function scheduleNormalize() {
      if (frameQueued) return;
      frameQueued = true;
      requestAnimationFrame(() => {
        frameQueued = false;
        normalizeAll();
      });
    }

    ['renderBoard','__rnRenderBoard'].forEach(name => {
      const original = window[name];
      const marker = '__rnV1379LogoBounds';
      if (typeof original !== 'function' || original[marker]) return;
      const wrapped = function () {
        const result = original.apply(this, arguments);
        scheduleNormalize();
        return result;
      };
      wrapped[marker] = true;
      window[name] = wrapped;
    });

    const stage = $('playBoardStage');
    if (stage && !stage.dataset.rnV1379LogoObserver) {
      stage.dataset.rnV1379LogoObserver = '1';
      const observer = new MutationObserver(scheduleNormalize);
      observer.observe(stage, {
        childList:true, subtree:true, attributes:true,
        attributeFilter:['class','style']
      });
    }
    normalizeAll();
    scheduleNormalize();
  }

  function installReliableGroupSelection() {
    function findOption(event) {
      const target = event.target instanceof Element ? event.target : event.target?.parentElement;
      return target?.closest?.('.rn-group-select-option[data-group-select]') || null;
    }

    function chooseGroup(event) {
      const optionButton = findOption(event);
      if (!optionButton) return false;

      const wrapper = optionButton.closest('.rn-group-select-picker');
      const selectId = String(wrapper?.dataset?.forSelect || '');
      const select = selectId ? $(selectId) : null;
      const current = appState();
      const groupId = String(optionButton.dataset.groupSelect || '');
      const group = (Array.isArray(current?.groups) ? current.groups : [])
        .find(item => String(item?.id ?? '') === groupId);
      if (!wrapper || !select || !group || !groupId) return false;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      let nativeOption = Array.from(select.options || [])
        .find(item => String(item.value) === groupId);
      if (!nativeOption) {
        nativeOption = document.createElement('option');
        nativeOption.value = groupId;
        nativeOption.textContent = String(group.name || 'Untitled Group');
        select.appendChild(nativeOption);
      }

      select.disabled = false;
      select.value = groupId;
      select.dispatchEvent(new Event('change', {bubbles:true}));

      wrapper.classList.remove('open');
      wrapper.querySelector('.rn-group-select-trigger')?.setAttribute('aria-expanded', 'false');
      wrapper.__rnSync?.();
      requestAnimationFrame(() => wrapper.__rnSync?.());
      return true;
    }

    if (document.documentElement.dataset.rnV1379GroupSelection !== '1') {
      document.documentElement.dataset.rnV1379GroupSelection = '1';
      document.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        chooseGroup(event);
      }, true);
      document.addEventListener('click', event => {
        chooseGroup(event);
      }, true);
    }
  }

  installLogoOnlySkillBounds();
  installReliableGroupSelection();
})();