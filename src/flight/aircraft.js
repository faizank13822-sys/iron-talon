import { V3, Q4, G, clamp, lerp, smooth, damp, rand, dirFrom, quatLook, UP } from '../core/math.js';
import { SPECS } from './specs.js';

const _v = new V3(), _w = new V3(), _q = new Q4(), _dq = new Q4(), _p = new V3();
let NEXT = 1;

export const PART_NAMES = { engine: 'ENGINE', wingL: 'LEFT WING', wingR: 'RIGHT WING', tail: 'TAIL', tank: 'FUEL TANK', pilot: 'COCKPIT' };

/**
 * One aircraft: arcade flight physics plus separate damage for every part.
 * Speed is energy. Diving adds it, climbing and hard turning spend it.
 */
export class Plane {
  constructor(world, type, o = {}) {
    this.id = NEXT++;
    this.world = world;
    this.type = type;
    this.spec = SPECS[type];
    this.team = o.team ?? (this.spec.side === 'lantern' ? 0 : 1);
    this.isPlayer = !!o.isPlayer;
    this.name = o.name || this.spec.name;
    this.callsign = o.callsign || null;
    this.ace = o.ace || null;
    this.paint = o.paint || null;
    this.kind = 'plane';

    const up = o.upgrades || {};
    this.upg = { engine: up.engine || 0, guns: up.guns || 0, armour: up.armour || 0, racks: up.racks || 0 };
    const buff = o.buff || {};
    this.thrustMul = (1 + this.upg.engine * 0.07) * (buff.engine || 1);
    this.dmgMul = (1 + this.upg.guns * 0.13) * (buff.guns || 1);
    this.heatMul = 1 - this.upg.guns * 0.09;
    this.turnMul = buff.turn || 1;
    const hpMul = (1 + this.upg.armour * 0.2) * (o.hpMul || 1) * (buff.hp || 1);

    this.pos = new V3().copy(o.pos || _v.set(0, 500, 0));
    this.heading0 = o.heading ?? 0;
    this.quat = quatLook(dirFrom(this.heading0, o.climb || 0, _v), UP, new Q4());
    this.fwd = new V3(); this.upv = new V3(); this.right = new V3();
    this.axes();
    this.vel = new V3().copy(this.fwd).multiplyScalar(o.speed ?? this.spec.vmax * 0.8);
    this.omega = new V3();
    this.input = { pitch: 0, roll: 0, yaw: 0 };
    this.throttle = o.throttle ?? 0.85;
    this.boost = false; this.flaps = false; this.gear = false; this.hook = false;
    this.flapPos = 0; this.gearPos = 0;

    this.parts = {};
    for (const [k, v] of Object.entries(this.spec.hp)) this.parts[k] = { hp: v * hpMul, max: v * hpMul };
    this.holes = { engine: 0, wingL: 0, wingR: 0, tail: 0, tank: 0, pilot: 0 };

    this.heat = 20; this.overheated = false;
    this.gunHeat = 0; this.gunJam = false;
    this.fuel = 1; this.leak = 0; this.fire = 0;
    this.gunMode = 1; this.trigger = false;
    this.gunT = { mg: 0, cannon: 0, burst: 0, burstLeft: 0, idx: 0, cidx: 0 };
    this.refillAmmo();
    this.g = 1; this.blackout = 0; this.stall = 0; this.stalled = false;
    this.alive = true; this.dying = 0; this.grounded = null; this.landed = false;
    this.lastHitBy = null; this.lastHitT = -99; this.lostWing = 0; this.lostTail = false;
    this.inCloud = 0; this.spin = 0;
    this.shotsFired = 0; this.shotsHit = 0;
    this.rpm = 1; this.boxes = this.spec.boxes; this.radius = this.spec.radius;
    this.pilot = null; this.turrets = [];
    this.damageTaken = 0;
    this.hitScale = 1;
    this.age = 0;
  }

  refillAmmo() {
    const s = this.spec, r = 1 + this.upg.racks * 0.34;
    this.mgAmmo = s.mgAmmo; this.cannonAmmo = Math.round(s.cannonAmmo * (1 + this.upg.racks * 0.15));
    this.stores = {};
    for (const [k, v] of Object.entries(s.stores)) this.stores[k] = v ? Math.max(v, Math.round(v * r)) : 0;
    this.maxStores = { ...this.stores };
    this.maxCannon = this.cannonAmmo; this.maxMg = this.mgAmmo;
  }

