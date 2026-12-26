import { V3, Q4, clamp, damp, quatLook, UP, wrapPi } from '../core/math.js';
import { flyTo } from './instructor.js';

const _q = new Q4(), _f = new V3(), _r = new V3(), _u = new V3(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);

/**
 * Turns player input into stick movements.
 * Easy: the mouse moves an aim point and the plane flies itself to it, levelling out afterwards.
 * Veteran: the mouse is the stick. No help, no levelling.
 */
export class PlayerControl {
  constructor() {
    this.aim = new Q4();
    this.aimDir = new V3(0, 0, -1);
    this.vx = 0; this.vy = 0;
    this.mode = 'aim';
  }
  reset(p) {
    this.aim.copy(p.quat); this.aimDir.copy(p.fwd);
    this.vx = this.vy = 0;
  }
  /** Slowly roll the aim frame back to the horizon, except when pointing straight up or down. */
  settle(dt, rate) {
    _f.set(0, 0, -1).applyQuaternion(this.aim);
    _r.set(1, 0, 0).applyQuaternion(this.aim);
    _u.set(0, 1, 0).applyQuaternion(this.aim);
    const flat = 1 - _f.y * _f.y;
    const bank = Math.atan2(_r.y, _u.y);
    this.aim.multiply(_q.setFromAxisAngle(Z, -bank * damp(rate * flat * flat, dt))).normalize();
  }

  update(dt, inp, p, veteran, fovScale = 1) {
    const easy = !veteran;
    const stick = inp.stick;
    p.trigger = inp.fire && !p.grounded;
    p.boost = inp.boost;
    if (inp.throttleAbs !== null && inp.throttleAbs !== undefined) p.throttle = clamp(inp.throttleAbs);
    else if (inp.throttle) p.throttle = clamp(p.throttle + inp.throttle * 0.75 * dt);

    if (easy && !stick) {
      this.mode = 'aim';
      const k = 0.00165 * fovScale;
      this.aim.multiply(_q.setFromAxisAngle(Y, -inp.mx * k));
      this.aim.multiply(_q.setFromAxisAngle(X, clamp(-inp.my * k + inp.pitchKey * dt * 1.2, -0.5, 0.5)));
      this.settle(dt, 1.5);
      this.aimDir.set(0, 0, -1).applyQuaternion(this.aim);
      // Keep the aim point within reach of the nose.
      const ang = Math.acos(clamp(this.aimDir.dot(p.fwd), -1, 1));
      const max = p.grounded ? 0.5 : 1.25;
      if (ang > max) {
        _r.crossVectors(this.aimDir, p.fwd).normalize();
        if (_r.lengthSq() > 0.5) {
          this.aim.premultiply(_q.setFromAxisAngle(_r, ang - max)).normalize();
          this.aimDir.set(0, 0, -1).applyQuaternion(this.aim);
        }
      }
      flyTo(p, this.aimDir, { gain: 1.15, level: 0.9 });
    } else if (easy) {
      this.mode = 'stick';
      // Keep a level frame on the nose, then lean the aim point with the stick.
      _f.set(0, 0, -1).applyQuaternion(this.aim);
      _r.crossVectors(_f, p.fwd);
      const s = _r.length();
      if (s > 1e-5) this.aim.premultiply(_q.setFromAxisAngle(_r.divideScalar(s), Math.asin(clamp(s, 0, 1)))).normalize();
      this.settle(dt, 2.6);
      _q.copy(this.aim);
      const t = _q2.setFromAxisAngle(Y, -inp.sx * 0.8);
      _q.multiply(t).multiply(_q2.setFromAxisAngle(X, inp.sy * 0.75));
      this.aimDir.set(0, 0, -1).applyQuaternion(_q);
      flyTo(p, this.aimDir, { gain: 1.1, level: 1 });
    } else {
      this.mode = 'direct';
      if (stick) { this.vx = inp.sx; this.vy = inp.sy; } else {
        this.vx += inp.mx * 0.0042; this.vy += -inp.my * 0.0042;
        const l = Math.hypot(this.vx, this.vy);
        if (l > 1) { this.vx /= l; this.vy /= l; }
        const d = 1 - damp(0.8, dt);
        this.vx *= d; this.vy *= d;
      }
      const c = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.35);
      p.input.pitch = clamp(c(this.vy) + inp.pitchKey, -1, 1);
      p.input.roll = c(this.vx);
      p.input.yaw = 0;
      this.aimDir.copy(p.fwd); this.aim.copy(p.quat);
    }
    if (inp.roll) p.input.roll = inp.roll;
    if (inp.yaw) p.input.yaw = clamp(inp.yaw, -1, 1);
  }
}
const _q2 = new Q4();
