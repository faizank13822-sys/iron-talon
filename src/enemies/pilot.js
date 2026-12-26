import { V3, G, clamp, lerp, rand, pick, randSign, dirFrom, headingOf, leadPoint, UP, wrapPi } from '../core/math.js';
import { flyTo } from '../flight/instructor.js';
import { ROUNDS } from '../weapons/guns.js';
import { wingmanStrike } from './wingmen.js';

const _d = new V3(), _t = new V3(), _g = new V3(), _s = new V3(), _r = new V3();

/** How each kind of pilot likes to fight. */
export const STYLES = {
  turner: { attackFor: [9, 16], extendFor: [1.5, 3], evade: ['break', 'scissors', 'splitS', 'barrel', 'jink'], range: 380, energy: 0.2 },
  energy: { attackFor: [5, 9], extendFor: [5, 8], evade: ['dive', 'climb', 'break', 'jink'], range: 520, energy: 1 },
  brute: { attackFor: [6, 11], extendFor: [5, 8], evade: ['dive', 'jink', 'break'], range: 560, energy: 0.6 },
  ghost: { attackFor: [6, 9], extendFor: [6, 9], evade: ['cloud', 'splitS', 'break', 'barrel'], range: 420, energy: 0.6 },
  needle: { attackFor: [6, 9], extendFor: [4, 7], evade: ['climb', 'barrel', 'scissors'], range: 460, energy: 0.8 },
};
const TYPE_STYLE = { midge: 'turner', shard: 'energy', maul: 'brute', carrion: 'turner', tinder: 'turner', quarrel: 'energy', anvil: 'brute', brineback: 'brute' };

/** Flies one AI aircraft. Skill runs from 0 (clumsy) to 1 (ace). */
export class Pilot {
  constructor(plane, o = {}) {
    this.p = plane; plane.pilot = this;
    this.world = plane.world;
    this.skill = o.skill ?? 0.4;
    this.style = STYLES[o.style || TYPE_STYLE[plane.type] || 'turner'];
    this.role = o.role || 'hunt';           // hunt, formation, strike, escort, wingman
    this.leader = o.leader || null;
    this.offset = o.offset ? new V3().copy(o.offset) : null;
    this.path = o.path || null;             // waypoints
    this.pathI = 0; this.loopPath = !!o.loopPath;
    this.strikeTarget = o.strikeTarget || null;
    this.ward = o.ward || null;             // plane to protect
    this.cruise = o.cruise ?? 0.7;
    this.target = null; this.aware = o.aware ?? false;
    this.state = 'cruise'; this.stateT = 0; this.stateFor = 0;
    this.thinkT = rand(0, 0.3);
    this.fireT = 0; this.fireFor = 0; this.restT = 0;
    this.errA = rand(0, 6); this.errB = rand(0, 6);
    this.reactT = 0; this.evadeCd = 0; this.lostT = 0;
    this.lastSeen = new V3(); this.hasToken = false;
    this.man = null; this.manSide = 1;
    this.wanderH = headingOf(plane.fwd);
    this.release = 0; this.phase = 0;
    this.order = 'attack';
    this.neverQuit = !!o.neverQuit;
  }

  set(state, dur = 0) {
    if (this.state === 'attack' && state !== 'attack') this.world.director.release(this);
    this.state = state; this.stateT = 0; this.stateFor = dur;
  }

  /** Sun and cloud really hide you. Returns true when the target can be seen. */
  sees(t) {
    const w = this.world;
    _s.copy(t.pos).sub(this.p.pos);
    const d = _s.length();
    if (d > w.sight) return false;
    if (t.inCloud > 0.55 && d > 170) return false;
    if (this.p.inCloud > 0.7 && d > 170) return false;
    _s.divideScalar(d || 1);
    if (w.sunBlind && d > 260 && _s.dot(w.sunDir) > 0.978) return false;
    return true;
  }

