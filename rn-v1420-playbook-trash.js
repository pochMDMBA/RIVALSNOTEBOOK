/* RIVALSNOTEBOOK v14.20: board trash drop target. */
(() => {
  'use strict';
  if (window.__rnV1420PlaybookTrashLoaded) return;
  window.__rnV1420PlaybookTrashLoaded = true;

  const $ = id => document.getElementById(id);
  const appState = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };
  const board = $('playBoard');
  const stage = $('playBoardStage');
  if (!board || !stage) return;

  // Keep the drop target outside the zoomable stage so it stays anchored
  // at the lower-right corner of the visible whiteboard.
  const trash = document.createElement('div');
  trash.id = 'rnPlaybookTrash';
  trash.setAttribute('role', 'img');
  trash.setAttribute('aria-label', 'Trash. Drag selected board items here to delete them.');
  trash.title = 'Drag board items here to delete';
  trash.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.9 13H6.9L6 7m4 3v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>TRASH</span>';
  board.appendChild(trash);

  const style = document.createElement('style');
  style.id = 'rn-v1420-playbook-trash-style';
  style.textContent = [
    'body.playbook-mode #playBoard{position:relative}',
    'body.playbook-mode #rnPlaybookTrash{position:absolute;right:12px;bottom:12px;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:62px;height:58px;border:1px solid #596b7b;border-radius:7px;background:#202b36eF;color:#c9d5df;box-shadow:0 3px 12px #0008;pointer-events:auto;user-select:none;-webkit-user-select:none;transition:background .12s,border-color .12s,color .12s,transform .12s}',
    'body.playbook-mode #rnPlaybookTrash svg{width:23px;height:23px;display:block}',
    'body.playbook-mode #rnPlaybookTrash span{font:850 8px/1 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:.09em}',
    'body.playbook-mode #rnPlaybookTrash.drop-active{border-color:#ff8278;background:#772f35;color:#fff;box-shadow:0 0 0 2px #ff827866,0 4px 16px #000b;transform:scale(1.07)}',
    '@media(max-width:580px){body.playbook-mode #rnPlaybookTrash{right:7px;bottom:7px;width:51px;height:48px}body.playbook-mode #rnPlaybookTrash svg{width:19px;height:19px}}'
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

    // Wait for the board's own pointer-up handler to finish, then delete the
    // dragged item(s) from the active board and persist through the normal pipeline.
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
      if (typeof window.persist === 'function') window.persist();
      window.toast?.(`Deleted ${removed} board item${removed===1?'':'s'}.`);
    });
  }, true);

  window.addEventListener('pointercancel', event => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
    activeDrag = null;
    trash.classList.remove('drop-active');
  }, true);
})();