  axes() {
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.upv.set(0, 1, 0).applyQuaternion(this.quat);
    this.right.set(1, 0, 0).applyQuaternion(this.quat);
  }
  get speed() { return this.vel.length(); }
  get down() { return !this.alive || this.dying > 0; }
  frac(k) { return clamp(this.parts[k].hp / this.parts[k].max); }
  get health() {
    let m = 0, n = 0;
    for (const k in this.parts) { m += this.frac(k); n++; }
    return m / n;
  }
  get worst() {
    let m = 1;
    for (const k in this.parts) m = Math.min(m, this.frac(k));
    return m;
  }

  /** Rearm, refuel and patch. amount 1 is a full overhaul. */
  service(amount = 1, repair = 0.6) {
    if (amount >= 1) this.refillAmmo();
    else {
      this.mgAmmo = Math.min(this.maxMg, this.mgAmmo + this.maxMg * amount);
      this.cannonAmmo = Math.min(this.maxCannon, this.cannonAmmo + Math.ceil(this.maxCannon * amount));
      for (const k in this.stores) this.stores[k] = Math.min(this.maxStores[k], this.stores[k] + (this.maxStores[k] ? Math.max(1, Math.round(this.maxStores[k] * amount)) : 0));
    }
    this.fuel = Math.min(1, this.fuel + amount);
    for (const k in this.parts) {
      const p = this.parts[k];
      p.hp = Math.min(p.max, Math.max(p.hp, 0) + p.max * repair);
      this.holes[k] *= 1 - repair * 0.8;
    }
    if (this.frac('tank') > 0.5) this.leak = 0;
    this.fire = 0; this.heat = Math.min(this.heat, 30); this.overheated = false;
    this.gunHeat = 0; this.gunJam = false;
  }

  /* ------------------------------------------------ damage */

  damage(part, dmg, src, point, kind = 'bullet') {
    if (!this.alive) return;
    if (this.invulnerable) return;
    const w = this.world;
    dmg *= this.hitScale;
    if (this.isPlayer) { dmg *= w.playerDamageMul; this.damageTaken += dmg; }
    // Wingmen can worry an ace, but finishing one is your job.
    if (this.ace && src && src.team === 0 && !src.isPlayer) dmg *= 0.22;
    const P = this.parts[part];
    const before = P.hp / P.max;
    P.hp -= dmg;
    this.holes[part] = clamp(this.holes[part] + dmg / P.max * 0.8);
    if (src) { this.lastHitBy = src; this.lastHitT = w.time; }
    w.bus.emit('planeHit', { plane: this, part, dmg, src, point, kind });
    if (this.dying > 0) return;
    const after = P.hp / P.max;
    if (part === 'tank') {
      if (after < 0.7 && this.leak === 0) { this.leak = 1; w.bus.emit('leak', this); }
      if (after < 0.35 && !this.fire && Math.random() < (this.isPlayer ? 0.12 : 0.35)) this.ignite();
    }
    if (part === 'engine' && after < 0.25 && !this.fire && Math.random() < (this.isPlayer ? 0.06 : 0.2)) this.ignite();
    for (const lim of [0.6, 0.3]) if (before > lim && after <= lim) w.bus.emit('partWarn', { plane: this, part, level: lim });
    if (P.hp <= 0 && before > 0) this.partLost(part, src);
  }

  ignite() {
    if (this.fire > 0 || this.dying) return;
    this.fire = 7 + Math.random() * 4;
    this.world.bus.emit('ignite', this);
  }

  partLost(part, src) {
    const w = this.world;
    this.parts[part].hp = 0;
    if (part === 'engine') {
      w.bus.emit('engineDead', this);
      if (!this.isPlayer) this.kill(src, 'engine');
      return;                                   // the player can still glide
    }
    if (part === 'wingL' || part === 'wingR') {
      this.lostWing = part === 'wingL' ? -1 : 1;
      w.bus.emit('partOff', { plane: this, part });
      this.kill(src, 'wing');
    } else if (part === 'tail') {
      this.lostTail = true;
      w.bus.emit('partOff', { plane: this, part });
      this.kill(src, 'tail');
    } else if (part === 'tank') {
      if (this.isPlayer) { this.fire = Math.max(this.fire, 8); w.bus.emit('ignite', this); this.parts.tank.hp = 1; this.tankGone = (this.tankGone || 0) + 1; if (this.tankGone > 2) this.kill(src, 'fuel'); } else this.kill(src, 'fuel');
    } else if (part === 'pilot') this.kill(src, 'pilot');
  }

