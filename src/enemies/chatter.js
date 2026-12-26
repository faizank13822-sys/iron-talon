import { clockOf, pick } from '../core/math.js';
import { aceLine } from './aces.js';

/** Everyone on the radio. tone sets how their garbled voice sounds. */
export const CAST = {
  halloran: { name: 'CDR. HALLORAN', tone: 0.95, side: 0, bio: 'Runs the Everlight and everything on it.' },
  goldie: { name: 'GOLDIE', tone: 1.25, side: 0 },
  deacon: { name: 'DEACON', tone: 0.78, side: 0 },
  pip: { name: 'PIP', tone: 1.4, side: 0 },
  drayhorse: { name: 'BISCUIT LEAD', tone: 0.88, side: 0 },
  magpie: { name: 'THE MAGPIE', tone: 1.1, side: 1 },
  hammer: { name: 'HAMMERHAND', tone: 0.62, side: 1 },
  needle: { name: 'RED NEEDLE', tone: 1.18, side: 1 },
  ghost: { name: 'GHOSTLIGHT', tone: 1.02, side: 1 },
  undertaker: { name: 'THE UNDERTAKER', tone: 0.85, side: 1 },
};

const L = {
  spot: { goldie: ['Bandits, {c} o\'clock {h}!', 'Company! {c} o\'clock {h}!'], deacon: ['Enemy, {c} o\'clock {h}.', '{c} o\'clock {h}. {n} of them.'] },
  six: { goldie: ['Talon, one on your tail! Break!', 'Behind you! Move, move!'], deacon: ['Check your tail.', 'Your six, Talon. Break now.'], pip: ['He is right behind us!', 'Tail! Tail! I am shooting, you turn!'] },
  kill: { goldie: ['Splash! That is the way!', 'Got him! Drinks are on you!', 'Ha! Look at him go!'], deacon: ['Good hit.', 'He is finished.', 'Clean. Very clean.'], pip: ['That one is not getting up!', 'Write it on the fuselage!'] },
  wingKill: { goldie: ['One for the sandwich board!', 'Mine! All mine!'], deacon: ['One down.', 'That is one.'] },
  chute: { deacon: ['Parachute. Leave him be.'], goldie: ['He is out! Good chute.'] },
  big: { goldie: ['Did you SEE that?', 'They will hear that in the capital!'], deacon: ['That will be expensive.', 'Good strike.'], halloran: ['Excellent work, Talon!', 'We saw that from here!'] },
  hurt: { deacon: ['You are trailing smoke, Talon.'], goldie: ['You are leaking bits, Talon!'], pip: ['We are losing pieces back here!'] },
  fire: { deacon: ['You are on fire. Dive and blow it out.'], pip: ['Fire! FIRE! Dive, dive!'] },
  attack: { goldie: ['With pleasure!', 'About time!'], deacon: ['Engaging.'] },
  cover: { goldie: ['On your wing. Try to keep up.'], deacon: ['Covering you.'] },
  bomb: { goldie: ['Going in! Heads down below!'], deacon: ['Starting my run.'] },
  bombDone: { goldie: ['I am out of bombs. Back to the fun part.'], deacon: ['Racks empty. Rejoining.'] },
  out: { goldie: ['I am hit! Limping home. Save me a biscuit!'], deacon: ['Engine is done. I am going home.'] },
  overshoot: { goldie: ['He went right past you! Get him!'], deacon: ['He overshot. Take him.'] },
  low: { halloran: ['Talon, pull up!'] },
  supply: { halloran: ['Supplies aboard. You are good to go.'] },
};

