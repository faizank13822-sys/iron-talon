import { V3, Q4, G, clamp, lerp, rand, damp, segBox, smooth, quatLook, dirFrom, UP, headingOf, wrapPi } from '../core/math.js';

const _a = new V3(), _b = new V3(), _q = new Q4();
const Y = new V3(0, 1, 0);

/** How much each kind of attack hurts each kind of target. */
const RES = {
  soft: { bullet: 1, cannon: 1.2, rocket: 1, bomb: 1, skip: 1, torpedo: 1, fire: 1, crash: 1, blast: 1 },
  building: { bullet: 0.4, cannon: 0.75, rocket: 1, bomb: 1, skip: 1, torpedo: 1, fire: 1.1, crash: 1, blast: 1 },
  hard: { bullet: 0.06, cannon: 0.3, rocket: 0.9, bomb: 1, skip: 0.9, torpedo: 1.2, fire: 0.25, crash: 1, blast: 0.5 },
  ship: { bullet: 0.1, cannon: 0.42, rocket: 1, bomb: 1, skip: 1.15, torpedo: 1.3, fire: 0.45, crash: 1.2, blast: 0.8 },
  fuel: { bullet: 0.8, cannon: 1.5, rocket: 1.3, bomb: 1, skip: 1, torpedo: 1, fire: 3.5, crash: 1, blast: 1.6 },
  strip: { bullet: 0, cannon: 0, rocket: 0, bomb: 0, skip: 0, torpedo: 0, fire: 0, crash: 0, blast: 0 },
};

/** boxes: [cx, cy, cz, hx, hy, hz] in the target's own frame. */
export const STRUCTS = {
  fueltank: { name: 'Fuel tank', hp: 150, res: 'fuel', boxes: [[0, 5, 0, 8, 5, 8]], flammable: true, blast: { radius: 46, dmg: 150 }, score: 120, credits: 30, fire: 26 },
  ammodump: { name: 'Ammo dump', hp: 130, res: 'building', boxes: [[0, 2.5, 0, 8, 2.5, 6]], flammable: true, blast: { radius: 70, dmg: 420 }, score: 180, credits: 45, fire: 14 },
  warehouse: { name: 'Warehouse', hp: 380, res: 'building', boxes: [[0, 6, 0, 11, 6, 20]], flammable: true, score: 100, credits: 25, fire: 22 },
  crane: { name: 'Dock crane', hp: 200, res: 'building', boxes: [[0, 14, 0, 4, 14, 4], [0, 29, -9, 2.5, 2.5, 18]], score: 140, credits: 35, topple: true },
  drydock: { name: 'Dry dock', hp: 1000, res: 'hard', boxes: [[-17, 4, 0, 3, 8, 44], [17, 4, 0, 3, 8, 44], [0, 2, -44, 18, 6, 3]], score: 420, credits: 120, fire: 24 },
  factory: { name: 'Factory', hp: 850, res: 'building', boxes: [[0, 8, 0, 24, 8, 34], [-16, 24, 26, 3, 16, 3], [0, 24, 26, 3, 16, 3], [16, 24, 26, 3, 16, 3]], flammable: true, score: 420, credits: 120, fire: 40 },
  hangar: { name: 'Hangar', hp: 360, res: 'building', boxes: [[0, 6, 0, 15, 6, 14]], flammable: true, score: 140, credits: 35, fire: 24 },
  parked: { name: 'Parked aircraft', hp: 45, res: 'soft', boxes: [[0, 1.6, 0, 6, 1.4, 4.4]], flammable: true, blast: { radius: 16, dmg: 40 }, score: 70, credits: 18, fire: 12 },
  gunnest: { name: 'Gun nest', hp: 110, res: 'building', boxes: [[0, 1.8, 0, 4.5, 1.8, 4.5]], score: 90, credits: 25, gun: 'aa' },
  flakgun: { name: 'Flak gun', hp: 130, res: 'building', boxes: [[0, 2, 0, 5, 2.4, 5]], score: 120, credits: 30, gun: 'flak' },
  searchlight: { name: 'Searchlight', hp: 45, res: 'soft', boxes: [[0, 2.4, 0, 2.6, 2.4, 2.6]], score: 90, credits: 25, light: true, lamp: true },
  tower: { name: 'Control tower', hp: 170, res: 'building', boxes: [[0, 8, 0, 3.6, 8, 3.6]], score: 100, credits: 25, topple: true },
  bridge: { name: 'Rail bridge', hp: 620, res: 'hard', boxes: [[0, 0, 0, 4, 2, 40]], score: 400, credits: 110 },
  truck: { name: 'Truck', hp: 35, res: 'soft', boxes: [[0, 1.5, 0, 1.4, 1.5, 3.4]], flammable: true, score: 40, credits: 10, fire: 8 },
  balloon: { name: 'Barrage balloon', hp: 34, res: 'soft', boxes: [[0, 0, 0, 4.5, 4.5, 11]], score: 60, credits: 15, airborne: true, light: true, cable: true, blast: { radius: 16, dmg: 20 } },
  drone: { name: 'Practice balloon', hp: 26, res: 'soft', boxes: [[0, 0, 0, 5, 5, 5]], score: 20, credits: 4, airborne: true, light: true },
  raft: { name: 'Practice raft', hp: 60, res: 'soft', boxes: [[0, 1, 0, 13, 3, 13]], score: 20, credits: 4, light: true },
  runway: { name: 'Runway', hp: 3, res: 'strip', boxes: [[0, 0, 0, 24, 1, 360]], score: 240, credits: 70, noBullets: true, noBombs: true, noCrash: true, cratered: true },
};