  kill(src, how) {
    if (this.dying > 0 || !this.alive) return;
    const w = this.world;
    if (this.ace && this.ace.onDefeat && !this.ace.onDefeat(this, src)) return;
    this.dying = 0.01;
    this.deathKind = how;
    this.trigger = false;
    this.dieFor = how === 'fuel' ? 0.05 : this.spec.bomber ? rand(4, 7) : rand(2.2, 5);
    this.spin = (this.lostWing || (Math.random() < 0.5 ? -1 : 1)) * rand(1.6, 3.8) * (this.spec.bomber ? 0.3 : 1);
    this.killer = src || this.lastHitBy;
    this.burnLook = how === 'engine' || how === 'fuel' || Math.random() < 0.6;
    w.bus.emit('planeDown', { plane: this, killer: this.killer, how });
    if (how !== 'pilot' && how !== 'fuel' && !this.isPlayer && Math.random() < 0.7) this.bail = rand(0.6, 1.4);
  }

  explode(hitGround) {
    if (!this.alive) return;
    this.alive = false;
    this.world.bus.emit('planeExplode', { plane: this, pos: this.pos.clone(), vel: this.vel.clone(), ground: !!hitGround, water: hitGround === 'water' });
  }

  /* ------------------------------------------------ flight */

  step(dt) {
    if (!this.alive) return;
    const s = this.spec, w = this.world, inp = this.input;
    this.age += dt;
    this.axes();
    let spd = this.vel.length();

    if (this.dying > 0) { this.stepDying(dt, spd); return; }
    if (this.grounded) { this.stepGround(dt); return; }

    this.flapPos = lerp(this.flapPos, this.flaps ? 1 : 0, damp(3, dt));
    this.gearPos = lerp(this.gearPos, this.gear ? 1 : 0, damp(1.6, dt));
    if (this.flaps && spd > s.vmax * 1.12) { this.flaps = false; w.bus.emit('flapsBlown', this); }

    const wingHurt = 2 - this.frac('wingL') - this.frac('wingR');
    const stallV = s.stall * (1 - 0.24 * this.flapPos) * (1 + wingHurt * 0.12);
    const ratio = spd / stallV;

    // Stall: warning first, then the nose drops and the controls go soft.
    this.stall = smooth(1.3, 1.02, ratio);
    this.stalled = ratio < 1.02;
    const auth = smooth(0.35, 1.25, ratio);

    // Pitch: limited by lift when slow and by structure when fast.
    const maxLoad = Math.min(s.maxG, ratio * ratio) * (1 - wingHurt * 0.14);
    const maxPitch = clamp((maxLoad * G) / Math.max(spd, 18) * s.turn * this.turnMul * (1 + 0.16 * this.flapPos), 0.05, 1.75);
    const tailF = 0.45 + 0.55 * this.frac('tail');
    const pitchIn = clamp(inp.pitch, -1, 1);
    const wantPitch = pitchIn * (pitchIn > 0 ? maxPitch : maxPitch * 0.6) * tailF;
    const hs = 1 - 0.35 * smooth(s.vmax * 1.05, s.vmax * 1.7, spd);
    const wantRoll = clamp(inp.roll, -1, 1) * s.roll * auth * hs * (1 - wingHurt * 0.25);
    const wantYaw = clamp(inp.yaw, -1, 1) * s.yaw * auth * tailF;
    const heavy = 1 / Math.sqrt(s.mass);
    this.omega.x += (wantPitch - this.omega.x) * damp(5.2 * heavy * (0.4 + 0.6 * auth), dt);
    this.omega.z += (-wantRoll - this.omega.z) * damp(6.5 * heavy, dt);
    this.omega.y += (-wantYaw - this.omega.y) * damp(3.6 * heavy, dt);

    // A torn wing drags the plane over to that side.
    const pull = this.frac('wingL') - this.frac('wingR');
    if (Math.abs(pull) > 0.12) {
      this.omega.z -= pull * 1.5 * dt * (this.isPlayer ? w.damagePull : 1);
      this.omega.y -= pull * 0.22 * dt;
    }
    if (this.frac('tail') < 0.4) this.omega.x += Math.sin(this.age * 9 + this.id) * 0.5 * (0.4 - this.frac('tail')) * dt * 4;

    if (this.stall > 0) {
      const sh = this.stall;
      this.omega.x += (Math.sin(this.age * 38) * 0.6) * sh * dt;
      if (this.stalled) {
        // Drop towards the ground, and over one wing in Veteran.
        const k = clamp(1.25 - ratio, 0, 1);
        _v.set(0, -1, 0).applyQuaternion(_q.copy(this.quat).invert());
        this.omega.x += (_v.y > 0 ? 1 : -1) * Math.min(1, Math.abs(_v.y) + 0.2) * (1.1 + k * 2) * dt;
        if (this.isPlayer && w.veteran) this.omega.z += (this.id % 2 ? 1 : -1) * 2.2 * k * dt;
      }
    }

    // Integrate attitude from body rates.
    _w.copy(this.omega).multiplyScalar(dt * 0.5);
    _dq.set(_w.x, _w.y, _w.z, 1).normalize();
    this.quat.multiply(_dq).normalize();
    this.axes();

    // Engine and heat.
    const alive = this.parts.engine.hp > 0 && this.fuel > 0;
    const engF = 0.35 + 0.65 * smooth(0, 0.65, this.frac('engine'));
    let power = alive ? this.throttle * engF : 0;
    const boosting = this.boost && alive && !this.overheated && this.throttle > 0.3;
    this.boosting = boosting;
    if (boosting) power = Math.max(power, 1) * 1.62;
    if (this.overheated) power *= 0.45;
    const heatTarget = alive ? 18 + 46 * this.throttle + (1 - this.frac('engine')) * 22 : 10;
    if (boosting) this.heat += 14.5 * (this.coolBoost || 1) * dt;
    else this.heat += (heatTarget - this.heat) * damp(0.16 + (spd / s.vmax) * 0.08, dt);
    if (this.heat >= 100 && !this.overheated) {
      this.overheated = true; this.heat = 100;
      w.bus.emit('overheat', this);
      this.parts.engine.hp = Math.max(this.parts.engine.max * 0.12, this.parts.engine.hp - this.parts.engine.max * 0.08);
    }
    if (this.overheated && this.heat < 72) this.overheated = false;
    this.rpm = lerp(this.rpm, alive ? 0.35 + 0.65 * this.throttle + (boosting ? 0.25 : 0) : 0.12, damp(2.5, dt));
    this.power = power;
    if (this.isPlayer) this.fuel = Math.max(0, this.fuel - dt * (0.00055 + 0.0009 * power + (this.leak ? 0.0035 : 0)) * w.fuelRate);

    // Energy: thrust against drag, gravity along the flight path, cost of pulling G.
    const load = Math.abs(this.omega.x) * spd / G;
    this.g = lerp(this.g, 1 + (this.omega.x * spd / G) * 0.9, damp(8, dt));
    const vd = _v.copy(this.vel).divideScalar(Math.max(spd, 0.01));
    // Thrust and top speed both grow with engine upgrades.
    let acc = s.thrust * this.thrustMul * power * clamp(1.5 - spd / (s.vmax * 1.9), 0.35, 1.3);
    acc -= s.drag * spd * spd * (1 + this.flapPos * 0.75 + this.gearPos * 0.35 + wingHurt * 0.16 + (this.airbrake ? 1.5 : 0));
    acc -= s.ind * load * load * (this.isPlayer ? w.bleed : 0.85);
    acc -= G * 1.12 * vd.y;
    // Side slip bleeds speed too, which is handy for forcing an overshoot.
    const slip = 1 - clamp(vd.dot(this.fwd), 0, 1);
    acc -= slip * spd * 0.5;
    spd = Math.max(4, spd + acc * dt);

    // The flight path chases the nose. Less lift means more lag.
    const grip = 4.2 * heavy * clamp(ratio * ratio, 0.12, 1);
    vd.lerp(this.fwd, damp(grip, dt)).normalize();
    this.vel.copy(vd).multiplyScalar(spd);
    const lack = 1 - clamp(ratio * ratio, 0, 1);
    this.vel.y -= G * lack * 1.6 * dt;
    if (Math.abs(this.upv.y) < 0.5) this.vel.y -= G * 0.16 * dt * (1 - Math.abs(this.upv.y) * 2);

    this.pos.addScaledVector(this.vel, dt);

    // Blackout from sustained hard turns.
    const over = this.g - 5.6;
    this.blackout = clamp(this.blackout + (over > 0 ? over * 0.16 : -0.75) * dt, 0, 1);

    this.stepFire(dt, spd);
    this.stepGuns(dt);
    this.checkGround(dt);
  }

