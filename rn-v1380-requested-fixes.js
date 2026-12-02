/* RIVALSNOTEBOOK v13.80: fixed circular enemy skill marks and permanent logo-only mode. */
(() => {
  'use strict';
  if (window.__rnV1380RequestedFixesLoaded) return;
  window.__rnV1380RequestedFixesLoaded = true;

  const STYLE_ID = 'rn-v1380-logo-only-circular-skill-style';

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      'body.playbook-mode .board-item.board-ability-token.icon-only,' +
      'body.playbook-mode .board-item.board-ability-token.icon-only.board-green,' +
      'body.playbook-mode .board-item.board-ability-token.icon-only.board-enemy,' +
      'body.playbook-mode .board-item.board-ability-token.icon-only.board-ally{' +
        'box-sizing:border-box!important;display:grid!important;place-items:center!important;' +
        'width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;' +
        'max-width:36px!important;max-height:36px!important;padding:0!important;gap:0!important;' +
        'overflow:visible!important;border:0!important;border-radius:50%!important;outline:0!important;' +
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
      '}' +
      'body.playbook-mode #hideAbilityLabelsBtn{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    document.head.appendChild(style);
  }

  function enforceLogoOnly() {
    try { localStorage.setItem('mrPlaybookHideAbilityLabels', '1'); } catch (_) {}
    document.getElementById('hideAbilityLabelsBtn')?.remove();

    document.querySelectorAll('#playBoardStage .board-item.board-ability-token').forEach(element => {
      if (!element.classList.contains('icon-only')) element.classList.add('icon-only');
      if (!element.classList.contains('hero-icon-circular')) element.classList.add('hero-icon-circular');
    });
  }

  function install() {
    installStyles();
    enforceLogoOnly();

    if (document.body && !document.body.dataset.rnV1380LogoOnlyObserver) {
      document.body.dataset.rnV1380LogoOnlyObserver = '1';
      let queued = false;
      const observer = new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          enforceLogoOnly();
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
})();