import { V3, Q4, G, rand, clamp, segBox, leadPoint } from '../core/math.js';

const MAX = 1400;
const _a = new V3(), _b = new V3(), _d = new V3(), _q = new Q4(), _l0 = new V3(), _l1 = new V3(), _m = new V3();

/** What each round does. grav is a share of real gravity, so drop stays gentle. */
export const ROUNDS = {
  mg: { speed: 620, dmg: 7, life: 1.5, grav: 0.75, r: 0.5, color: 0 },
  cannon: { speed: 500, dmg: 34, life: 1.9, grav: 1, r: 0.8, color: 1, blast: 5 },
  enemyMg: { speed: 540, dmg: 4.6, life: 1.4, grav: 0.75, r: 0.4, color: 2 },
  enemyCannon: { speed: 460, dmg: 15, life: 1.7, grav: 1, r: 0.6, color: 3 },
  turret: { speed: 500, dmg: 3.4, life: 1.3, grav: 0.6, r: 0.4, color: 2 },
  aa: { speed: 430, dmg: 5.5, life: 2.2, grav: 0.8, r: 0.5, color: 4 },
  ally: { speed: 580, dmg: 4.6, life: 1.4, grav: 0.75, r: 0.5, color: 0 },
};

export const GUN_MODES = {
  1: { id: 'mg', name: 'WING GUNS', heat: 1.05, spread: 0.0042 },
  2: { id: 'cannon', name: 'CANNONS', heat: 5.4, spread: 0.0026 },
  3: { id: 'burst', name: 'BURST', heat: 0.6, spread: 0.0014 },
  4: { id: 'all', name: 'ALL GUNS', heat: 2, spread: 0.0062 },
};

/** Pooled bullets with travel time and drop. Nothing here is hitscan. */
export class Guns {
  constructor(world) {
    this.world = world;
    this.n = MAX;
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.max = new Float32Array(MAX);
    this.kind = new Array(MAX).fill(null);
    this.owner = new Array(MAX).fill(null);
    this.team = new Uint8Array(MAX);
    this.dmg = new Float32Array(MAX);
    this.near = new Uint8Array(MAX);
    this.head = 0;
    this.high = 0;
  }

  spawn(kind, pos, dir, inherit, owner, team, dmgMul = 1) {
    const R = ROUNDS[kind];
    const i = this.head;
    this.head = (this.head + 1) % MAX;
    const j = i * 3;
    this.pos[j] = pos.x; this.pos[j + 1] = pos.y; this.pos[j + 2] = pos.z;
    this.vel[j] = dir.x * R.speed + inherit.x;
    this.vel[j + 1] = dir.y * R.speed + inherit.y;
    this.vel[j + 2] = dir.z * R.speed + inherit.z;
    this.life[i] = R.life; this.max[i] = R.life;
    this.kind[i] = R; this.owner[i] = owner; this.team[i] = team; this.dmg[i] = R.dmg * dmgMul; this.near[i] = 0;
    return i;
  }

  /** Fire a plane's fixed guns according to its mode, heat and ammo. */
  fire(p, dt) {
    const t = p.gunT, w = this.world;
    t.mg -= dt; t.cannon -= dt; t.burst -= dt;
    if (p.dying || p.gunJam) return;
    const mode = GUN_MODES[p.gunMode];
    const all = p.gunMode === 4;
    const wantMg = p.gunMode === 1 || all, wantCan = p.gunMode === 2 || all;
    if (p.gunMode === 3) {
      if (p.trigger && t.burstLeft <= 0 && t.burst <= 0) t.burstLeft = 7;
      if (t.burstLeft > 0 && t.mg <= 0) {
        t.burstLeft--;
        t.mg = 0.052;
        if (t.burstLeft === 0) t.burst = 0.27;
        this.volley(p, 'mg', mode, 1.35);
        if (t.burstLeft === 6) w.bus.emit('gunshot', { plane: p, kind: 'burst' });
      }
      return;
    }
    if (!p.trigger) return;
    if (wantMg && t.mg <= 0 && p.spec.guns.mg.length) {
      t.mg = all ? 0.07 : 0.082;
      if (this.volley(p, 'mg', mode, 1)) w.bus.emit('gunshot', { plane: p, kind: all ? 'all' : 'mg' });
    }
    if (wantCan && t.cannon <= 0 && p.spec.guns.cannon.length) {
      t.cannon = all ? 0.24 : 0.3;
      if (p.cannonAmmo > 0) {
        if (this.volley(p, 'cannon', mode, 1)) w.bus.emit('gunshot', { plane: p, kind: 'cannon' });
      } else if (p.isPlayer && p.gunMode === 2) w.bus.emit('dry', p);
    }
  }