export class Target {
  constructor(world, type, o = {}) {
    const d = STRUCTS[type] || o.def;
    this.world = world; this.type = type; this.def = d; this.kind = 'target';
    this.name = o.name || d.name;
    this.team = o.team ?? 1;
    this.pos = new V3(o.x ?? 0, o.y ?? 0, o.z ?? 0);
    this.rot = o.rot || 0;
    this.quat = new Q4().setFromAxisAngle(Y, -this.rot);
    this.inv = this.quat.clone().invert();
    this.vel = new V3();
    this.max = this.hp = (o.hp || d.hp);
    this.boxes = o.boxes || d.boxes;
    this.radius = 0;
    for (const b of this.boxes) this.radius = Math.max(this.radius, Math.hypot(Math.abs(b[0]) + b[3], Math.abs(b[1]) + b[4], Math.abs(b[2]) + b[5]));
    this.res = RES[d.res];
    this.alive = true; this.flammable = !!d.flammable; this.airborne = !!d.airborne;
    this.light = !!d.light; this.noBullets = !!d.noBullets; this.noBombs = !!d.noBombs; this.noCrash = !!d.noCrash; this.cratered = !!d.cratered;
    this.score = d.score; this.credits = d.credits; this.craters = 0;
    this.mark = !!o.mark;                 // shown as an objective on the HUD
    this.group = o.group || null;
    this.t = rand(0, 10); this.fallen = 0;
    if (d.gun) {
      this.turret = world.turrets.add(d.gun === 'flak'
        ? { owner: this, team: this.team, pos: [0, 4, 0], dir: [0, 1, 0], cone: 1.75, range: 2300, kind: 'flak', skill: o.skill ?? 0.4 }
        : { owner: this, team: this.team, pos: [0, 4, 0], dir: [0, 1, 0], cone: 1.65, range: 900, round: 'aa', skill: o.skill ?? 0.35, rate: 0.12 });
    }
    if (d.lamp) { this.beam = new V3(0, 1, 0.2).normalize(); this.beamT = rand(0, 20); this.lockT = 0; }
  }
  update() { this.inv.copy(this.quat).invert(); }

