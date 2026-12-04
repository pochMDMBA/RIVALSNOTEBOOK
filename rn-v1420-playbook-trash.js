/* RIVALSNOTEBOOK v14.21: remove the board hint and provide a visible, reliable drag-to-trash target. */
(() => {
  'use strict';
  if (window.__rnV1421PlaybookUiLoaded) return;
  window.__rnV1421PlaybookUiLoaded = true;

  const appState = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };

  let installed = false;
  function install() {
    const board = document.getElementById('playBoard');
    const panel = board?.closest('.playbook-board-panel');
    const stage = document.getElementById('playBoardStage');
    if (!board || !panel || !stage) return false;

    // This prompt is redundant with the Playbook controls and obscures the map.
    document.getElementById('boardEmptyHint')?.remove();

    let trash = document.getElementById('rnPlaybookTrash');
    if (!trash) {
      trash = document.createElement('button');
      trash.id = 'rnPlaybookTrash';
      trash.type = 'button';
      trash.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.9 13H6.9L6 7m4 3v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>TRASH</span>';
    }
    trash.setAttribute('aria-label', 'Trash. Drag a board item or selected group here to delete it.');
    trash.title = 'Drag a board item or selected group here to delete';
    // Place it in the board panel, above the board, so the stage and its overlay
    // can never cover it or clip it.
    if (trash.parentElement !== panel) panel.appendChild(trash);

    if (installed) return true;
    installed = true;

    const style = document.createElement('style');
    style.id = 'rn-v1421-playbook-trash-style';
    style.textContent = [
      'body.playbook-mode .playbook-board-panel{position:relative!important;overflow:visible!important}',
      'body.playbook-mode #rnPlaybookTrash{position:absolute!important;right:18px!important;bottom:18px!important;z-index:2147483000!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:4px!important;width:66px!important;height:62px!important;margin:0!important;padding:5px!important;border:2px solid #f07b75!important;border-radius:8px!important;background:#762f37!important;color:#fff!important;box-shadow:0 4px 16px #000b,0 0 0 2px #762f3744!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;cursor:copy!important;user-select:none!important;-webkit-user-select:none!important;touch-action:none!important;transition:background .12s,border-color .12s,transform .12s!important}',
      'body.playbook-mode #rnPlaybookTrash svg{display:block!important;width:25px!important;height:25px!important;flex:none!important}',
      'body.playbook-mode #rnPlaybookTrash span{display:block!important;color:#fff!important;font:900 8px/1 Inter,ui-sans-serif,system-ui,sans-serif!important;letter-spacing:.1em!important}',
      'body.playbook-mode #rnPlaybookTrash:hover,body.playbook-mode #rnPlaybookTrash.drop-active{border-color:#fff!important;background:#a43b43!important;transform:scale(1.06)!important;box-shadow:0 0 0 3px #f07b7580,0 5px 18px #000c!important}',
      '@media(max-width:580px){body.playbook-mode #rnPlaybookTrash{right:9px!important;bottom:9px!important;width:56px!important;height:54px!important}body.playbook-mode #rnPlaybookTrash svg{width:21px!important;height:21px!important}}'
    ].join('');
    document.head.appendChild(style);

    let activeDrag = null;
    const pointOverTrash = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return hit instanceof Element && (hit === trash || trash.contains(hit));
    };

    window.addEventListener('pointerdown', event => {
      if (!document.body.classList.contains('playbook-mode') || event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest('.resize-handle,.rotate-pivot,#rnPlaybookTrash')) return;
      const item = target.closest('#playBoardStage > .board-item[data-board-item]');
      if (!item) return;

      const selected = [...stage.querySelectorAll('.board-item.selected[data-board-item]')]
        .map(node => String(node.dataset.boardItem));
      const ids = item.classList.contains('selected') && selected.length
        ? selected
        : [String(item.dataset.boardItem)];
      activeDrag = {pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,ids,moved:false};
    }, true);

    window.addEventListener('pointermove', event => {
      if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
      activeDrag.moved ||= Math.hypot(event.clientX-activeDrag.startX,event.clientY-activeDrag.startY) > 6;
      trash.classList.toggle('drop-active',activeDrag.moved && pointOverTrash(event.clientX,event.clientY));
    }, true);

    window.addEventListener('pointerup', event => {
      if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
      const drag = activeDrag;
      activeDrag = null;
      const dropped = drag.moved && pointOverTrash(event.clientX,event.clientY);
      trash.classList.remove('drop-active');
      if (!dropped) return;

      queueMicrotask(() => {
        const current = appState();
        if (!current || !Array.isArray(current.playItems)) return;
        const ids = new Set(drag.ids.map(String));
        const before = current.playItems.length;
        current.playItems = current.playItems.filter(item => !ids.has(String(item.id)));
        const removed = before-current.playItems.length;
        if (!removed) return;
        current.selectedBoardItem = null;
        current.selectedBoardItems = [];
        current.boardDrag = null;
        window.__rnSetBoardSelection?.([]);
        window.__rnRenderBoard?.();
        window.__rnSyncToolSettingsVisibility?.();
        if (typeof window.persist === 'function') window.persist();
        if (typeof window.toast === 'function') window.toast('Deleted '+removed+' board item'+(removed===1?'':'s')+'.');
      });
    }, true);

    window.addEventListener('pointercancel', event => {
      if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
      activeDrag = null;
      trash.classList.remove('drop-active');
    }, true);

    return true;
  }

  if (!install()) {
    const observer = new MutationObserver(() => {
      if (install()) observer.disconnect();
    });
    observer.observe(document.documentElement,{childList:true,subtree:true});
    document.addEventListener('DOMContentLoaded',install,{once:true});
  }
})();
