/* RIVALSNOTEBOOK v14.26: touch drag bridge for the site's existing HTML5 drag/drop actions.
   Hold a draggable item briefly, then move it to a drop zone. Ordinary taps remain clicks. */
(() => {
  'use strict';
  if (window.__rnMobileCompatInstalled) return;
  window.__rnMobileCompatInstalled = true;

  const SOURCE_SELECTOR = '[draggable="true"],[data-hero],[data-dock-hero],[data-skill-kind],#boardVisionIndicatorBtn';
  const DRAG_START_DELAY = 280;
  const MOVE_CANCEL_DISTANCE = 10;
  const DRAG_CLICK_GUARD = 700;
  let pending = null;
  let active = null;
  let suppressClickUntil = 0;

  function makeTransfer() {
    if (typeof DataTransfer === 'function') {
      try { return new DataTransfer(); } catch (_) {}
    }
    const store = new Map();
    return {
      effectAllowed: 'copy',
      dropEffect: 'copy',
      files: [],
      items: [],
      get types() { return Array.from(store.keys()); },
      setData(type, value) { store.set(String(type), String(value)); },
      getData(type) { return store.get(String(type)) || ''; },
      clearData(type) { if (type) store.delete(String(type)); else store.clear(); },
      setDragImage() {}
    };
  }

  function dispatchDrag(target, type, transfer) {
    if (!target) return null;
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { configurable: true, value: transfer });
    target.dispatchEvent(event);
    return event;
  }

  function clearPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending = null;
  }

  function removeGhost(drag) {
    if (drag?.ghost?.isConnected) drag.ghost.remove();
  }

  function clearActive(sendEnd) {
    if (!active) return;
    const finished = active;
    active = null;
    if (finished.lastTarget) {
      finished.lastTarget.classList.remove('rn-touch-drop-target');
      dispatchDrag(finished.lastTarget, 'dragleave', finished.transfer);
    }
    finished.source.classList.remove('rn-touch-drag-source');
    removeGhost(finished);
    if (sendEnd) dispatchDrag(finished.source, 'dragend', finished.transfer);
  }

  function startDrag(record) {
    if (!record || pending !== record || !record.source.isConnected) return;
    const transfer = makeTransfer();
    const started = dispatchDrag(record.source, 'dragstart', transfer);
    if (started?.defaultPrevented || !transfer.types?.length) {
      clearPending();
      return;
    }
    clearTimeout(record.timer);
    pending = null;
    const ghost = record.source.cloneNode(true);
    ghost.classList.add('rn-mobile-drag-ghost');
    ghost.removeAttribute('id');
    ghost.style.width = Math.max(44, record.source.getBoundingClientRect().width) + 'px';
    document.body.appendChild(ghost);
    active = {
      source: record.source,
      transfer: transfer,
      pointerId: record.pointerId,
      ghost: ghost,
      lastTarget: null
    };
    record.source.classList.add('rn-touch-drag-source');
    try { record.source.setPointerCapture(record.pointerId); } catch (_) {}
    moveGhost(record.lastX, record.lastY);
    updateDropTarget(record.lastX, record.lastY);
  }

  function moveGhost(x, y) {
    if (!active?.ghost) return;
    active.ghost.style.left = x + 'px';
    active.ghost.style.top = y + 'px';
  }

  function updateDropTarget(x, y) {
    if (!active) return;
    const underFinger = document.elementFromPoint(x, y);
    const target = underFinger?.closest?.('#playBoard,#enemyLineup,#allyLineup,[data-drop-group],[data-drop-members],.group-manager-scroll,.group-rules-scroll') ||
      underFinger?.closest?.('.drop-zone,[data-drop-side]');
    if (target !== active.lastTarget) {
      if (active.lastTarget) {
        active.lastTarget.classList.remove('rn-touch-drop-target');
        dispatchDrag(active.lastTarget, 'dragleave', active.transfer);
      }
      active.lastTarget = target;
      if (target) {
        target.classList.add('rn-touch-drop-target');
        dispatchDrag(target, 'dragenter', active.transfer);
      }
    }
    if (target) dispatchDrag(target, 'dragover', active.transfer);
  }

  function onPointerDown(event) {
    if (event.pointerType !== 'touch' || event.isPrimary === false || event.button !== 0) return;
    const source = event.target instanceof Element ? event.target.closest(SOURCE_SELECTOR) : null;
    if (!source || source.matches(':disabled') || source.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (pending || active) return;
    const record = {
      source: source,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      timer: 0
    };
    pending = record;
    record.timer = setTimeout(function(){ startDrag(record); }, DRAG_START_DELAY);
  }

  function onPointerMove(event) {
    if (pending && event.pointerId === pending.pointerId && !active) {
      pending.lastX = event.clientX;
      pending.lastY = event.clientY;
      const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
      if (distance > MOVE_CANCEL_DISTANCE) clearPending();
      return;
    }
    if (!active || event.pointerId !== active.pointerId) return;
    if (event.cancelable) event.preventDefault();
    moveGhost(event.clientX, event.clientY);
    updateDropTarget(event.clientX, event.clientY);
  }

  function finishDrag(event, cancelled) {
    if (pending && event.pointerId === pending.pointerId) {
      clearPending();
      return;
    }
    if (!active || event.pointerId !== active.pointerId) return;
    const finished = active;
    if (!cancelled && finished.lastTarget) {
      dispatchDrag(finished.lastTarget, 'drop', finished.transfer);
    }
    suppressClickUntil = Date.now() + DRAG_CLICK_GUARD;
    clearActive(true);
  }

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
  // Once a long-press drag is underway, stop the browser from converting the gesture
  // into page scrolling while still leaving ordinary touch scrolling untouched.
  document.addEventListener('touchmove', function(event) {
    if (active && event.cancelable) event.preventDefault();
  }, { capture: true, passive: false });
  document.addEventListener('pointerup', function(event){ finishDrag(event, false); }, true);
  document.addEventListener('pointercancel', function(event){ finishDrag(event, true); }, true);
  document.addEventListener('click', function(event) {
    if (Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener('contextmenu', function(event) {
    if (active?.source?.contains(event.target)) event.preventDefault();
  }, true);

  const style = document.createElement('style');
  style.id = 'rn-v1426-touch-drag-styles';
  style.textContent =
    '.rn-mobile-drag-ghost{position:fixed!important;z-index:2147483000!important;left:0;top:0;opacity:.88!important;pointer-events:none!important;transform:translate(-50%,-50%) scale(1.04);filter:drop-shadow(0 8px 14px #0009);max-width:42vw!important;max-height:28vh!important}' +
    '.rn-touch-drag-source{opacity:.38!important}' +
    '.rn-touch-drop-target{outline:2px solid #74d8ca!important;outline-offset:2px!important}';
  document.head.appendChild(style);
})();