  segHit(x0, y0, z0, x1, y1, z1, pad = 0) {
    _a.set(x0, y0, z0).sub(this.pos).applyQuaternion(this.inv);
    _b.set(x1, y1, z1).sub(this.pos).applyQuaternion(this.inv);
    let best = -1;
    for (const b of this.boxes) {
      const t = segBox(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, b[0], b[1], b[2], b[3] + pad, b[4] + pad, b[5] + pad);
      if (t >= 0 && (best < 0 || t < best)) best = t;
    }
    return best;
  }
  contains(p, pad = 0) {
    _a.copy(p).sub(this.pos).applyQuaternion(this.inv);
    for (const b of this.boxes) if (Math.abs(_a.x - b[0]) < b[3] + pad && Math.abs(_a.y - b[1]) < b[4] + pad && Math.abs(_a.z - b[2]) < b[5] + pad) return true;
    return false;
  }
  segFlat(p) { _a.copy(p).sub(this.pos).applyQuaternion(this.inv); const b = this.boxes[0]; return Math.abs(_a.x) < b[3] + 6 && Math.abs(_a.z) < b[5]; }
  distTo(p) {
    _a.copy(p).sub(this.pos).applyQuaternion(this.inv);
    let m = 1e9;
    for (const b of this.boxes) {
      const dx = Math.max(0, Math.abs(_a.x - b[0]) - b[3]), dy = Math.max(0, Math.abs(_a.y - b[1]) - b[4]), dz = Math.max(0, Math.abs(_a.z - b[2]) - b[5]);
      m = Math.min(m, dx * dx + dy * dy + dz * dz);
    }
    return Math.sqrt(m);
  }

  hit(dmg, src, point, kind = 'bullet') {
    if (!this.alive || this.shield) { if (this.shield && src?.isPlayer) this.world.bus.emit('shielded', this); return; }
    if (this.team === 0 && src && src.team === 0 && kind !== 'crash') return;
    const d = dmg * (this.res[kind] ?? 1);
    if (d <= 0) return;
    this.hp -= d;
    if (src?.isPlayer) this.world.damageDealt = (this.world.damageDealt || 0) + Math.min(d, this.hp + d);
    if (src) this.lastSrc = src;
    this.onHit?.(d, src, point, kind);
    this.world.bus.emit('targetHit', { target: this, dmg: d, point, kind, src });
    if (this.hp <= 0) this.destroy(src || this.lastSrc, kind);
  }
  crater() {
    this.craters++;
    this.hp = 3 - this.craters;
    if (this.craters >= 3) this.destroy(this.world.player, 'bomb');
    else this.world.bus.emit('cratering', this);
  }

  destroy(src, kind) {
    if (!this.alive) return;
    const w = this.world, d = this.def;
    this.alive = false; this.hp = 0; this.killer = src;
    w.bus.emit('targetDown', { target: this, src, kind });
    if (d.fire && !this.airborne) { const b = _b.copy(this.pos); w.addFire(b, d.flammable ? 26 : 16, d.fire, src, 1 - this.team); }
    if (d.blast) w.after(rand(0.05, 0.35), () => w.explode(_a.copy(this.pos).setY(this.pos.y + (this.airborne ? 0 : 4)).clone(), { ...d.blast, src, kind: 'blast', team: this.team === 1 ? 0 : 1, air: 0.4 }));
  }

  step(dt) {
    this.t += dt;
    if (!this.alive) { if (this.fallen < 1) this.fallen = Math.min(1, this.fallen + dt * (this.airborne ? 0.12 : 0.55)); return; }
    if (this.def.cable) {
      this.pos.x += Math.cos(this.t * 0.3) * 0.5 * dt; this.pos.z += Math.sin(this.t * 0.26) * 0.5 * dt;
      // The steel cable is the real danger.
      for (const p of this.world.planes) {
        if (!p.alive || p.team === this.team || p.cableT > this.world.time) continue;
        const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
        if (p.pos.y < this.pos.y && dx * dx + dz * dz < 20) {
          p.cableT = this.world.time + 2;
          p.damage(Math.random() < 0.5 ? 'wingL' : 'wingR', p.parts.wingL.max * 0.55, null, p.pos, 'crash');
          this.world.bus.emit('cable', p);
          this.destroy(p, 'crash');
        }
      }
    }
    if (this.def.lamp) this.stepLamp(dt);
  }

