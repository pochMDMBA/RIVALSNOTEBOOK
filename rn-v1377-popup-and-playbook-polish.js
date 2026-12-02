/* RIVALSNOTEBOOK v13.77 popup and Playbook cleanup. */
(() => {
  'use strict';
  if (window.__rnV1377PopupAndPlaybookCleanup) return;
  window.__rnV1377PopupAndPlaybookCleanup = true;
  const $ = id => document.getElementById(id);


  function appState() {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  }

  function installPermanentCircularIcons() {
    if (!window.__rnV1378PermanentCircularIcons) {
      window.__rnV1378PermanentCircularIcons = true;
      const original = window.renderBoardItem;
      if (typeof original === 'function' && !original.__rnV1378CircularIcons) {
        const wrapped = function (item) {
          const element = original.apply(this, arguments);
          if (item?.type === 'hero' || item?.type === 'ability') {
            element.classList.add('hero-icon-circular');
          }
          return element;
        };
        wrapped.__rnV1378CircularIcons = true;
        window.renderBoardItem = wrapped;
      }
    }
    document.querySelectorAll('.board-item.board-hero,.board-item.board-ability-token')
      .forEach(element => element.classList.add('hero-icon-circular'));
    if (!$('rn-v1378-circular-icon-style')) {
      const style = document.createElement('style');
      style.id = 'rn-v1378-circular-icon-style';
      style.textContent =
        '#rnHeroIconFrameToggle{display:none!important;visibility:hidden!important;pointer-events:none!important}' +
        'body.playbook-mode .board-item.board-hero.hero-icon-circular img{border-radius:50%!important;object-fit:cover!important;object-position:center!important}' +
        'body.playbook-mode .board-item.board-ability-token.hero-icon-circular .skill-icon{border-radius:50%!important;overflow:hidden!important}' +
        'body.playbook-mode .board-item.board-ability-token.hero-icon-circular .skill-icon img,body.playbook-mode .board-item.board-ability-token.hero-icon-circular .skill-icon svg{border-radius:50%!important;object-fit:cover!important}';
      document.head.appendChild(style);
    }
    window.renderBoard?.();
  }

  function installGroupsOnlyRepresentativeDropdown() {
    function makeDetails(panel) {
      if (!panel || panel.tagName.toLowerCase() === 'details') return panel;
      const details = document.createElement('details');
      details.id = panel.id;
      details.className = panel.className;
      details.dataset.rnV1378PortraitDropdown = '1';
      const summary = document.createElement('summary');
      summary.className = 'rn-rule-representative-editor-summary';
      summary.textContent = 'Representative Hero Portraits';
      details.appendChild(summary);
      [...panel.children].forEach(child => {
        if (child.classList.contains('rn-rule-representative-editor-heading')) {
          child.remove();
        } else {
          details.appendChild(child);
        }
      });
      panel.replaceWith(details);
      return details;
    }

    function sync() {
      const current = appState();
      const inGroupsTab = current?.activePage === 'groupsPage';
      [
        {id:'rnCounterRepresentativeEditor',mode:'counter',editKey:'editingCounterRule'},
        {id:'rnSynergyRepresentativeEditor',mode:'synergy',editKey:'editingComboRule'}
      ].forEach(config => {
        const existing = $(config.id);
        if (!existing) return;
        const panel = makeDetails(existing);
        const show = inGroupsTab &&
          (current?.rnGroupRuleMode === config.mode || !!current?.[config.editKey]);
        if (panel.hidden !== !show) panel.hidden = !show;
        if (panel.style.display !== (show ? 'block' : 'none')) {
          panel.style.display = show ? 'block' : 'none';
        }
        if (!show && panel.open) panel.open = false;
        if (show && !panel.classList.contains('rn-v1378-dropdown-themed')) {
          panel.classList.add('rn-v1378-dropdown-themed');
        }
      });
    }

    sync();
    const observer = new MutationObserver(sync);
    ['counterModal','comboModal'].forEach(id => {
      const modal = $(id);
      if (modal) observer.observe(modal, {
        childList:true,subtree:true,attributes:true,
        attributeFilter:['class','hidden','style']
      });
    });
    document.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('.page-tab')) {
        requestAnimationFrame(sync);
      }
    }, true);
    ['counterSourceType','counterTargetType','comboSourceType','comboTargetType'].forEach(id => {
      $(id)?.addEventListener('change', () => requestAnimationFrame(sync));
    });
  }

  function installStyles() {
    if ($('rn-v1377-popup-cleanup-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1377-popup-cleanup-style';
    style.textContent =
      '#counterModal .rn-v1377-popup-hidden,#comboModal .rn-v1377-popup-hidden{display:none!important;visibility:hidden!important}' +
      '#counterModal .rn-group-hero-native,#comboModal .rn-group-hero-native{display:none!important}' +
      '#counterModal .rn-group-hero-picker,#comboModal .rn-group-hero-picker{display:block!important;visibility:visible!important}' +
      'body.playbook-mode .rn-live-layer-controls #rnV1369MoveDown{white-space:nowrap!important;font-size:7px!important;line-height:1!important;padding-left:3px!important;padding-right:3px!important;min-width:0!important;flex:1 1 0!important}';
    document.head.appendChild(style);

    // Keep ability-token geometry identical when labels are hidden or shown.
    if (!$('rn-v1378-stable-skill-token-layout')) {
      const layout = document.createElement('style');
      layout.id = 'rn-v1378-stable-skill-token-layout';
      layout.textContent =
        'body.playbook-mode .board-item.board-ability-token{box-sizing:border-box!important;width:82px!important;height:78px!important;min-height:78px!important;padding:5px 4px!important;gap:3px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:flex-start!important;overflow:hidden!important}' +
        'body.playbook-mode .board-item.board-ability-token .skill-icon{box-sizing:border-box!important;flex:0 0 31px!important;width:31px!important;height:31px!important;min-width:31px!important;min-height:31px!important;margin:0 auto!important;padding:0!important;border-radius:50%!important;overflow:hidden!important}' +
        'body.playbook-mode .board-item.board-ability-token .skill-icon img,body.playbook-mode .board-item.board-ability-token .skill-icon svg{display:block!important;width:100%!important;height:100%!important;object-fit:cover!important;border-radius:50%!important}' +
        'body.playbook-mode .board-item.board-ability-token .ability-token-key{flex:0 0 8px!important;width:100%!important;height:8px!important;min-height:8px!important;margin:0!important;line-height:8px!important;text-align:center!important;white-space:nowrap!important}' +
        'body.playbook-mode .board-item.board-ability-token .ability-token-name{flex:0 0 10px!important;width:100%!important;height:10px!important;min-height:10px!important;margin:0!important;line-height:10px!important;text-align:center!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;overflow-wrap:normal!important;word-break:normal!important}' +
        'body.playbook-mode .board-item.board-ability-token .ability-token-hero{flex:0 0 8px!important;width:100%!important;height:8px!important;min-height:8px!important;margin:0!important;line-height:8px!important;text-align:center!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only{box-sizing:border-box!important;width:82px!important;height:78px!important;min-height:78px!important;padding:5px 4px!important;gap:3px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:flex-start!important;overflow:hidden!important;border:1px solid transparent!important;background:transparent!important;box-shadow:none!important}' +
        'body.playbook-mode .board-item.board-ability-token.icon-only .skill-icon{flex:0 0 31px!important;width:31px!important;height:31px!important;min-width:31px!important;min-height:31px!important;margin:0 auto!important;border-radius:50%!important;overflow:hidden!important}';
      document.head.appendChild(layout);
    }
  }

  function installPopupCleanup() {
    ['counterHero','counterAgainst','comboHeroA','comboHeroB'].forEach(id => {
      const select = $(id);
      if (!select) return;
      const field = select.closest('.field');
      field?.querySelector('label[for="' + id + '"]')?.remove();
      select.classList.add('rn-group-hero-native');
      select.style.setProperty('display', 'none', 'important');
      select.setAttribute('aria-hidden', 'true');
    });

    const iconField = $('comboIcon')?.closest('.icon-select-field');
    if (iconField) {
      iconField.classList.add('rn-v1377-popup-hidden');
      iconField.setAttribute('aria-hidden', 'true');
    }
    ['counterPocketPlay','comboPocketPlay'].forEach(id => {
      const field = $(id)?.closest('.pocket-select-field');
      if (field) {
        field.classList.add('rn-v1377-popup-hidden');
        field.setAttribute('aria-hidden', 'true');
      }
    });
    const help = $('comboExpansionHelp');
    if (help) {
      help.classList.add('rn-v1377-popup-hidden');
      help.setAttribute('aria-hidden', 'true');
    }
    $('hideHeroLabelsBtn')?.remove();

    // Hide the legacy crop toggle without removing it: v13.67's observer uses
    // its presence as a guard and would otherwise recreate it.
    const oldCropButton = $('rnHeroIconFrameToggle');
    if (oldCropButton) {
      oldCropButton.hidden = true;
      oldCropButton.disabled = true;
      oldCropButton.tabIndex = -1;
      oldCropButton.setAttribute('aria-hidden', 'true');
      oldCropButton.style.setProperty('display', 'none', 'important');
    }

    installPermanentCircularIcons();
    installGroupsOnlyRepresentativeDropdown();
  }

  installStyles();
  installPopupCleanup();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      installStyles();
      installPopupCleanup();
    }, {once:true});
  }
})();

