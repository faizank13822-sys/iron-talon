import { V3, clamp, lerp, damp } from './math.js';
import { Input } from './input.js';
import { Save } from '../progression/save.js';
import { Shop } from '../progression/shop.js';
import { PlayerControl } from '../flight/control.js';
import { FlightCamera } from '../flight/camera.js';
import { Mission } from '../missions/runner.js';
import { CAMPAIGN, missionById } from '../missions/campaign.js';
import { MODES } from '../missions/modes.js';
import { WEAPON_ORDER } from '../weapons/ordnance.js';
import { orderWingmen, spawnWingmen } from '../enemies/wingmen.js';
import { Chatter } from '../enemies/chatter.js';
import { Gfx } from '../effects/gfx.js';
import { AudioSystem } from '../audio/audio.js';
import { Hud } from '../ui/hud.js';
import { Screens } from '../ui/screens.js';
import { TouchPad } from '../ui/touch.js';
import { artURL } from '../ui/art.js';

const _v = new V3(), _f = new V3();

/** Ties everything together: menus, the flight loop, pausing, saving. */
export class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.save = new Save();
    this.shop = new Shop(this.save);
    this.input = new Input(this.canvas);
    this.hud = new Hud(document.getElementById('hud'));
    this.screens = new Screens(this);
    this.touch = new TouchPad(this);
    this.fcam = new FlightCamera();
    this.control = new PlayerControl();
    this.radio = document.getElementById('radio');
    this.cap = document.getElementById('cap');
    this.state = 'splash'; this.slow = 1; this.mission = null; this.audio = null; this.installEvent = null;
    this.fps = 60; this.lowT = 0; this.stepT = 0;
  }
  get settings() { return this.save.settings; }

  async boot() {
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installEvent = e; document.querySelector('.inst')?.removeAttribute('hidden'); });
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    addEventListener('blur', () => this.pause());
    this.input.onUnlock = () => this.pause();
    this.cap.addEventListener('mousedown', () => this.input.requestLock());
    this.screens.splash(0.02);
    await Promise.all(['40px "League Gothic"', '16px "Special Elite"', '16px "Old Standard TT"', '700 16px "Old Standard TT"'].map((f) => document.fonts.load(f).catch(() => {})));
    this.gfx = new Gfx(this.canvas, this.settings);
    await this.gfx.init((p, t) => this.screens.splash(p, t));
    this.resize();
    this.hud.on = false;
    this.last = performance.now();
    this.running = true;
    this.gfx.setBackdrop('deck', this.save.data);
    this.loop = (t) => { if (this.running) requestAnimationFrame(this.loop); this.frame(t); };
    requestAnimationFrame(this.loop);
    this.screens.ready();
  }

  /** First click. Chrome only allows sound after this. */
  begin() {
    if (!this.audio) { this.audio = new AudioSystem(this.settings); this.audio.start(); }
    this.audio.music('menu');
    this.state = 'menu';
    this.screens.menu();
  }

  /* ------------------------------------------------ missions */

  launch(def, o = {}) {
    this.input.requestLock();
    this.screens.loading(def.name);
    this.state = 'loading';
    // Let the loading card paint before the heavy lifting.
    requestAnimationFrame(() => setTimeout(() => this.start(def, { ...o, retries: 0, checkpoint: o.checkpoint || 0, carry: {} }), 30));
  }

  start(def, o) {
    this.teardown();
    this.runOpts = o;
    const m = this.mission = new Mission(def, { ...o, save: this.save, veteran: this.settings.difficulty === 'veteran', onEnd: (r) => this.onEnd(r) });
    this.world = m.w;
    const p = m.w.player;
    this.control.reset(p); this.fcam.reset(p, this.control);
    this.chatter = new Chatter(m);
    this.gfx.load(m, this.fcam);
    this.hud.bind(m); this.hud.on = true;
    this.audio?.bind(m);
    this.listen(m);
    // Stage events fired inside the constructor are replayed for the HUD and radio.
    m.bus.emit('stage', { i: m.stageI, stage: m.stage || { title: def.name }, first: true });
    m.goals.length || m.stage?.enter;
    this.intro?.(m);
    this.screens.hide();
    this.state = 'fly'; this.slow = 1; this.photo = null;
    this.input.enabled = true; this.input.releaseAll(); this.input.endFrame();
    document.body.classList.add('flying');
    this.touch.show(TouchPad.wanted(this.settings), p);
    this.lockT = 0; this.fps = 60; this.lowT = this.stepT = 0;
    this.last = performance.now();
  }

  listen(m) {
    const b = m.bus;
    b.on('perks', (e) => { this.state = 'perk'; this.input.enabled = false; this.input.releaseLock(); document.body.classList.remove('flying'); this.screens.perks(e, (card) => { MODES.furball.choose(m, card); this.hud.pop(card.name.toUpperCase(), card.text, '#f0ab3c'); this.resume(true); }); });
    b.on('callWing', () => { for (const q of this.world.wingmen || []) if (q.alive) this.world.despawn(q); spawnWingmen(this.world, this.world.player); });
    b.on('carry', (c) => Object.assign(this.runOpts.carry, c));
    b.on('shake', ({ amount }) => this.fcam.addShake(amount));
    b.on('planeHit', ({ plane, dmg, kind }) => { if (plane.isPlayer) this.fcam.addShake(kind === 'bullet' ? 0.1 : 0.45); });
    b.on('gunshot', ({ plane, kind }) => { if (plane.isPlayer) { this.fcam.kick = Math.min(3, this.fcam.kick + (kind === 'cannon' ? 1.9 : 0.55)); if (kind === 'cannon') this.fcam.addShake(0.05); } });
    b.on('explosion', ({ pos, radius }) => { const d = pos.distanceTo(this.fcam.cam.position); if (d < radius * 11) this.fcam.addShake((1 - d / (radius * 11)) * 0.7); });
    b.on('touchdown', ({ plane }) => plane.isPlayer && this.fcam.addShake(0.6));
    b.on('radio', (r) => this.subtitle(r));
  }
  subtitle(r) {
    if (!this.settings.subtitles) return;
    const el = this.radio;
    el.className = 'on' + (r.cast.side ? ' foe' : '') + (this.world?.boss ? ' low' : '');
    el.innerHTML = `<img src="${artURL('face', r.who, 96)}" alt=""><div><b>${r.cast.name}</b><span></span></div>`;
    el.querySelector('span').textContent = r.text;
    clearTimeout(this.radT); this.radT = setTimeout(() => (el.className = ''), r.dur * 1000 + 500);
  }

  onEnd(r) {
    const d = this.save.data, m = r.def, news = [];
    d.credits += r.credits;
    d.kills += r.kills.air; d.groundKills += r.kills.ground; d.shipKills += r.kills.ship;
    if (!m.mode && r.won) {
      const old = d.missions[m.id], order = '-CBAS';
      const best = old && order.indexOf(old.rank) > order.indexOf(r.rank) ? old.rank : r.rank;
      d.missions[m.id] = { rank: best, score: Math.max(old?.score || 0, r.score), bonus: r.bonus.map((b, i) => b.done || !!old?.bonus?.[i]), veteran: old?.veteran || r.veteran };
      if (d.unlockedMission === m.n && m.n < CAMPAIGN.length) { d.unlockedMission = m.n + 1; news.push(`New orders have arrived: ${CAMPAIGN[m.n].name}.`); }
      if (!old && m.n === CAMPAIGN.length) news.push('The campaign is won. Every Lantern on the Everlight is lit tonight.');
    }
    this.save.write();
    this.state = 'results';
    this.input.enabled = false; this.input.releaseLock();
    this.touch.show(false); this.hud.on = false; this.hud.c.clearRect(0, 0, 1e5, 1e5);
    document.body.classList.remove('flying'); this.radio.className = ''; this.cap.className = '';
    this.audio?.endFlight(r.won);
    const photo = this.gfx.reelPhoto?.() || null;
    this.lastResult = r;
    this.screens.results(r, { photo, reel: this.gfx.hasReel?.(), news: news.join(' ') });
  }

  retry(cp) {
    const m = this.mission, o = this.runOpts;
    this.input.requestLock();
    const next = { plane: o.plane, ace: o.ace, mapId: o.mapId, env: o.env, checkpoint: cp ? m.checkpoint : 0, retries: cp ? (o.retries || 0) + 1 : 0, carry: cp ? { ...o.carry, score: m.score, credits: m.state === 'done' ? 0 : m.credits } : {} };
    this.screens.loading(m.def.name); this.state = 'loading'; this.audio?.endFlight(null);
    requestAnimationFrame(() => setTimeout(() => this.start(m.def, next), 30));
  }

  teardown() {
    if (!this.mission) return;
    this.mission.bus.clear();
    this.audio?.unbind();
    this.gfx.unload();
    this.mission = null; this.world = null;
    clearTimeout(this.radT); this.radio.className = '';
  }

  pause() {
    if (this.state !== 'fly') return;
    this.state = 'paused';
    this.input.enabled = false; this.input.releaseAll(); this.input.releaseLock();
    this.touch.show(false); this.cap.className = '';
    document.body.classList.remove('flying');
    this.audio?.hold(true);
    this.screens.pause();
  }
  resume() {
    this.screens.hide();
    this.state = 'fly'; this.input.enabled = true; this.input.releaseAll(); this.input.requestLock();
    document.body.classList.add('flying');
    this.touch.show(TouchPad.wanted(this.settings), this.world.player);
    this.audio?.hold(false); this.lockT = 0; this.last = performance.now();
  }
  quit() {
    this.audio?.endFlight(null); this.teardown();
    this.hud.on = false; this.hud.c.clearRect(0, 0, 1e5, 1e5);
    this.input.releaseLock(); this.state = 'menu'; this.audio?.hold(false); this.audio?.music('menu');
    this.gfx.setBackdrop('deck', this.save.data);
    this.screens.menu();
  }
  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  }
  applySettings(k) {
    if (k === 'quality') { this.autoDone = false; this.gfx.scaleDown = 1; this.gfx.setQuality(this.settings.quality); }
    if (k === 'volume' || k === 'music') this.audio?.levels();
  }
  resize() { this.gfx?.resize(); this.hud.resize(); this.fcam.cam.aspect = innerWidth / innerHeight; }
  playReel(canvas) { this.gfx.playReel(canvas); }

  /* ------------------------------------------------ frame */

  frame(t) {
    const real = clamp((t - this.last) / 1000, 0.0005, 0.1); this.last = t;
    this.fps = lerp(this.fps, 1 / real, 0.05);
    if (this.state === 'fly') this.fly(Math.min(real, 0.06));
    else if (this.state === 'menu' || this.state === 'results' || this.state === 'splash') { this.pollMenuPad(); this.gfx.backdrop(real); } else if (this.mission && this.state !== 'loading') { this.pollMenuPad(); this.gfx.render(0, this.fcam.cam); }
    this.audio?.tick(real);
    if (this.settings.quality === 'auto' && this.state === 'fly') this.autoQuality(real);
  }
  /** Keeps Automatic near 60 frames a second. */
  autoQuality(dt) {
    if (this.world.time < 4 || this.autoDone) return;
    if (this.stepT > 0) { this.stepT -= dt; if (this.stepT <= 0 && this.fps < this.stepFps * 1.06) { this.gfx.stepBack(); this.autoDone = true; } return; }
    this.lowT = this.fps < 54 ? this.lowT + dt : Math.max(0, this.lowT - dt);
    if (this.lowT > 3) { this.lowT = 0; this.stepFps = this.fps; this.stepT = 3; this.gfx.stepDown(); }
  }
  pollMenuPad() {
    this.input.pollPad();
    const I = this.input;
    if (I.pad.on && (I.take('padA'))) { const b = document.activeElement?.closest?.('#ui button') || document.querySelector('#ui [autofocus]'); b?.click(); }
    if (this.state === 'paused' && I.take('pause') && I.pad.on) this.resume();
    for (const [k, d] of [['gear', 1], ['orderAttack', -1], ['orderBomb', 1], ['orderCover', -1]]) if (I.pad.on && I.take(k)) { const L = [...document.querySelectorAll('#ui button:not(:disabled)')]; const i = L.indexOf(document.activeElement); L[(i + d + L.length) % L.length]?.focus(); }
    I.endFrame();
  }

  fly(real) {
    const m = this.mission, w = this.world, p = w.player, I = this.input;
    const inp = I.read(this.settings);
    if (I.take('escape') || I.take('pause')) { this.pause(); return; }
    if (I.take('fullscreen')) this.toggleFullscreen();
    // Nerve slows the world down but leaves the controls quick.
    const want = m.nerve.active > 0 ? 0.33 : p.down && !p.alive ? 0.6 : 1;
    this.slow = lerp(this.slow, want, damp(9, real));
    const dt = real * this.slow;
    if (!p.down) this.buttons(I, inp, p, m, w);
    if (!p.down) this.control.update(real * lerp(this.slow, 1, 0.45), inp, p, w.veteran, this.fcam.fov / 62);
    w.ordnance.playerRelease(p, dt, inp.secondary, I.take('secondaryDown'), I.take('secondaryUp'));
    this.gearHelp(p, w);
    const n = Math.max(1, Math.ceil(dt / 0.0185));
    for (let i = 0; i < n && this.state === 'fly'; i++) m.step(dt / n);
    if (this.state !== 'fly') { I.endFrame(); return; }
    m.nerve.update(real);
    this.chatter.update(dt);
    this.fcam.update(real, p, this.control, inp.look, { shake: this.settings.shake, nerve: m.nerve.active > 0, ground: (x, z) => w.map.surface(x, z) });
    if (this.fcam.tracking && (!this.fcam.tracking.alive || this.fcam.tracking.dying)) this.setTrack(null);
    this.gfx.sync(dt, real, this.fcam);
    this.gfx.render(real, this.fcam.cam);
    this.hud.draw(real, this.fcam.cam, this.control, this.fcam, { touch: this.touch.on });
    if (this.touch.on) this.touch.update(m);
    this.lockHint(real);
    I.endFrame();
  }

  buttons(I, inp, p, m, w) {
    for (let i = 1; i <= 4; i++) if (I.take('gun' + i)) { p.gunMode = i; this.audio?.ui('switch'); }
    if (I.take('gunNext')) { p.gunMode = (p.gunMode % 4) + 1; this.audio?.ui('switch'); }
    const cyc = inp.wheel ? Math.sign(inp.wheel) : I.take('weaponNext') ? 1 : I.take('weaponPrev') ? -1 : 0;
    if (cyc && p.weapon) {
      let i = WEAPON_ORDER.indexOf(p.weapon);
      for (let k = 0; k < 6; k++) { i = (i + cyc + 6) % 6; if (p.maxStores[WEAPON_ORDER[i]] > 0) break; }
      p.weapon = WEAPON_ORDER[i]; p.holdT = 0; this.audio?.ui('switch');
    }
    if (I.take('flaps')) { p.flaps = !p.flaps; this.audio?.ui('lever'); }
    if (I.take('gear')) { p.gear = !p.gear; p.manualGear = true; this.audio?.ui('lever'); }
    if (I.take('camera')) this.fcam.cycle();
    if (I.take('track')) this.pickTrack(p, w);
    if (I.take('nerve') && m.nerve.trigger()) this.audio?.nerve(true);
    for (const [k, o] of [['orderAttack', 'attack'], ['orderCover', 'cover'], ['orderBomb', 'bomb']]) if (I.take(k)) orderWingmen(w, o);
    if (I.take('confirm') && m.state === 'won') m.finish();
  }

  /** T picks whatever is closest to the middle of the screen. Press again to let go. */
  pickTrack(p, w) {
    const cam = this.fcam.cam; _f.set(0, 0, -1).applyQuaternion(this.control.mode === 'aim' ? this.control.aim : p.quat);
    let best = null, bs = 1e9;
    const test = (t, max, bias) => { _v.copy(t.pos).sub(cam.position); const d = _v.length(); if (d > max) return; const a = Math.acos(clamp(_v.dot(_f) / d, -1, 1)); const s = a + d / 9000 + bias + (t === this.fcam.tracking ? 0.35 : 0); if (a < 2.2 && s < bs) { bs = s; best = t; } };
    for (const e of w.planes) if (e.team === 1 && !e.down && (e.inCloud < 0.6)) test(e, 3600, 0);
    if (!best || bs > 0.5) for (const t of w.targets) if (t.alive && t.team === 1 && !t.hidden && !t.shield && t.type !== 'runway') test(t, 3600, t.mark ? 0.1 : 0.35);
    this.setTrack(best && best !== this.fcam.tracking && !(this.fcam.tracking && bs > 0.7) ? best : null);
  }
  setTrack(t) { this.fcam.tracking = t; if (this.world) this.world.trackTarget = t; }

  /** Lower the wheels and hook automatically on a sensible approach. */
  gearHelp(p, w) {
    if (p.grounded || p.down || (w.veteran && this.input.device === 'mouse')) return;
    if (p.liftT && w.time - p.liftT < 6) { p.gear = false; return; }
    const c = w.carrier;
    let near = false;
    if (c && c.alive) { _v.copy(p.pos).sub(c.pos); near = Math.hypot(_v.x, _v.z) < 1000 && _v.y < 190; }
    if (!near) for (const s of w.map.strips) if (s.team === 0 && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 1000 && p.pos.y < s.h + 190) near = true;
    if (near && p.speed < p.spec.stall * 2.35 && p.throttle < 0.7) p.gear = true; else if (!p.manualGear || p.speed > p.spec.stall * 2.9) { p.gear = false; p.manualGear = false; }
  }
  lockHint(dt) {
    const need = this.input.wantLock && !this.input.locked && this.input.device === 'mouse' && !navigator.webdriver;
    this.lockT = need ? this.lockT + dt : 0;
    if (need && this.lockT > 0.9 && this.lockT % 1.2 < dt && this.lockT < 5) this.input.requestLock();
    this.cap.className = this.lockT > 2 ? 'on' : '';
  }
}
export { missionById };