  volley(p, what, mode, dmgMul) {
    const guns = p.spec.guns[what];
    if (what === 'mg') { if (p.mgAmmo <= 0) return false; p.mgAmmo -= guns.length; } else p.cannonAmmo = Math.max(0, p.cannonAmmo - guns.length);
    const conv = what === 'mg' ? 270 : 300;
    const friendly = p.team === 0;
    const kind = p.isPlayer ? what : friendly ? 'ally' : what === 'mg' ? 'enemyMg' : 'enemyCannon';
    const R = ROUNDS[kind];
    const spread = mode.spread * (p.isPlayer ? 1 : 1.5);
    const tof = conv / R.speed;
    // Sights are zeroed at convergence range, so aim slightly high for the drop.
    _b.copy(p.pos).addScaledVector(p.fwd, conv).addScaledVector(p.upv, 0.5 * G * R.grav * tof * tof);
    if (p.isPlayer && this.world.aimAssist) this.assist(p, _b, R, conv);
    for (const g of guns) {
      _a.set(g[0], g[1], g[2]).applyQuaternion(p.quat).add(p.pos);
      _d.copy(_b).sub(_a).normalize();
      _d.x += rand(-spread, spread); _d.y += rand(-spread, spread); _d.z += rand(-spread, spread);
      this.spawn(kind, _a, _d.normalize(), p.vel, p, p.team, dmgMul * p.dmgMul * (p.bounce > 0 ? 1.5 : 1));
      p.shotsFired++;
    }
    p.gunHeat += mode.heat * (what === 'cannon' && mode.id === 'all' ? 3.2 : 1) * p.heatMul;
    if (what === 'cannon') p.vel.addScaledVector(p.fwd, -0.55);
    if (p.gunHeat >= 100 && !p.gunJam) { p.gunJam = true; p.gunHeat = 100; this.world.bus.emit('gunsJam', p); }
    return true;
  }

  /** Easy mode bends rounds a little towards a good shot. It never aims for you. */
  assist(p, aim, R, conv) {
    let best = null, bestA = 0.05;
    _d.copy(aim).sub(p.pos).normalize();
    const test = (t, vel) => {
      const dist = t.pos.distanceTo(p.pos);
      if (dist > 700 || dist < 30) return;
      leadPoint(p.pos, p.vel, t.pos, vel, R.speed, _m, G * R.grav);
      _m.sub(p.pos);
      const len = _m.length();
      const ang = Math.acos(clamp(_m.dot(_d) / len, -1, 1));
      const win = 0.032 + (t.radius || 6) / dist * 0.5;
      if (ang < win && ang < bestA) { bestA = ang; best = _l0.copy(_m).divideScalar(len); }
    };
    for (const e of this.world.planes) if (e.alive && !e.dying && e.team !== p.team) test(e, e.vel);
    for (const t of this.world.targets) if (t.alive && t.team === 1 && t.airborne) test(t, t.vel);
    if (best) aim.copy(p.pos).addScaledVector(_d.lerp(best, 0.62).normalize(), conv);
  }

