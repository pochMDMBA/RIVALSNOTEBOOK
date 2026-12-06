/* RIVALSNOTEBOOK v14.27: native touch long-press drag/drop bridge.
   This supplies real finger coordinates to existing HTML5 drop handlers, which lets
   Playbook heroes, abilities, tactical shapes and vision tools place at the drop point. */
(() => {
  'use strict';
  if (window.__rnMobileCompatInstalled) return;
  window.__rnMobileCompatInstalled = true;

  const SOURCE_SELECTOR = '[draggable="true"],[data-hero],[data-dock-hero],[data-skill-kind],#boardVisionIndicatorBtn';
  const DRAG_START_DELAY = 320;
  const MOVE_CANCEL_DISTANCE = 12;
  const CLICK_GUARD_MS = 650;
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

  function dispatchDrag(target, type, transfer, point) {
    if (!target) return null;
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { configurable: true, value: transfer });
    // Existing Playbook drop handlers calculate board coordinates from clientX/clientY.
    // A plain synthetic Event has neither property, so a drop without these coordinates
    // looks like it happened at NaN and silently fails to place the item.
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      Object.defineProperties(event, {
        clientX: { configurable: true, value: point.x },
        clientY: { configurable: true, value: point.y },
        screenX: { configurable: true, value: point.x },
        screenY: { configurable: true, value: point.y }
      });
    }
    target.dispatchEvent(event);
    return event;
  }

  function clearPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.source.classList.remove('rn-touch-drag-pending');
    pending = null;
  }

  function removeGhost(drag) {
    if (drag && drag.ghost && drag.ghost.isConnected) drag.ghost.remove();
  }

  function clearActive(sendEnd) {
    if (!active) return;
    const finished = active;
    active = null;
    if (finished.lastTarget) {
      finished.lastTarget.classList.remove('rn-touch-drop-target');
      dispatchDrag(finished.lastTarget, 'dragleave', finished.transfer, {x:finished.lastX,y:finished.lastY});
    }
    finished.source.classList.remove('rn-touch-drag-source');
    removeGhost(finished);
    if (sendEnd) dispatchDrag(finished.source, 'dragend', finished.transfer, {x:finished.lastX,y:finished.lastY});
  }

  function startDrag(record) {
    if (!record || pending !== record || !record.source.isConnected) return;
    const transfer = makeTransfer();
    const started = dispatchDrag(record.source, 'dragstart', transfer, {x:record.lastX,y:record.lastY});
    if ((started && started.defaultPrevented) || !transfer.types || !transfer.types.length) {
      clearPending();
      return;
    }

    clearTimeout(record.timer);
    pending = null;
    record.source.classList.remove('rn-touch-drag-pending');

    const ghost = record.source.cloneNode(true);
    ghost.classList.add('rn-mobile-drag-ghost');
    ghost.removeAttribute('id');
    ghost.style.width = Math.max(44, record.source.getBoundingClientRect().width) + 'px';
    document.body.appendChild(ghost);

    active = {
      source: record.source,
      transfer: transfer,
      touchId: record.touchId,
      ghost: ghost,
      lastTarget: null,
      lastX: record.lastX,
      lastY: record.lastY
    };
    record.source.classList.add('rn-touch-drag-source');
    moveGhost(record.lastX, record.lastY);
    updateDropTarget(record.lastX, record.lastY);
  }

  function moveGhost(x, y) {
    if (!active || !active.ghost) return;
    active.ghost.style.left = x + 'px';
    active.ghost.style.top = y + 'px';
  }

  function updateDropTarget(x, y) {
    if (!active) return;
    active.lastX = x;
    active.lastY = y;
    const underFinger = document.elementFromPoint(x, y);
    const target = underFinger && underFinger.closest
      ? underFinger.closest('#playBoard,#enemyLineup,#allyLineup,[data-drop-group],[data-drop-members],.group-manager-scroll,.group-rules-scroll,.drop-zone,[data-drop-side]')
      : null;

    if (target !== active.lastTarget) {
      if (active.lastTarget) {
        active.lastTarget.classList.remove('rn-touch-drop-target');
        dispatchDrag(active.lastTarget, 'dragleave', active.transfer, {x:x,y:y});
      }
      active.lastTarget = target;
      if (target) {
        target.classList.add('rn-touch-drop-target');
        dispatchDrag(target, 'dragenter', active.transfer, {x:x,y:y});
      }
    }
    if (target) dispatchDrag(target, 'dragover', active.transfer, {x:x,y:y});
  }

  function findTouch(list, identifier) {
    if (!list) return null;
    const touches = Array.from(list);
    return touches.find(touch => touch.identifier === identifier) || null;
  }

  function onTouchStart(event) {
    if (!event.touches || event.touches.length !== 1 || pending || active) return;
    const source = event.target instanceof Element ? event.target.closest(SOURCE_SELECTOR) : null;
    if (!source || source.matches(':disabled') || source.closest('input,textarea,select,[contenteditable="true"]')) return;

    const touch = event.touches[0];
    const record = {
      source: source,
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      timer: 0
    };
    pending = record;
    source.classList.add('rn-touch-drag-pending');
    record.timer = setTimeout(function(){ startDrag(record); }, DRAG_START_DELAY);
  }

  function onTouchMove(event) {
    if (!event.touches || event.touches.length !== 1) {
      if (active) clearActive(false);
      clearPending();
      return;
    }

    if (pending) {
      const touch = findTouch(event.touches, pending.touchId);
      if (!touch) return;
      pending.lastX = touch.clientX;
      pending.lastY = touch.clientY;
      const distance = Math.hypot(touch.clientX - pending.startX, touch.clientY - pending.startY);
      // Moving before the hold delay means the user is scrolling the list, not dragging.
      if (distance > MOVE_CANCEL_DISTANCE) clearPending();
      return;
    }

    if (!active) return;
    const touch = findTouch(event.touches, active.touchId);
    if (!touch) return;
    if (event.cancelable) event.preventDefault();
    moveGhost(touch.clientX, touch.clientY);
    updateDropTarget(touch.clientX, touch.clientY);
  }

  function finishTouchDrag(event, cancelled) {
    if (pending) {
      const endedPending = findTouch(event.changedTouches, pending.touchId);
      if (endedPending) clearPending();
      return;
    }
    if (!active) return;
    const ended = findTouch(event.changedTouches, active.touchId);
    if (!ended) return;

    const finished = active;
    if (!cancelled && finished.lastTarget) {
      dispatchDrag(finished.lastTarget, 'drop', finished.transfer, {
        x: finished.lastX,
        y: finished.lastY
      });
    }
    suppressClickUntil = Date.now() + CLICK_GUARD_MS;
    clearActive(true);
  }

  document.addEventListener('touchstart', onTouchStart, {capture:true,passive:true});
  document.addEventListener('touchmove', onTouchMove, {capture:true,passive:false});
  document.addEventListener('touchend', function(event){ finishTouchDrag(event, false); }, true);
  document.addEventListener('touchcancel', function(event){ finishTouchDrag(event, true); }, true);

  // Keep native mouse/trackpad HTML5 drag-and-drop untouched on desktop.
  document.addEventListener('click', function(event) {
    if (Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener('contextmenu', function(event) {
    if ((active && active.source.contains(event.target)) ||
        (pending && pending.source.contains(event.target))) event.preventDefault();
  }, true);

  const style = document.createElement('style');
  style.id = 'rn-v1427-touch-drag-styles';
  style.textContent =
    '.rn-mobile-drag-ghost{position:fixed!important;z-index:2147483000!important;left:0;top:0;opacity:.9!important;pointer-events:none!important;transform:translate(-50%,-50%) scale(1.04);filter:drop-shadow(0 8px 14px #0009);max-width:42vw!important;max-height:28vh!important}' +
    '.rn-touch-drag-pending{ -webkit-touch-callout:none!important; -webkit-user-select:none!important; user-select:none!important; }' +
    '.rn-touch-drag-source{opacity:.38!important; -webkit-touch-callout:none!important; }' +
    '.rn-touch-drop-target{outline:2px solid #74d8ca!important;outline-offset:2px!important}';
  document.head.appendChild(style);

  // Make the touch gesture discoverable on the Playbook hero tray.
  const hint = document.querySelector('body.playbook-mode .hero-dock-help');
  if (hint) hint.textContent = 'Tap to place · hold 0.3s, then drag to the board · tap a hero for skills';
})();