/* Load the v13.79 group picker, v13.80 circular logos, v13.81 selection modes, v13.82 working-board defaults, and v13.83 placement/text/group-grid fixes last. */
(() => {
  if (window.__rnV1379RequestedFixesLoader) return;
  window.__rnV1379RequestedFixesLoader = true;
  const script = document.createElement('script');
  script.src = './rn-v1379-requested-fixes.js?v=1379';
  script.async = false;
  script.onerror = () => console.error('RIVALSNOTEBOOK v13.79 requested fixes could not be loaded.');
  script.addEventListener('load', () => {
    if (window.__rnV1380RequestedFixesLoader) return;
    window.__rnV1380RequestedFixesLoader = true;
    const latest = document.createElement('script');
    latest.src = './rn-v1380-requested-fixes.js?v=1380';
    latest.async = false;
    latest.onerror = () => console.error('RIVALSNOTEBOOK v13.80 requested fixes could not be loaded.');
    latest.addEventListener('load', () => {
      if (window.__rnV1381SelectionModeLoader) return;
      window.__rnV1381SelectionModeLoader = true;
      const finalFix = document.createElement('script');
      finalFix.src = './rn-v1381-selection-mode-fix.js?v=1383';
      finalFix.async = false;
      finalFix.onerror = () => console.error('RIVALSNOTEBOOK v13.81 selection-mode fixes could not be loaded.');
      finalFix.addEventListener('load', () => {
        if (window.__rnV1382WorkspaceTextLoader) return;
        window.__rnV1382WorkspaceTextLoader = true;
        const workspaceText = document.createElement('script');
        workspaceText.src = './rn-v1382-workspace-and-text-defaults.js?v=1383';
        workspaceText.async = false;
        workspaceText.onerror = () => console.error('RIVALSNOTEBOOK v13.82 workspace and text defaults could not be loaded.');
        workspaceText.addEventListener('load', () => {
          if (window.__rnV1383PlacementTextboxGridLoader) return;
          window.__rnV1383PlacementTextboxGridLoader = true;
          const placementTextboxGrid = document.createElement('script');
          placementTextboxGrid.src = './rn-v1383-placement-textbox-group-grid.js?v=1383';
          placementTextboxGrid.async = false;
          placementTextboxGrid.onerror = () => console.error('RIVALSNOTEBOOK v13.83 placement, textbox and group-grid fixes could not be loaded.');
          document.head.appendChild(placementTextboxGrid);
        }, {once:true});
        document.head.appendChild(workspaceText);
      }, {once:true});
      document.head.appendChild(finalFix);
    }, {once:true});
    document.head.appendChild(latest);
  }, {once:true});
  document.head.appendChild(script);
})();
