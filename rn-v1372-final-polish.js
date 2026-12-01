/* RIVALSNOTEBOOK v13.73: Synergy hover stability, single frame control, and Ally / Enemy toolbar order. */
(() => {
  'use strict';
  if (window.__rnV1373FinalPolishLoaded) return;
  window.__rnV1373FinalPolishLoaded = true;
  const $ = id => document.getElementById(id);
  function installStyles() {
    if ($('rn-v1373-final-polish-style')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1373-final-polish-style';
    style.textContent =
      '#synergiesPage .hero-card:hover{transform:none!important;transition:border-color .12s ease,background .12s ease,box-shadow .12s ease!important}' +
      '#synergiesPage .hero-card:active{transform:none!important}' +
      '.rn-community-card .rn-community-icon{display:grid!important;place-items:center!important;flex:0 0 34px!important;width:34px!important;height:34px!important;line-height:1!important}' +
      '.rn-community-card .rn-community-icon .group-svg-icon{display:block!important;width:21px!important;height:21px!important;max-width:100%!important;max-height:100%!important}' +
      'body.playbook-mode .hero-role-filters #rnGreenAllyPlacementToggle,body.playbook-mode .hero-role-filters #rnEnemyPlacementToggle{flex:0 0 22px!important;width:22px!important;min-width:22px!important;max-width:22px!important;height:22px!important;min-height:22px!important;max-height:22px!important;padding:0!important;display:inline-grid!important;place-items:center!important;font-size:10px!important;font-weight:950!important;line-height:1!important}' +
      'body.playbook-mode .hero-role-filters #rnGreenAllyPlacementToggle{border-radius:50%!important;background:#203a2e!important;border:1px solid #5d9475!important;color:#bcebd0!important}' +
      'body.playbook-mode .hero-role-filters #rnGreenAllyPlacementToggle.active{background:linear-gradient(145deg,#2e9b68,#17633f)!important;border-color:#8cf0bd!important;color:#fff!important;box-shadow:0 0 0 2px #52d18c44,0 0 10px #52d18c66!important}' +
      'body.playbook-mode .hero-role-filters #rnEnemyPlacementToggle{border-radius:50%!important;background:#33222a!important;border:1px solid #87434c!important;color:#f5a6ad!important}' +
      'body.playbook-mode .hero-role-filters #rnEnemyPlacementToggle[aria-pressed="true"]{background:linear-gradient(145deg,#ce354d,#852536)!important;border-color:#ff9aa7!important;color:#fff!important;box-shadow:0 0 0 2px #ef5d7080,0 0 10px #ef5d7060!important}';
    document.head.appendChild(style);
  }
  function cleanLegacyFrameButtons() {
    $('rnHeroIconBorderToggle')?.remove();
    $('rnHeroIconDefault')?.remove();
    $('rnHeroIconCircular')?.remove();
    $('rnHeroIconGreenBorder')?.remove();
    $('rnHeroIconAppearanceControls')?.remove();
    const frame = $('rnHeroIconFrameToggle');
    if (frame) {
      if (!frame.classList.contains('rn-hero-icon-frame-toggle')) frame.classList.add('rn-hero-icon-frame-toggle');
      if (frame.getAttribute('aria-label') !== 'Toggle default or circular hero portraits') {
        frame.setAttribute('aria-label', 'Toggle default or circular hero portraits');
      }
    }
  }
  function setTextIfChanged(element, value) {
    if (element && element.textContent !== value) element.textContent = value;
  }
  function setAttributeIfChanged(element, name, value) {
    if (element && element.getAttribute(name) !== value) element.setAttribute(name, value);
  }
  function syncAllyEnemyOrder() {
    const filters = $('heroRoleFilters');
    const ally = $('rnGreenAllyPlacementToggle');
    const enemy = $('rnEnemyPlacementToggle');
    if (!filters) return;
    if (ally) {
      setTextIfChanged(ally, 'A');
      setAttributeIfChanged(ally, 'aria-label', 'Ally modifier');
      const title = 'Ally modifier: mark selected or clicked hero and skill icons green, and place new icons as allies';
      if (ally.title !== title) ally.title = title;
    }
    if (enemy) {
      setTextIfChanged(enemy, 'E');
      setAttributeIfChanged(enemy, 'aria-label', 'Enemy modifier');
      const title = 'Enemy modifier: mark selected or clicked hero and skill icons red, and place new icons as enemies';
      if (enemy.title !== title) enemy.title = title;
    }
    if (ally && enemy && ally.parentElement === filters && enemy.parentElement === filters &&
        (ally.compareDocumentPosition(enemy) & Node.DOCUMENT_POSITION_PRECEDING)) {
      enemy.insertAdjacentElement('beforebegin', ally);
    }
  }
  function install() {
    installStyles();
    cleanLegacyFrameButtons();
    syncAllyEnemyOrder();
    const filters = $('heroRoleFilters');
    if (filters && !filters.dataset.rnV1373FinalObserver) {
      filters.dataset.rnV1373FinalObserver = '1';
      let observerFrameQueued = false;
      const observer = new MutationObserver(() => {
        // Coalesce child-list changes and avoid rewriting unchanged labels.
        // A repeated textContent assignment would retrigger this same observer.
        if (observerFrameQueued) return;
        observerFrameQueued = true;
        requestAnimationFrame(() => {
          observerFrameQueued = false;
          cleanLegacyFrameButtons();
          syncAllyEnemyOrder();
        });
      });
      observer.observe(filters, {childList:true, subtree:true});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();
  let retries = 0;
  const lateInstall = () => {
    install();
    if ((!$('rnHeroIconFrameToggle') || !$('rnGreenAllyPlacementToggle') || !$('rnEnemyPlacementToggle')) && retries++ < 24) {
      setTimeout(lateInstall, 160);
    }
  };
  setTimeout(lateInstall, 180);
  (() => {
    if (window.__rnV1377PopupAndPlaybookCleanupLoader) return;
    window.__rnV1377PopupAndPlaybookCleanupLoader = true;
    const script = document.createElement('script');
    script.src = './rn-v1377-popup-and-playbook-polish.js?v=1378';
    script.async = false;
    script.onerror = () => console.error('RIVALSNOTEBOOK v13.77 popup and Playbook cleanup could not be loaded.');
    document.head.appendChild(script);
  })();
})();