  stepFire(dt, spd) {
    if (this.fire <= 0) return;
    this.fire -= dt * (spd > this.spec.vmax * 1.12 ? 3.2 : 1);   // a fast dive blows it out
    const k = this.isPlayer ? this.world.playerDamageMul : 1;
    this.parts.engine.hp -= this.parts.engine.max * 0.022 * dt * k;
    this.parts.tank.hp -= this.parts.tank.max * 0.035 * dt * k;
    if (this.fire <= 0) { this.fire = 0; this.world.bus.emit('fireOut', this); }
    if (this.parts.engine.hp <= 0) this.partLost('engine', this.lastHitBy);
    else if (this.parts.tank.hp <= 0) this.partLost('tank', this.lastHitBy);
  }

  stepGuns(dt) {
    const cool = this.trigger && !this.gunJam ? 7 : 24;
    this.gunHeat = Math.max(0, this.gunHeat - cool * dt);
    if (this.gunJam && this.gunHeat < 34) { this.gunJam = false; this.world.bus.emit('gunsReady', this); }
    this.world.guns.fire(this, dt);
  }

  stepDying(dt, spd) {
    const w = this.world;
    this.dying += dt;
    if (this.bail !== undefined) {
      this.bail -= dt;
      if (this.bail <= 0 && this.pos.y > w.map.surface(this.pos.x, this.pos.z) + 60) { w.addChute(this); this.bail = undefined; }
      else if (this.bail <= 0) this.bail = undefined;
    }
    this.omega.z = lerp(this.omega.z, this.spin, damp(1.4, dt));
    this.omega.x = lerp(this.omega.x, this.deathKind === 'pilot' ? -0.12 : -0.2 + Math.sin(this.age * 2) * 0.25, damp(2, dt));
    this.omega.y = lerp(this.omega.y, this.lostTail ? this.spin * 0.5 : 0, damp(1.2, dt));
    _w.copy(this.omega).multiplyScalar(dt * 0.5);
    _dq.set(_w.x, _w.y, _w.z, 1).normalize();
    this.quat.multiply(_dq).normalize();
    this.axes();
    this.vel.y -= G * 1.15 * dt;
    this.vel.addScaledVector(this.vel, -0.05 * dt);
    this.vel.lerp(_v.copy(this.fwd).multiplyScalar(spd), damp(0.35, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.rpm = lerp(this.rpm, 0.2, damp(1, dt));
    if (this.dying > this.dieFor && (this.deathKind === 'fuel' || (Math.random() < dt * 0.35 && this.burnLook))) this.explode();
    else this.checkGround(dt);
  }

  /* ------------------------------------------------ ground, water and decks */

  checkGround(dt) {
    const w = this.world;
    const deck = w.deckAt(this.pos, 14);
    const clear = 1.7;
    if (deck && this.pos.y - clear <= deck.y && this.pos.y > deck.y - 6) {
      if (this.dying > 0) return this.crash('ground');
      return this.touchDown(deck);
    }
    const h = w.map.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y - (h > 0 ? 1.1 : 0.6) <= Math.max(h, 0)) {
      if (h > 0 && this.dying <= 0) {
        const strip = w.stripAt(this.pos);
        if (strip) return this.touchDown({ y: h, vel: ZERO, strip });
      }
      // Skim a wing over the water at a shallow angle and you may get away with it.
      if (h <= 0 && this.dying <= 0 && this.isPlayer && this.vel.y > -7 && this.upv.y > 0.75 && !w.veteran && !(this.skimT > w.time)) {
        this.skimT = w.time + 1.5;
        this.pos.y = 1.2; this.vel.y = Math.abs(this.vel.y) * 0.5 + 5; this.vel.multiplyScalar(0.86);
        this.damage('engine', this.parts.engine.max * 0.12, null, this.pos, 'crash');
        w.bus.emit('skim', this);
        return;
      }
      this.crash(h > 0 ? 'ground' : 'water');
    }
  }

  crash(where) {
    if (this.dying <= 0) {
      this.killer = this.world.time - this.lastHitT < 14 ? this.lastHitBy : null;
      this.dying = 0.01; this.deathKind = 'crash';
      this.world.bus.emit('planeDown', { plane: this, killer: this.killer, how: 'crash' });
    }
    this.explode(where);
  }

  touchDown(surf) {
    const w = this.world;
    const rel = this.vel.y - (surf.vel ? surf.vel.y : 0);
    const spd = this.vel.length();
    const ok = rel > -11 && spd < this.spec.stall * 2.5 && this.upv.y > 0.8 && this.fwd.y > -0.2;
    if (!ok) return this.crash('ground');
    if (rel < -6.5) this.damage('wingL', 14, null, this.pos, 'crash');
    this.grounded = surf;
    this.arrest = surf.ship ? 1 : 0;
    this.gear = true; this.gearPos = 1; this.omega.set(0, 0, 0);
    this.world.bus.emit('touchdown', { plane: this, surf });
  }

  stepGround(dt) {
    const w = this.world, s = this.spec;
    let surf = this.grounded;
    if (surf.ship) {
      const d = w.deckAt(this.pos, 30);
      if (!d) { this.grounded = null; this.vel.y += 0.5; w.bus.emit('airborne', this); return; }
      surf = d;
    } else {
      const h = w.map.heightAt(this.pos.x, this.pos.z);
      if (h <= 0) { this.grounded = null; return; }
      surf = { y: h, vel: ZERO, strip: surf.strip };
    }
    const base = surf.vel || ZERO;
    let v = _v.copy(this.vel).sub(base).dot(this.fwd);
    v = Math.max(0, v);
    const alive = this.parts.engine.hp > 0 && this.fuel > 0;
    const cat = surf.ship ? 2.3 : 1.7;          // the catapult gives a hand on deck
    let a = alive ? s.thrust * this.thrustMul * this.throttle * cat * (this.boost ? 1.5 : 1) : 0;
    if (this.throttle < 0.08) a -= 9;
    if (this.arrest > 0) { a = -36; if (v < 1) { this.arrest = 0; this.landed = true; this.throttle = 0; w.bus.emit('landed', { plane: this, surf }); } }
    else if (v < 1.2 && this.throttle < 0.08 && !this.landed && this.age > 3) { this.landed = true; w.bus.emit('landed', { plane: this, surf }); }
    v = Math.max(0, v + a * dt - (v > 0 ? 0.35 * dt : 0));
    if (this.throttle > 0.4 && v > 8) this.landed = false;
    // Keep wheels on the deck, wings level, nose slightly up.
    const f = _w.copy(this.fwd); f.y = 0; f.normalize();
    const steer = clamp(this.input.yaw + this.input.roll * 0.5, -1, 1);
    const yaw = -steer * 0.5 * smooth(1, 12, v) * dt;
    f.applyAxisAngle(UP, yaw);
    if (surf.ship) f.lerp(surf.fwd, damp(1.6, dt)).normalize();
    f.y = v > s.stall * 0.8 ? 0.05 : 0.11;
    quatLook(f.normalize(), UP, _q);
    this.quat.slerp(_q, damp(8, dt));
    this.axes();
    f.y = 0; f.normalize();
    this.vel.copy(f).multiplyScalar(v).add(base);
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = lerp(this.pos.y, surf.y + 1.7, damp(14, dt));
    if (surf.ship) {
      _p.copy(this.pos).sub(surf.ship.pos);
      const side = _p.dot(surf.right);
      this.pos.addScaledVector(surf.right, -side * damp(0.9, dt) * (v > 2 ? 1 : 0));
    }
    this.gearPos = lerp(this.gearPos, 1, damp(4, dt));
    this.rpm = lerp(this.rpm, alive ? 0.3 + 0.7 * this.throttle : 0, damp(2, dt));
    this.power = this.throttle; this.boosting = false;
    this.g = 1; this.stall = 0; this.stalled = false; this.blackout = 0;
    this.heat += (25 - this.heat) * damp(0.2, dt);
    if (v > s.stall * 1.12 && (this.input.pitch > 0.12 || v > s.stall * 1.45)) {
      this.grounded = null;
      this.vel.y += 4.5;
      this.vel.addScaledVector(this.fwd, 2);
      this.liftT = w.time;
      w.bus.emit('airborne', this);
    }
  }
}
const ZERO = new V3();