  /** Searchlights sweep until they catch someone, then hold on and call the guns in. */
  stepLamp(dt) {
    const w = this.world, p = w.player;
    this.beamT += dt;
    this.on = !!w.env.night;
    if (!this.on) return;
    _a.set(this.pos.x, this.pos.y + 4, this.pos.z);
    let want = null;
    if (p && !p.down) {
      _b.copy(p.pos).sub(_a);
      const d = _b.length(); _b.divideScalar(d || 1);
      const inBeam = d < 2300 && _b.y > 0.06 && _b.dot(this.beam) > (this.lockT > 0 ? 0.965 : 0.989) && p.inCloud < 0.5;
      if (inBeam) { this.lockT = Math.min(4, this.lockT + dt * 2); p.litT = w.time + 0.7; } else this.lockT = Math.max(0, this.lockT - dt);
      if (this.lockT > 0 && d < 2500 && p.inCloud < 0.5) want = _b;
    }
    if (!want) {
      const a = this.beamT * 0.24 + this.pos.x * 0.01, e = 0.75 + Math.sin(this.beamT * 0.17 + this.pos.z) * 0.38;
      want = _b.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      this.beam.lerp(want, damp(0.9, dt)).normalize();
    } else this.beam.lerp(want, damp(this.world.veteran ? 2.6 : 1.7, dt)).normalize();
  }
}

/* ---------------------------------------------------------------- ships */

export const SHIPS = {
  everlight: { name: 'ANS Everlight', hp: 5600, L: 232, B: 30, H: 15, speed: 5, deck: { w: 15.5, z0: -113, z1: 113, y: 17.2 }, boxes: [[0, 6, 0, 13, 10, 113], [15.5, 26, 12, 4, 11, 17]], score: 0, credits: 0, aa: [[-15, 15, -80], [15, 15, -60], [-15, 15, 0], [-15, 15, 70], [15, 15, 80]], big: true },
  nightglass: { name: 'Nightglass', cls: 'Enemy carrier', hp: 5200, L: 240, B: 30, H: 16, speed: 6, boxes: [[0, 7, 0, 14, 11, 118], [-16, 28, 5, 4, 12, 18]], score: 1800, credits: 520, aa: [[-15, 16, -85], [15, 16, -85], [15, 16, 0], [-15, 16, 85], [15, 16, 85]], flak: [[15, 17, -40], [15, 17, 45]], big: true },
  battleship: { name: 'Gravemaker', cls: 'Battleship', hp: 4600, L: 206, B: 30, H: 11, speed: 5.5, boxes: [[0, 3, 0, 14, 8, 101], [0, 22, -6, 8, 14, 26]], score: 1600, credits: 460, aa: [[-12, 14, -20], [12, 14, -20], [-12, 14, 14], [12, 14, 14], [0, 14, 60], [0, 14, -70]], flak: [[-11, 15, 28], [11, 15, 28], [0, 26, -28]], turrets: [[0, 12, -64], [0, 16, -44], [0, 12, 62]], big: true },
  destroyer: { name: 'Destroyer', cls: 'Destroyer', hp: 1250, L: 112, B: 12, H: 7, speed: 9, boxes: [[0, 2, 0, 5.6, 6, 55], [0, 13, -8, 4, 7, 16]], score: 520, credits: 150, aa: [[0, 10, 20], [0, 9, -36], [0, 9, 40]], flak: [[0, 10, 30]], turrets: [[0, 8.5, -38], [0, 8.5, 41]] },
  freighter: { name: 'Freighter', cls: 'Cargo ship', hp: 760, L: 98, B: 15, H: 8, speed: 5, boxes: [[0, 3, 0, 7, 6.5, 48], [0, 13, 27, 6, 7, 9]], score: 300, credits: 90, aa: [[0, 10, -40]], flammable: true },
  tanker: { name: 'Fuel tanker', cls: 'Tanker', hp: 640, L: 108, B: 15, H: 7, speed: 5, boxes: [[0, 2.5, 0, 7, 6, 53], [0, 12, 40, 6, 7, 9]], score: 360, credits: 110, aa: [[0, 9, -44]], flammable: true, blast: { radius: 90, dmg: 420 } },
  submarine: { name: 'Submarine', cls: 'Submarine', hp: 430, L: 66, B: 7, H: 3, speed: 0, boxes: [[0, 0.5, 0, 3.4, 3, 32], [0, 6, -3, 2, 4, 5]], score: 320, credits: 90 },
  patrol: { name: 'Patrol boat', cls: 'Patrol boat', hp: 170, L: 26, B: 6, H: 3, speed: 13, boxes: [[0, 1.6, 0, 3, 2.4, 13], [0, 5, 1, 2, 2, 3.4]], score: 120, credits: 30, aa: [[0, 5, -6]] },
  lampost: { name: 'ANS Lamplighter', hp: 1700, L: 112, B: 12, H: 7, speed: 7, model: 'destroyer', boxes: [[0, 2, 0, 5.6, 6, 55], [0, 13, -8, 4, 7, 16]], score: 0, credits: 0, aa: [[0, 10, 20], [0, 9, -36], [0, 9, 40]], turrets: [[0, 8.5, -38], [0, 8.5, 41]] },
};