  update(dt) {
    const p = this.p, w = this.world;
    if (!p.alive || p.dying) { if (this.hasToken) w.director.release(this); p.trigger = false; return; }
    this.stateT += dt; this.thinkT -= dt; this.fireT -= dt; this.restT -= dt;
    this.reactT -= dt; if (this.state !== 'evade') this.evadeCd -= dt;
    if (this.thinkT <= 0) { this.thinkT = rand(0.16, 0.32); this.think(); }
    p.trigger = false; p.boost = false; p.flaps = false; p.airbrake = false;
    if (!(this.role === 'wingman' && this.state !== 'evade' && wingmanStrike(this, _g, dt))) this.act(dt); else p.throttle = 0.95;
    this.keepClear();
    flyTo(p, _g, { gain: 0.75 + this.skill * 0.35 });
  }

  /* ------------------------------------------------ decisions */

  think() {
    const p = this.p, w = this.world;
    if (this.role === 'formation' || this.role === 'strike' && this.phase < 3) return;
    if (this.role === 'leave') { this.state = 'leave'; return; }
    if (this.fleeing) { this.state = 'flee'; return; }

    if (!this.aware) this.lookAround();

    // Someone on our tail? React after a human delay, and sometimes not at all.
    const thr = this.findThreat();
    if (thr && this.evadeCd <= 0 && this.state !== 'evade' && this.state !== 'blunder') {
      if (this.threat !== thr) { this.threat = thr; this.reactT = rand(0.25, 1.5) * (1.45 - this.skill); }
      if (this.reactT <= 0) {
        if (Math.random() < 0.13 * (1.1 - this.skill)) { this.set('blunder', rand(1.4, 2.6)); return; }
        this.startEvade(thr); return;
      }
    } else if (!thr) this.threat = null;

    if (this.state === 'evade' && this.stateT < this.stateFor) return;
    if (this.state === 'extend' && this.stateT < this.stateFor) return;
    if (this.state === 'blunder' && this.stateT < this.stateFor) return;

    this.pickTarget();
    if (!this.target) { if (this.state !== 'cruise') this.set('cruise'); return; }
    const seen = this.sees(this.target);
    if (seen) { this.lostT = 0; this.lastSeen.copy(this.target.pos); } else this.lostT += 0.24;
    if (this.lostT > 1.6 && !this.neverQuit) {
      if (this.state !== 'search') { this.set('search', 7); w.bus.emit('lostSight', { pilot: this, target: this.target }); }
      else if (this.stateT > this.stateFor) { this.set('cruise'); this.target = null; this.aware = false; }
      return;
    }
    if (this.state !== 'attack' && this.state !== 'hold') {
      if (w.director.request(this, this.target)) this.set('attack', rand(...this.style.attackFor));
      else this.set('hold', rand(1.5, 4));
    } else if (this.state === 'hold' && this.stateT > this.stateFor) {
      if (w.director.request(this, this.target)) this.set('attack', rand(...this.style.attackFor));
      else { this.stateT = 0; this.target = null; }
    } else if (this.state === 'attack' && this.stateT > this.stateFor) {
      this.set('extend', rand(...this.style.extendFor));
    }
  }

  lookAround() {
    const w = this.world, p = this.p;
    if (w.time - p.lastHitT < 1) { this.aware = true; return; }
    for (const e of w.planes) {
      if (e.team === p.team || e.down) continue;
      const d = e.pos.distanceTo(p.pos);
      if (d > w.sight * 0.8) continue;
      if (!this.sees(e)) continue;
      _s.copy(e.pos).sub(p.pos).divideScalar(d || 1);
      const ahead = _s.dot(p.fwd);
      const above = _s.y;
      // Pilots watch ahead. High and behind is a blind spot.
      const spot = d < 160 || (ahead > 0.1 && d < 1500) || (ahead > -0.5 && above < 0.3 && d < 700);
      if (spot && Math.random() < 0.18 + this.skill * 0.35) { this.aware = true; w.bus.emit('spotted', this); return; }
    }
    if (this.alertAt && w.time > this.alertAt) this.aware = true;
  }

