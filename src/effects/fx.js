import * as THREE from 'three';
import { K, D } from './particles.js';
import { atmos } from '../world/atmosphere.js';
import { V3, clamp, rand, lerp, smooth, TAU } from '../core/math.js';

const _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion();

/** Listens to the battle and turns events into smoke, fire, water and light. */
export class Fx {
  constructor(g) { this.g = g; this.lights = g.lights; this.debris = []; this.emit = new Map(); }
  get q() { return this.g.q.fx; }

  bind(w) {
    this.w = w; const b = w.bus;
    b.on('explosion', (e) => this.explosion(e));
    b.on('planeExplode', (e) => this.planeBlast(e));
    b.on('planeHit', (e) => this.planeHit(e));
    b.on('bulletHit', ({ pos, heavy, target }) => { this.sparks(pos, heavy ? 7 : 3, 24, target.isShip || target.boss ? 1 : 0.7); if (heavy) this.puff(pos, 1.6, 0.35, 0.3, 0.27, 0.6, 0.7); });
    b.on('bulletGround', ({ pos, water, heavy }) => { if (this.far(pos, 1500)) return; if (water) this.splash(pos, heavy ? 0.42 : 0.2, 2); else this.puff(pos, heavy ? 2.6 : 1.3, 0.36, 0.3, 0.22, 0.8, 0.7); });
    b.on('flak', ({ pos }) => this.flak(pos));
    b.on('flakFire', ({ pos, dir }) => { this.g.fast.add(K.GLOW, pos.x + dir.x * 5, pos.y + dir.y * 5 + 2, pos.z + dir.z * 5, 0, 0, 0, 0.12, 5, 7, 5, 2.4, 0.8, 1); this.puff(_a.copy(pos).addScaledVector(dir, 6), 3, 0.5, 0.48, 0.45, 1, 0.5); });
    b.on('turretFire', ({ pos }) => this.g.fast.add(K.GLOW, pos.x, pos.y, pos.z, 0, 0, 0, 0.07, 1.6, 2, 5, 2.4, 0.7, 1));
    b.on('gunshot', (e) => this.muzzle(e));
    b.on('release', ({ type, plane }) => { if (type === 'rocket') for (let i = 0; i < 5; i++) this.g.fast.add(K.FIRE, plane.pos.x - plane.fwd.x * 2, plane.pos.y - 1, plane.pos.z - plane.fwd.z * 2, plane.vel.x * 0.4 + rand(-8, 8), plane.vel.y * 0.4 + rand(-8, 8), plane.vel.z * 0.4 + rand(-8, 8), 0.5, 0.6, 2.6, 0.5, 0.48, 0.46, 0.6, 2); });
    b.on('splash', ({ pos, size }) => this.splash(pos, size, 12));
    b.on('skipBounce', ({ pos }) => this.splash(pos, 0.9, 8)); b.on('skim', (p) => this.splash(p.pos, 1.4, 12));
    b.on('crater', ({ pos, r }) => this.mark(D.CRATER, pos, r, 400));
    b.on('targetDown', ({ target }) => this.collapse(target));
    b.on('partOff', ({ plane, part }) => this.tear(plane, part));
    b.on('ram', ({ pos }) => { this.sparks(pos, 30, 60, 1.4); this.fireball(pos, 5, 4); this.chips(pos, _b.set(0, 0, 0), 14, 24); });
    b.on('leak', (p) => this.sparks(p.pos, 6, 20, 1));
    b.on('gunSilenced', ({ pos }) => { this.fireball(pos, 4, 4); this.sparks(pos, 10, 30, 1); this.chips(pos, _b.set(0, 6, 0), 5, 12); });
    b.on('bigGuns', ({ ship }) => { for (const s of [-1, 1]) { _a.set(s * 3, 14, -68).applyQuaternion(ship.quat).add(ship.pos); this.g.fast.add(K.GLOW, _a.x, _a.y, _a.z, 0, 0, 0, 0.35, 40, 60, 5, 2.6, 0.9, 1); for (let i = 0; i < 8; i++) this.g.smoke.add(K.FIRE, _a.x, _a.y, _a.z, ship.fwd.x * rand(20, 90) + rand(-9, 9), rand(2, 18), ship.fwd.z * rand(20, 90) + rand(-9, 9), rand(0.8, 2.2), 5, 22, 0.5, 0.45, 0.4, 0.8, 1.6); } });
    b.on('bossCrash', (B) => { this.mark(D.FOAM, B.pos, 190, 22); this.mark(D.RING, B.pos, 520, 5); for (let i = 0; i < 14; i++) this.splash(_a.set(B.pos.x + rand(-80, 80), 0, B.pos.z + rand(-40, 40)), rand(4, 8), 14); });
    b.on('supply', (z) => { for (let i = 0; i < 30; i++) this.g.fast.add(K.GLOW, z.pos.x + rand(-9, 9), z.pos.y + rand(-9, 9), z.pos.z + rand(-9, 9), rand(-24, 24), rand(-24, 24), rand(-24, 24), rand(0.5, 1), 0.7, 0.2, 1.2, 4, 1.5, 1, 2); });
    b.on('ring', (z) => { for (let i = 0; i < 26; i++) { const a = rand(0, TAU); this.g.fast.add(K.SMOKE, z.pos.x + Math.cos(a) * 30, z.pos.y + Math.sin(a) * 30, z.pos.z, rand(-9, 9), rand(-9, 9), rand(-9, 9), 1.6, 5, 12, 1, 0.8, 0.45, 0.5, 1); } });
  }
  far(p, d) { return p.distanceToSquared(this.g.eye) > d * d; }

