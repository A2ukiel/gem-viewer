/*
 * PC・タッチ・キーボード操作コントローラ
 * 左ドラッグ／ピンチ／ホイール（トラックパッド対応）／ダブルクリック／
 * 矢印・WASD・+/-・Space・R を扱い、視点・再生状態の変化を通知する。
 */
import { clamp } from './utils.js?v=20261220-v11';

export function attachControls(canvas, state, hooks) {
  const {
    options,
    markDirty,
    resetViewState,
    notifyStateChange
  } = hooks;

  const pointers = new Map();
  let pinchDist = 0;
  const keysDown = new Map();
  let shiftHeld = false;
  let hoverTargetX = 0;
  let hoverTargetY = 0;
  const hoverEnabled = options.hoverTilt !== false;
  const interactiveEnabled = options.interactive !== false;
  const keyboardEnabled = options.keyboard !== undefined
    ? !!options.keyboard : interactiveEnabled;
  const keyboardTarget = options.keyboardTarget
    || (options.fitWindow ? window : canvas);
  let addedTabIndex = false;

  function clearInputs() {
    pointers.clear();
    state.dragging = false;
    pinchDist = 0;
    keysDown.clear();
    shiftHeld = false;
    hoverTargetX = 0;
    hoverTargetY = 0;
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (keyboardEnabled) {
      if (keyboardTarget === canvas && typeof canvas.focus === 'function') {
        canvas.focus({ preventScroll: true });
      } else if (
        document.activeElement &&
        document.activeElement !== canvas &&
        document.activeElement !== document.body &&
        typeof document.activeElement.blur === 'function'
      ) {
        document.activeElement.blur();
      }
    }
    markDirty();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    state.dragging = true;
    state.velYaw = state.velPitch = state.velRoll = 0;
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) {
      if (hoverEnabled && e.pointerType === 'mouse' && canvas.getBoundingClientRect) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
          const ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
          if (Math.abs(nx - hoverTargetX) > 0.002 || Math.abs(ny - hoverTargetY) > 0.002) {
            hoverTargetX = nx;
            hoverTargetY = ny;
            markDirty();
          }
        }
      }
      return;
    }
    markDirty();
    const now = performance.now();
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    const moveDt = clamp((now - prev.t) / 1000, 0.004, 0.05);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now });
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist > 0) state.dist = clamp(state.dist * pinchDist / d, 2.9, 5.4);
      pinchDist = d;
    } else if (e.shiftKey) {
      state.roll += dx * 0.008;
      state.velRoll = clamp((dx * 0.008) / moveDt, -12, 12);
      state.velYaw = state.velPitch = 0;
    } else {
      state.yaw += dx * 0.008;
      state.pitch += dy * 0.006;
      state.velYaw = clamp((dx * 0.008) / moveDt, -12, 12);
      state.velPitch = clamp((dy * 0.006) / moveDt, -10, 10);
      state.velRoll = 0;
    }
  }

  function onPointerLeave(e) {
    if (e.pointerType === 'mouse' && (hoverTargetX !== 0 || hoverTargetY !== 0)) {
      hoverTargetX = 0;
      hoverTargetY = 0;
      markDirty();
    }
  }

  function endPointer(e) {
    const prev = pointers.get(e.pointerId);
    if (prev && performance.now() - prev.t > 80) {
      state.velYaw = state.velPitch = state.velRoll = 0;
    }
    pointers.delete(e.pointerId);
    if (pointers.size === 0) state.dragging = false;
    pinchDist = 0;
  }

  function onDblClick() {
    resetViewState();
    notifyStateChange();
  }

  function onWheel(e) {
    markDirty();
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 300;
    if (e.ctrlKey) dy *= 3.0;
    const factor = Math.exp(clamp(dy, -240, 240) * 0.00075);
    state.dist = clamp(state.dist * factor, 2.9, 5.4);
  }

  function isEditableElement(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function isInteractiveControl(el) {
    if (!el) return false;
    if (el.closest && el.closest('button, a, summary')) return true;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    return tag === 'BUTTON' || tag === 'A';
  }

  function normalizeHoldKey(e) {
    const code = e.code || '';
    if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
    if (code === 'ArrowRight' || code === 'KeyD') return 'right';
    if (code === 'ArrowUp' || code === 'KeyW') return 'up';
    if (code === 'ArrowDown' || code === 'KeyS') return 'down';
    if (code === 'KeyQ') return 'rollLeft';
    if (code === 'KeyE') return 'rollRight';
    if (e.key === '+' || e.key === '=' || code === 'NumpadAdd') return 'zoomIn';
    if (e.key === '-' || e.key === '_' || code === 'NumpadSubtract') return 'zoomOut';
    return '';
  }

  function hasHoldAction(action) {
    let found = false;
    keysDown.forEach((v) => { if (v === action) found = true; });
    return found;
  }

  function onKeyDown(e) {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const target = e.target || document.activeElement;
    if (isEditableElement(target)) return;
    shiftHeld = !!e.shiftKey;
    const hold = normalizeHoldKey(e);
    if (hold) {
      e.preventDefault();
      markDirty();
      keysDown.set(e.code || e.key, hold);
      state.velYaw = state.velPitch = state.velRoll = 0;
      return;
    }
    if (e.repeat) return;
    const code = e.code || '';
    if (code === 'Space' || e.key === ' ') {
      if (isInteractiveControl(target)) return;
      e.preventDefault();
      markDirty();
      state.playing = !state.playing;
      notifyStateChange();
      return;
    }
    if (code === 'KeyR' || code === 'Digit0' || code === 'Numpad0') {
      e.preventDefault();
      resetViewState();
      notifyStateChange();
    }
  }

  function onKeyUp(e) {
    shiftHeld = !!e.shiftKey;
    keysDown.delete(e.code || e.key);
  }

  function readKeyState() {
    const yaw = (hasHoldAction('right') ? 1 : 0) - (hasHoldAction('left') ? 1 : 0);
    const pitch = (hasHoldAction('down') ? 1 : 0) - (hasHoldAction('up') ? 1 : 0);
    const roll = (hasHoldAction('rollRight') ? 1 : 0) - (hasHoldAction('rollLeft') ? 1 : 0);
    const zoom = (hasHoldAction('zoomOut') ? 1 : 0) - (hasHoldAction('zoomIn') ? 1 : 0);
    return {
      yaw,
      pitch,
      roll,
      zoom,
      rotating: yaw !== 0 || pitch !== 0 || roll !== 0,
      active: yaw !== 0 || pitch !== 0 || roll !== 0 || zoom !== 0,
      shiftHeld
    };
  }

  function readHoverTarget() {
    if (!hoverEnabled || state.dragging) return { yaw: 0, pitch: 0 };
    // ±1.8°（水平）/ ±1.25°（垂直）の微細チルトで単眼画面に艶の揺らぎを生む
    return { yaw: hoverTargetX * 0.032, pitch: hoverTargetY * 0.022 };
  }

  if (interactiveEnabled) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('lostpointercapture', endPointer);
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });
  }
  if (keyboardEnabled) {
    if (!canvas.hasAttribute('tabindex')) {
      canvas.setAttribute('tabindex', '0');
      addedTabIndex = true;
    }
    keyboardTarget.addEventListener('keydown', onKeyDown);
    keyboardTarget.addEventListener('keyup', onKeyUp);
  }
  window.addEventListener('blur', clearInputs);

  function dispose() {
    window.removeEventListener('blur', clearInputs);
    if (interactiveEnabled) {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerup', endPointer);
      canvas.removeEventListener('pointercancel', endPointer);
      canvas.removeEventListener('lostpointercapture', endPointer);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('wheel', onWheel);
    }
    if (keyboardEnabled) {
      keyboardTarget.removeEventListener('keydown', onKeyDown);
      keyboardTarget.removeEventListener('keyup', onKeyUp);
      if (addedTabIndex) canvas.removeAttribute('tabindex');
    }
  }

  return { clearInputs, readKeyState, readHoverTarget, dispose };
}
