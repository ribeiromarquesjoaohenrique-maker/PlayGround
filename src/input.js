import { clamp } from './utils.js';
import { audio } from './audio.js';
import { settings, saveSettings } from './save.js';

const KEY_ACTIONS = {
  Space: 'jump',
  ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyC: 'slide', ControlLeft: 'slide', ControlRight: 'slide',
  KeyF: 'parry',
  KeyE: 'interact',
  KeyQ: 'weapon',
  KeyR: 'reload',
  Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4',
};

export class Input {
  constructor() {
    this.isTouch = (navigator.maxTouchPoints > 1 || matchMedia('(pointer: coarse)').matches) &&
      !matchMedia('(pointer: fine)').matches;
    if (settings.touchMode === true) this.isTouch = true;
    if (settings.touchMode === false) this.isTouch = false;
    document.body.classList.toggle('touch-device', this.isTouch);

    this.keys = new Set();
    this.held = { fire: false, alt: false };
    this.pressed = new Set();
    this.moveX = 0; this.moveY = 0;
    this.lookX = 0; this.lookY = 0;
    this.lookScale = 0.0022;
    this.joy = { active: false, id: null, baseX: 0, baseY: 0, radius: 1 };
    this.lookPointer = { id: null, x: 0, y: 0 };
    this.buttonPointers = new Map();
    this.locked = false;
    this.enabled = false;
    this.layoutEditing = false;
    this._onLayoutDone = null;
    this._wheelAccum = 0;

    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
    this.bindLayoutEditor();
    this.applyLayout();
  }