  /* ------------------------------------------------ building blocks */
  puff(p, s, r, g, b, life = 1.2, a = 0.7, v = 3) { this.g.fast.add(K.SMOKE, p.x, p.y + s * 0.3, p.z, rand(-v, v), rand(0.5, v), rand(-v, v), life, s * 0.5, s * 1.8, r, g, b, a, 1.4, 0.4, rand(-0.5, 0.5)); }
  sparks(p, n, v, s = 1) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) this.g.fast.add(K.SPARK, p.x, p.y, p.z, rand(-v, v), rand(-v * 0.5, v), rand(-v, v), rand(0.18, 0.6) * s, 0.12 * s, 0.05, 6, 3, 0.9, 1, 1.4, -16); }
  chips(p, v, n, sp) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) this.g.fast.add(K.CHIP, p.x, p.y, p.z, v.x * 0.6 + rand(-sp, sp), v.y * 0.5 + rand(-sp * 0.3, sp), v.z * 0.6 + rand(-sp, sp), rand(1, 2.6), rand(0.1, 0.5), 0.1, 0.13, 0.13, 0.13, 1, 0.5, -17, rand(-9, 9)); }
  fireball(p, r, n, v = null) { n = Math.max(2, Math.ceil(n * this.q)); for (let i = 0; i < n; i++) { const k = r * 0.35; this.g.fast.add(K.FIRE, p.x + rand(-k, k), p.y + rand(-k * 0.4, k), p.z + rand(-k, k), (v ? v.x * 0.45 : 0) + rand(-r, r) * 1.7, (v ? v.y * 0.3 : 0) + rand(0, r) * 1.9, (v ? v.z * 0.45 : 0) + rand(-r, r) * 1.7, rand(0.55, 1.25) * (0.7 + r * 0.02), r * rand(0.28, 0.5), r * rand(0.8, 1.3), 0.16, 0.14, 0.13, 1, 2.4, 2, rand(-1, 1)); } }
  column(p, r, n, dark = 0.1, life = 6) { n = Math.max(2, Math.ceil(n * this.q)); for (let i = 0; i < n; i++) this.g.smoke.add(K.SMOKE, p.x + rand(-r, r) * 0.4, p.y + rand(0, r) * 0.5, p.z + rand(-r, r) * 0.4, rand(-3, 3), rand(3, 11) + r * 0.12, rand(-3, 3), rand(0.6, 1.1) * life, r * 0.4, r * rand(1.2, 2), dark, dark * 0.95, dark * 0.9, rand(0.6, 0.9), 0.35, 0.5, rand(-0.25, 0.25)); }
  flash(p, s) { this.g.fast.add(K.GLOW, p.x, p.y, p.z, 0, 0, 0, 0.16, s, s * 1.4, 7, 4, 1.8, this.g.flashOk ? 1 : 0.35); }
  light(p, i, r, t) { let l = this.lights[0]; for (const q of this.lights) if ((q.userData.t || 0) < (l.userData.t || 0)) l = q; if (!l) return; l.position.copy(p); l.userData.t = l.userData.t0 = t; l.userData.i = i * (this.g.flashOk ? 1 : 0.4); l.distance = r; }
  mark(type, p, s, life) { const m = this.w.map, h = m.heightAt(p.x, p.z); if (h <= 0) { if (type === D.CRATER || type === D.SCORCH) return; this.g.decals.add(type, p.x, 0.4, p.z, s, life); return; } const e = 8; const nx = m.heightAt(p.x - e, p.z) - m.heightAt(p.x + e, p.z), nz = m.heightAt(p.x, p.z - e) - m.heightAt(p.x, p.z + e); this.g.decals.add(type, p.x, h, p.z, s, life, nx, e * 2, nz); }
  splash(p, s, n) {
    if (this.far(p, 5000)) return; const x = p.x, z = p.z; n = Math.ceil(n * lerp(0.6, 1, this.q));
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), r = rand(0, 2.2) * s, u = rand(9, 19) * Math.sqrt(s) * (i < n * 0.4 ? 1.3 : 0.8); this.g.fast.add(K.SPLASH, x + Math.cos(a) * r, 0.4, z + Math.sin(a) * r, Math.cos(a) * u * 0.16, u, Math.sin(a) * u * 0.16, 0.5 + Math.sqrt(s) * rand(0.8, 1.5), s * rand(0.7, 1.4), s * rand(3, 5), 0.95, 0.97, 1, 0.75, 0.5, -11); }
    if (s > 0.3) this.g.decals.add(D.FOAM, x, 0.3, z, s * 7, 2.5 + s * 1.6);
  }

  /* ------------------------------------------------ events */
  explosion({ pos, radius: r, kind, water }) {
    if (this.far(pos, 9000)) return; const g = this.g; const big = r > 30;
    this.flash(pos, r * 1.35); this.light(_a.copy(pos).setY(pos.y + r * 0.5), 1500 * r, r * 9, 0.55);
    if (water) { this.splash(pos, r * (kind === 'torpedo' ? 0.42 : 0.24), kind === 'torpedo' ? 34 : 20); this.mark(D.RING, pos, r * 3.6, 1.3); this.fireball(pos, r * 0.45, 5); if (kind === 'torpedo') { this.fireball(pos, r, 12); this.column(pos, r * 0.8, 8, 0.14, 8); } return; }
    this.fireball(pos, r * 0.62, big ? 17 : 11); this.sparks(pos, big ? 34 : 18, 30 + r, 1.7); this.chips(pos, _b.set(0, 8, 0), big ? 16 : 8, 12 + r * 0.5); this.column(pos, r * 0.62, big ? 12 : 7, kind === 'fire' ? 0.09 : 0.17, big ? 11 : 8); if (big) for (let i = 0; i < 8 * this.q; i++) g.smoke.add(K.FIRE, pos.x + rand(-r, r) * 0.2, pos.y + r * 0.3, pos.z + rand(-r, r) * 0.2, rand(-6, 6), r * rand(0.7, 1.25), rand(-6, 6), rand(3, 5.5), r * 0.3, r * rand(0.7, 1.05), 0.12, 0.11, 0.1, 1, 0.8, 1, rand(-0.4, 0.4));
    const h = this.w.map.surface(pos.x, pos.z); if (pos.y - h < 30) { this.mark(D.RING, pos, r * 2.8, 0.8); this.mark(D.SCORCH, pos, r * 0.75, 400); const n = Math.ceil(11 * this.q); for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-0.2, 0.2); g.smoke.add(K.SMOKE, pos.x + Math.cos(a) * r * 0.4, h + 1.5, pos.z + Math.sin(a) * r * 0.4, Math.cos(a) * r * 1.5, 2, Math.sin(a) * r * 1.5, rand(1.6, 3), r * 0.2, r * 0.7, 0.42, 0.36, 0.29, 0.6, 2.2); } }
  }
  planeBlast({ pos, vel, water, ground, plane }) {
    const s = plane.spec.bomber ? 2 : 1; this.flash(pos, 24 * s); this.light(pos, 42000 * s, 260, 0.5); this.fireball(pos, 9 * s, 14 * s, vel); this.sparks(pos, 26, 48, 1.7); this.chips(pos, vel, 26 * s, 20); this.column(pos, 9 * s, 6, 0.09, 6);
    if (water) { this.splash(pos, 3.2 * s, 24); this.mark(D.FOAM, pos, 26 * s, 12); } else if (ground) { this.mark(D.SCORCH, pos, 15 * s, 400); this.emitters().push({ pos: pos.clone(), t: 16, r: 5 * s, kind: 'burn' }); }
    if (!ground) for (const part of ['wingL', 'wingR', 'tail']) if (Math.random() < 0.7 && !(plane.lostWing < 0 && part === 'wingL') && !(plane.lostWing > 0 && part === 'wingR')) this.tear(plane, part, true);
  }
  planeHit({ plane, point, dmg, kind }) {
    const v = this.g.views.get(plane); if (v) v.hit = Math.min(1, v.hit + (kind === 'bullet' ? 0.35 : 0.9)); if (!point || this.far(point, 2600)) return;
    this.sparks(point, kind === 'bullet' ? 3 : 9, 18, 0.7); if (Math.random() < 0.6) this.g.fast.add(K.SMOKE, point.x, point.y, point.z, plane.vel.x * 0.5, plane.vel.y * 0.5, plane.vel.z * 0.5, 0.7, 0.35, 1.7, 0.2, 0.19, 0.18, 0.6, 2);
    if (kind !== 'bullet' || Math.random() < 0.22) this.chips(point, plane.vel, kind === 'bullet' ? 2 : 6, 9); if (kind === 'cannon') this.fireball(point, 1.4, 3, plane.vel);
  }
  flak(p) {
    this.flash(p, 9); this.light(p, 9000, 130, 0.2); const n = Math.ceil(5 * lerp(0.6, 1, this.q)); this.fireball(p, 3.4, 3); for (let i = 0; i < n; i++) this.g.smoke.add(K.SMOKE, p.x + rand(-2, 2), p.y + rand(-2, 2), p.z + rand(-2, 2), rand(-10, 10), rand(-8, 10), rand(-10, 10), rand(2.6, 5), 2.6, rand(7, 12), 0.07, 0.066, 0.063, 1, 2.6, 0, rand(-0.3, 0.3)); this.sparks(p, 7, 48, 0.8);
  }
  muzzle({ plane: p, kind }) {
    if (this.far(p.pos, 1400)) return; const can = kind === 'cannon', L = can ? p.spec.guns.cannon : p.spec.guns.mg;
    for (const m of kind === 'all' ? [...L, ...p.spec.guns.cannon] : L) {
      _a.set(m[0], m[1], m[2] - 0.5).applyQuaternion(p.quat).add(p.pos); const s = can ? 1.1 : 0.55;
      this.g.fast.add(K.GLOW, _a.x, _a.y, _a.z, p.vel.x, p.vel.y, p.vel.z, 0.055, s, s * 1.5, 6, 3.2, 1, 1, 0);
      this.g.fast.add(K.SPARK, _a.x, _a.y, _a.z, p.vel.x + p.fwd.x * 70, p.vel.y + p.fwd.y * 70, p.vel.z + p.fwd.z * 70, 0.05, s * 0.45, 0.1, 5, 2.4, 0.7, 1, 0.1);
      if (p.isPlayer || Math.random() < 0.3) { const o = Math.sign(m[0]) || 1; this.g.fast.add(K.CHIP, _a.x + p.fwd.x * -2, _a.y - 0.4, _a.z + p.fwd.z * -2, p.vel.x * 0.92 + p.right.x * o * 3 + rand(-2, 2), p.vel.y * 0.92 - 5, p.vel.z * 0.92 + p.right.z * o * 3 + rand(-2, 2), 1.1, can ? 0.07 : 0.045, 0.045, 0.85, 0.6, 0.22, 1, 0.6, -14, 9); }
      if (can) this.g.fast.add(K.SMOKE, _a.x, _a.y, _a.z, p.vel.x * 0.7, p.vel.y * 0.7, p.vel.z * 0.7, 0.5, 0.5, 2.2, 0.6, 0.58, 0.55, 0.4, 2);
    }
  }
  collapse(t) {
    if (t.airborne) { this.fireball(t.pos, 7, 10); this.sparks(t.pos, 16, 26, 1.3); if (!t.boss) this.emitters().push({ pos: t.pos, t: 7, r: 4, kind: 'burn' }); else if (t.type !== 'lev_bay') this.emitters().push({ follow: t, t: 60, r: 3.4, kind: 'burn' }); return; }
    if (t.isShip) {
      // A dying ship goes up in stages along her length, then burns until the sea closes over her.
      const at = (z) => { _a.set(rand(-0.25, 0.25) * t.B, 9, z).applyQuaternion(t.quat).add(t.pos); return _a; };
      for (let i = 0; i < 5; i++) this.w.after(i * 0.55 + rand(0, 0.3), () => { if (t.gone) return; const p = at((i / 4 - 0.5) * t.L * 0.7), r = clamp(t.L * 0.11, 6, 24); this.flash(p, r * 1.2); this.light(p, 30000, 240, 0.5); this.fireball(p, r, 9); this.column(p, r, 4, 0.1, 9); this.sparks(p, 14, 40, 1.4); this.chips(p, _b.set(0, 14, 0), 9, 20); if (t.fires.length < 6) t.fires.push([rand(-0.2, 0.2) * t.B, 9, (i / 4 - 0.5) * t.L * 0.7]); });
      return;
    }
    if (t.type === 'runway') return; const b = t.boxes[0], w = b[3], d = b[5], n = Math.ceil(clamp(w * d / 34, 4, 18) * this.q);
    for (let i = 0; i < n; i++) { _a.set(rand(-w, w), rand(0.5, 3), rand(-d, d)).applyQuaternion(t.quat).add(t.pos); this.g.smoke.add(K.SMOKE, _a.x, _a.y, _a.z, rand(-6, 6), rand(1, 7), rand(-6, 6), rand(3, 7), 4, rand(12, 22), 0.4, 0.35, 0.3, 0.75, 0.7, 0.3); }
    _b.copy(t.pos).setY(t.pos.y + 4); this.fireball(_b, clamp(w * 0.8, 5, 18), 9); this.chips(_b, _c.set(0, 14, 0), 16, 22); this.sparks(_b, 14, 34, 1.3);
    if (t.flammable || t.def.fire) { this.emitters().push({ pos: t.pos.clone(), t: 95, r: clamp(Math.sqrt(w * d) * 0.6, 3, 15), kind: 'burn', w, d, quat: t.quat }); this.light(_b, 60000, 260, 0.8); }
  }
  emitters() { return (this.em ||= []); }

  /** Part of an aircraft breaks away and tumbles. */
  tear(p, part, quiet) {
    if (!quiet) { _a.set(part === 'wingL' ? -3 : part === 'wingR' ? 3 : 0, 0, part === 'tail' ? 3.5 : 0).applyQuaternion(p.quat).add(p.pos); this.sparks(_a, 18, 30, 1.2); this.fireball(_a, 3, 5, p.vel); this.chips(_a, p.vel, 12, 14); }
    this.g.addWreck(p, part);
  }

  /* ------------------------------------------------ continuous */
  update(dt, w) {
    const g = this.g, T = atmos.uTime.value, every = (o, k, rate) => { const q = (o[k] = (o[k] || 0) + dt * rate); if (q < 1) return 0; const n = Math.floor(q); o[k] = q - n; return Math.min(n, 4); };
    for (const l of this.lights) { const u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = u.i * clamp(u.t / u.t0) ** 1.6; } else l.intensity = 0; }
    const Q = lerp(0.5, 1, this.q);
    for (const p of w.planes) {
      if (!p.alive) continue; const f = (p._fx ||= {}), far = this.far(p.pos, 3200); if (this.far(p.pos, 6500)) continue; const e = p.spec.design.eng, hurtE = 1 - p.frac('engine'), v = p.vel;
      const at = (x, y, z) => _a.set(x, y, z).applyQuaternion(p.quat).add(p.pos);
      if (p.fire > 0 || (p.dying > 0 && p.burnLook)) for (let i = every(f, 'a', 46 * Q); i > 0; i--) { const n = e[Math.random() * e.length | 0]; at(n.x + rand(-0.4, 0.4), n.y, n.z + 1.8 + rand(0, 1)); const s = p.spec.bomber ? 2.2 : 1; g.fast.add(K.FIRE, _a.x - v.x * dt * rand(0, 1), _a.y - v.y * dt * rand(0, 1), _a.z - v.z * dt * rand(0, 1), v.x * 0.72 + rand(-2, 2), v.y * 0.72 + rand(-1, 3), v.z * 0.72 + rand(-2, 2), rand(0.35, 0.8), 0.9 * s, 2.9 * s, 0.1, 0.09, 0.085, 1, 1.4, 2, rand(-2, 2)); if (i % 2) g.smoke.add(K.SMOKE, _a.x, _a.y, _a.z, v.x * 0.3 + rand(-1, 1), v.y * 0.2 + 1, v.z * 0.3 + rand(-1, 1), rand(2.6, 4.6), 1.3 * s, rand(6, 10) * s, 0.06, 0.057, 0.055, 0.82, 1.2, 0.4, rand(-0.3, 0.3)); }
      else if (hurtE > 0.45) { for (let i = every(f, 'b', (hurtE > 0.75 ? 26 : 14) * Q); i > 0; i--) { const n = e[0]; at(n.x, n.y, n.z + 2); const d = hurtE > 0.75 ? 0.09 : 0.42; g.smoke.add(K.SMOKE, _a.x - v.x * dt * rand(0, 1), _a.y - v.y * dt * rand(0, 1), _a.z - v.z * dt * rand(0, 1), v.x * 0.3 + rand(-1, 1), v.y * 0.2 + 0.5, v.z * 0.3 + rand(-1, 1), rand(1.6, 3.2), 0.7, rand(3, 6), d, d * 0.97, d * 0.94, 0.55, 1.3, 0.3); } }
      if (p.leak && !far) for (let i = every(f, 'c', 24 * Q); i > 0; i--) { at(rand(-0.8, 0.8), -0.3, 1); g.fast.add(K.SMOKE, _a.x, _a.y, _a.z, v.x * 0.45, v.y * 0.45, v.z * 0.45, rand(0.9, 1.6), 0.3, 1.7, 0.86, 0.88, 0.9, 0.4, 1.8); }
      if (p.dying > 0 && !p.burnLook) for (let i = every(f, 'd', 18 * Q); i > 0; i--) g.smoke.add(K.SMOKE, p.pos.x, p.pos.y, p.pos.z, v.x * 0.3, v.y * 0.3, v.z * 0.3, rand(2, 3.6), 1, 5.5, 0.28, 0.27, 0.26, 0.6, 1.2);
      // Exhaust: faint always, blue-white tongues with boost.
      if (!far && (p.isPlayer || p.boosting) && p.parts.engine.hp > 0) for (let i = every(f, 'e', p.boosting ? 60 : w.env.night ? 26 : 9); i > 0; i--) { const n = e[Math.random() * e.length | 0], s = Math.random() < 0.5 ? -1 : 1; at(n.x + s * n.r * 0.86, n.y - 0.2, n.z + (n.pusher ? -1 : 1.4)); const k = p.boosting ? 1 : 0.35; g.fast.add(K.GLOW, _a.x, _a.y, _a.z, v.x * 0.93, v.y * 0.93, v.z * 0.93, 0.07, 0.34 * k + 0.1, 0.16, p.boosting ? 2.6 : 3, p.boosting ? 2.2 : 1.1, p.boosting ? 5 : 0.3, 1, 0); if (p.boosting) g.fast.add(K.SMOKE, _a.x, _a.y, _a.z, v.x * 0.6, v.y * 0.6, v.z * 0.6, 0.8, 0.25, 1.4, 0.2, 0.19, 0.19, 0.28, 2); }
      const gl = clamp((p.g - 4.2) / 3) * (p.speed > 60 ? 1 : 0); if (!far && (gl > 0 || f.rib)) { f.rib = gl > 0 ? 1 : 0; f.rt = (f.rt || 0) + dt; if (f.rt > 0.028) { f.rt = 0; for (const s of [-1, 1]) { if (p.lostWing === s) continue; at(s * p.spec.design.wing.span * 0.98, wingTipY(p), p.spec.design.wing.z0 + p.spec.design.wing.sweep + 0.6); g.ribbons.push(p.id * 2 + (s > 0 ? 1 : 0), _a.x, _a.y, _a.z, gl, 0.028); } } }
      // Prop wash on the water.
      if (p.pos.y < 13 && !p.grounded && w.map.heightAt(p.pos.x, p.pos.z) < 0) for (let i = every(f, 'w', 26 * Q); i > 0; i--) g.fast.add(K.SPLASH, p.pos.x + rand(-3, 3), 0.5, p.pos.z + rand(-3, 3), v.x * 0.2 + rand(-3, 3), rand(1, 4), v.z * 0.2 + rand(-3, 3), rand(0.5, 1), 0.7, 3.2, 0.95, 0.97, 1, 0.38, 1.5, -4);
    }
    for (const b of w.ordnance.items) {
      const f = (b._fx ||= {});
      if (b.type === 'rocket' && b.t < 1.7) { for (let i = every(f, 'a', 70 * Q); i > 0; i--) { const q = rand(0, dt); g.smoke.add(K.FIRE, b.pos.x - b.vel.x * q, b.pos.y - b.vel.y * q, b.pos.z - b.vel.z * q, b.vel.x * 0.1 + rand(-2, 2), b.vel.y * 0.1 + rand(-2, 2), b.vel.z * 0.1 + rand(-2, 2), rand(0.7, 1.4), 0.4, 2.4, 0.62, 0.6, 0.58, 0.62, 2); } g.fast.add(K.GLOW, b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, 0.05, 1.5, 1.2, 6, 3, 1, 1, 0); }
      if (b.type === 'torpedo' && b.wet) for (let i = every(f, 'a', 34 * Q); i > 0; i--) g.fast.add(K.SPLASH, b.pos.x + rand(-0.6, 0.6), 0.35, b.pos.z + rand(-0.6, 0.6), rand(-1, 1), rand(0.2, 1), rand(-1, 1), rand(1.6, 3), 0.8, 3.4, 0.95, 0.98, 1, 0.5, 1);
    }
    // Burning ground, ships, chimneys, locomotive.
    for (const z of w.fires) for (let i = every(z, '_e', clamp(z.radius * 0.7, 6, 26) * Q * (this.far(z.pos, 3000) ? 0.4 : 1)); i > 0; i--) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * z.radius * 0.8, x = z.pos.x + Math.cos(a) * r, y = z.pos.z + Math.sin(a) * r; g.fast.add(K.FIRE, x, w.map.surface(x, y) + 1.4, y, rand(-1, 1), rand(5, 12), rand(-1, 1), rand(0.7, 1.4), 2.6, rand(5, 8), 0.07, 0.065, 0.06, 1, 0.6, 2); if (Math.random() < 0.3) g.smoke.add(K.SMOKE, x, w.map.surface(x, y) + 7, y, rand(-1, 1), rand(7, 13), rand(-1, 1), rand(7, 12), 5, rand(18, 30), 0.09, 0.085, 0.08, 0.8, 0.25, 0.3, rand(-0.2, 0.2)); }
    const em = this.emitters(); for (let i = em.length - 1; i >= 0; i--) { const e = em[i]; e.t -= dt; if (e.t <= 0) { em.splice(i, 1); continue; } const p = e.follow ? e.follow.pos : e.pos; if (this.far(p, 7500)) continue; const fade = clamp(e.t / 20); for (let k = every(e, '_a', (4 + e.r * 0.5) * Q); k > 0; k--) { const x = p.x + rand(-e.r, e.r) * 0.6, z = p.z + rand(-e.r, e.r) * 0.6; if (Math.random() < fade) g.fast.add(K.FIRE, x, p.y + 1, z, rand(-1, 1), rand(3, 8), rand(-1, 1), rand(0.6, 1.2), e.r * 0.42, e.r * 1.05, 0.07, 0.065, 0.06, 1, 0.8, 2); if (Math.random() < 0.55) g.smoke.add(K.SMOKE, x, p.y + e.r * 0.6, z, rand(-1.5, 1.5), rand(6, 12), rand(-1.5, 1.5), rand(7, 13), e.r * 0.6, e.r * rand(2, 3.2), 0.1, 0.095, 0.09, 0.75 * (0.4 + fade * 0.6), 0.25, 0.2, rand(-0.2, 0.2)); } }
    for (const t of w.targets) {
      if (t.isShip && !t.gone && !this.far(t.pos, 7000)) {
        const s = t.shipType; if (t.alive && s !== 'submarine' && s !== 'patrol') for (let i = every(t, '_f', 5 * Q); i > 0; i--) { const F = s === 'everlight' ? [17.5, 37, 18] : s === 'nightglass' ? [-18, 36, 16] : s === 'battleship' ? [0, 30, 12] : s === 'freighter' ? [0, 23, 31] : s === 'tanker' ? [0, 21, 45] : [0, 16, -6]; _a.set(...F).applyQuaternion(t.quat).add(t.pos); const d = t.team ? 0.16 : 0.3; g.smoke.add(K.SMOKE, _a.x, _a.y, _a.z, t.vel.x * 0.4 + rand(-0.6, 0.6), rand(3, 5), t.vel.z * 0.4 + rand(-0.6, 0.6), rand(4, 7), 1.8, rand(8, 13), d, d, d, 0.45, 0.4, 0.1); }
        for (const q of t.fires) for (let i = every(q, 'e', 9 * Q); i > 0; i--) { _a.set(q[0], Math.max(q[1], 4), q[2]).applyQuaternion(t.quat).add(t.pos); if (_a.y < 0) continue; g.fast.add(K.FIRE, _a.x + rand(-2, 2), _a.y, _a.z + rand(-2, 2), rand(-1, 1), rand(4, 9), rand(-1, 1), rand(0.6, 1.2), 2, 5, 0.08, 0.075, 0.07, 1, 0.7, 2); if (Math.random() < 0.5) g.smoke.add(K.SMOKE, _a.x, _a.y + 4, _a.z, rand(-1, 1), rand(6, 11), rand(-1, 1), rand(6, 11), 4, rand(16, 26), 0.1, 0.095, 0.09, 0.8, 0.3, 0.3); }
        if (t.sinking > 0) for (let i = every(t, '_s', 12 * Q); i > 0; i--) { _a.set(rand(-1, 1) * t.B * 0.6, 0, rand(-0.5, 0.5) * t.L).applyQuaternion(t.quat).add(t.pos); this.g.fast.add(K.SPLASH, _a.x, 0.4, _a.z, rand(-1, 1), rand(2, 9), rand(-1, 1), rand(0.8, 1.6), 2, 6, 0.95, 0.97, 1, 0.6, 0.6, -7); }
      } else if (t.type === 'factory' && t.alive && !this.far(t.pos, 5000)) for (let i = every(t, '_f', 5 * Q); i > 0; i--) { _a.set([-16, 0, 16][Math.random() * 3 | 0], 41, 26).applyQuaternion(t.quat).add(t.pos); g.smoke.add(K.SMOKE, _a.x, _a.y, _a.z, rand(-0.4, 0.4), rand(3, 5), rand(-0.4, 0.4), rand(5, 9), 2.4, rand(10, 16), 0.24, 0.23, 0.22, 0.5, 0.3, 0.05); }
      else if (t.car === 'loco' && t.alive && !this.far(t.pos, 5500)) for (let i = every(t, '_f', 22 * Q); i > 0; i--) { _a.set(0, 5, -7.3).applyQuaternion(t.quat).add(t.pos); const d = rand(0.45, 0.8); g.smoke.add(K.SMOKE, _a.x, _a.y, _a.z, t.vel.x * 0.3 + rand(-0.6, 0.6), rand(7, 11), t.vel.z * 0.3 + rand(-0.6, 0.6), rand(3.5, 6), 1.2, rand(7, 11), d, d, d, 0.62, 0.7, 0.4); }
    }
  }
  clear() { this.em = []; for (const l of this.lights) { l.intensity = 0; l.userData.t = 0; } }
}
const wingTipY = (p) => { const w = p.spec.design.wing; return w.kink ? w.y + w.kink.at * w.span * w.kink.dih + (1 - w.kink.at) * w.span * w.kink.dih2 : w.y + w.span * w.dih; };
export { smooth, _q };