  findThreat() {
    const p = this.p, w = this.world;
    let best = null, bs = 0;
    for (const e of w.planes) {
      if (e.team === p.team || e.down || e.spec.bomber) continue;
      const d = e.pos.distanceTo(p.pos);
      if (d > 620) continue;
      _s.copy(p.pos).sub(e.pos).divideScalar(d || 1);
      const aim = _s.dot(e.fwd);              // is their nose on us
      const behind = _s.dot(p.fwd);           // are they behind us
      if (aim > 0.955 && behind > 0.2) {
        const s = aim * 2 + behind - d / 700;
        if (s > bs && (this.aware || w.time - p.lastHitT < 1.2)) { bs = s; best = e; }
      }
    }
    if (!best && w.time - p.lastHitT < 0.7 && p.lastHitBy && p.lastHitBy.kind === 'plane' && !p.lastHitBy.down) { this.aware = true; best = p.lastHitBy; }
    return best;
  }

  startEvade(thr) {
    const p = this.p;
    let opts = this.style.evade.filter((m) => {
      const alt = p.pos.y - this.world.map.surface(p.pos.x, p.pos.z);
      if (m === 'splitS') return alt > 420;
      if (m === 'dive') return alt > 520;
      if (m === 'climb') return p.speed > p.spec.vmax * 0.85;
      if (m === 'cloud') return this.world.clouds?.nearest;
      return true;
    });
    if (!opts.length) opts = ['break', 'jink'];
    const m = pick(opts);
    this.man = m; this.manT = 0;
    this.evadeCd = rand(2.5, 6.5) * (1.35 - this.skill) * (this.p.ace ? 0.6 : 1);   // nobody can dodge forever
    _s.copy(thr.pos).sub(p.pos);
    this.manSide = Math.sign(_s.dot(p.right)) || randSign();   // break into the attacker
    if (m === 'cloud') { const c = this.world.clouds.nearest(p.pos); if (c) this.cloudGoal = new V3().copy(c); }
    this.manH = headingOf(p.fwd);
    this.set('evade', { break: rand(2.4, 4), scissors: rand(4, 6.5), splitS: rand(2.6, 3.4), barrel: rand(2.4, 3.4), jink: rand(2, 3.5), dive: rand(3, 5), climb: rand(3, 5), cloud: rand(6, 10) }[m]);
    this.world.bus.emit('evade', { pilot: this, how: m });
  }

  pickTarget() {
    const p = this.p, w = this.world;
    if (this.target && (this.target.down || !this.target.alive)) this.target = null;
    if (this.role === 'wingman') { this.pickWingmanTarget(); return; }
    if (this.target && Math.random() > 0.12) return;
    let best = null, bs = -1e9;
    for (const e of w.planes) {
      if (e.team === p.team || e.down || e.landed || e.grounded) continue;
      const d = e.pos.distanceTo(p.pos);
      if (d > w.sight) continue;
      let s = -d / 400;
      if (e.isPlayer) s += 2.4 - w.director.pressure(this) * 1.6;
      if (e.spec.bomber) s += this.role === 'interceptBombers' ? 6 : 0.4;
      if (this.ward && e === this.ward.lastHitBy) s += 4;
      if (e === p.lastHitBy) s += 1.2;
      if (this.onlyPlayer && e.isPlayer) s += 20;
      if (e === this.target) s += 1;
      if (!this.sees(e)) s -= 3;
      if (s > bs) { bs = s; best = e; }
    }
    if (best && !this.aware) return;
    this.target = best;
  }

  pickWingmanTarget() {
    const w = this.world, p = this.p, pl = w.player;
    if (this.order === 'cover' && pl && !pl.down) {
      // Go after whoever is bothering the leader.
      let best = null, bd = 1e9;
      for (const e of w.planes) {
        if (e.team === p.team || e.down) continue;
        const d = e.pos.distanceTo(pl.pos) - (e.pilot?.target === pl ? 700 : 0);
        if (d < bd) { bd = d; best = e; }
      }
      this.target = bd < 1300 ? best : null;
      return;
    }
    if (this.forced && !this.forced.down && this.forced.alive) { this.target = this.forced; return; }
    this.forced = null;
    if (this.target && Math.random() > 0.06) return;
    let best = null, bs = -1e9;
    for (const e of w.planes) {
      if (e.team === p.team || e.down) continue;
      const d = e.pos.distanceTo(p.pos);
      if (d > 3200) continue;
      let s = -d / 300 + (e.pilot?.target === pl ? 2 : 0) + (e.pilot?.target === p ? 1 : 0) + rand(0, 1);
      if (w.trackTarget === e) s -= 1.5;     // leave the leader's mark alone
      if (s > bs) { bs = s; best = e; }
    }
    this.target = best;
    this.aware = true;
  }

