import { clamp } from './math.js';

const EDGE_KEYS = {
  Space: 'flaps', KeyT: 'track', KeyX: 'nerve', KeyC: 'camera', KeyG: 'gear', KeyF: 'fullscreen',
  KeyR: 'weaponNext', KeyZ: 'weaponPrev',
  Digit1: 'gun1', Digit2: 'gun2', Digit3: 'gun3', Digit4: 'gun4',
  Digit5: 'orderAttack', Digit6: 'orderCover', Digit7: 'orderBomb',
  Enter: 'confirm', KeyP: 'pause',
};
const PAD_EDGE = {
  1: 'flaps', 2: 'track', 3: 'camera', 4: 'gunNext', 5: 'weaponNext', 10: 'nerve',
  12: 'orderAttack', 13: 'gear', 14: 'orderCover', 15: 'orderBomb', 9: 'pause', 8: 'confirm',
};

/** Merges mouse, keyboard, gamepad and touch into one set of flight inputs. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.edges = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.lmb = false; this.rmb = false;
    this.device = 'mouse';
    this.enabled = false;           // true only while flying
    this.locked = false;
    this.wantLock = false;
    this.onUnlock = null;
    this.touch = { x: 0, y: 0, active: false, fire: false, secondary: false, boost: false, throttle: null, look: false, rudder: 0 };
    this.padPrev = [];
    this.pad = { x: 0, y: 0, rx: 0, ry: 0, rt: 0, lt: 0, a: false, r3: false, on: false };
    this.bind();
  }

  bind() {
    const isUi = (e) => e.target && e.target.closest && e.target.closest('input,select,textarea,button');
    addEventListener('keydown', (e) => {
      if (this.enabled && !e.ctrlKey && !e.metaKey && !isUi(e)) {
        if (['Space', 'ArrowUp', 'ArrowDown', 'Tab', 'Slash'].includes(e.code)) e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (EDGE_KEYS[e.code]) this.edges.add(EDGE_KEYS[e.code]);
      if (e.code === 'Escape') this.edges.add('escape');
      if (this.enabled) this.device = this.device === 'touch' ? 'touch' : 'mouse';
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.releaseAll());
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      // While captured we use raw movement. Without capture the same deltas still steer.
      const mx = clamp(e.movementX || 0, -220, 220), my = clamp(e.movementY || 0, -220, 220);
      if (mx || my) {
        if (this.device === 'pad') this.device = 'mouse';
        this.dx += mx; this.dy += my;
      }
    });
    addEventListener('mousedown', (e) => {
      if (!this.enabled || isUi(e) || this.device === 'touch') return;
      if (this.wantLock && !this.locked) { this.requestLock(); }
      if (e.button === 0) this.lmb = true;
      if (e.button === 2) { this.rmb = true; this.edges.add('secondaryDown'); }
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmb = false;
      if (e.button === 2) { if (this.rmb) this.edges.add('secondaryUp'); this.rmb = false; }
    });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.enabled) { this.wheel += Math.sign(e.deltaY); } }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked && this.wantLock && this.enabled) this.onUnlock?.();
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
  }

  requestLock() {
    this.wantLock = true;
    if (this.device === 'touch' || !this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      p?.catch?.((err) => {
        if (err?.name === 'NotSupportedError') {
          try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* not available */ }
        }
      });
    } catch { /* capture is optional, steering still works without it */ }
  }
  releaseLock() {
    this.wantLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  releaseAll() {
    this.keys.clear(); this.lmb = false; this.rmb = false;
    this.dx = this.dy = 0; this.edges.clear();
    this.touch.fire = this.touch.secondary = this.touch.boost = this.touch.look = false;
  }

  has(a) { return this.edges.has(a); }
  take(a) { const h = this.edges.has(a); this.edges.delete(a); return h; }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    const P = this.pad;
    P.on = !!gp;
    if (!gp) return;
    const dz = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
    P.x = dz(gp.axes[0] || 0); P.y = dz(gp.axes[1] || 0);
    P.rx = dz(gp.axes[2] || 0); P.ry = dz(gp.axes[3] || 0);
    P.rt = gp.buttons[7]?.value || 0; P.lt = gp.buttons[6]?.value || 0;
    P.a = !!gp.buttons[0]?.pressed; P.r3 = !!gp.buttons[11]?.pressed;
    let active = Math.abs(P.x) + Math.abs(P.y) + Math.abs(P.rx) + Math.abs(P.ry) + P.rt + P.lt > 0.25;
    gp.buttons.forEach((b, i) => {
      const was = this.padPrev[i];
      if (b.pressed && !was) {
        active = true;
        if (PAD_EDGE[i]) this.edges.add(PAD_EDGE[i]);
        if (i === 6) this.edges.add('secondaryDown');
        if (i === 0) this.edges.add('padA');
      }
      if (!b.pressed && was && i === 6) this.edges.add('secondaryUp');
      this.padPrev[i] = b.pressed;
    });
    if (active) this.device = 'pad';
  }

  /** Read continuous controls for this frame. Mouse deltas are consumed. */
  read(settings) {
    this.pollPad();
    const k = this.keys, P = this.pad, T = this.touch;
    const pad = this.device === 'pad' && P.on, touch = this.device === 'touch';
    const inv = settings.invert ? -1 : 1;
    const out = this.out ||= {};
    out.device = this.device;
    out.mx = this.dx * settings.sensitivity;
    out.my = this.dy * settings.sensitivity * inv;
    this.dx = this.dy = 0;
    out.stick = pad || touch;
    // Stick y: positive means pull up. Pushing a stick away (negative axis) dives.
    out.sx = pad ? P.x : touch ? T.x : 0;
    out.sy = (pad ? P.y : touch ? T.y : 0) * inv;
    out.sx = Math.sign(out.sx) * Math.pow(Math.abs(out.sx), 1.4) * clamp(0.6 + settings.sensitivity * 0.4, 0.5, 1.4);
    out.sy = Math.sign(out.sy) * Math.pow(Math.abs(out.sy), 1.4) * clamp(0.6 + settings.sensitivity * 0.4, 0.5, 1.4);
    out.roll = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    out.pitchKey = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
    out.yaw = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0) + (pad ? P.rx : 0) + (touch ? T.rudder : 0);
    out.throttle = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) - (pad ? P.ry : 0);
    out.throttleAbs = touch ? T.throttle : null;
    out.boost = k.has('ShiftLeft') || k.has('ShiftRight') || (pad && P.a) || T.boost;
    out.fire = this.lmb || (pad && P.rt > 0.3) || T.fire;
    out.secondary = this.rmb || (pad && P.lt > 0.3) || T.secondary;
    out.look = k.has('KeyB') || (pad && P.r3) || T.look;
    out.wheel = this.wheel; this.wheel = 0;
    return out;
  }
  endFrame() { this.edges.clear(); }
}