export class Ship extends Target {
  constructor(world, type, o = {}) {
    const d = SHIPS[type];
    super(world, type, { ...o, def: { ...d, res: 'ship' } });
    this.isShip = true; this.shipType = type; this.def = { ...d, res: 'ship' };
    this.name = o.name || d.name;
    this.heading = o.heading || 0;
    this.speedMax = o.speed ?? d.speed; this.v = o.moving === false ? 0 : this.speedMax;
    this.path = o.path || null; this.pathI = 0; this.loop = o.loop;
    this.deck = d.deck || null;
    this.sinking = 0; this.list = 0; this.pitch = 0; this.flood = 0; this.guns = [];
    this.L = d.L; this.B = d.B;
    this.fires = []; this.hitCount = 0;
    if (!o.noGuns) {
      const sk = o.skill ?? 0.35;
      for (const g of d.aa || []) this.guns.push(world.turrets.add({ owner: this, team: this.team, pos: g, dir: [0, 1, 0], cone: 1.7, range: 950, round: 'aa', skill: sk, rate: 0.12, hp: 60 }));
      for (const g of d.flak || []) this.guns.push(world.turrets.add({ owner: this, team: this.team, pos: g, dir: [0, 1, 0], cone: 1.75, range: 2200, kind: 'flak', skill: sk, hp: 90 }));
    }
    this.orient(); this.vel.copy(this.fwd).multiplyScalar(this.v);
  }
  orient() {
    dirFrom(this.heading, 0, this.fwd ||= new V3());
    quatLook(this.fwd, UP, this.quat);
    if (this.list || this.pitch) this.quat.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), this.list)).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), this.pitch));
    this.update();
  }
  onHit(d, src, point, kind) {
    if (point) {
      for (const g of this.guns) {
        if (!g.alive) continue;
        _a.copy(g.pos).applyQuaternion(this.quat).add(this.pos);
        const r = _a.distanceTo(point);
        if (r < 8 || (kind !== 'bullet' && kind !== 'cannon' && r < 22)) {
          g.hp -= kind === 'bullet' ? 7 : kind === 'cannon' ? 26 : 80;
          if (g.hp <= 0) { g.alive = false; this.world.bus.emit('gunSilenced', { ship: this, pos: _a.clone(), src }); }
        }
      }
    }
    if (kind === 'torpedo' || kind === 'skip') { this.flood += kind === 'torpedo' ? this.max * 0.16 : this.max * 0.09; this.list0 = (this.list0 || 0) + rand(-0.04, 0.04); this.world.bus.emit('flooding', this); }
    if (kind !== 'bullet' && kind !== 'cannon' && point && this.fires.length < 6) this.fires.push(point.clone().sub(this.pos).applyQuaternion(this.inv).toArray());
  }
  destroy(src, kind) {
    if (!this.alive) return;
    this.alive = false; this.hp = 0; this.killer = src; this.sinking = 0.001;
    this.sinkSide = rand(0, 1) < 0.5 ? -1 : 1; this.sinkEnd = rand(0, 1) < 0.5 ? -1 : 1;
    for (const g of this.guns) g.alive = false;
    const w = this.world;
    w.bus.emit('targetDown', { target: this, src, kind });
    if (this.def.blast) w.after(0.4, () => w.explode(this.pos.clone().setY(6), { ...this.def.blast, src, kind: 'blast', team: 1 - this.team }));
    for (let i = 0; i < 4; i++) w.after(rand(0.4, 5), () => w.bus.emit('explosion', { pos: _a.copy(this.pos).addScaledVector(this.fwd, rand(-0.4, 0.4) * this.L).setY(8).clone(), radius: 26, kind: 'blast' }));
  }
  step(dt) {
    this.t += dt;
    if (this.sinking > 0) {
      this.sinking += dt;
      const s = this.sinking, big = this.def.big ? 1.6 : 1;
      this.v = lerp(this.v, 0, damp(0.35, dt));
      this.list = lerp(this.list, this.sinkSide * 0.55, damp(0.07 / big, dt));
      this.pitch = lerp(this.pitch, this.sinkEnd * 0.32, damp(0.06 / big, dt));
      if (s > 3) this.pos.y -= dt * smooth(3, 16, s) * (this.def.H + this.L * 0.13) / 16 / big;
      this.vel.copy(this.fwd).multiplyScalar(this.v);
      this.pos.addScaledVector(this.vel, dt);
      this.orient();
      if (this.pos.y < -this.L * 0.32) { this.sinking = 0; this.gone = true; this.world.bus.emit('shipGone', this); }
      return;
    }
    if (!this.alive) return;
    if (this.flood > 0) {
      const f = Math.min(this.flood, this.max * 0.012 * dt * 2);
      this.flood -= f; this.hp -= f;
      if (this.hp <= 0) { this.destroy(this.lastSrc, 'torpedo'); return; }
    }
    const hurt = 1 - this.hp / this.max;
    this.list = lerp(this.list, (this.list0 || 0) * hurt * 2 + Math.sin(this.t * 0.45) * 0.008 * (this.def.big ? 0.5 : 2), damp(0.5, dt));
    this.pitch = Math.sin(this.t * 0.37 + 1) * 0.004 * (this.def.big ? 0.6 : 2.2);
    let want = this.speedMax * (this.hold ? 0 : 1 - hurt * 0.55);
    if (this.path && this.pathI < this.path.length) {
      const wp = this.path[this.pathI];
      const dx = wp[0] - this.pos.x, dz = wp[1] - this.pos.z;
      const dh = wrapPi(Math.atan2(dx, -dz) - this.heading);
      this.heading += clamp(dh, -1, 1) * 0.11 * dt * (this.def.big ? 0.6 : 1.4);
      if (dx * dx + dz * dz < 14000) { this.pathI++; if (this.loop && this.pathI >= this.path.length) this.pathI = 0; }
    } else if (this.path) { want = 0; if (!this.arrived) { this.arrived = true; this.world.bus.emit('shipArrived', this); } }
    this.v = lerp(this.v, want, damp(0.15, dt));
    this.orient();
    this.vel.copy(this.fwd).multiplyScalar(this.v);
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = Math.sin(this.t * 0.5) * 0.15;
  }
}

