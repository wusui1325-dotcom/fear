export class UnifiedControls {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 1.0;

    this.joyX = 0;
    this.joyY = 0;
    this.joySprint = false;
    this.touchSprint = false;
    this.crouching = false;

    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.touchModeSetting = 'auto';
    this.pointerLocked = false;
    this.enabled = false;
    this.forceKeepTouchVisible = false;

    this.joyTouchId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };

    this.touchControlsEl = document.getElementById('touch-controls');
    this.joyZone = document.getElementById('joystick-zone');
    this.joyBase = document.getElementById('joystick-base');
    this.joyStick = document.getElementById('joystick-stick');
    this.lookZone = document.getElementById('look-zone');

    this.btnInteract = document.getElementById('tbtn-interact');
    this.btnLight = document.getElementById('tbtn-light');
    this.btnCrouch = document.getElementById('tbtn-crouch');
    this.btnSprint = document.getElementById('tbtn-sprint');
    this.btnFlare = document.getElementById('tbtn-flare');

    this._bindEvents();
    this.applyTouchVisibility();
  }

  setEnabled(flag, keepTouchVisible = false) {
    this.enabled = flag;
    this.forceKeepTouchVisible = !flag && keepTouchVisible;
    if (!flag) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.joySprint = false;
      this.touchSprint = false;
      this.btnSprint?.classList.remove('active');
      this.joyTouchId = null;
      this.lookTouchId = null;
      this._resetStickVisual();
    }
    this.applyTouchVisibility();
  }

  setTouchMode(mode) {
    this.touchModeSetting = mode;
    this.applyTouchVisibility();
  }

  shouldShowTouch() {
    if (this.touchModeSetting === 'on') return true;
    if (this.touchModeSetting === 'off') return false;
    return this.isTouchDevice || window.innerWidth <= 920;
  }

  applyTouchVisibility() {
    const show = this.shouldShowTouch();
    document.body.classList.toggle('touch-mode', show);
    if (this.touchControlsEl) {
      const visible = show && (this.enabled || this.forceKeepTouchVisible);
      this.touchControlsEl.classList.toggle('hidden', !visible);
    }
  }

  requestDesktopLock() {
    if (this.shouldShowTouch()) return;
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try { this.canvas.requestPointerLock(); } catch (_) {}
    }
  }

  exitDesktopLock() {
    this.pointerLocked = false;
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
  }

  setCrouch(val) {
    this.crouching = val;
    if (this.btnCrouch) this.btnCrouch.classList.toggle('active', val);
  }

  setLightActive(val) {
    if (this.btnLight) this.btnLight.classList.toggle('active', val);
  }

  setInteractHighlight(val) {
    if (this.btnInteract) this.btnInteract.classList.toggle('highlight', val);
  }

  getMoveVector() {
    let x = this.joyX;
    let y = this.joyY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;

    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, moving: len > 0.08 };
  }

  isSprinting() {
    if (this.crouching) return false;
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint || this.joySprint;
  }

  _resetStickVisual() {
    if (this.joyStick) this.joyStick.style.transform = 'translate(0px, 0px)';
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) {
        if (e.code === 'Escape' && this.cb.onEscape) this.cb.onEscape();
        if (e.code === 'KeyE' && this.cb.onNoteClose) this.cb.onNoteClose();
        return;
      }
      this.keys.add(e.code);
      if (e.code === 'KeyF' && !e.repeat) this.cb.onToggleLight?.();
      if (e.code === 'KeyQ' && !e.repeat) this.cb.onThrowFlare?.();
      if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat) this.setCrouch(!this.crouching);
      if (e.code === 'KeyE' && !e.repeat) this.cb.onInteract?.();
      if (e.code === 'KeyM' && !e.repeat) this.cb.onToggleMap?.();
      if (e.code === 'Escape' && !e.repeat) this.cb.onEscape?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.joySprint = false;
      this.joyTouchId = null;
      this.lookTouchId = null;
      this._resetStickVisual();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.enabled) {
        this.cb.onVisibilityHide?.();
      }
    });

    this.canvas.addEventListener('click', () => {
      if (this.enabled && !this.shouldShowTouch() && !this.pointerLocked) {
        this.requestDesktopLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      const wasLocked = this.pointerLocked;
      this.pointerLocked = locked;
      if (wasLocked && !locked && this.enabled && !this.shouldShowTouch()) {
        this.cb.onPointerUnlock?.();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.pointerLocked) return;
      const factor = 0.0021 * this.sensitivity;
      this.yaw -= e.movementX * factor;
      this.pitch -= e.movementY * factor;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
    });

    this.joyZone.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      this.joyTouchId = t.identifier;
      const rect = this.joyBase.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this._updateJoystick(t.clientX, t.clientY);
    }, { passive: false });

    this.joyZone.addEventListener('touchmove', (e) => {
      if (!this.enabled || this.joyTouchId === null) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this._updateJoystick(t.clientX, t.clientY);
          break;
        }
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.joyX = 0;
          this.joyY = 0;
          this.joySprint = false;
          this._resetStickVisual();
          break;
        }
      }
    };
    this.joyZone.addEventListener('touchend', endJoy, { passive: false });
    this.joyZone.addEventListener('touchcancel', endJoy, { passive: false });

    this.lookZone.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookLast = { x: t.clientX, y: t.clientY };
    }, { passive: false });

    this.lookZone.addEventListener('touchmove', (e) => {
      if (!this.enabled || this.lookTouchId === null) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lookLast.x;
          const dy = t.clientY - this.lookLast.y;
          this.lookLast = { x: t.clientX, y: t.clientY };
          const factor = 0.0052 * this.sensitivity;
          this.yaw -= dx * factor;
          this.pitch -= dy * factor;
          this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch));
          break;
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) { this.lookTouchId = null; break; }
      }
    };
    this.lookZone.addEventListener('touchend', endLook, { passive: false });
    this.lookZone.addEventListener('touchcancel', endLook, { passive: false });

    const bindTap = (el, fn) => {
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.enabled) fn();
      }, { passive: false });
      el.addEventListener('click', (e) => {
        if (this.isTouchDevice) return;
        e.stopPropagation();
        if (this.enabled) fn();
      });
    };

    bindTap(this.btnInteract, () => this.cb.onInteract?.());
    bindTap(this.btnLight, () => this.cb.onToggleLight?.());
    bindTap(this.btnCrouch, () => this.setCrouch(!this.crouching));
    bindTap(this.btnFlare, () => this.cb.onThrowFlare?.());

    if (this.btnSprint) {
      this.btnSprint.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled) return;
        this.touchSprint = !this.touchSprint;
        if (this.touchSprint) this.setCrouch(false);
        this.btnSprint.classList.toggle('active', this.touchSprint);
      }, { passive: false });
      this.btnSprint.addEventListener('click', (e) => {
        if (this.isTouchDevice) return;
        e.stopPropagation();
        if (!this.enabled) return;
        this.touchSprint = !this.touchSprint;
        if (this.touchSprint) this.setCrouch(false);
        this.btnSprint.classList.toggle('active', this.touchSprint);
      });
    }

    window.addEventListener('resize', () => this.applyTouchVisibility());
    window.addEventListener('orientationchange', () => setTimeout(() => this.applyTouchVisibility(), 120));
  }

  _updateJoystick(clientX, clientY) {
    const maxR = 46;
    const dx = clientX - this.joyCenter.x;
    const dy = clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const cx = Math.cos(angle) * clamped;
    const cy = Math.sin(angle) * clamped;

    if (this.joyStick) this.joyStick.style.transform = `translate(${cx}px, ${cy}px)`;

    const norm = clamped / maxR;
    if (norm < 0.14) {
      this.joyX = 0; this.joyY = 0; this.joySprint = false;
    } else {
      this.joyX = cx / maxR;
      this.joyY = -cy / maxR;
      this.joySprint = norm > 0.94 && this.joyY > 0.65 && !this.crouching;
    }
  }
}
