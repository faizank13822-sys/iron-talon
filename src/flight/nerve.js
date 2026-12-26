import { V3, clamp } from '../core/math.js';

const _a = new V3();

/**
 * Rewards for flying well: the Nerve meter and tactic awards for sun attacks,
 * dives, cloud ambushes and forced overshoots.
 */
export class Nerve {
  constructor(world, bus) {
    this.w = world; this.value = 0; this.active = 0; this.gain = 1;
    this.highT = -99; this.cloudT = -99; this.chasers = new Map();
    this.tactics = { sun: 0, dive: 0, cloud: 0, overshoot: 0 };
    bus.on('nearMiss', () => this.add(1.6));
    bus.on('planeHit', (e) => this.hit(e));
    bus.on('planeDown', (e) => this.down(e));
    this.bus = bus;
  }
  add(v) { if (this.active <= 0) { const was = this.value; this.value = clamp(this.value + v * this.gain, 0, 100); if (was < 100 && this.value >= 100) this.bus.emit('nerveReady'); } }
  trigger() {
    if (this.active > 0 || this.value < 100) return false;
    this.active = 3.4; this.value = 0; this.bus.emit('nerveOn');
    return true;
  }
  award(kind, text, pts, nerve) {
    this.tactics[kind]++;
    this.w.stats.bonusCredits += Math.round(pts / 4);
    this.w.stats.style = (this.w.stats.style || 0) + pts;
    this.add(nerve);
    this.bus.emit('award', { text, pts });
  }
  hit({ plane, src }) {
    if (!src?.isPlayer || !plane.pilot || plane.pilot.aware || plane.ambushed) return;
    // Hitting someone who never saw you coming hurts them more and pays better.
    const w = this.w, p = w.player;
    plane.ambushed = true; plane.pilot.aware = true;
    _a.copy(p.pos).sub(plane.pos).normalize();
    p.bounce = 2.2;
    if (w.sunBlind && _a.dot(w.sunDir) > 0.88) this.award('sun', 'OUT OF THE SUN', 120, 26);
    else if (w.time - this.cloudT < 7) this.award('cloud', 'CLOUD AMBUSH', 110, 24);
    else if (this.highT > w.time - 7) this.award('dive', 'ATTACK FROM ABOVE', 90, 20);
  }
  down({ plane, killer }) {
    const p = this.w.player;
    if (!killer?.isPlayer || plane.isPlayer) return;
    const d = plane.pos.distanceTo(p.pos);
    this.add(d < 130 ? 34 : d < 230 ? 24 : 14);
    if (d < 95) this.bus.emit('award', { text: 'POINT BLANK', pts: 60 });
  }
  /** dt is real time so the slow-motion window has a fixed length. */
  update(dt) {
    const w = this.w, p = w.player;
    if (!p || p.down) { this.active = 0; return; }
    if (this.active > 0) { this.active -= dt; if (this.active <= 0) this.bus.emit('nerveOff'); }
    if (p.bounce > 0) p.bounce -= dt;
    if (p.inCloud > 0.5) this.cloudT = w.time;
    for (const e of w.planes) {
      if (e.team !== 1 || e.down || e.spec.bomber) continue;
      _a.copy(e.pos).sub(p.pos);
      const d = _a.length();
      if (d < 900 && p.pos.y > e.pos.y + 110) this.highT = w.time;
      const ahead = _a.dot(p.fwd) / (d || 1);
      const c = this.chasers.get(e) || 0;
      if (d < 420 && ahead < -0.5 && e.fwd.dot(p.fwd) > 0.3) this.chasers.set(e, Math.min(3, c + dt));
      else if (c > 1 && d < 380 && ahead > 0.4 && e.fwd.dot(p.fwd) > 0.2) { this.chasers.set(e, 0); this.award('overshoot', 'FORCED OVERSHOOT', 100, 26); } else if (c > 0) this.chasers.set(e, c - dt * 0.3);
    }
  }
}