/* ---------------------------------------------------------------- the armoured train */

export const CARS = {
  loco: { name: 'Locomotive', hp: 760, res: 'hard', len: 19, boxes: [[0, 2.8, 0, 1.9, 2.6, 9]], score: 500, credits: 150 },
  flak: { name: 'Flak car', hp: 260, res: 'building', len: 14, boxes: [[0, 2.2, 0, 1.9, 2.2, 6.6]], score: 160, credits: 45, gun: 'flak' },
  gun: { name: 'Gun car', hp: 260, res: 'building', len: 14, boxes: [[0, 2.2, 0, 1.9, 2.2, 6.6]], score: 160, credits: 45, gun: 'aa' },
  ammo: { name: 'Ammo car', hp: 170, res: 'building', len: 14, boxes: [[0, 2.4, 0, 1.8, 2.3, 6.6]], score: 240, credits: 70, blast: { radius: 34, dmg: 700 }, flammable: true },
  box: { name: 'Box car', hp: 200, res: 'building', len: 14, boxes: [[0, 2.4, 0, 1.8, 2.3, 6.6]], score: 80, credits: 20, flammable: true },
  tank: { name: 'Tank car', hp: 130, res: 'fuel', len: 14, boxes: [[0, 2.4, 0, 1.7, 2, 6.6]], score: 140, credits: 40, flammable: true, blast: { radius: 26, dmg: 260 } },
};

