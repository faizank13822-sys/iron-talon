import { V3, Q4, G, clamp, rand, leadPoint } from '../core/math.js';
import { ROUNDS } from './guns.js';

const _p = new V3(), _d = new V3(), _t = new V3(), _q = new Q4(), _b = new V3(), ZERO = new V3();

/**
 * Gunners on bombers, ships and the ground, plus heavy flak. Flak shells are
 * timed fuses: each burst is worked out from where the target will be.
 */
export class TurretSystem {
  constructor(world) { this.world = world; this.list = []; this.bursts = []; }

  /**
   * o: owner, pos (local), dir (local), cone, range, kind ('gun'|'flak'), skill, rate, team
   */
  add(o) {
    const t = { cone: 1.6, range: 520, kind: 'gun', skill: 0.4, rate: 0.13, hp: 1, cool: rand(0, 1), burst: 0, scan: rand(0, 0.5), target: null, aim: new V3(0, 0, 1), alive: true, dmgMul: 1, ...o };
    t.pos = new V3(...(Array.isArray(o.pos) ? o.pos : [o.pos.x, o.pos.y, o.pos.z]));
    t.dir = new V3(...(Array.isArray(o.dir) ? o.dir : [o.dir.x, o.dir.y, o.dir.z])).normalize();
    this.list.push(t);
    return t;
  }
  mountPlane(p, skill) {
    for (const g of p.spec.gunner) {
      p.turrets.push(this.add({ owner: p, team: p.team, pos: g.pos, dir: g.dir, cone: g.cone, range: p.isPlayer ? 520 : p.spec.bomber ? 480 : 380, skill: skill ?? (p.isPlayer ? 0.62 : 0.4), rate: p.isPlayer ? 0.095 : 0.14, dmgMul: p.isPlayer ? 1.4 * p.dmgMul : 1, name: g.name }));
    }
  }

  world2(t, out) { return out.copy(t.pos).applyQuaternion(t.owner.quat).add(t.owner.pos); }

  step(dt) {
    const w = this.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i], o = t.owner;
      if (!o.alive || o.gone) { this.list.splice(i, 1); continue; }
      if (!t.alive || o.dying || o.sinking || o.grounded || t.off) continue;
      t.cool -= dt; t.scan -= dt;
      this.world2(t, _p);
      if (t.scan <= 0) {
        t.scan = rand(0.25, 0.5);
        t.target = this.choose(t, _p);
      }
      const tg = t.target;
      if (!tg || tg.down || !tg.alive) { t.target = null; continue; }
      if (t.kind === 'flak') this.flak(t, tg, _p);
      else this.gun(t, tg, _p, dt);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.bursts.splice(i, 1);
      w.bus.emit('flak', { pos: b.pos, team: b.team });
      for (const p of w.planes) {
        if (!p.alive || p.team === b.team) continue;
        const d = p.pos.distanceTo(b.pos);
        if (d < b.radius) {
          const keys = Object.keys(p.parts);
          p.damage(keys[Math.floor(Math.random() * keys.length)], b.dmg * (1 - d / b.radius * 0.7), b.owner, b.pos, 'flak');
        }
        if (p.isPlayer && d < 90) w.bus.emit('shake', { amount: (1 - d / 90) * 0.8 });
      }
    }
  }

  choose(t, p) {
    const w = this.world;
    let best = null, bd = t.range;
    _q.copy(t.owner.quat);
    for (const e of w.planes) {
      if (e.team === t.team || e.down || e.grounded) continue;
      const d = e.pos.distanceTo(p);
      if (d > bd) continue;
      if (e.inCloud > 0.6 && d > 150) continue;
      if (w.env.night && !e.lit && d > (t.kind === 'flak' ? 380 : 300)) continue;   // hard to aim in the dark
      _d.copy(e.pos).sub(p).divideScalar(d);
      _b.copy(t.dir).applyQuaternion(_q);
      if (Math.acos(clamp(_d.dot(_b), -1, 1)) > t.cone) continue;
      bd = d * (e.isPlayer ? 0.85 : 1); best = e;
    }
    return best;
  }

  gun(t, tg, p, dt) {
    const w = this.world, R = ROUNDS[t.round || 'turret'];
    leadPoint(p, t.owner.vel || ZERO, tg.pos, tg.vel, R.speed, _t, G * R.grav);
    _d.copy(_t).sub(p).normalize();
    t.aim.copy(_d);
    if (t.cool > 0) return;
    if (t.burst <= 0) { t.burst = Math.floor(rand(5, 12)); t.sound = true; }
    const lit = w.env.night && tg.lit ? 0.7 : 1;
    const e = (1.1 - t.skill) * 0.05 * (t.team === 1 ? w.enemyAimError : 0.8) * lit;
    _d.x += rand(-e, e); _d.y += rand(-e, e); _d.z += rand(-e, e);
    _d.normalize();
    p.addScaledVector(_d, 1.5);
    const kind = t.round || 'turret';
    w.guns.spawn(kind, p, _d, t.owner.vel || ZERO, t.owner.kind === 'plane' ? t.owner : t.credit || null, t.team, t.dmgMul);
    if (t.sound) { t.sound = false; w.bus.emit('turretFire', { pos: p, player: t.owner.isPlayer, aa: !!t.round }); }
    t.burst--;
    t.cool = t.burst > 0 ? t.rate : rand(0.6, 1.6) * (t.team === 1 ? w.enemyRest : 0.8);
  }

  flak(t, tg, p) {
    const w = this.world;
    if (t.cool > 0) return;
    const d = tg.pos.distanceTo(p);
    if (d < 160 && !t.close) { t.cool = 0.6; return; }
    const tof = d / 620;
    const lit = tg.lit ? 0.55 : 1;
    const e = (18 + d * 0.05) * (1.25 - t.skill) * (t.team === 1 ? w.enemyAimError : 1) * lit;
    const pos = new V3().copy(tg.pos).addScaledVector(tg.vel, tof);
    pos.x += rand(-e, e); pos.y += rand(-e, e) * 0.8; pos.z += rand(-e, e);
    t.aim.copy(pos).sub(p).normalize();
    this.bursts.push({ t: tof, pos, team: t.team, radius: 30, dmg: (t.dmg || 26), owner: t.owner.kind === 'plane' ? t.owner : null });
    w.bus.emit('flakFire', { pos: p.clone(), dir: t.aim });
    t.cool = rand(1.5, 2.8) * (t.team === 1 ? w.enemyRest : 0.9) * (t.slow || 1);
  }
}
