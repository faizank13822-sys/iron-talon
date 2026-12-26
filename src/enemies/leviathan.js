import { V3, Q4, G, clamp, damp, lerp, rand, dirFrom, quatLook, UP, wrapPi } from '../core/math.js';
import { Target } from '../world/targets.js';

/** Local positions of everything you can shoot off the Leviathan. Shared with its 3D model. */
export const LEV = {
  span: 84, len: 74,
  guns: [
    [-14, 9.5, -24], [14, 9.5, -24], [0, 13, 4], [-30, 6.5, 2], [30, 6.5, 2],
    [-14, -7.5, -10], [14, -7.5, -10], [0, 9, 34], [-52, 5, 8], [52, 5, 8]],
  flak: [2, 7],
  engines: [-68, -52, -36, -23, 23, 36, 52, 68].map((x) => [x, 1.2 + Math.abs(x) * 0.018, -13 + Math.abs(x) * 0.16]),
  bay: [0, -8, 6],
};
const _v = new V3(), _q = new Q4(), _d = new V3();

const PART = {
  gun: { name: 'Gunner', hp: 215, res: 'building', boxes: [[0, 0, 0, 3.2, 3, 3.2]], score: 150, credits: 40 },
  engine: { name: 'Engine', hp: 390, res: 'soft', boxes: [[0, 0, 0, 3.6, 3.6, 6]], score: 260, credits: 70 },
  bay: { name: 'Bomb bay', hp: 2700, res: 'soft', boxes: [[0, 0, 0, 7, 4.5, 15]], score: 3000, credits: 900 },
  hull: { name: 'Leviathan', hp: 1e9, res: 'hard', boxes: [[-14, 1, 4, 5, 6, 35], [14, 1, 4, 5, 6, 35], [0, 2, -2, 14, 5, 15], [-46, 2, -1, 34, 2, 9], [46, 2, -1, 34, 2, 9], [0, 5, 42, 26, 1.4, 5]], score: 0, credits: 0 },
};

/** The flying fortress. Silence the gunners, stop the engines, then hit the bomb bay. */
export class Leviathan {
  constructor(world, o = {}) {
    this.world = world; this.name = 'LEVIATHAN'; this.team = 1; this.kind = 'boss';
    this.pos = new V3().copy(o.pos || _v.set(0, 1150, -3200));
    this.heading = o.heading ?? Math.PI;
    this.quat = new Q4(); this.vel = new V3(); this.fwd = new V3();
    this.bank = 0; this.pitch = 0; this.speed = 40;
    this.path = o.path || [[0, 3000], [2600, 3000], [2600, -2600], [-2600, -2600], [-2600, 3000]];
    this.pathI = 0; this.phase = 0; this.alive = true; this.dying = 0; this.t = 0; this.falling = 0;
    this.parts = { gun: [], engine: [], bay: null, hull: null };
    const mk = (type, local, i) => {
      const t = new Target(world, 'lev_' + type, { def: PART[type], team: 1, hp: PART[type].hp * (world.veteran ? 1.25 : 1) });
      t.local = new V3(...local); t.boss = this; t.airborne = true; t.idx = i; t.big = type === 'bay';
      t.step = () => {};
      world.addTarget(t);
      return t;
    };
    this.parts.hull = mk('hull', [0, 0, 0], 0); this.parts.hull.shield = true; this.parts.hull.hidden = true; this.parts.hull.radius = 90;
    // Hull hits wear down the nearest open weak point, less the further away they land. No shot is ever wasted.
    const shielded = this.parts.hull.hit.bind(this.parts.hull);
    this.parts.hull.hit = (dmg, src, point, kind) => {
      let best = null, bd = 1e9;
      if (point) for (const l of [this.parts.gun, this.parts.engine, [this.parts.bay]]) for (const q of l) { if (!q?.alive || q.shield) continue; const d = q.pos.distanceTo(point) - (q.big ? 9 : 0); if (d < bd) { bd = d; best = q; } }
      if (best) best.hit(dmg * clamp(1.05 - Math.max(0, bd) / 34, 0.24, 0.85), src, point, kind); else shielded(dmg, src, point, kind);
    };
    LEV.guns.forEach((g, i) => {
      const t = mk('gun', g, i);
      const flak = LEV.flak.includes(i);
      t.turret = world.turrets.add(flak
        ? { owner: t, team: 1, pos: [0, 2, 0], dir: [0, g[1] > 0 ? 1 : -1, g[2] > 20 ? 1.2 : 0], cone: 1.5, range: 1500, kind: 'flak', skill: 0.4, slow: 1.3 }
        : { owner: t, team: 1, pos: [0, g[1] > 0 ? 1.5 : -1.5, 0], dir: [Math.sign(g[0]) * 0.4, g[1] > 0 ? 1 : -1, g[2] > 20 ? 1 : 0], cone: 1.45, range: 620, round: 'aa', skill: 0.36, rate: 0.13, dmgMul: 0.8 });
      this.parts.gun.push(t);
    });
    LEV.engines.forEach((e, i) => { const t = mk('engine', e, i); t.shield = true; this.parts.engine.push(t); });
    this.parts.bay = mk('bay', LEV.bay, 0); this.parts.bay.shield = true;
    world.airTargets = true;
    world.boss = this;
    this.update(0);
  }
  get radius() { return 90; }
  left(k) { return this.parts[k].filter((t) => t.alive).length; }
  get goal() {
    if (this.phase === 0) return { kind: 'gun', left: Math.max(0, this.left('gun') - 2), total: 8, text: 'Silence the gunners' };
    if (this.phase === 1) return { kind: 'engine', left: Math.max(0, this.left('engine') - 2), total: 6, text: 'Stop the engines' };
    return { kind: 'bay', left: 1, total: 1, text: 'Destroy the bomb bay' };
  }
  get frac() {
    if (this.phase < 2) return this.goal.left / this.goal.total;
    return clamp(this.parts.bay.hp / this.parts.bay.max);
  }

