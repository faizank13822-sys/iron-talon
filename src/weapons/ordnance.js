import { V3, Q4, G, clamp, rand, quatLook, UP, dirFrom, headingOf, damp } from '../core/math.js';

const _a = new V3(), _b = new V3(), _d = new V3(), _q = new Q4();

export const ORDNANCE = {
  rocket: { name: 'ROCKETS', short: 'RKT', dmg: 170, radius: 13, cool: 0.32, hint: 'Tap for a pair, hold for the lot' },
  dive: { name: 'DIVE BOMB', short: 'DIVE', dmg: 520, radius: 38, cool: 0.6, hint: 'Steep dive for accuracy' },
  carpet: { name: 'CARPET BOMBS', short: 'CRPT', dmg: 130, radius: 24, cool: 1.1, hint: 'Fly level across the target' },
  skip: { name: 'SKIP BOMB', short: 'SKIP', dmg: 640, radius: 26, cool: 0.6, hint: 'Low and fast over water' },
  torpedo: { name: 'TORPEDO', short: 'TORP', dmg: 1650, radius: 22, cool: 1.2, hint: 'Low, slow and level' },
  fire: { name: 'FIRE BOMBS', short: 'FIRE', dmg: 110, radius: 30, cool: 0.45, hint: 'Best against fuel' },
};
export const WEAPON_ORDER = ['rocket', 'dive', 'carpet', 'skip', 'torpedo', 'fire'];
export const TORP = { maxAlt: 55, maxSpeed: 98 };
export const SKIP = { minSpeed: 72, maxAlt: 60 };

/** Everything that falls off, flies off or swims away from an aircraft. */
export class Ordnance {
  constructor(world) {
    this.world = world;
    this.items = [];
    this.free = [];
    this.queue = [];
  }

  make(type, p) {
    const it = this.free.pop() || { pos: new V3(), vel: new V3(), quat: new Q4(), old: new V3() };
    it.type = type; it.owner = p; it.team = p.team; it.t = 0; it.dmgMul = 1; it.alive = true;
    it.bounces = 0; it.wet = false; it.scored = false; it.seed = Math.random() * 10;
    it.pos.copy(p.pos).addScaledVector(p.upv, -1.6);
    it.vel.copy(p.vel); it.quat.copy(p.quat); it.old.copy(it.pos);
    this.items.push(it);
    return it;
  }

  /** Player and AI both release through here. Returns false when nothing left the rack. */
  drop(type, p, o = {}) {
    const w = this.world;
    if (type === 'rocket') {
      const off = o.offset ?? 2.6;
      for (const s of [-1, 1]) {
        if (p.stores.rocket <= 0 && !o.free) break;
        if (!o.free) p.stores.rocket--;
        const r = this.make('rocket', p);
        r.pos.addScaledVector(p.right, s * off);
        r.vel.addScaledVector(p.fwd, 45);
        r.vel.x += rand(-1.2, 1.2); r.vel.y += rand(-1.2, 1.2); r.vel.z += rand(-1.2, 1.2);
      }
      w.bus.emit('release', { type, plane: p });
      return true;
    }
    const it = this.make(type, p);
    if (type === 'carpet') { it.pos.addScaledVector(p.right, rand(-1.4, 1.4)); }
    if (type === 'dive') {
      const steep = clamp((-p.fwd.y - 0.35) / 0.4);
      it.dmgMul = 1 + steep * 0.4; it.steep = steep;
      const e = o.spread !== undefined ? o.spread * 0.18 : (1 - steep) * 7;
      it.vel.x += rand(-e, e); it.vel.z += rand(-e, e);
    } else if (o.spread) { const e = o.spread * 0.12; it.vel.x += rand(-e, e); it.vel.z += rand(-e, e); }
    if (type === 'fire') { it.vel.x += rand(-3, 3); it.vel.z += rand(-3, 3); }
    if (type === 'torpedo') { it.alt0 = p.pos.y; it.spd0 = p.speed; it.lvl = Math.abs(p.fwd.y); it.head = headingOf(p.fwd); }
    w.bus.emit('release', { type, plane: p, item: it });
    return true;
  }