  /* ------------------------------------------------ flying */

  act(dt) {
    const p = this.p;
    p.throttle = 0.9;
    switch (this.state) {
      case 'attack': if (this.target) return this.actAttack(dt); break;
      case 'evade': return this.actEvade(dt);
      case 'extend': return this.actExtend();
      case 'hold': if (this.target) return this.actHold(); break;
      case 'search': _g.copy(this.lastSeen).sub(p.pos); _g.y += Math.sin(this.stateT) * 60; _g.normalize(); return;
      case 'blunder': _g.copy(p.fwd); _g.y = lerp(_g.y, 0, 0.5); _g.normalize(); p.throttle = 0.7; return;
      case 'flee': return this.actFlee();
      case 'leave': return this.actLeave();
      default:
    }
    if (this.role === 'strike' && this.phase < 3) return this.actStrike(dt);
    if (this.role === 'formation' && this.path && !this.leader) return this.actPath();
    if ((this.role === 'formation' || this.role === 'wingman' || this.role === 'escort') && this.leader) {
      if (!this.leader.down && this.leader.alive) return this.actFormation();
      if (this.role === 'formation') { this.leader = null; return this.actPath(); }
      this.leader = null; this.role = 'hunt';
    }
    if (this.path) return this.actPath();
    this.actCruise(dt);
  }

  actCruise(dt) {
    const p = this.p, w = this.world;
    this.wanderH += Math.sin(this.errA + w.time * 0.13) * 0.12 * dt;
    const r = Math.hypot(p.pos.x, p.pos.z), pl = w.player;
    // With nothing to chase, drift back towards the fight instead of wandering off.
    if (this.role === 'hunt' && pl && !pl.down && this.stateT > 6 && p.pos.distanceTo(pl.pos) > 900) {
      this.wanderH += clamp(wrapPi(headingOf(_s.copy(pl.pos).sub(p.pos)) - this.wanderH), -1, 1) * 0.8 * dt;
      this.cruiseAlt = clamp(pl.pos.y + 150, 350, 1900);
      if (this.stateT > 14 && p.team === 1 && this.world.time > 20) this.aware = true;
    } else if (r > 3600) this.wanderH += clamp(wrapPi(headingOf(_s.set(-p.pos.x, 0, -p.pos.z)) - this.wanderH), -1, 1) * 0.4 * dt;
    const want = this.cruiseAlt || 620;
    dirFrom(this.wanderH, clamp((want - p.pos.y) / 700, -0.3, 0.35), _g);
    p.throttle = this.cruise;
  }

  actPath() {
    const p = this.p, path = this.path;
    if (!path || !path.length) return this.actCruise(0.016);
    const wp = path[Math.min(this.pathI, path.length - 1)];
    _g.copy(wp).sub(p.pos);
    const d = Math.hypot(_g.x, _g.z);
    if (d < (p.spec.bomber ? 260 : 200)) {
      if (this.pathI < path.length - 1) this.pathI++;
      else if (this.loopPath) this.pathI = 0;
      else this.pathDone = true;
    }
    _g.y = clamp(_g.y, -d * 0.35, d * 0.3);
    _g.normalize();
    p.throttle = this.cruise;
  }

