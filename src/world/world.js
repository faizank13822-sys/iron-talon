import { V3, Q4, G, clamp, rand, damp, smooth, segPointDistSq } from '../core/math.js';
import { Bus } from '../core/bus.js';
import { Plane } from '../flight/aircraft.js';
import { Guns } from '../weapons/guns.js';
import { Ordnance } from '../weapons/ordnance.js';
import { TurretSystem } from '../weapons/turrets.js';
import { Pilot, Director } from '../enemies/pilot.js';

const _a = new V3(), _b = new V3(), _q = new Q4();

/**
 * The whole battle as plain data. It knows nothing about rendering, so it can
 * run at full speed without a screen (that is how the automated tests play it).
 */
export class World {
  constructor(o) {
    this.map = o.map;
    this.env = o.env || {};
    this.bus = o.bus || new Bus();
    this.veteran = !!o.veteran;
    this.aimAssist = !this.veteran;
    this.playerDamageMul = this.veteran ? 1.05 : 0.46;
    this.enemyAimError = this.veteran ? 0.85 : 1.3;
    this.enemyRest = this.veteran ? 0.8 : 1.35;
    this.damagePull = this.veteran ? 1 : 0.6;
    this.bleed = this.veteran ? 1.1 : 0.85;
    this.fuelRate = 1;
    this.sight = this.env.sight || 4200;
    this.ceiling = 3000;
    this.softCeil = 1450;                // enemies prefer to fight below this
    this.targetCeil = 220;
    this.time = 0;
    this.planes = []; this.targets = []; this.chutes = []; this.zones = []; this.fires = []; this.things = [];
    this.guns = new Guns(this);
    this.ordnance = new Ordnance(this);
    this.turrets = new TurretSystem(this);
    this.director = new Director(this);
    this.director.max = this.veteran ? 3 : 2;
    this.player = null;
    this.sunDir = new V3(0.3, 0.3, -1).normalize();
    this.sunBlind = this.env.sunBlind ?? true;
    this.clouds = null;
    this.timers = [];
    this.stats = { kills: 0, ground: 0, ships: 0, aces: [], bonusCredits: 0, damage: 0, bombsDropped: 0, bombsHit: 0 };
    this.trackTarget = null;
  }