  /** Player trigger logic, one call per frame. */
  playerRelease(p, dt, held, pressed, released) {
    const w = this.world;
    p.relCool = Math.max(0, (p.relCool || 0) - dt);
    const type = p.weapon;
    if (!type || p.grounded || p.down) return;
    if (type === 'rocket') {
      if (pressed && p.relCool <= 0) this.tryRocket(p);
      p.holdT = held ? (p.holdT || 0) + dt : 0;
      if (held && p.holdT > 0.42 && p.stores.rocket > 0) {
        p.salvoT = (p.salvoT || 0) - dt;
        if (p.salvoT <= 0) { p.salvoT = 0.1; this.tryRocket(p, true); }
      }
      return;
    }
    if (!pressed) return;
    if (p.relCool > 0) return;
    if (p.stores[type] <= 0) { w.bus.emit('dry', p); return; }
    p.relCool = ORDNANCE[type].cool;
    if (type === 'carpet') {
      const n = Math.min(p.stores.carpet, 8);
      for (let i = 0; i < n; i++) this.queue.push({ t: i * 0.11, p, type: 'carpet' });
      return;
    }
    p.stores[type]--;
    w.stats.bombsDropped++;
    this.drop(type, p);
  }
  tryRocket(p, salvo) {
    if (p.stores.rocket <= 0) { this.world.bus.emit('dry', p); return; }
    p.relCool = salvo ? 0.05 : ORDNANCE.rocket.cool;
    this.pylon = ((this.pylon || 0) + 1) % 3;
    this.drop('rocket', p, { offset: 2.2 + this.pylon * 0.6 });
  }

  /** Where a bomb would land if released now. Used by the Easy mode bomb sight. */
  predict(p, type, out) {
    const m = this.world.map, v = _b.copy(p.vel);
    out.copy(p.pos);
    out.addScaledVector(p.upv, -1.6);
    if (type === 'rocket') {
      // Same steps as fall(): the motor pushes along a nose that slowly swings into the line of flight.
      const f = _d.copy(p.fwd), dt = 1 / 30, turn = damp(2, dt); v.addScaledVector(f, 45);
      for (let i = 0; i < 120; i++) {
        if (i * dt < 1.6) v.addScaledVector(f, 210 * dt);
        v.y -= G * 0.6 * dt; out.addScaledVector(v, dt);
        f.lerp(_a.copy(v).normalize(), turn).normalize();
        const s = m.surface(out.x, out.z); if (out.y <= s) { out.y = s; return true; }
      }
      return false;
    }
    for (let i = 0; i < 260; i++) {
      v.y -= G * 1.15 * 0.06;
      out.addScaledVector(v, 0.06);
      const s = m.surface(out.x, out.z);
      if (out.y <= s) { out.y = s; return true; }
    }
    return false;
  }

  step(dt) {
    const w = this.world;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.t -= dt;
      if (q.t <= 0) {
        this.queue.splice(i, 1);
        if (!q.p.down && q.p.stores[q.type] > 0) { q.p.stores[q.type]--; w.stats.bombsDropped++; this.drop(q.type, q.p); }
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const b = this.items[i];
      b.t += dt; b.old.copy(b.pos);
      if (b.type === 'torpedo' && b.wet) this.swim(b, dt);
      else this.fall(b, dt);
      if (!b.alive) { this.items.splice(i, 1); this.free.push(b); }
    }
  }

  fall(b, dt) {
    const w = this.world, m = w.map;
    if (b.type === 'rocket') {
      _d.set(0, 0, -1).applyQuaternion(b.quat);
      if (b.t < 1.6) b.vel.addScaledVector(_d, 210 * dt);
      b.vel.y -= G * 0.6 * dt;
      if (b.t > 5) { this.blow(b, null); return; }
    } else b.vel.y -= G * 1.15 * dt;
    b.pos.addScaledVector(b.vel, dt);
    if (b.type !== 'rocket' || b.t > 0.2) {
      quatLook(_d.copy(b.vel).normalize(), Math.abs(_d.y) > 0.98 ? _a.set(1, 0, 0) : UP, _q);
      b.quat.slerp(_q, damp(b.type === 'rocket' ? 2 : 3, dt));
    }
    const t = this.sweep(b);
    if (t) { this.blow(b, t); return; }
    if (b.type === 'rocket') {
      for (const p of w.planes) {
        if (!p.alive || p.team === b.team) continue;
        if (p.pos.distanceToSquared(b.pos) < (p.radius * 0.7 + 4) ** 2) { this.blow(b, p); return; }
      }
    }
    const h = m.heightAt(b.pos.x, b.pos.z);
    if (b.pos.y > Math.max(h, 0)) return;
    if (h > 0) { b.pos.y = h; this.blow(b, null); return; }
    this.hitWater(b);
  }

