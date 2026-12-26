import { V3, clamp, rand, dirFrom, headingOf, G } from '../core/math.js';
import { Bus } from '../core/bus.js';
import { World } from '../world/world.js';
import { GameMap } from '../world/maps.js';
import { ENVS } from '../world/envs.js';
import { CloudField } from '../world/cloudfield.js';
import { spawnWingmen } from '../enemies/wingmen.js';
import { spawnAce } from '../enemies/aces.js';
import { Nerve } from '../flight/nerve.js';
import { WEAPON_ORDER } from '../weapons/ordnance.js';

const maps = new Map();
export function getMap(id) {
  if (!maps.has(id)) { if (maps.size > 2) maps.delete(maps.keys().next().value); maps.set(id, new GameMap(id)); }
  return maps.get(id);
}
const _v = new V3();

/** Runs one mission or mode: world, stages, checkpoints, goals, score and result. */
export class Mission {
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.save = o.save; this.veteran = !!o.veteran;
    this.bus = new Bus();
    this.map = getMap(o.mapId || def.map);
    this.env = ENVS[o.env || def.env];
    const w = this.w = new World({ map: this.map, env: this.env, bus: this.bus, veteran: this.veteran });
    w.sunDir.copy(this.env.sun);
    w.clouds = new CloudField(this.env, this.map.def.seed);
    w.mission = this;
    this.nerve = new Nerve(w, this.bus);
    this.time = 0; this.stageI = -1; this.stage = null; this.stageT = 0;
    this.state = 'play';               // play, won, lost, done
    this.reason = ''; this.wonT = 0;
    this.goals = []; this.markers = []; this.bonus = (def.bonus || []).map((b) => ({ ...b, state: 'open' }));
    this.data = {}; this.retries = o.retries || 0;
    this.kills = { air: 0, bomber: 0, ace: 0, ground: 0, ship: 0 };
    this.score = o.carry?.score || 0; this.credits = o.carry?.credits || 0;
    this.landed = false; this.home = null; this.timers = [];
    this.killLog = [];
    this.listen();
    def.setup(this);
    const cp = clamp(o.checkpoint || 0, 0, (def.stages?.length || 1) - 1);
    this.placePlayer(cp);
    if (def.wingmen !== false && !this.noWingmen) spawnWingmen(w, w.player, def.wingmen || ['goldie', 'deacon']);
    for (let i = 0; i < cp; i++) def.stages[i].skip?.(this);
    if (def.stages) this.go(cp);
  }

  listen() {
    const b = this.bus;
    b.on('planeDown', ({ plane, killer }) => {
      if (plane.isPlayer) { this.after(3.2, () => this.playerLost()); return; }
      if (plane.wingman && !plane.retired) { plane.retired = true; this.bus.emit('wingmanOut', plane); }
      if (plane.team !== 1) return;
      const mine = killer?.isPlayer;
      if (plane.ace?.def) { this.aceDown(plane, mine); }
      if (!mine) return;
      const s = plane.spec;
      this.kills.air++; if (s.bomber) this.kills.bomber++; if (plane.ace?.def) this.kills.ace++;
      this.add(s.score + (plane.scoreBonus || 0), s.credits + (plane.scoreBonus ? plane.scoreBonus * 0.5 : 0));
      this.w.stats.kills++;
      this.killLog.push(plane.ace?.def ? plane.name : s.name);
    });
    b.on('targetDown', ({ target, src }) => {
      if (target.team !== 1 || target.hidden) return;
      const mine = src?.isPlayer || (src && src.team === 0 && src.isPlayer === undefined);
      if (!src?.isPlayer) return;
      if (target.isShip) { this.kills.ship++; this.w.stats.ships++; } else if (target.type !== 'drone' && target.type !== 'raft') { this.kills.ground++; this.w.stats.ground++; }
      this.add(target.score || 0, target.credits || 0);
    });
    b.on('award', ({ pts }) => { this.score += pts; });
    b.on('aceEscaped', (p) => { this.save.data.aces[p.ace.id] = 'escaped'; this.data.aceGone = p.ace.id; });
    b.on('landed', ({ plane }) => { if (plane.isPlayer) this.onLanded(); });
    b.on('wingmanOut', () => { this.data.wingLost = (this.data.wingLost || 0) + 1; });
  }
  aceDown(p) {
    this.save.data.aces[p.ace.id] = 'down';
    if (!this.save.data.aceKills.includes(p.ace.id)) this.save.data.aceKills.push(p.ace.id);
    this.w.stats.aces.push(p.ace.id);
  }
  add(score, credits) { this.score += Math.round(score * (this.veteran ? 1.3 : 1)); this.credits += Math.round(credits * (this.veteran ? 1.3 : 1)); }

  /* ------------------------------------------------ player */

  placePlayer(cp) {
    const w = this.w, sv = this.save.data, st = this.def.stages?.[cp];
    const type = this.o.plane || sv.plane;
    const s = (cp > 0 && st?.spawn ? st.spawn(this) : null) || this.def.start(this);
    const p = w.spawn(type, {
      isPlayer: true, team: 0, name: 'Talon', pos: s.pos, heading: s.heading ?? 0, speed: s.speed ?? 92,
      upgrades: this.save.upgradesFor(type), paint: sv.paint[type] || 'fleet',
    });
    p.emblem = sv.emblem; p.noseArt = sv.noseArt[type] || 'none'; p.killMarks = Math.min(40, sv.kills);
    if (s.deck) {
      const d = w.deckAt(p.pos, 30);
      if (d) { p.grounded = d; p.pos.y = d.y + 1.7; p.throttle = 0; p.vel.copy(d.vel); p.gear = true; p.gearPos = 1; p.landed = false; p.heat = 8; }
    }
    p.weapon = WEAPON_ORDER.find((k) => p.stores[k] > 0);
    if (this.o.gunsOnly) for (const k in p.stores) { p.stores[k] = 0; p.maxStores[k] = 0; }
    if (this.o.gunsOnly) p.weapon = null;
    if (this.o.carry?.perks) for (const f of this.o.carry.perks) f(p, this);
  }
  /** Spawn point on the carrier's stern. */
  deckSpawn(ship) {
    const D = ship.deck;
    const pos = new V3(0, D.y + 1.7, D.z1 - 26).applyQuaternion(ship.quat).add(ship.pos);
    return { pos, heading: ship.heading, speed: 0, deck: true };
  }

  /* ------------------------------------------------ stages */

  go(i) {
    this.stageI = i; this.stage = this.def.stages[i]; this.stageT = 0;
    this.goals = []; this.markers = [];
    this.data.stage = {};
    this.stage.enter?.(this);
    this.bus.emit('stage', { i, stage: this.stage, first: i === (this.o.checkpoint || 0) });
  }
  next() {
    const i = this.stageI + 1;
    if (i >= this.def.stages.length) { this.win(); return; }
    this.go(i);
  }
  get checkpoint() {
    let c = 0;
    for (let i = 0; i <= this.stageI; i++) if (this.def.stages?.[i]?.checkpoint) c = i;
    return c;
  }

  goal(text, total, count) { const g = { text, total, count, cur: 0, done: false }; this.goals.push(g); return g; }
  marker(pos, label, o = {}) { const m = { pos, label, ...o }; this.markers.push(m); return m; }
  say(who, text, delay = 0, pri = 2) {
    if (delay) this.after(delay, () => this.bus.emit('say', { who, text, pri }));
    else this.bus.emit('say', { who, text, pri });
  }
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }
  setBonus(id, ok) { const b = this.bonus.find((q) => q.id === id); if (b && b.state === 'open') { b.state = ok ? 'done' : 'failed'; if (ok) this.bus.emit('bonusDone', b); } }

  /** Spawn a group relative to the player, or at a fixed place. */
  wave(type, n, o = {}) {
    const w = this.w, p = w.player, out = [];
    let c = o.at ? new V3(...o.at) : null;
    if (!c) {
      const h = (o.bearing ?? rand(-0.9, 0.9)) + headingOf(p.fwd), d = o.dist ?? 2100;
      c = dirFrom(h, 0, new V3()).multiplyScalar(d).add(p.pos);
      const L = this.map.half * 0.9; c.x = clamp(c.x, -L, L); c.z = clamp(c.z, -L, L);
      c.y = clamp(p.pos.y + (o.above ?? 180), 380, 2200);
    }
    c.y = Math.max(c.y, this.map.surface(c.x, c.z) + 260);
    const face = o.heading ?? headingOf(_v.copy(o.face || p.pos).sub(c));
    const lead = [];
    for (let i = 0; i < n; i++) {
      const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2);
      const off = new V3(side * (o.gap || 46), i * 7, Math.abs(side) * (o.gap || 46) * 0.9);
      const pos = off.clone().applyAxisAngle(_v.set(0, 1, 0), -face).add(c);
      const skill = clamp((o.skill ?? this.def.skill ?? 0.35) + rand(-0.06, 0.06) + (this.veteran ? 0.16 : -0.02));
      const e = w.spawn(type, { pos, heading: face, hpMul: (this.veteran ? 1.1 : 0.92) * (o.hp || 1), ai: { skill, ...(o.ai || {}), offset: off, leader: i && o.formation ? lead[0] : null, aware: o.aware ?? false } });
      if (!o.aware) e.pilot.alertAt = w.time + rand(14, 26);
      lead.push(e); out.push(e);
    }
    if (!o.quiet) this.bus.emit('wave', { list: out, type, n });
    return out;
  }
  ace(id, o = {}) {
    const p = this.w.player;
    const h = headingOf(p.fwd) + (o.bearing ?? 0.5), pos = dirFrom(h, 0, new V3()).multiplyScalar(o.dist ?? 2000).add(p.pos);
    const L = this.map.half * 0.9; pos.x = clamp(pos.x, -L, L); pos.z = clamp(pos.z, -L, L);
    pos.y = Math.max(clamp(p.pos.y + 320, 500, 2200), this.map.surface(pos.x, pos.z) + 300);
    return spawnAce(this.w, id, { pos, heading: h + Math.PI, ...o });
  }
  supply(x, y, z, o = {}) {
    const zn = { type: 'supply', pos: new V3(x, y, z), radius: o.radius || 62, label: 'SUPPLY', ...o };
    this.w.zones.push(zn);
    return zn;
  }
  get hostile() { return this.w.enemies(1); }

  /* ------------------------------------------------ ending */

  win() {
    if (this.state !== 'play') return;
    this.state = 'won'; this.wonT = this.time;
    for (const b of this.bonus) if (b.state === 'open') { if (b.check) b.state = b.check(this) ? 'done' : b.late ? 'open' : 'failed'; }
    this.bus.emit('missionWon', this);
    this.goals = []; this.markers = [];
    if (this.def.quickEnd) { this.after(2.5, () => this.finish()); return; }
    const w = this.w;
    if (w.carrier && w.carrier.alive) { this.home = { pos: w.carrier.pos, label: 'EVERLIGHT', ship: w.carrier }; } else if (this.def.home) this.home = { pos: new V3(this.def.home[0], 260, this.def.home[1]), label: 'HOME' };
    if (this.home) this.marker(this.home.pos, this.home.label, { home: true });
  }
  onLanded() {
    this.landed = true;
    const p = this.w.player;
    if (this.state === 'won') { this.data.homeLanded = true; this.after(1.6, () => this.finish()); } else if (this.state === 'play') { p.service(1, 1); if (this.time > 5) this.bus.emit('rearmed', p); }
  }
  playerLost() {
    if (this.state === 'done') return;
    if (this.state === 'won') { this.data.lostAfter = true; this.finish(); return; }
    this.lose(this.w.player.deathKind === 'crash' && !this.w.player.killer ? (this.w.player.hitName ? `You flew into ${this.w.player.hitName}.` : this.w.map.heightAt(this.w.player.pos.x, this.w.player.pos.z) > 0 ? 'You flew into the ground.' : 'You flew into the sea.') : 'You were shot down.');
  }
  lose(reason) {
    if (this.state !== 'play') return;
    this.state = 'lost'; this.reason = reason;
    this.bus.emit('missionLost', this);
    this.after(this.w.player.down ? 0.2 : 2.4, () => this.finish());
  }
  finish() {
    if (this.state === 'done') return;
    const won = this.state === 'won';
    this.state = 'done'; this.wonFinal = won;
    this.o.onEnd?.(this.results(won));
  }

  results(won) {
    const p = this.w.player, def = this.def;
    for (const b of this.bonus) { if (b.state === 'open') b.state = won && b.check?.(this) ? 'done' : 'failed'; if (!won) b.state = 'failed'; }
    const hit = p.shotsFired ? Math.min(1, p.shotsHit / p.shotsFired) : 0;
    const bonusN = this.bonus.filter((b) => b.state === 'done').length;
    const par = def.par || 420;
    let q = 0;
    const lines = [];
    if (won) {
      q = 42 + bonusN * 15;
      q += clamp(hit / 0.22) * 9;
      q += clamp(1.35 - this.time / par, 0, 1) * 9;
      q += clamp(1 - p.damageTaken / 420) * 8;
      q += clamp((this.w.stats.style || 0) / 300) * 6;
      q -= this.retries * 9;
      if (this.data.lostAfter) q -= 6;
      q = clamp(q, 0, 100);
    }
    const rank = !won ? '-' : q >= 86 ? 'S' : q >= 72 ? 'A' : q >= 57 ? 'B' : 'C';
    const pay = [];
    const base = won ? def.reward || 0 : 0;
    if (base) pay.push(['Mission pay', Math.round(base * (this.veteran ? 1.3 : 1))]);
    pay.push(['Targets destroyed', Math.round(this.credits)]);
    if (this.w.stats.bonusCredits) pay.push(['Clever flying', this.w.stats.bonusCredits]);
    if (won) {
      for (const b of this.bonus) if (b.state === 'done') pay.push([b.text, 150]);
      if (rank === 'S') pay.push(['S rank', 250]); else if (rank === 'A') pay.push(['A rank', 120]);
      if (this.data.homeLanded) pay.push(['Carrier landing', 220]);
      const hurt = 1 - p.worst;
      if ((this.data.homeLanded || this.data.homeReached) && hurt > 0.45 && !p.down) pay.push(['Limped home', Math.round(120 + hurt * 220)]);
    }
    const total = pay.reduce((s, x) => s + x[1], 0);
    return { won, rank, quality: q, score: Math.round(this.score), pay, credits: total, reason: this.reason, time: this.time, hit, kills: { ...this.kills }, bonus: this.bonus.map((b) => ({ text: b.text, done: b.state === 'done' })), def, aces: [...this.w.stats.aces], escaped: this.data.aceGone, landed: !!this.data.homeLanded, lostAfter: !!this.data.lostAfter, tactics: { ...this.nerve.tactics }, checkpoint: this.checkpoint, veteran: this.veteran, extra: this.def.extra?.(this), planeHealth: p.health, retries: this.retries };
  }

  /* ------------------------------------------------ every frame */

  step(dt) {
    if (this.state === 'done') return;
    this.time += dt; this.stageT += dt;
    this.w.step(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i] && this.time >= this.timers[i].t) { const t = this.timers.splice(i, 1)[0]; t.fn(); if (this.state === 'done') return; }
    const p = this.w.player;
    for (const g of this.goals) {
      if (!g.count) continue;
      const c = Math.min(g.total, g.count(this));
      if (c !== g.cur) { g.cur = c; if (c >= g.total && !g.done) { g.done = true; this.bus.emit('goalDone', g); } }
    }
    for (const b of this.bonus) if (b.state === 'open' && b.live) { const r = b.live(this); if (r === true) this.setBonus(b.id, true); else if (r === false) this.setBonus(b.id, false); }
    if (this.state === 'play') {
      this.def.update?.(this, dt);
      if (this.state === 'play' && this.stage?.update?.(this, dt)) this.next();
    } else if (this.state === 'won' && this.home && !p.down) {
      const d = p.pos.distanceTo(this.home.pos);
      if (d < 650 && !this.data.homeReached) { this.data.homeReached = true; this.bus.emit('homeReached', this); }
      if (this.data.homeReached && !this.home.ship) this.finish();
      if (this.time - this.wonT > 240) this.finish();
    }
    // Leaving the battlefield gives a warning, then a loss.
    const r = Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z));
    this.outside = r > this.map.half * 1.0 || p.pos.y > this.w.ceiling;
    if (this.outside && !p.down) {
      this.outT = (this.outT || 0) + dt;
      if (p.pos.y > this.w.ceiling) p.vel.y -= G * 1.4 * dt;
      if (this.outT > 14 && this.state === 'play') this.lose('You left the battle.');
    } else this.outT = 0;
  }
}