/** Listens to the battle and decides who says what. */
export class Chatter {
  constructor(mission) {
    this.m = mission; this.w = mission.w; this.bus = mission.bus;
    this.cool = {}; this.t = 0; this.busy = 0; this.queue = [];
    const b = this.bus;
    b.on('say', (s) => this.push(s));
    b.on('wave', ({ list }) => list.length && this.w.time > 1 && this.spot(list[0], list.length));
    b.on('planeDown', ({ plane, killer }) => {
      if (plane.team === 1 && plane.ace?.def) { this.line(plane.ace.id, aceLine(plane.ace.id, 'down'), 4); return; }
      if (plane.team !== 1) return;
      if (killer?.isPlayer) this.say('kill', 6); else if (killer?.wingman) this.say('wingKill', 9, killer.wingman);
    });
    b.on('targetDown', ({ target, src }) => { if (src?.isPlayer && (target.isShip || target.score >= 300)) this.say('big', 9); });
    b.on('chute', (c) => c.team === 1 && this.say('chute', 30));
    b.on('partWarn', ({ plane, level }) => plane.isPlayer && level < 0.5 && this.say('hurt', 16));
    b.on('ignite', (p) => p.isPlayer && this.say('fire', 12));
    b.on('order', ({ order, by }) => this.say(order, 0, by.wingman, 3));
    b.on('orderDone', ({ p }) => this.say('bombDone', 8, p.wingman));
    b.on('wingmanOut', (p) => this.say('out', 0, p.wingman, 4));
    b.on('award', ({ text }) => text === 'FORCED OVERSHOOT' && this.say('overshoot', 10));
    b.on('supply', () => this.say('supply', 5, 'halloran'));
    b.on('aceEnter', ({ plane, back }) => { const id = plane.ace.id; this.line(id, aceLine(id, back ? 'back' : 'enter'), 4, 1.6); });
    b.on('aceFlee', (p) => this.line(p.ace.id, aceLine(p.ace.id, 'flee'), 4));
    b.on('planeHit', ({ plane, src }) => {
      const a = plane.ace;
      if (a?.def && src?.isPlayer && plane.worst < 0.7 && !a.saidHit) { a.saidHit = 1; this.line(a.id, aceLine(a.id, 'hit'), 3); }
    });
  }
  wing() { return (this.w.wingmen || []).filter((p) => p.alive && !p.retired).map((p) => p.wingman); }
  say(kind, cool = 6, who = null, pri = 1) {
    if (this.t < (this.cool[kind] || 0)) return;
    const set = L[kind];
    let opts = who ? [who] : Object.keys(set).filter((k) => k === 'halloran' || (k === 'pip' ? this.w.player.spec.gunner : this.wing().includes(k)));
    opts = opts.filter((k) => set[k]);
    if (!opts.length) return;
    this.cool[kind] = this.t + cool;
    const w = pick(opts);
    this.push({ who: w, text: pick(set[w]), pri });
  }
  line(who, text, pri = 2, delay = 0) { if (delay) this.w.after(delay, () => this.push({ who, text, pri })); else this.push({ who, text, pri }); }
  spot(e, n) {
    const p = this.w.player; if (!p || p.down) return;
    const c = clockOf(p, e.pos), dy = e.pos.y - p.pos.y;
    const h = dy > 130 ? 'high' : dy < -130 ? 'low' : 'level';
    const w = this.wing(); if (!w.length) return;
    const who = pick(w);
    this.push({ who, text: pick(L.spot[who]).replace('{c}', c).replace('{h}', h).replace('{n}', n), pri: 2 });
    this.cool.spot = this.t + 14;
  }
  push(s) {
    if (this.queue.length > 3) { if ((s.pri || 1) < 3) return; this.queue.pop(); }
    if (s.pri >= 4) this.queue.unshift(s); else this.queue.push(s);
  }
  update(dt) {
    this.t += dt; this.busy -= dt;
    if (this.busy <= 0 && this.queue.length) {
      const s = this.queue.shift();
      const dur = 1.3 + s.text.length * 0.052;
      this.busy = dur + 0.25;
      this.bus.emit('radio', { ...s, cast: CAST[s.who] || CAST.halloran, dur });
    }
    const p = this.w.player;
    if (!p || p.down || this.m.state !== 'play') return;
    // Warnings that matter: someone behind you, or someone new coming in.
    for (const e of this.w.planes) {
      if (e.team !== 1 || e.down) continue;
      const d = e.pos.distanceTo(p.pos);
      if (e.pilot?.target === p && e.pilot.state === 'attack' && d < 480) {
        const c = clockOf(p, e.pos);
        if (c >= 5 && c <= 7) { this.say('six', 13); break; }
      }
      if (d < 1500 && !e.called && this.t > (this.cool.spot || 0)) { e.called = true; this.spot(e, 1); break; }
      if (e.ace?.def && d < 1200) { e.ace.tauntT -= dt; if (e.ace.tauntT < 0) { e.ace.tauntT = 26 + Math.random() * 16; this.line(e.ace.id, aceLine(e.ace.id, 'taunt'), 1); } }
    }
  }
}