  actFormation() {
    const p = this.p, L = this.leader, o = this.offset;
    // Offset sits in the leader's level frame so the group turns together.
    const h = headingOf(L.fwd), c = Math.cos(h), s = Math.sin(h);
    _t.set(L.pos.x + o.x * c - o.z * s, L.pos.y + o.y, L.pos.z + o.x * s + o.z * c);
    _d.copy(_t).sub(p.pos);
    const ahead = _d.dot(L.fwd), dist = _d.length();
    if (L.grounded) { _t.copy(L.pos).add(_s.set(Math.sin(this.world.time * 0.12 + this.errA) * 420, 260, Math.cos(this.world.time * 0.12 + this.errA) * 420)); _g.copy(_t).sub(p.pos).normalize(); p.throttle = 0.6; return; }
    if (dist > 420) { _g.copy(_d).addScaledVector(L.vel, 1.4).normalize(); p.throttle = 1; p.boost = dist > 900 && p.heat < 85; return; }
    // Fly the leader's direction, nudged towards the slot.
    _g.copy(L.fwd).multiplyScalar(130).add(_d).normalize();
    const want = L.speed + clamp(ahead * 0.32, -22, 26);
    const err = want - p.speed;
    p.throttle = clamp(L.throttle * 0.9 + err * 0.08, 0.05, 1);
    p.airbrake = err < -8;
    p.boost = err > 14 && p.heat < 85;
  }

  aimAt(t, dt, round) {
    const p = this.p;
    leadPoint(p.pos, p.vel, t.pos, t.vel, round.speed, _t, G * round.grav);
    const d = p.pos.distanceTo(t.pos);
    // Aim wanders slowly. Better pilots wander less and settle over time.
    const settle = 1 - 0.45 * clamp(this.stateT / 6);
    const e = (1.05 - this.skill) * 0.055 * d * settle * this.world.enemyAimError * (p.team === 0 ? 0.8 : 1);
    this.errA += dt * 1.3; this.errB += dt * 1.7;
    _t.addScaledVector(p.right, Math.sin(this.errA) * e).addScaledVector(p.upv, Math.sin(this.errB) * e * 0.8);
    _d.copy(_t).sub(p.pos).normalize();
    return d;
  }

  actAttack(dt) {
    const p = this.p, t = this.target, w = this.world;
    const cannon = p.spec.guns.cannon.length && (p.type === 'maul' || p.team === 0 || p.ace);
    const d = this.aimAt(t, dt, p.team === 0 ? ROUNDS.ally : ROUNDS.enemyMg);
    const off = Math.acos(clamp(_d.dot(p.fwd), -1, 1));
    const closing = _s.copy(p.vel).sub(t.vel).dot(_d);
    _g.copy(_d);

    // Energy fighters climb above the target first and then come down on it.
    const alt = p.pos.y - t.pos.y;
    if (this.style.energy > 0.7 && this.stateT < 3.5 && alt < 160 && d > 700) { _g.y += 0.35; _g.normalize(); }
    // Coming in too hot: good pilots ease off, poor ones overshoot.
    if (d < 230 && closing > 14) {
      if (this.skill > 0.45) { p.throttle = 0.25; p.flaps = d < 170 && p.speed < p.spec.vmax; }
      if (d < 75) { this.set('extend', rand(...this.style.extendFor)); if (closing > 25) w.bus.emit('overshoot', { plane: p, target: t }); return; }
    } else p.throttle = 1;
    if (d > 750 && p.heat < 80) p.boost = this.style.energy > 0.5;
    // Never collide head on.
    if (d < (this.headOn ? 130 : 260) && t.fwd.dot(p.fwd) < -0.6 && closing > 90) { _g.addScaledVector(p.upv, 0.5).addScaledVector(p.right, this.manSide * 0.4).normalize(); if (d < (this.headOn ? 80 : 170)) this.set('extend', rand(2, 4)); }
    // Do not fly straight down someone else's gun barrel.
    else if (!this.headOn && d > 180 && d < 950 && this.skill > 0.3 && closing > 60) {
      _s.copy(p.pos).sub(t.pos).normalize();
      if (_s.dot(t.fwd) > 0.985) { const k = Math.sin(this.stateT * 2.1 + this.errA) * (0.25 + this.skill * 0.35); _g.addScaledVector(p.right, k).addScaledVector(p.upv, 0.18 * Math.cos(this.stateT * 1.7)).normalize(); }
    }
    // If we bleed too much energy, leave and come back.
    if (this.style.energy > 0.5 && p.speed < p.spec.stall * 1.45 && off > 0.5) { this.set('extend', rand(...this.style.extendFor)); return; }
    if (off > 1.2 && this.stateT > 5 && Math.random() < dt * 0.5 * this.style.energy) { this.set('extend', rand(...this.style.extendFor)); return; }

    if (this.role === 'strike') return;
    const range = this.style.range * (w.veteran ? 1.15 : 1);
    if (d < range && off < 0.06 + 6 / d && this.restT <= 0 && this.holdFire !== true) {
      if (this.fireFor <= 0) this.fireFor = rand(0.5, 1.3) * (0.8 + this.skill * 0.5);
      p.gunMode = cannon && (d < 380) ? (p.ace || p.type === 'maul' ? 4 : 1) : 1;
      p.trigger = true;
      this.fireFor -= dt;
      if (this.fireFor <= 0) this.restT = rand(0.5, 1.6) * (1.5 - this.skill) * w.enemyRest;
    }
  }

