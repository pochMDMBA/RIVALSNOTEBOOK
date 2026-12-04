/* RIVALSNOTEBOOK v14.22: small canvas-anchored drag-to-trash control. */
(() => {
  'use strict';
  if (window.__rnV1422CanvasTrashLoaded) return;
  window.__rnV1422CanvasTrashLoaded = true;

  const appState = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };

  let installed = false;
  function install() {
    const board = document.getElementById('playBoard');
    const stage = document.getElementById('playBoardStage');
    if (!board || !stage) return false;

    // A fixed overlay in the visible canvas viewport. The zoom/pan transform is
    // applied only to #playBoardStage, so this control stays stationary.
    let trash = document.getElementById('rnPlaybookTrash');
    if (!trash) trash = document.createElement('button');
    trash.id = 'rnPlaybookTrash';
    trash.type = 'button';
    trash.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9 7V4.5h6V7m2.5 0-.8 12.5H7.3L6.5 7m3.8 3v6.5m3.4-6.5v6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    trash.setAttribute('aria-label','Delete board items by dragging them here');
    trash.title = 'Drag item here to delete';
    // Keep the button inside the board viewport, never in the hero/tools panel
    // or inside the zoom-transformed stage.
    if (trash.parentElement !== board) board.appendChild(trash);

    if (!installed) {
      installed = true;
      const style = document.createElement('style');
      style.id = 'rn-v1422-canvas-trash-style';
      style.textContent = [
        'body.playbook-mode #playBoard{position:relative!important;overflow:hidden!important}',
        'body.playbook-mode #rnPlaybookTrash{position:absolute!important;right:9px!important;bottom:9px!important;z-index:1000!important;display:grid!important;place-items:center!important;width:29px!important;height:29px!important;min-width:29px!important;min-height:29px!important;margin:0!important;padding:0!important;border:1px solid #9b5158!important;border-radius:6px!important;background:#252d38eF!important;color:#f2b7bd!important;box-shadow:0 2px 7px #0009!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;cursor:copy!important;user-select:none!important;-webkit-user-select:none!important;touch-action:none!important;transition:background .12s,border-color .12s,color .12s,transform .12s!important}',
        'body.playbook-mode #rnPlaybookTrash svg{display:block!important;width:16px!important;height:16px!important}',
        'body.playbook-mode #rnPlaybookTrash:hover,body.playbook-mode #rnPlaybookTrash.drop-active{border-color:#fff!important;background:#8a3c45!important;color:#fff!important;transform:scale(1.08)!important;box-shadow:0 0 0 2px #f07b7560,0 3px 10px #000b!important}',
        '@media(max-width:580px){body.playbook-mode #rnPlaybookTrash{right:6px!important;bottom:6px!important;width:27px!important;height:27px!important;min-width:27px!important;min-height:27px!important}body.playbook-mode #rnPlaybookTrash svg{width:15px!important;height:15px!important}}'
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
    }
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