  spawn(type, o = {}) {
    const p = new Plane(this, type, o);
    this.planes.push(p);
    if (o.isPlayer) this.player = p;
    if (o.ai) new Pilot(p, o.ai);
    if (p.spec.gunner) this.turrets.mountPlane(p, o.gunnerSkill);
    this.bus.emit('spawn', p);
    return p;
  }
  despawn(p) {
    p.alive = false; p.gone = true;
    this.bus.emit('despawn', p);
  }
  addTarget(t) { this.targets.push(t); this.bus.emit('target', t); return t; }
  addChute(p) {
    const c = { pos: p.pos.clone().addScaledVector(p.upv, 3), vel: p.vel.clone().multiplyScalar(0.35).addScaledVector(p.upv, 7), t: 0, team: p.team, seed: Math.random() * 9 };
    this.chutes.push(c);
    this.bus.emit('chute', c);
  }
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }

  enemies(team = 1) { let n = 0; for (const p of this.planes) if (p.team === team && p.alive && !p.dying) n++; return n; }

  /** Blast damage to everything near a point. */
  explode(pos, o) {
    const { radius = 14, dmg = 100, src = null, team = -1, kind = 'bomb', quiet = false } = o;
    if (!quiet) this.bus.emit('explosion', { pos: pos.clone(), radius, kind, water: o.water, src });
    for (const p of this.planes) {
      if (!p.alive || p.team === team || (p === src && kind !== 'flak')) continue;
      const d = p.pos.distanceTo(pos) - p.radius * 0.4;
      if (d > radius) continue;
      const f = 1 - clamp(d / radius) * 0.8;
      const keys = Object.keys(p.parts);
      p.damage(keys[Math.floor(Math.random() * keys.length)], dmg * f * (o.air ?? 0.5), src, p.pos, kind);
      if (p.isPlayer) this.bus.emit('shake', { amount: f * 1.2 });
    }
    for (const t of this.targets) {
      if (!t.alive || t.team === team) continue;
      const d = t.distTo(pos);
      if (d > radius) continue;
      t.hit(dmg * (1 - clamp(d / radius) * 0.75), src, pos, kind);
    }
  }

  /** Flight deck under a point, if any. */
  deckAt(pos, tol = 10) {
    for (const t of this.targets) {
      if (!t.deck || !t.alive || t.sinking) continue;
      const D = t.deck;
      _a.copy(pos).sub(t.pos).applyQuaternion(_q.copy(t.quat).invert());
      if (Math.abs(_a.x) < D.w && _a.z > D.z0 && _a.z < D.z1 && _a.y > D.y - 8 && _a.y < D.y + tol) {
        const out = t.deckOut ||= { ship: t, y: 0, vel: t.vel, fwd: new V3(), right: new V3(), local: new V3() };
        out.y = t.pos.y + D.y; out.local.copy(_a);
        out.fwd.set(0, 0, -1).applyQuaternion(t.quat); out.right.set(1, 0, 0).applyQuaternion(t.quat);
        return out;
      }
    }
    return null;
  }
  stripAt(pos) {
    for (const s of this.map.strips || []) {
      const c = Math.cos(s.rot), n = Math.sin(s.rot);
      const dx = pos.x - s.x, dz = pos.z - s.z;
      const lx = dx * c + dz * n, lz = -dx * n + dz * c;
      if (Math.abs(lx) < s.w / 2 + 8 && Math.abs(lz) < s.l / 2 + 40) return s;
    }
    return null;
  }

  step(dt) {
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.time >= this.timers[i].t) this.timers.splice(i, 1)[0].fn();
    this.clouds?.step?.(dt);
    if (this.clouds) for (const p of this.planes) if (p.alive) p.inCloud = this.clouds.density(p.pos);
    for (const p of this.planes) if (p.alive && p.pilot) p.pilot.update(dt);
    for (const p of this.planes) if (p.alive) p.step(dt);
    for (const t of this.things) t.step(dt);
    for (const t of this.targets) t.step(dt);
    if (this.player) this.player.lit = this.player.litT > this.time;
    this.turrets.step(dt);
    this.guns.step(dt);
    this.ordnance.step(dt);
    this.stepFires(dt);
    this.stepChutes(dt);
    this.stepZones(dt);
    this.collide();
    for (let i = this.planes.length - 1; i >= 0; i--) {
      const p = this.planes[i];
      if (!p.alive && !p.isPlayer) this.planes.splice(i, 1);
    }
  }

  stepChutes(dt) {
    for (let i = this.chutes.length - 1; i >= 0; i--) {
      const c = this.chutes[i];
      c.t += dt;
      const open = smooth(0.5, 1.6, c.t);
      c.vel.y += (-G + open * (G + (-6 - c.vel.y) * 2)) * dt;
      c.vel.x += (Math.sin(c.t * 0.4 + c.seed) * 2 - c.vel.x) * damp(0.3 + open, dt);
      c.vel.z += (Math.cos(c.t * 0.3 + c.seed) * 2 - c.vel.z) * damp(0.3 + open, dt);
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < this.map.surface(c.pos.x, c.pos.z) + 1 || c.t > 90) { this.bus.emit('chuteDown', c); this.chutes.splice(i, 1); }
    }
  }

  /** Burning areas from fire bombs and broken fuel lines. */
  addFire(pos, radius, time, src, team = 0) {
    for (const f of this.fires) if (f.pos.distanceToSquared(pos) < radius * radius * 0.3) { f.t = Math.max(f.t, time); return f; }
    const f = { pos: pos.clone(), radius, t: time, src, team, tick: 0 };
    this.fires.push(f);
    this.bus.emit('fireZone', f);
    return f;
  }
  stepFires(dt) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t -= dt; f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.5;
        for (const t of this.targets) if (t.alive && t.team !== f.team && t.distTo(f.pos) < f.radius) t.hit((t.flammable ? 34 : 9), f.src, f.pos, 'fire');
      }
      if (f.t <= 0) this.fires.splice(i, 1);
    }
  }

  stepZones(dt) {
    const p = this.player;
    for (const z of this.zones) {
      z.t = (z.t || 0) + dt;
      if (z.follow) z.pos.copy(z.follow.pos).add(z.off);
      if (!p || p.down || z.off_) continue;
      z.cool = Math.max(0, (z.cool || 0) - dt);
      const d = p.pos.distanceTo(z.pos);
      const hit = segPointDistSq(p.pos.x, p.pos.y, p.pos.z, p.pos.x - p.vel.x * dt, p.pos.y - p.vel.y * dt, p.pos.z - p.vel.z * dt, z.pos.x, z.pos.y, z.pos.z) < z.radius * z.radius;
      z.dist = d;
      if (hit && z.cool <= 0) {
        if (z.type === 'supply') { p.service(1, 0.45); z.cool = 25; this.bus.emit('supply', z); } else { z.cool = 1; z.onEnter?.(z); }
      }
    }
  }

  collide() {
    const P = this.planes;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      if (!a.alive || a.grounded) continue;
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j];
        if (!b.alive || b.grounded) continue;
        if (a.team === b.team && !(a.isPlayer || b.isPlayer)) continue;
        const r = (a.radius + b.radius) * 0.36;
        if (a.pos.distanceToSquared(b.pos) < r * r) {
          if (a.team === b.team) { _a.copy(a.pos).sub(b.pos).normalize(); a.pos.addScaledVector(_a, 0.6); b.pos.addScaledVector(_a, -0.6); continue; }
          if (a.ramT > this.time || b.ramT > this.time) continue;
          a.ramT = b.ramT = this.time + 1.2;
          const parts = ['wingL', 'wingR', 'engine', 'tail'];
          const hit = (p, o) => { const k = parts[Math.floor(Math.random() * 4)]; p.damage(k, p.parts[k].max * (p.isPlayer ? (this.veteran ? 0.9 : 1.1) : 1.3) * clamp(o.spec.mass / p.spec.mass, 0.6, 1.6), o, p.pos, 'crash'); };
          hit(a, b); hit(b, a);
          this.bus.emit('ram', { pos: _b.copy(a.pos).lerp(b.pos, 0.5).clone(), a, b });
        }
      }
      if (a.pos.y < this.targetCeil || this.airTargets) {
        for (const t of this.targets) {
          if (!t.alive || t.noCrash) continue;
          const d2 = t.pos.distanceToSquared(a.pos);
          if (d2 > (t.radius + 5) * (t.radius + 5)) continue;
          if (t.deck && this.deckAt(a.pos, 30)) continue;
          if (t.contains(a.pos, 1.2)) {
            t.hit(a.isPlayer ? 160 : 220, a, a.pos, 'crash');
            if (t.light) a.damage('wingL', a.parts.wingL.max * 0.35, null, a.pos, 'crash');
            else { a.hitName = t.boss ? 'the Leviathan' : t.name ? `the ${t.name.toLowerCase()}` : 'something solid'; a.crash('ground'); }
            break;
          }
        }
      }
    }
  }
}