  actHold() {
    // Waiting for a turn: circle wide and high around the fight.
    const p = this.p, t = this.target;
    _s.copy(p.pos).sub(t.pos); _s.y = 0;
    const d = _s.length() || 1; _s.divideScalar(d);
    _r.set(-_s.z, 0, _s.x).multiplyScalar(this.manSide || 1);
    _g.copy(_r).addScaledVector(_s, d < 650 ? 0.7 : d > 1000 ? -0.9 : 0);
    _g.y = clamp((t.pos.y + 220 - p.pos.y) / 500, -0.4, 0.45);
    _g.normalize();
    p.throttle = 0.85;
  }

  actExtend() {
    const p = this.p, t = this.target;
    if (t && !t.down) {
      _s.copy(p.pos).sub(t.pos);
      const d = _s.length() || 1;
      _g.copy(p.fwd).multiplyScalar(0.8).addScaledVector(_s, 0.8 / d);
      _g.y = this.stateT < this.stateFor * 0.35 ? -0.05 : 0.3 * this.style.energy + 0.06;
    } else { _g.copy(p.fwd); _g.y = 0.1; }
    _g.normalize();
    p.throttle = 1; p.boost = p.heat < 78 && this.style.energy > 0.5;
  }

  actEvade(dt) {
    const p = this.p; this.manT += dt;
    const t = this.manT, s = this.manSide;
    p.throttle = 1;
    switch (this.man) {
      case 'break':
        _g.copy(p.right).multiplyScalar(s).addScaledVector(p.fwd, 0.25); _g.y = -0.12 + Math.sin(t * 1.4) * 0.12; break;
      case 'scissors': {
        const k = Math.floor(t / 1.25) % 2 ? -1 : 1;
        _g.copy(p.fwd).multiplyScalar(0.45).addScaledVector(p.right, k * s); _g.y = 0.08;
        p.throttle = 0.25; p.flaps = p.speed < p.spec.vmax; break;
      }
      case 'splitS':
        if (t < 0.7) { _g.copy(p.fwd); p.input.roll = s; p.input.pitch = 0; }
        _g.copy(p.fwd).multiplyScalar(0.15).addScaledVector(UP, -1); if (t > 1.7) { dirFrom(this.manH + Math.PI, -0.1, _g); } break;
      case 'barrel': {
        const a = t * 3.1;
        _g.copy(p.fwd).addScaledVector(p.right, Math.cos(a) * 0.75 * s).addScaledVector(p.upv, Math.sin(a) * 0.75 + 0.3); p.throttle = 0.5; break;
      }
      case 'dive': dirFrom(this.manH + s * 0.6 * Math.min(1, t), -0.75, _g); p.boost = p.heat < 80; break;
      case 'climb': dirFrom(this.manH + s * t * 0.55, 0.75, _g); p.boost = p.heat < 80; break;
      case 'cloud': if (this.cloudGoal) { _g.copy(this.cloudGoal).sub(p.pos); if (_g.lengthSq() < 6400) this.stateFor = 0; p.boost = p.heat < 80; } else _g.copy(p.right).multiplyScalar(s); break;
      default:
        _g.copy(p.fwd).addScaledVector(p.right, Math.sin(t * 3.3) * 0.8 * s).addScaledVector(p.upv, Math.cos(t * 2.4) * 0.5); _g.y -= 0.05;
    }
    _g.normalize();
  }