  update(dt) {
    quatLook(dirFrom(this.heading, this.pitch, this.fwd), UP, this.quat);
    this.quat.multiply(_q.setFromAxisAngle(_d.set(0, 0, 1), -this.bank));
    this.vel.copy(this.fwd).multiplyScalar(this.speed);
    const place = (t) => {
      t.pos.copy(t.local).applyQuaternion(this.quat).add(this.pos);
      t.quat.copy(this.quat); t.vel.copy(this.vel); t.update();
    };
    for (const g of this.parts.gun) place(g);
    for (const e of this.parts.engine) place(e);
    place(this.parts.bay); place(this.parts.hull);
  }

  step(dt) {
    const w = this.world;
    this.t += dt;
    if (this.dying > 0) return this.stepDeath(dt);
    if (!this.alive) return;
    const engines = this.left('engine') / 8;
    this.speed = lerp(this.speed, 24 + 20 * engines, damp(0.2, dt));
    const wp = this.path[this.pathI % this.path.length];
    const dx = wp[0] - this.pos.x, dz = wp[1] - this.pos.z;
    const dh = wrapPi(Math.atan2(dx, -dz) - this.heading);
    const turn = clamp(dh, -1, 1) * 0.055;
    this.heading += turn * dt;
    this.bank = lerp(this.bank, clamp(turn * 2.6, -0.16, 0.16) + (this.left('engine') < 8 ? Math.sin(this.t * 0.5) * 0.02 : 0), damp(0.4, dt));
    if (dx * dx + dz * dz < 200000) this.pathI++;
    const wantY = this.phase === 2 ? 700 : 1150;
    this.pitch = lerp(this.pitch, clamp((wantY - this.pos.y) / 1400, -0.12, 0.08), damp(0.3, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.update(dt);
    if (this.phase === 0 && this.left('gun') <= 2) this.next(1);
    else if (this.phase === 1 && this.left('engine') <= 2) this.next(2);
    else if (this.phase === 2 && !this.parts.bay.alive) this.die();
  }

  next(ph) {
    this.phase = ph;
    if (ph === 1) for (const e of this.parts.engine) e.shield = false;
    if (ph === 2) this.parts.bay.shield = false;
    this.world.bus.emit('bossPhase', { boss: this, phase: ph });
  }

  /** Jump to a phase when restarting from a checkpoint. */
  skipTo(ph) {
    if (ph >= 1) { this.parts.gun.slice(0, 8).forEach((g) => { g.alive = false; g.fallen = 1; g.turret.alive = false; }); this.next(1); }
    if (ph >= 2) { this.parts.engine.slice(1, 7).forEach((g) => { g.alive = false; g.fallen = 1; }); this.next(2); }
  }

  die() {
    this.dying = 0.01;
    // Once it is beaten, flying through the wreck should not steal the win.
    for (const t of [this.parts.hull, this.parts.bay, ...this.parts.gun, ...this.parts.engine]) t.noCrash = true;
    for (const g of this.parts.gun) { g.alive = false; }
    for (const e of this.parts.engine) e.alive = false;
    this.world.bus.emit('bossDown', this);
  }
  stepDeath(dt) {
    const w = this.world;
    this.dying += dt;
    this.boomT = (this.boomT || 0) - dt;
    if (this.boomT <= 0 && this.pos.y > 10) {
      this.boomT = rand(0.18, 0.5);
      _v.set(rand(-60, 60), rand(-4, 6), rand(-18, 26)).applyQuaternion(this.quat).add(this.pos);
      w.bus.emit('explosion', { pos: _v.clone(), radius: rand(16, 34), kind: 'blast' });
    }
    this.falling += G * 0.32 * dt;
    this.pitch = lerp(this.pitch, -0.45, damp(0.12, dt));
    this.bank += 0.05 * dt;
    this.speed = lerp(this.speed, 30, damp(0.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y -= this.falling * dt;
    this.update(dt);
    if (this.pos.y < -14 && this.alive) {
      this.alive = false;
      this.parts.hull.alive = false;
      w.bus.emit('bossCrash', this);
      for (let i = 0; i < 10; i++) w.after(i * 0.16, () => w.bus.emit('explosion', { pos: new V3(this.pos.x + rand(-70, 70), 4, this.pos.z + rand(-40, 40)), radius: 40, kind: 'blast', water: true }));
      this.dying = 0;
    }
  }
}