  get touchVisible() { return this.isTouch; }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'KeyF', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const a = KEY_ACTIONS[e.code];
      if (a) this.pressed.add(a);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.held.fire = false;
      this.held.alt = false;
      this.resetJoystick();
    });
  }

  bindMouse() {
    const canvas = document.getElementById('game-canvas');
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      document.body.classList.toggle('pointer-locked', this.locked);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.layoutEditing) return;
      if (!this.enabled) return;
      if (!this.locked && !this.isTouch) { this.requestLock(); return; }
      if (e.button === 0) { this.held.fire = true; this.pressed.add('fire'); }
      if (e.button === 2) { this.held.alt = true; this.pressed.add('alt'); }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held.fire = false;
      if (e.button === 2) this.held.alt = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    window.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      if (e.deltaY > 0) this.pressed.add('weaponNext');
      else this.pressed.add('weaponPrev');
    }, { passive: true });
  }

  requestLock() {
    const canvas = document.getElementById('game-canvas');
    if (this.isTouch) return;
    const p = canvas.requestPointerLock?.();
    if (p && p.catch) p.catch(() => {});
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  bindTouch() {
    this.joystickEl = document.getElementById('joystick');
    this.stickEl = document.getElementById('joystick-stick');
    this.lookEl = document.getElementById('look-zone');
    if (!this.joystickEl) return;

    const startJoy = (e) => {
      if (this.layoutEditing || !this.enabled) return;
      e.preventDefault();
      this.joy.active = true;
      this.joy.id = e.pointerId;
      const r = this.joystickEl.getBoundingClientRect();
      this.joy.baseX = r.left + r.width / 2;
      this.joy.baseY = r.top + r.height / 2;
      this.joy.radius = r.width * 0.34;
      this.joystickEl.classList.add('active');
      this.updateJoystick(e.clientX, e.clientY);
      this.joystickEl.setPointerCapture?.(e.pointerId);
    };
    const moveJoy = (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    };
    const endJoy = (e) => {
      if (e.pointerId !== this.joy.id) return;
      this.resetJoystick();
    };
    this.joystickEl.addEventListener('pointerdown', startJoy);
    this.joystickEl.addEventListener('pointermove', moveJoy);
    this.joystickEl.addEventListener('pointerup', endJoy);
    this.joystickEl.addEventListener('pointercancel', endJoy);

    const startLook = (e) => {
      if (this.layoutEditing || !this.enabled) return;
      if (this.lookPointer.id !== null) return;
      e.preventDefault();
      this.lookPointer.id = e.pointerId;
      this.lookPointer.x = e.clientX;
      this.lookPointer.y = e.clientY;
      this.lookEl.setPointerCapture?.(e.pointerId);
    };
    const moveLook = (e) => {
      if (e.pointerId !== this.lookPointer.id) return;
      e.preventDefault();
      const dx = e.clientX - this.lookPointer.x;
      const dy = e.clientY - this.lookPointer.y;
      this.lookPointer.x = e.clientX;
      this.lookPointer.y = e.clientY;
      this.lookX += dx * 1.35;
      this.lookY += dy * 1.35;
    };
    const endLook = (e) => {
      if (e.pointerId !== this.lookPointer.id) return;
      this.lookPointer.id = null;
    };
    this.lookEl.addEventListener('pointerdown', startLook);
    this.lookEl.addEventListener('pointermove', moveLook);
    this.lookEl.addEventListener('pointerup', endLook);
    this.lookEl.addEventListener('pointercancel', endLook);

    document.querySelectorAll('.touch-btn').forEach((btn) => {
      const action = btn.dataset.action;
      const down = (e) => {
        if (this.layoutEditing || !this.enabled) return;
        e.preventDefault();
        e.stopPropagation();
        this.buttonPointers.set(e.pointerId, action);
        btn.classList.add('active');
        btn.setPointerCapture?.(e.pointerId);
        if (action === 'fire' || action === 'alt') this.held[action] = true;
        else this.pressed.add(action);
        if (action === 'weapon') this.pressed.add('weaponNext');
      };
      const up = (e) => {
        if (this.buttonPointers.get(e.pointerId) !== action) return;
        this.buttonPointers.delete(e.pointerId);
        btn.classList.remove('active');
        if (action === 'fire' || action === 'alt') this.held[action] = false;
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    });
  }

  updateJoystick(x, y) {
    let dx = x - this.joy.baseX;
    let dy = y - this.joy.baseY;
    const r = this.joy.radius;
    const len = Math.hypot(dx, dy);
    if (len > r) { dx = dx / len * r; dy = dy / len * r; }
    const nx = dx / r, ny = dy / r;
    const mag = Math.hypot(nx, ny);
    const dead = 0.13;
    if (mag < dead) { this.moveX = 0; this.moveY = 0; }
    else {
      const scaled = clamp((mag - dead) / (1 - dead), 0, 1);
      this.moveX = (nx / mag) * scaled;
      this.moveY = -(ny / mag) * scaled;
    }
    this.stickEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    if (this.isTouch && Math.hypot(this.moveX, this.moveY) > 0.8 && !this._joySound) {
      this._joySound = true;
    } else if (Math.hypot(this.moveX, this.moveY) < 0.4) this._joySound = false;
  }

  resetJoystick() {
    this.joy.active = false;
    this.joy.id = null;
    this.moveX = 0; this.moveY = 0;
    if (this.joystickEl) this.joystickEl.classList.remove('active');
    if (this.stickEl) this.stickEl.style.transform = 'translate(-50%, -50%)';
  }

  updateMoveFromKeys() {
    if (this.joy.active) return;
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    const len = Math.hypot(x, y) || 1;
    this.moveX = x / len;
    this.moveY = y / len;
  }

  update(dt) {
    this.updateMoveFromKeys();
    this.held.fire = this.held.fire || this.keys.has('Mouse0');
  }

  consumeLook() {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0; this.lookY = 0;
    return out;
  }

  wasPressed(a) { return this.pressed.has(a); }
  isHeld(a) {
    if (a === 'fire') return this.held.fire || this.keys.has('KeyJ');
    if (a === 'alt') return this.held.alt;
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }

  // ------------------------------------------------------------ layout editor
  bindLayoutEditor() {
    document.querySelectorAll('[data-action]').forEach((el) => {
      let drag = null;
      el.addEventListener('pointerdown', (e) => {
        if (!this.layoutEditing) return;
        e.preventDefault(); e.stopPropagation();
        const r = el.getBoundingClientRect();
        drag = {
          id: e.pointerId,
          offX: e.clientX - r.left,
          offY: e.clientY - r.top,
          w: r.width, h: r.height,
        };
        el.style.left = `${r.left}px`;
        el.style.top = `${r.top}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transform = 'none';
        el.setPointerCapture?.(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        e.preventDefault();
        const x = clamp(e.clientX - drag.offX, 0, window.innerWidth - drag.w);
        const y = clamp(e.clientY - drag.offY, 0, window.innerHeight - drag.h);
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const r = el.getBoundingClientRect();
        settings.layout[el.dataset.action] = {
          x: +(r.left / window.innerWidth).toFixed(4),
          y: +(r.top / window.innerHeight).toFixed(4),
        };
        saveSettings();
        drag = null;
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });
  }

  applyLayout() {
    document.querySelectorAll('[data-action]').forEach((el) => {
      const l = settings.layout[el.dataset.action];
      if (l) {
        el.style.left = `${l.x * 100}%`;
        el.style.top = `${l.y * 100}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      } else {
        el.style.left = ''; el.style.top = '';
        el.style.right = ''; el.style.bottom = '';
      }
    });
  }

  enterLayoutEditor(onDone) {
    this.layoutEditing = true;
    this.enabled = false;
    document.body.classList.add('layout-edit');
    document.getElementById('touch-controls')?.classList.remove('hidden');
    let bar = document.getElementById('layout-done');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'layout-done';
      bar.innerHTML = `<span>DRAG CONTROLS TO REPOSITION</span><button id="layout-reset">RESET</button><button id="layout-save">DONE</button>`;
      document.getElementById('app').appendChild(bar);
      bar.querySelector('#layout-save').addEventListener('click', () => this.exitLayoutEditor());
      bar.querySelector('#layout-reset').addEventListener('click', () => {
        settings.layout = {};
        saveSettings();
        this.applyLayout();
        audio.click();
      });
    }
    bar.classList.add('show');
    this._onLayoutDone = onDone;
    audio.click();
  }

  exitLayoutEditor() {
    this.layoutEditing = false;
    document.body.classList.remove('layout-edit');
    document.getElementById('layout-done')?.classList.remove('show');
    this.applyLayout();
    audio.click();
    this._onLayoutDone?.();
    this._onLayoutDone = null;
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) {
      this.resetJoystick();
      this.held.fire = false;
      this.held.alt = false;
      this.lookX = 0; this.lookY = 0;
    }
  }
}