  hitWater(b) {
    const w = this.world;
    b.pos.y = 0;
    const flat = Math.hypot(b.vel.x, b.vel.z), spd = b.vel.length();
    if (b.type === 'skip') {
      const ang = Math.atan2(-b.vel.y, flat);
      if (b.bounces < 7 && flat > 46 && ang < 0.36) {
        b.bounces++;
        b.pos.y = 0.6;
        b.vel.x *= 0.9; b.vel.z *= 0.9; b.vel.y = clamp(-b.vel.y * 0.62, 4.5, 11);
        w.bus.emit('skipBounce', { pos: b.pos.clone(), n: b.bounces });
        return;
      }
      w.bus.emit('splash', { pos: b.pos.clone(), size: 1.2 });
      this.blow(b, null, true);
      return;
    }
    if (b.type === 'torpedo') {
      const ok = b.vel.y > -34 && spd < 122 && b.alt0 < 75;
      w.bus.emit('splash', { pos: b.pos.clone(), size: 1.6 });
      if (!ok) { w.bus.emit('torpedoFail', b); b.alive = false; return; }
      b.wet = true; b.t = 0; b.pos.y = -0.8;
      dirFrom(b.head, 0, b.vel).multiplyScalar(44);
      quatLook(_d.copy(b.vel).normalize(), UP, b.quat);
      w.bus.emit('torpedoRun', b);
      return;
    }
    this.blow(b, null, true);
  }

  swim(b, dt) {
    const w = this.world;
    b.pos.addScaledVector(b.vel, dt);
    b.pos.y = -0.8;
    const t = this.sweep(b);
    if (t) { b.pos.y = 0; this.blow(b, t); return; }
    if (w.map.heightAt(b.pos.x, b.pos.z) > -1.5) { b.pos.y = 0; this.blow(b, null); return; }
    if (b.t > 42) { b.alive = false; w.bus.emit('splash', { pos: b.pos.clone(), size: 0.5 }); }
  }

  sweep(b) {
    const w = this.world;
    for (const t of w.targets) {
      if (!t.alive && !t.sinking || t.team === b.team || t.noBombs) continue;
      const rr = t.radius + 14;
      if (t.pos.distanceToSquared(b.pos) > rr * rr) continue;
      const pad = b.type === 'torpedo' ? 1.5 : 1;
      const h = t.segHit(b.old.x, b.old.y, b.old.z, b.pos.x, b.pos.y, b.pos.z, pad);
      if (h >= 0) { _a.copy(b.old).lerp(b.pos, h); b.pos.copy(_a); return t; }
    }
    return null;
  }

  blow(b, direct, water = false) {
    const w = this.world, O = ORDNANCE[b.type];
    b.alive = false;
    const up = b.owner?.upg ? 1 + b.owner.upg.racks * 0.08 : 1;
    let dmg = O.dmg * b.dmgMul * up;
    let kind = b.type === 'torpedo' ? 'torpedo' : b.type === 'rocket' ? 'rocket' : b.type === 'skip' ? 'skip' : b.type === 'fire' ? 'fire' : 'bomb';
    if (b.type === 'skip' && b.bounces > 0) dmg *= 1.25;
    if (direct && direct.kind === 'plane') direct.damage(['engine', 'wingL', 'wingR', 'tail'][Math.floor(Math.random() * 4)], dmg, b.owner, b.pos, 'rocket');
    const n0 = b.owner?.isPlayer ? w.damageDealt || 0 : 0;
    if (direct && direct.kind !== 'plane') direct.hit(dmg * 0.55, b.owner, b.pos, kind);
    w.explode(b.pos, { radius: O.radius, dmg: dmg * (direct ? 0.6 : 1), src: b.owner, team: b.team, kind, water: water || (!direct && w.map.heightAt(b.pos.x, b.pos.z) <= 0), air: b.type === 'rocket' ? 0.7 : 0.25 });
    if (b.type === 'fire') {
      if (w.map.heightAt(b.pos.x, b.pos.z) > 0 || direct) w.addFire(b.pos, 34, 13, b.owner, b.team);
      else w.addFire(b.pos, 20, 5, b.owner, b.team);
    }
    if (b.owner?.isPlayer) {
      if ((w.damageDealt || 0) > n0) w.stats.bombsHit++;
      w.bus.emit('playerBomb', { type: b.type, pos: b.pos.clone(), direct });
    }
    if (w.map.heightAt(b.pos.x, b.pos.z) > 0 && !['rocket', 'fire'].includes(b.type)) {
      w.bus.emit('crater', { pos: b.pos.clone(), r: b.type === 'carpet' ? 7 : 12 });
      for (const t of w.targets) if (t.alive && t.cratered && t.segFlat(b.pos)) t.crater(b);
    }
  }
}
