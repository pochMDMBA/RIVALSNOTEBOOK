/* RIVALSNOTEBOOK v13.65 requested Playbook, group-form and Synergy controls. */
(() => {
  'use strict';
  if (window.__rnV1365RequestedUpdatesLoaded) return;
  window.__rnV1365RequestedUpdatesLoaded = true;

  const $ = id => document.getElementById(id);
  const appState = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || null;
  };
  const clone = value => {
    try { return JSON.parse(JSON.stringify(value ?? null)); }
    catch (_) { return Array.isArray(value) ? value.slice() : value; }
  };
  const toast = message => {
    if (typeof window.toast === 'function') window.toast(message);
    else console.info('[RIVALSNOTEBOOK]', message);
  };
  const normalView = value => {
    const raw = String(value || '2d').trim();
    if (raw.toLowerCase() === '2d') return '2d';
    const submap = /^([1-3])-2d$/i.exec(raw);
    if (submap) return submap[1] + '-2d';
    return raw.toUpperCase();
  };
  const mapKey = () => {
    const mapId = String(window.__rnGetTacticalMap?.() || '') || '__blank__';
    const view = normalView(window.__rnGetTacticalMapView?.() || '2d');
    return mapId + '::' + view;
  };

  /* A loaded play is an edit buffer until SAVE PLAY is pressed. Persist the last
     saved snapshot, while leaving the live edit buffer visible in this tab. */
  let lockedPlay = null;
  let playbookMode = 'new';
  let bypassProtection = false;

  function savedItemsFor(play, key = mapKey()) {
    if (!play || typeof play !== 'object') return [];
    if (Array.isArray(play.mapBoards?.[key])) return clone(play.mapBoards[key]);
    const liveMap = String(window.__rnGetTacticalMap?.() || '');
    const liveView = normalView(window.__rnGetTacticalMapView?.() || '2d');
    if (String(play.mapId || '') === liveMap && normalView(play.mapView || '2d') === liveView) {
      return clone(play.items || []);
    }
    if (!play.mapId) return clone(play.items || []);
    return [];
  }

  function captureLoadedPlay() {
    const s = appState();
    if (!s) return;
    const activeId = String(s.activePlayId || '');
    const play = (s.plays || []).find(item => String(item.id) === activeId);
    if (!activeId || !play) {
      lockedPlay = null;
      playbookMode = 'new';
      return;
    }
    const savedPlay = clone(play);
    lockedPlay = {
      id: activeId,
      play: savedPlay,
      items: savedItemsFor(savedPlay)
    };
    playbookMode = 'loaded';
  }

  function getPersistSnapshot() {
    const s = appState();
    if (!s || bypassProtection || playbookMode !== 'loaded' || !lockedPlay) return null;

    /* Recognize a play loaded by another workflow, such as a Pocket Strat. */
    const liveId = String(s.activePlayId || '');
    if (liveId && liveId !== lockedPlay.id) captureLoadedPlay();
    if (!lockedPlay || playbookMode !== 'loaded') return null;

    const savedPlay = clone(lockedPlay.play);
    const plays = clone(s.plays || []);
    const index = plays.findIndex(item => String(item.id) === lockedPlay.id);
    if (index >= 0) plays[index] = savedPlay;

    return {
      plays,
      activePlayId: lockedPlay.id,
      playName: String(savedPlay.name || 'Untitled Play'),
      playItems: savedItemsFor(savedPlay)
    };
  }

  window.__rnGetPlaybookPersistSnapshot = getPersistSnapshot;
  window.__rnHasUnsavedLoadedPlay = () => !!(lockedPlay && playbookMode === 'loaded' && !bypassProtection);

  function installLocalPersistProtection() {
    const original = window.persist;
    if (typeof original !== 'function' || original.__rnV1365PersistProtection) return;
    const wrapped = function (...args) {
      const snapshot = getPersistSnapshot();
      const s = appState();
      if (!snapshot || !s) return original.apply(this, args);
      const live = {
        plays: s.plays,
        activePlayId: s.activePlayId,
        playName: s.playName,
        playItems: s.playItems
      };
      try {
        s.plays = snapshot.plays;
        s.activePlayId = snapshot.activePlayId;
        s.playName = snapshot.playName;
        s.playItems = snapshot.playItems;
        return original.apply(this, args);
      } finally {
        s.plays = live.plays;
        s.activePlayId = live.activePlayId;
        s.playName = live.playName;
        s.playItems = live.playItems;
      }
    };
    wrapped.__rnV1365PersistProtection = true;
    window.persist = wrapped;
  }

  function installPlaybookSaveBoundaries() {
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest('#savePlayBtn,#loadPlayBtn,#newPlayBtn,#deletePlayBtn');
      if (!button) return;

      bypassProtection = true;
      if (button.id === 'newPlayBtn') {
        lockedPlay = null;
        playbookMode = 'new';
      }

      /* Native target handlers run before this microtask. Rebaseline after
         SAVE/LOAD/DELETE and after the map controls have finished their work. */
      queueMicrotask(() => {
        if (button.id === 'newPlayBtn') {
          lockedPlay = null;
          playbookMode = 'new';
          bypassProtection = false;
          return;
        }
        if (button.id === 'deletePlayBtn' || button.id === 'loadPlayBtn' || button.id === 'savePlayBtn') {
          setTimeout(() => {
            captureLoadedPlay();
            bypassProtection = false;
          }, 120);
          return;
        }
        bypassProtection = false;
      });
    }, true);
  }

  function installGroupFormMode() {
    document.addEventListener('change', event => {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement)) return;
      const s = appState();
      if (!s) return;
      if (target.id === 'comboSourceType' || target.id === 'comboTargetType') {
        const isGroup = $('comboSourceType')?.value === 'group' || $('comboTargetType')?.value === 'group';
        if (isGroup) s.rnGroupRuleMode = 'synergy';
        else if (!(s.activePage === 'groupsPage' && s.rnGroupRuleMode === 'synergy')) s.rnGroupRuleMode = '';
      }
      if (target.id === 'counterSourceType' || target.id === 'counterTargetType') {
        const isGroup = $('counterSourceType')?.value === 'group' || $('counterTargetType')?.value === 'group';
        if (isGroup) s.rnGroupRuleMode = 'counter';
        else if (!(s.activePage === 'groupsPage' && s.rnGroupRuleMode === 'counter')) s.rnGroupRuleMode = '';
      }
    });
  }

  function installOfficialTeamupToggles() {
    const counterPanel = $('officialTeamupDetails');
    const synergyPanel = $('officialTeamupMount');
    const panels = [counterPanel, synergyPanel].filter(Boolean);
    if (!panels.length) return;

    const key = 'rnShowOfficialTeamups';
    let show = false;
    try { show = localStorage.getItem(key) === '1'; } catch (_) {}
    const controls = [];

    function makeControl(id) {
      const label = document.createElement('label');
      label.className = 'rn-official-teamup-toggle';
      label.htmlFor = id;
      label.innerHTML = '<input type="checkbox" id="' + id + '"><span>SHOW OFFICIAL TEAM-UPS</span>';
      const input = label.querySelector('input');
      controls.push(input);
      input.checked = show;
      input.addEventListener('change', () => {
        show = input.checked;
        try { localStorage.setItem(key, show ? '1' : '0'); } catch (_) {}
        apply();
      });
      return label;
    }

    function apply() {
      controls.forEach(input => { input.checked = show; });
      panels.forEach(panel => {
        panel.hidden = !show;
        panel.open = show;
      });
    }

    if (counterPanel && !counterPanel.dataset.rnV1365Toggle) {
      const control = makeControl('rnShowOfficialTeamupsCounter');
      counterPanel.before(control);
      counterPanel.dataset.rnV1365Toggle = '1';
    }
    if (synergyPanel && !synergyPanel.dataset.rnV1365Toggle) {
      const control = makeControl('rnShowOfficialTeamupsSynergies');
      const heading = document.querySelector('#synergiesPage .synergy-content-panel > .section-title');
      if (heading) heading.insertAdjacentElement('afterend', control);
      else synergyPanel.before(control);
      synergyPanel.dataset.rnV1365Toggle = '1';
    }
    apply();
  }

  function installLayerControls() {
    const hint = $('boardSelectionHint');
    if (!hint || $('rnMoveBoardItemUp')) return;

    const row = document.createElement('div');
    row.className = 'rn-playbook-layer-controls';
    row.innerHTML =
      '<button type="button" class="btn" id="rnMoveBoardItemUp" title="Bring the selected element forward one layer">MOVE UP</button>' +
      '<button type="button" class="btn" id="rnMoveBoardItemDown" title="Send the selected element backward one layer">MOVE DOWN</button>';
    hint.insertAdjacentElement('afterend', row);

    function update() {
      const s = appState();
      const items = Array.isArray(s?.playItems) ? s.playItems : [];
      const index = items.findIndex(item => String(item.id) === String(s?.selectedBoardItem || ''));
      const up = $('rnMoveBoardItemUp');
      const down = $('rnMoveBoardItemDown');
      if (up) up.disabled = index < 0 || index >= items.length - 1;
      if (down) down.disabled = index <= 0;
    }

    function move(delta) {
      const s = appState();
      if (!s || !Array.isArray(s.playItems)) return;
      const index = s.playItems.findIndex(item => String(item.id) === String(s.selectedBoardItem || ''));
      const next = index + delta;
      if (index < 0 || next < 0 || next >= s.playItems.length) return;
      const item = s.playItems[index];
      s.playItems[index] = s.playItems[next];
      s.playItems[next] = item;
      s.selectedBoardItem = String(item.id);
      window.renderBoard?.();
      window.persist?.();
      update();
    }

    $('rnMoveBoardItemUp').addEventListener('click', () => move(1));
    $('rnMoveBoardItemDown').addEventListener('click', () => move(-1));

    const originalRender = window.renderBoard;
    if (typeof originalRender === 'function' && !originalRender.__rnV1365LayerControls) {
      const wrapped = function (...args) {
        const result = originalRender.apply(this, args);
        update();
        return result;
      };
      wrapped.__rnV1365LayerControls = true;
      window.renderBoard = wrapped;
    }
    document.addEventListener('click', update, true);
    document.addEventListener('pointerup', update, true);
    update();
  }

  function installHeroIconBorderControl() {
    const heroToggle = $('hideHeroLabelsBtn');
    if (window.__rnDisableLegacyHeroBorderToggle) {
      $('rnHeroIconBorderToggle')?.remove();
      return;
    }
    if (!heroToggle || $('rnHeroIconBorderToggle')) return;

    const key = 'rnPlaybookHeroIconBorderStyle';
    let style = 'default';
    try { if (localStorage.getItem(key) === 'circular') style = 'circular'; } catch (_) {}
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn icon-action rn-hero-border-toggle';
    button.id = 'rnHeroIconBorderToggle';
    heroToggle.insertAdjacentElement('afterend', button);

    function isIconOnly() {
      return heroToggle.getAttribute('aria-pressed') === 'true' ||
        String(heroToggle.textContent || '').trim().toUpperCase() === 'HERO ICONS ONLY';
    }
    function update() {
      const active = isIconOnly();
      button.disabled = !active;
      button.textContent = style === 'circular' ? 'DEFAULT' : 'CIRCULAR';
      button.title = style === 'circular'
        ? 'Restore the default hero icon frame'
        : 'Crop hero icons into circular frames';
      button.setAttribute('aria-pressed', String(style === 'circular'));
    }
    button.addEventListener('click', () => {
      if (!isIconOnly()) return;
      style = style === 'circular' ? 'default' : 'circular';
      try { localStorage.setItem(key, style); } catch (_) {}
      update();
      window.renderBoard?.();
    });

    const originalRenderItem = window.renderBoardItem;
    if (typeof originalRenderItem === 'function' && !originalRenderItem.__rnV1365HeroBorder) {
      const wrapped = function (item, ...args) {
        const element = originalRenderItem.call(this, item, ...args);
        if (item?.type === 'hero' && style === 'circular' && isIconOnly()) {
          element.classList.add('hero-icon-circular');
        }
        return element;
      };
      wrapped.__rnV1365HeroBorder = true;
      window.renderBoardItem = wrapped;
    }

    heroToggle.addEventListener('click', () => requestAnimationFrame(update));
    update();

    if (!$('rn-v1365-hero-border-style')) {
      const css = document.createElement('style');
      css.id = 'rn-v1365-hero-border-style';
      css.textContent = '.rn-playbook-layer-controls{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:7px 0 10px}' +
        '.rn-playbook-layer-controls .btn{width:100%;min-width:0}' +
        '.rn-playbook-layer-controls .btn:disabled{opacity:.38;cursor:not-allowed}' +
        '.rn-hero-border-toggle{margin-left:5px;white-space:nowrap}' +
        '.rn-hero-border-toggle:disabled{opacity:.38;cursor:not-allowed}' +
        '.rn-official-teamup-toggle{display:flex;align-items:center;gap:7px;margin:5px 0 9px;color:#d6e1ed;font-size:9px;font-weight:850;letter-spacing:.035em;cursor:pointer}' +
        '.rn-official-teamup-toggle input{width:auto!important;margin:0;accent-color:#56c77d;cursor:pointer}' +
        'body.playbook-mode .board-hero.hero-icon-only.hero-icon-circular{width:58px!important;height:58px!important;min-width:58px!important;min-height:58px!important;padding:0!important;gap:0!important;overflow:hidden!important;border:2px solid #d4bd64!important;border-radius:50%!important;background:#202a35!important;box-shadow:0 3px 10px #0009!important}' +
        'body.playbook-mode .board-hero.hero-icon-only.hero-icon-circular img{display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center!important;border-radius:50%!important}' +
        'body.playbook-mode .board-hero.hero-icon-only.hero-icon-circular .board-hero-fallback{top:0!important;left:0!important;right:0!important;height:100%!important;display:grid!important;place-items:center!important;border-radius:50%!important}';
      document.head.appendChild(css);
    }
  }

  function install() {
    installLocalPersistProtection();
    installPlaybookSaveBoundaries();
    installGroupFormMode();
    installOfficialTeamupToggles();
    installLayerControls();
    installHeroIconBorderControl();
    captureLoadedPlay();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, {once:true});
  } else {
    install();
  }

  setTimeout(() => {
    installLocalPersistProtection();
    if (!lockedPlay && String(appState()?.activePlayId || '')) captureLoadedPlay();
    installLayerControls();
    installHeroIconBorderControl();
    installOfficialTeamupToggles();
  }, 120);
})();