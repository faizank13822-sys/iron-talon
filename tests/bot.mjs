// A robot pilot used by the automated tests. It flies with the same controls the player has.
import { Pilot, STYLES } from '../src/enemies/pilot.js';
import { flyTo } from '../src/flight/instructor.js';
import { V3, clamp, dirFrom, headingOf, leadPoint, G } from '../src/core/math.js';
import { ROUNDS } from '../src/weapons/guns.js';
import { TORP } from '../src/weapons/ordnance.js';

// Stays on a target the way a person would.
STYLES.hound = { attackFor: [40, 70], extendFor: [1.5, 3], evade: ['break', 'jink', 'scissors'], range: 420, energy: 0.2 };
const D = new V3(), T = new V3(), P = new V3(), S = new V3();

export class Bot {
  constructor(m, o = {}) {
    this.m = m; this.w = m.w; this.p = m.w.player; this.skill = o.skill ?? (+process.env?.BS || 0.6);
    this.ai = new Pilot(this.p, { skill: this.skill, role: 'hunt', aware: true, neverQuit: true, style: o.style || 'hound' });
    this.p.pilot = null; this.state = 'setup'; this.t = 0; this.mode = '';
    this.passes = 0;
  }
  groundGoal() {
    const { m, w, p } = this;
    let best = null, bd = 1e9;
    const need = (t) => t.mark && t.alive && !t.shield && t.type !== 'runway' && t.type !== 'drone';
    const open = {};
    for (const t of w.targets) {
      if (!need(t)) continue;
      if (t.type === 'fueltank') { open[t.group] = (open[t.group] || 0) + 1; }
    }
    for (const t of w.targets) {
      if (!need(t)) continue;
      if (t.type === 'fueltank' && open[t.group] <= 1) continue;
      const d = t.pos.distanceTo(p.pos) + (t === this.last ? -500 : 0);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  weaponFor(t) {
    const s = this.p.stores;
    const order = t.isShip ? ['skip', 'torpedo', 'dive', 'rocket', 'fire', 'carpet'] : t.type === 'fueltank' ? ['fire', 'dive', 'carpet', 'rocket', 'skip'] : t.train ? ['rocket', 'dive', 'fire', 'carpet', 'skip'] : ['dive', 'rocket', 'carpet', 'fire', 'skip'];
    const hot = order.filter((k) => k !== 'torpedo' && k !== 'skip');
    return hot.find((k) => s[k] > 0) || null;
  }
  update(dt) {
    const { m, w, p } = this;
    this.t += dt;
    p.trigger = false; p.boost = false; p.flaps = false;
    if (p.down) return;
    if (p.grounded) { p.throttle = 1; p.input.pitch = 0.5; p.input.roll = p.input.yaw = 0; return; }
    let pressed = false, held = false;
    const ring = w.zones.find((z) => z.type === 'ring' && !z.off_);
    const air = w.planes.filter((e) => e.team === 1 && e.alive && !e.dying);
    const near = air.filter((e) => e.pos.distanceTo(p.pos) < 1500);
    const gt = this.groundGoal();
    const threat = air.some((e) => e.pilot?.target === p && e.pos.distanceTo(p.pos) < 500);
    if (m.state === 'won') { this.go(m.home ? S.copy(m.home.pos).setY(Math.max(300, m.home.pos.y)) : S.set(0, 600, 0)); return; }
    if (p.fuel < 0.1 || (gt && !this.weaponFor(gt) && !gt.airborne && !(gt.isShip && p.stores.torpedo > 0)) || (p.worst < 0.35 && w.zones.some((z) => z.type === 'supply' && !(z.cool > 0)))) {
      const z = w.zones.filter((q) => q.type === 'supply').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (z) { this.mode = 'supply'; this.go(z.pos); return; }
    }
    if (ring) { this.mode = 'ring'; this.go(ring.pos); return; }
    if (gt && gt.airborne) { this.mode = 'airpart'; this.strafe(gt, dt); }
    else if (gt && (!(threat && near.length) || (gt.isShip && gt.L > 150 && p.stores.torpedo > 0))) { this.mode = 'bomb'; pressed = this.bomb(gt, dt); }
    else if (air.length || w.targets.some((t) => t.type === 'drone' && t.alive)) {
      const dr = air.length ? null : w.targets.find((t) => t.type === 'drone' && t.alive);
      if (dr) { this.mode = 'drone'; this.strafe(dr, dt); } else {
        this.mode = 'air'; this.ai.restT = 0; this.ai.update(dt);
        if (p.gunHeat > 82) p.trigger = false;
        if (p.trigger) p.gunMode = p.cannonAmmo > 0 && p.gunHeat < 40 ? 4 : 1;
      }
    } else { this.mode = 'idle'; const mk = m.markers[0]; this.go(mk ? S.copy(mk.pos).add(D.set(0, 250, 0)) : S.set(0, 700, 0)); p.throttle = 0.8; }
    w.ordnance.playerRelease(p, dt, held, pressed, false);
  }
  go(pos) {
    const p = this.p;
    D.copy(pos).sub(p.pos);
    const flat = Math.hypot(D.x, D.z);
    D.y = clamp(D.y, -flat * 0.6, flat * 0.4 + 5);
    this.avoid(D.normalize());
    p.throttle = 1; flyTo(p, D);
  }
  avoid(d) {
    const p = this.p, m = this.w.map;
    for (const k of [1, 2.2, 3.6]) {
      const g = m.surface(p.pos.x + p.vel.x * k, p.pos.z + p.vel.z * k);
      if (p.pos.y + p.vel.y * k < g + 70) { d.y = Math.max(d.y, 0) + 0.8; d.normalize(); return true; }
    }
    return false;
  }
  strafe(t, dt) {
    const p = this.p;
    // Break off and line up again if it has been circling without a shot.
    if (t !== this.sT) { this.sT = t; this.cold = 0; } this.cold = p.trigger || p.pos.distanceTo(t.pos) > 900 ? 0 : (this.cold || 0) + dt; if (this.cold > 16 && !(this.out > 0)) { this.cold = 0; this.out = 7; this.outY = 0.1; }
    // The bomb bay is on the belly, so get underneath before pulling up into it.
    if (t.type === 'lev_bay' && !(this.out > 0) && p.pos.y > t.pos.y - 50) { S.copy(t.pos).addScaledVector(t.vel, 5); D.copy(p.pos).sub(t.pos).setY(0); if (D.length() < 420) S.addScaledVector(D.normalize(), 700); S.y = t.pos.y - 190; this.go(S); return; }
    leadPoint(p.pos, p.vel, t.pos, t.vel, ROUNDS.mg.speed, T, G);
    D.copy(T).sub(p.pos);
    const d = D.length(); D.divideScalar(d);
    if (this.out > 0) { this.out -= dt; S.copy(p.pos).sub(t.pos).normalize(); S.y = this.outY || 0.25; this.avoid(S.normalize()); flyTo(p, S); p.throttle = 1; return; }
    this.avoid(D);
    flyTo(p, D); p.throttle = 1;
    const ang = Math.acos(clamp(D.dot(p.fwd), -1, 1));
    if (d < 560 && ang < 0.05 && p.gunHeat < 85) { p.trigger = true; this.cold = 0; p.gunMode = t.airborne && t.boss ? 4 : 1; }
    if (d < (t.type === 'lev_bay' ? 230 : t.boss ? 170 : 60)) { this.out = t.boss ? 6 : 3; this.outY = t.type === 'lev_bay' ? -0.35 : 0.3; }
  }
  /** Low, slow and level from a kilometre out, aimed ahead of the ship, then break away. */
  torpedo(t, flat, dt) {
    const p = this.p; p.weapon = 'torpedo';
    if (this.away > 0) { this.away -= dt; S.copy(p.pos).sub(t.pos).setY(0).normalize(); S.y = 0.12; this.avoid(S); flyTo(p, S); p.throttle = 1; return false; }
    T.copy(t.pos).addScaledVector(t.vel, flat / 24); const hd = headingOf(S.copy(T).sub(p.pos)), fast = p.speed > TORP.maxSpeed - 6;
    const want = flat > 2200 ? 160 : 34; dirFrom(hd, clamp((want - p.pos.y) / 260, -0.32, 0.22), D); if (p.pos.y < 24) D.y = Math.max(D.y, 0.05); if (this.w.map.surface(p.pos.x + p.vel.x * 2, p.pos.z + p.vel.z * 2) > 5) this.avoid(D);
    flyTo(p, D.normalize()); p.throttle = fast ? 0 : flat < 2200 ? 0.45 : 0.9;
    const aim = Math.abs(Math.atan2(p.fwd.x * D.z - p.fwd.z * D.x, p.fwd.x * D.x + p.fwd.z * D.z));
    if (flat < 420) { this.away = 11; return false; }
    if (flat < 950 && p.pos.y < TORP.maxAlt - 6 && p.speed < TORP.maxSpeed - 2 && Math.abs(p.fwd.y) < 0.15 && aim < 0.05 && !(p.relCool > 0)) { this.away = 9; return true; }
    return false;
  }
  bomb(t, dt) {
    const p = this.p, w = this.w;
    if (t !== this.last) { this.last = t; this.state = 'setup'; this.st = 0; }
    this.st = (this.st || 0) + dt;
    const flat = Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
    if (t.isShip && t.L > 90 && p.stores.torpedo > 0) return this.torpedo(t, flat, dt);
    const wp = this.weaponFor(t);
    if (!wp) return false;
    p.weapon = wp;
    const alt = t.pos.y + 650;
    p.throttle = 0.9;
    if (this.state === 'setup') {
      if (flat > 900 && p.pos.y > alt - 180) { this.state = 'run'; this.st = 0; } else {
        dirFrom(flat < 900 ? headingOf(p.fwd) : headingOf(S.copy(t.pos).sub(p.pos)), clamp((alt + 60 - p.pos.y) / 300, -0.3, 0.5), D);
        this.avoid(D); flyTo(p, D); return false;
      }
    }
    if (this.state === 'run') {
      const tof = 4.5;
      T.copy(t.pos).addScaledVector(t.vel, clamp(p.pos.distanceTo(t.pos) / 130, 0, tof));
      const slant = Math.atan2(p.pos.y - T.y, flat);
      if (slant < 0.62) { dirFrom(headingOf(S.copy(T).sub(p.pos)), clamp((alt - p.pos.y) / 400, -0.2, 0.3), D); } else {
        // Aim so the predicted impact walks onto the target.
        w.ordnance.predict(p, wp, P);
        D.copy(T).sub(p.pos).normalize();
        if (P.y > -1) { S.copy(T).sub(P); D.addScaledVector(S.multiplyScalar(0.9 / Math.max(120, p.pos.distanceTo(T))), 1).normalize(); }
        p.throttle = 0.4;
      }
      flyTo(p, D);
      w.ordnance.predict(p, wp, P);
      const miss = Math.hypot(P.x - T.x, P.z - T.z);
      const low = p.pos.y - t.pos.y < 190;
      const ok = miss < (t.radius > 30 ? 26 : 15) && p.pos.y - t.pos.y < 520;
      if (ok) { this.passes++; if (wp !== 'rocket' || low) { this.state = 'out'; this.st = 0; } return true; }
      if (low || flat < 40) { this.state = 'out'; this.st = 0; }
      if (this.st > 40) { this.state = 'out'; this.st = 0; }
      return false;
    }
    D.copy(p.fwd); D.y = 0.5; D.normalize(); this.avoid(D); flyTo(p, D); p.throttle = 1; p.boost = p.heat < 80;
    if (this.st > 5) { this.state = 'setup'; this.st = 0; }
    return false;
  }
}