  /** Dive bombers and level bombers going for a target on the surface. */
  actStrike() {
    const p = this.p, t = this.strikeTarget, w = this.world;
    if (!t || !t.alive || t.sinking) { this.phase = 3; this.role = 'leave'; this.state = 'leave'; return; }
    _s.copy(t.pos).sub(p.pos);
    const flat = Math.hypot(_s.x, _s.z);
    if (p.type === 'carrion') {
      if (this.phase === 0) {                  // climb in to a point above the target
        _g.set(_s.x, 0, _s.z).normalize();
        _g.y = clamp((820 - p.pos.y) / 420, -0.3, 0.45); _g.normalize();
        p.throttle = 0.95;
        if (flat < 640 && p.pos.y > 480) { this.phase = 1; w.bus.emit('diveStart', p); }
      } else if (this.phase === 1) {           // the dive
        const tof = Math.max(0.2, (p.pos.y - 20) / Math.max(40, -p.vel.y));
        _g.copy(t.pos).addScaledVector(t.vel || _t.set(0, 0, 0), tof).sub(p.pos);
        _g.y += 12; _g.normalize();
        p.throttle = 0.55; p.airbrake = p.speed > 118;
        this.diving = true;
        if (p.pos.y < 270 + (1 - this.skill) * 60 || flat < 30 && p.pos.y < 330) {
          if (p.stores.dive > 0 && p.fwd.y < -0.3) { p.stores.dive--; w.ordnance.drop('dive', p, { spread: 26 * (1.1 - this.skill) }); }
          this.phase = 2; this.phaseT = 0; this.diving = false;
        }
      } else if (this.phase === 2) {           // pull out low and run
        this.phaseT += 1 / 60;
        _g.copy(p.fwd); _g.y = 0.35; _g.normalize(); p.throttle = 1;
        if (this.phaseT > 3) {
          if (this.repeat > 0) { this.repeat--; p.stores.dive = 1; this.phase = 2.5; this.phaseT = 0; }
          else { this.phase = 3; this.role = 'leave'; this.state = 'leave'; }
        }
      } else {                                 // head out, climb and come round again
        this.phaseT += 1 / 60;
        _g.set(-_s.x, 0, -_s.z).normalize(); _g.y = 0.3; _g.normalize(); p.throttle = 1;
        if (this.phaseT > 14) this.phase = 0;
      }
    } else {
      // Level bombers cross overhead and walk a stick of bombs through the target.
      const alt = this.bombAlt || 420;
      _g.set(_s.x, 0, _s.z).normalize(); _g.y = clamp((alt - p.pos.y) / 500, -0.25, 0.3); _g.normalize();
      if (this.leader && !this.leader.down) this.actFormation(); else p.throttle = this.cruise;
      const tof = Math.sqrt(2 * Math.max(10, p.pos.y) / G);
      const lead = p.speed * tof * 0.92;
      if (flat < lead + 90 && this.release <= 0 && p.stores.carpet > 0 && _s.dot(p.fwd) > 0) { p.stores.carpet--; this.release = 0.16; w.ordnance.drop('carpet', p, { spread: 16 }); }
      this.release -= 1 / 60;
      if (_s.dot(p.fwd) < 0 && flat > lead * 0.5) this.passed = true;
      if (this.passed) { this.phase = 3; this.role = 'leave'; this.state = 'leave'; }
    }
  }

  actLeave() {
    const p = this.p, w = this.world;
    const h = this.leaveH ?? (this.leaveH = headingOf(_s.set(p.pos.x, 0, p.pos.z)));
    dirFrom(h, p.pos.y < 380 ? 0.2 : 0, _g);
    p.throttle = 1;
    if (Math.hypot(p.pos.x, p.pos.z) > w.map.half * 0.98 && w.player && p.pos.distanceTo(w.player.pos) > 1800) w.despawn(p);
  }