  step(dt) {
    const { pos, vel, life } = this, w = this.world;
    const planes = w.planes, targets = w.targets, map = w.map;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const R = this.kind[i], j = i * 3;
      const x0 = pos[j], y0 = pos[j + 1], z0 = pos[j + 2];
      vel[j + 1] -= G * R.grav * dt;
      const x1 = x0 + vel[j] * dt, y1 = y0 + vel[j + 1] * dt, z1 = z0 + vel[j + 2] * dt;
      pos[j] = x1; pos[j + 1] = y1; pos[j + 2] = z1;
      const team = this.team[i];
      const seg = Math.abs(x1 - x0) + Math.abs(y1 - y0) + Math.abs(z1 - z0);
      let done = false;
      for (let k = 0; k < planes.length; k++) {
        const p = planes[k];
        if (!p.alive || p.team === team || p.grounded && !p.isPlayer) continue;
        const dx = p.pos.x - x1, dy = p.pos.y - y1, dz = p.pos.z - z1;
        const rr = p.radius + seg + 2;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > rr * rr) {
          if (p.isPlayer && !this.near[i] && d2 < 900) { this.near[i] = 1; w.bus.emit('nearMiss', { d: Math.sqrt(d2), owner: this.owner[i] }); }
          continue;
        }
        if (this.hitPlane(i, p, x0, y0, z0, x1, y1, z1, R)) { done = true; break; }
      }
      if (done) { life[i] = 0; continue; }
      if (y1 < w.targetCeil || w.airTargets) {
        for (let k = 0; k < targets.length; k++) {
          const t = targets[k];
          if (!t.alive || t.team === team || t.noBullets) continue;
          const dx = t.pos.x - x1, dy = t.pos.y - y1, dz = t.pos.z - z1, rr = t.radius + seg;
          if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
          const h = t.segHit(x0, y0, z0, x1, y1, z1, R.r + (w.aimAssist && team === 0 ? 0.8 : 0));
          if (h >= 0) {
            _a.set(x0 + (x1 - x0) * h, y0 + (y1 - y0) * h, z0 + (z1 - z0) * h);
            t.hit(this.dmg[i], this.owner[i], _a, R.blast ? 'cannon' : 'bullet');
            w.bus.emit('bulletHit', { pos: _a, target: t, heavy: !!R.blast });
            if (this.owner[i]) this.owner[i].shotsHit++;
            done = true; break;
          }
        }
      }
      if (done) { life[i] = 0; continue; }
      if (y1 < map.maxHeight + 2) {
        const h = map.heightAt(x1, z1);
        if (y1 < (h > 0 ? h : 0)) {
          _a.set(x1, h > 0 ? h : 0, z1);
          w.bus.emit('bulletGround', { pos: _a, water: h <= 0, heavy: !!R.blast });
          life[i] = 0;
        }
      }
    }
  }

  hitPlane(i, p, x0, y0, z0, x1, y1, z1, R) {
    _q.copy(p.quat).invert();
    // Work in the target's frame so fast crossing shots still register.
    const back = 1 / 60;
    _l0.set(x0 - p.pos.x + p.vel.x * back, y0 - p.pos.y + p.vel.y * back, z0 - p.pos.z + p.vel.z * back).applyQuaternion(_q);
    _l1.set(x1 - p.pos.x, y1 - p.pos.y, z1 - p.pos.z).applyQuaternion(_q);
    const pad = R.r + (this.world.aimAssist && this.team[i] === 0 ? 0.35 : 0);
    let best = 2, part = null;
    for (const b of p.boxes) {
      const t = segBox(_l0.x, _l0.y, _l0.z, _l1.x, _l1.y, _l1.z, b[1], b[2], b[3], b[4] + pad, b[5] + pad, b[6] + pad);
      if (t >= 0 && t < best) { best = t; part = b[0]; }
    }
    if (!part) return false;
    _a.set(x0 + (x1 - x0) * best, y0 + (y1 - y0) * best, z0 + (z1 - z0) * best);
    const o = this.owner[i];
    p.damage(part, this.dmg[i], o, _a, R.blast ? 'cannon' : 'bullet');
    if (o) o.shotsHit++;
    return true;
  }
  clear() { this.life.fill(0); }
}
