import * as THREE from 'three';
import { V3, Q4, clamp, lerp, damp, smooth, quatLook, UP } from '../core/math.js';

const _f = new V3(), _u = new V3(), _p = new V3(), _q = new Q4(), _t = new V3(), _r = new V3();
const FLIP = new Q4().setFromAxisAngle(new V3(0, 1, 0), Math.PI);

/** Chase, cockpit, look-behind and target-tracking cameras. */
export class FlightCamera {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(62, 1, 1, 26000);
    this.view = 'chase';             // chase, far, cockpit
    this.tracking = null;
    this.quat = new Q4();
    this.shake = 0; this.kick = 0; this.t = 0;
    this.lag = new V3(); this.fov = 62; this.zoom = 0;
    this.behind = false; this.trackBlend = 0;
    this.dead = null;
  }
  cycle() {
    this.view = this.view === 'chase' ? 'cockpit' : this.view === 'cockpit' ? 'far' : 'chase';
    return this.view;
  }
  reset(p, control) {
    this.quat.copy(control ? control.aim : p.quat);
    this.lag.set(0, 0, 0); this.shake = 0; this.kick = 0; this.tracking = null; this.dead = null; this.trackBlend = 0;
    this.behind = false; this.zoom = 0;
    this.lastVel = null;
  }
  addShake(a) { this.shake = Math.min(1.6, this.shake + a); }

  update(dt, p, control, look, opt) {
    this.t += dt;
    const cam = this.cam;
    const spd = p.speed, over = clamp((spd - p.spec.vmax * 0.6) / (p.spec.vmax * 0.9));
    if (!p.alive || p.dying > 0) return this.deathCam(dt, p, opt);
    const cockpit = this.view === 'cockpit';
    this.behind = look;

    // Where should the camera point?
    let follow;
    if (cockpit) {
      _q.copy(p.quat);
      if (control.mode === 'aim' && !look) {        // glance towards the aim point
        _f.copy(control.aimDir).applyQuaternion(_q2.copy(p.quat).invert());
        const y = clamp(Math.atan2(-_f.x, -_f.z), -0.55, 0.55) * 0.6, x = clamp(Math.asin(clamp(_f.y, -1, 1)), -0.3, 0.5) * 0.6;
        _q.multiply(_q2.setFromEuler(_e.set(x, y, 0, 'YXZ')));
      }
      follow = 16;
    } else if (control.mode === 'aim') { _q.copy(control.aim); follow = 30; } else {
      // Lag behind the plane so turns read clearly.
      if (control.mode === 'stick') {
        _u.set(0, 1, 0).applyQuaternion(control.aim).lerp(p.upv, 0.25).normalize();
        quatLook(p.fwd, _u, _q);
      } else _q.copy(p.quat);
      follow = 5.5;
    }
    const tr = this.tracking;
    const wantTrack = tr && tr.alive && !tr.dying && !look ? 1 : 0;
    this.trackBlend = lerp(this.trackBlend, wantTrack, damp(5, dt));
    if (wantTrack) {
      _f.copy(tr.pos).sub(p.pos).normalize();
      _u.copy(UP); if (Math.abs(_f.y) > 0.95) _u.copy(p.upv);
      if (cockpit) { _u.copy(p.upv); }
      quatLook(_f, _u, _q);
      follow = 7;
    }
    this.quat.slerp(_q, damp(follow, dt)).normalize();
    cam.quaternion.copy(this.quat);
    if (look) cam.quaternion.multiply(FLIP);

    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);

    if (cockpit) {
      const c = p.spec.design.canopy;
      const ez = c.z0 + (c.z1 - c.z0) * (p.spec.gunner ? 0.2 : 0.42);
      _p.set(0, c.y + c.h * 0.56, look ? ez - 0.1 : ez).applyQuaternion(p.quat).add(p.pos);
      cam.position.copy(_p).addScaledVector(p.fwd, -this.kick * 0.02);
    } else {
      const far = this.view === 'far' ? 1.75 : 1;
      const size = p.radius * 1.55 + 5.2;
      const pull = p.boosting ? 2.4 : 0;
      this.pull = lerp(this.pull || 0, pull + over * 2.2, damp(2.2, dt));
      const dist = (size + this.pull) * far, h = (size * 0.27) * far;
      _p.copy(p.pos).addScaledVector(_f, -dist).addScaledVector(_u, h * (look ? 0.9 : 1));
      cam.position.copy(_p);
      const g = opt.ground(cam.position.x, cam.position.z) + 1.5;
      if (cam.position.y < g) cam.position.y = g;
    }
    this.finish(dt, p, over, opt, cockpit);
  }

  finish(dt, p, over, opt, cockpit) {
    const cam = this.cam;
    this.shake = Math.max(0, this.shake - dt * (1.6 + this.shake * 2.2));
    this.kick = Math.max(0, this.kick - dt * 9);
    let s = this.shake * this.shake * 0.9 + this.shake * 0.15;
    if (!p.dying) {
      s += p.stall * 0.16 + smooth(p.spec.vmax * 1.25, p.spec.vmax * 1.75, p.speed) * 0.13 + (p.boosting ? 0.025 : 0) + this.kick * 0.03;
      if (p.grounded) s += clamp(p.speed / 60) * 0.03;
    }
    s *= opt.shake * (cockpit ? 0.35 : 1);
    if (s > 0.001) {
      const t = this.t * 31;
      const a = Math.sin(t) + Math.sin(t * 1.7 + 1), b = Math.sin(t * 1.13 + 2) + Math.sin(t * 2.1), c = Math.sin(t * 0.9 + 4);
      cam.rotateX(a * s * 0.012); cam.rotateY(b * s * 0.012); cam.rotateZ(c * s * 0.018);
      cam.position.x += b * s * 0.12; cam.position.y += a * s * 0.12;
    }
    const base = cockpit ? 68 : 62;
    this.fov = lerp(this.fov, base + over * 11 + (p.boosting ? 5 : 0) - (opt.nerve ? 15 : 0), damp(opt.nerve ? 7 : 3.2, dt));
    cam.fov = this.fov * (cam.aspect < 1 ? 1.25 : 1);
    cam.near = cockpit ? 0.12 : 1;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  deathCam(dt, p, opt) {
    const cam = this.cam;
    if (!this.dead) { this.dead = { a: Math.atan2(cam.position.x - p.pos.x, cam.position.z - p.pos.z), t: 0, c: p.pos.clone() }; }
    const D = this.dead;
    D.t += dt; D.a += dt * 0.25;
    if (p.alive) D.c.copy(p.pos); 
    const d = 26 + D.t * 4;
    _p.set(D.c.x + Math.sin(D.a) * d, D.c.y + 8 + D.t * 1.5, D.c.z + Math.cos(D.a) * d);
    const g = opt.ground(_p.x, _p.z) + 5;
    if (_p.y < g) _p.y = g;
    cam.position.lerp(_p, damp(3, dt));
    _f.copy(D.c).sub(cam.position).normalize();
    quatLook(_f, UP, _q);
    this.quat.slerp(_q, damp(6, dt)); cam.quaternion.copy(this.quat);
    this.finish(dt, p, 0, opt, false);
  }
}
const _q2 = new Q4(), _e = new THREE.Euler();