  actFlee() {
    const p = this.p, w = this.world, t = w.player;
    _s.copy(p.pos).sub(t ? t.pos : _t.set(0, 0, 0)); _s.y = 0; _s.normalize();
    _g.copy(_s).addScaledVector(p.right, Math.sin(w.time * 2.4) * 0.35); _g.y = p.pos.y < 700 ? 0.25 : 0.03; _g.normalize();
    p.throttle = 1; p.boost = p.heat < 88;
    if (t && p.pos.distanceTo(t.pos) > 2300 || this.stateT > 45) { w.bus.emit('aceEscaped', p); w.despawn(p); }
  }

  /** Terrain, map edge and mid-air avoidance override whatever we wanted. */
  keepClear() {
    const p = this.p, w = this.world, m = w.map;
    const look = p.spec.bomber ? 5 : this.diving ? 0.6 : 2.4;
    const fx = p.pos.x + p.vel.x * look, fz = p.pos.z + p.vel.z * look;
    const mx = p.pos.x + p.vel.x * look * 0.5, mz = p.pos.z + p.vel.z * look * 0.5;
    const ground = Math.max(m.surface(fx, fz), m.surface(mx, mz), m.surface(p.pos.x, p.pos.z));
    const fy = p.pos.y + p.vel.y * look * 0.8;
    const need = ground + (this.diving ? 30 : 55);
    if (fy < need) {
      const k = clamp((need - fy) / 90, 0.25, 1.3);
      _g.y = Math.max(_g.y, 0) + k; _g.normalize();
      p.throttle = 1; p.airbrake = false;
    }
    // Coming down fast with a few seconds left: forget the target, wings level, pull straight up.
    if (!this.diving && p.vel.y < -14 && (p.pos.y - ground) / -p.vel.y < 3.3 + (p.spec.mass - 1) * 0.8) {
      _g.set(p.vel.x, 0, p.vel.z); if (_g.lengthSq() < 1) _g.set(p.upv.x, 0, p.upv.z); _g.normalize(); _g.y = 0.5; _g.normalize(); p.throttle = 0.6; p.airbrake = true;
    }
    if (this.role !== 'leave' && !this.fleeing) {
      const r = Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z));
      if (r > m.half * 0.96) { _g.addScaledVector(_s.set(-p.pos.x, 0, -p.pos.z).normalize(), 1.2).normalize(); }
    }
    if (p.team !== 0 && p.pos.y > w.softCeil && !p.spec.bomber) { _g.y = Math.min(_g.y, 0.02 - (p.pos.y - w.softCeil) / 900); _g.normalize(); }
    if (p.pos.y > w.ceiling - 150) { _g.y = Math.min(_g.y, -0.05); _g.normalize(); }
    if (p.spec.bomber) return;
    for (const e of w.planes) {
      if (e === p || !e.alive) continue;
      _s.copy(e.pos).sub(p.pos);
      const d2 = _s.lengthSq();
      if (d2 > 4900 || d2 < 0.01) continue;
      const d = Math.sqrt(d2);
      if (_s.dot(p.fwd) > 0 || d < 28) _g.addScaledVector(_s, -(70 - d) / 70 * 0.9 / d).normalize();
    }
  }
}

/** Shares out attack slots so the player is never swarmed. */
export class Director {
  constructor(world) { this.world = world; this.slots = new Map(); this.max = 2; }
  count(t) { let n = 0; for (const [k, v] of this.slots) { if (k.p.down) this.slots.delete(k); else if (v === t) n++; } return n; }
  pressure(pilot) {
    const pl = this.world.player;
    if (!pl) return 0;
    let n = 0;
    for (const [k, v] of this.slots) if (v === pl && k !== pilot) n++;
    return n / Math.max(1, this.max);
  }
  request(pilot, target) {
    if (pilot.p.team === 0) return true;
    const cap = target.isPlayer ? this.max : 3;
    if (this.slots.get(pilot) === target) return true;
    if (this.count(target) >= cap && !pilot.p.ace) return false;
    this.slots.set(pilot, target);
    return true;
  }
  release(pilot) { this.slots.delete(pilot); }
}