export class Train {
  constructor(world, list, o = {}) {
    this.world = world; this.map = world.map;
    this.s = o.s || 400; this.speed = o.speed || 17; this.v = this.speed;
    this.cars = []; this.stopped = false; this.derailed = false;
    let off = 0;
    for (const type of list) {
      const d = CARS[type];
      const c = new Target(world, 'car_' + type, { def: d, team: o.team ?? 1, mark: o.mark?.includes(type) });
      c.car = type; c.train = this; c.off = off + d.len / 2; off += d.len + 1.4;
      if (d.gun) c.turret = c.turret || null;
      this.cars.push(c); world.addTarget(c);
      c.step = (dt) => { c.t += dt; if (!c.alive && c.fallen < 1) c.fallen = Math.min(1, c.fallen + dt * 0.6); };
    }
    this.length = off;
    this.place(0);
  }
  get loco() { return this.cars[0]; }
  get alive() { return this.cars.some((c) => c.alive); }
  place(dt) {
    const dir = _b;
    for (const c of this.cars) {
      if (c.wreck) { c.wreck.step(dt); continue; }
      this.map.railAt(this.s - c.off, _a, dir);
      c.vel.copy(dir).multiplyScalar(this.v);
      c.pos.copy(_a); c.pos.y += 0.5;
      quatLook(dir, UP, c.quat); c.update();
    }
  }
  step(dt) {
    const w = this.world;
    if (!this.loco.alive && !this.stopped) { this.v = Math.max(0, this.v - 3.2 * dt); if (this.v <= 0) { this.stopped = true; w.bus.emit('trainStopped', this); } }
    this.s += this.v * dt;
    this.place(dt);
    // A missing bridge takes the whole train down with it.
    for (const b of w.bridges || []) {
      if (b.alive) continue;
      for (const c of this.cars) {
        const cs = this.s - c.off;
        if (c.wreck || cs < b.s0 + 4 || cs > b.s1) continue;
        c.wreck = { v: c.vel.clone(), spin: rand(-1, 1), step: (d) => {
          if (c.wreck.done) return;
          c.wreck.v.y -= G * d; c.pos.addScaledVector(c.wreck.v, d);
          c.quat.multiply(_q.setFromAxisAngle(_a.set(1, 0, c.wreck.spin).normalize(), -0.7 * d)); c.update();
          if (c.pos.y < w.map.surface(c.pos.x, c.pos.z)) { c.wreck.done = true; c.wreck.v.set(0, 0, 0); if (c.alive) c.hit(99999, w.player, c.pos, 'blast'); w.bus.emit('explosion', { pos: c.pos.clone(), radius: 18, kind: 'blast' }); }
        } };
        if (!this.derailed) { this.derailed = true; w.bus.emit('derail', this); }
      }
    }
  }
}

/** Where the railway crosses water. Each gap becomes a bridge target. */
export function findBridges(map) {
  const out = [], R = map.rail;
  if (!R) return out;
  let start = -1;
  for (let i = 0; i < R.pts.length; i++) {
    const p = R.pts[i], gap = map.heightAt(p.x, p.z) < p.y - 7;
    if (gap && start < 0) start = i;
    if (!gap && start >= 0) { if (i - start > 1) out.push([Math.max(0, start - 1), i]); start = -1; }
  }
  return out.map(([a, b]) => ({ s0: a * R.step, s1: b * R.step }));
}

export function addBridge(world, br, o = {}) {
  const m = world.map, a = m.railAt(br.s0, new V3()).clone(), b = m.railAt(br.s1, new V3()).clone();
  const len = a.distanceTo(b), mid = a.clone().lerp(b, 0.5);
  const t = new Target(world, 'bridge', { x: mid.x, y: mid.y - 1, z: mid.z, rot: headingOf(b.clone().sub(a)), boxes: [[0, 0, 0, 4.5, 3, len / 2]], ...o });
  quatLook(b.clone().sub(a).normalize(), UP, t.quat); t.update();
  t.s0 = br.s0; t.s1 = br.s1; t.len = len; t.railY = mid.y;
  t.radius = len / 2 + 6;
  (world.bridges ||= []).push(t);
  return world.addTarget(t);
}
