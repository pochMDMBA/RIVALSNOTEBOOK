/* RIVALSNOTEBOOK v13.77 popup and Playbook cleanup. */
(() => {
  'use strict';
  if (window.__rnV1377PopupAndPlaybookCleanup) return;
  window.__rnV1377PopupAndPlaybookCleanup = true;
  const $ = id => document.getElementById(id);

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