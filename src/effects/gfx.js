import * as THREE from 'three';
import { atmos, setAtmos } from '../world/atmosphere.js';
import { ENVS } from '../world/envs.js';
import * as TX from '../world/textures.js';
import { kitMaterial } from '../world/kit.js';
import { Sky } from '../world/sky.js';
import { Ocean, wakeMesh } from '../world/ocean.js';
import { Terrain } from '../world/terrain.js';
import { CloudView } from '../world/clouds.js';
import { StructView } from './structview.js';
import { PlaneView, bombGeometry, planeParts } from '../flight/planemodel.js';
import { CockpitView } from '../flight/cockpit.js';
import { shipGeometry, turretGeometry, leviathanGeometry, levPart } from '../world/shipmodels.js';
import { structGeometry } from '../world/structmodels.js';
import { SHIPS } from '../world/targets.js';
import { LEV } from '../enemies/leviathan.js';
import { SPECS } from '../flight/specs.js';
import { Particles, Tracers, Decals, Ribbons } from './particles.js';
import { Rain, hoopMesh } from './weather.js';
import { Post } from './post.js';
import { GunCamera } from './guncam.js';
import { Fx } from './fx.js';
import { V3, clamp, lerp, damp, TAU, quatLook, UP, rand } from '../core/math.js';

const QUALITY = {
  low: { name: 'low', pr: 0.8, samples: 0, bloom: 3, shafts: false, shadow: 0, puffs: 2, smoke: 1100, fast: 900, fx: 0.4, trees: 2600, treeDist: 2200, lod: 0.55, mirror: 0, lights: 0, rain: 700, layers: 128, skin: 512, low: true },
  medium: { name: 'medium', pr: 1, samples: 2, bloom: 4, shafts: true, shadow: 1024, puffs: 3, smoke: 2600, fast: 2000, fx: 0.7, trees: 8000, treeDist: 3000, lod: 0.8, mirror: 0, lights: 1, rain: 1500, layers: 256, skin: 1024, low: false },
  high: { name: 'high', pr: 1.5, samples: 4, bloom: 5, shafts: true, shadow: 2048, puffs: 4, smoke: 5000, fast: 3600, fx: 1, trees: 16000, treeDist: 3900, lod: 1, mirror: 768, lights: 2, rain: 2600, layers: 256, skin: 1024, low: false },
};
const _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new V3(1, 1, 1);

/** Owns everything you see. The simulation never calls into this, it only gets read. */
export class Gfx {
  constructor(canvas, settings) {
    this.settings = settings;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor(0x10191e, 1);
    this.auto = this.guess(); this.q = QUALITY[settings.quality === 'auto' ? this.auto : settings.quality];
    this.eye = new V3(); this.views = new Map(); this.wrecks = []; this.scene = null; this.mode = 'deck';
  }
  guess() {
    const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software/i.test(n)) return 'low'; if (matchMedia('(pointer: coarse)').matches || /mali|adreno|powervr/i.test(n)) return 'low';
    if (/rtx|radeon rx|geforce gtx 1[0-9]|arc |apple m\d (pro|max|ultra)/i.test(n)) return 'high'; return 'medium';
  }
  get flashOk() { return this.settings.flashing; }

  async init(step) {
    const tick = async (p, t) => { step(p, t); await new Promise((r) => setTimeout(r)); };
    await tick(0.05, 'Mixing paint'); const T = this.tex = { noise: TX.buildNoise(), holes: TX.buildHoles(), oil: TX.buildOil(this.q.low ? 256 : 512) };
    await tick(0.14, 'Rolling out clouds'); T.puffs = TX.buildPuffs(this.q.low ? 128 : 256); await tick(0.24, 'Filling the ocean'); T.waves = TX.buildWaves(this.q.low ? 256 : 512);
    await tick(0.32, 'Riveting'); Object.assign(T, await TX.buildLayers(this.q.layers, (k) => tick(0.32 + k * 0.2, 'Riveting')));
    this.kit = kitMaterial(T); this.char = kitMaterial(T, { char: 1 });
    this.post = new Post(this.r, T); this.cam0 = new THREE.PerspectiveCamera(46, 1, 0.5, 26000); this.lights = [];
    this.guncam = new GunCamera(this.r, this.post);
    // Paint every regular skin now so nothing hitches in a fight.
    const fake = (type, o = {}) => ({ type, spec: SPECS[type], pos: new V3(), quat: new THREE.Quaternion(), input: { pitch: 0, roll: 0, yaw: 0 }, holes: {}, rpm: 1, stores: {}, maxStores: { rocket: 1 }, gearPos: 0, flapPos: 0, name: type, team: 1, ...o }); this.fake = fake;
    const list = [['midge'], ['shard'], ['maul'], ['carrion'], ['monolith'], ['drayhorse', { team: 0, name: 'B' }], ['quarrel', { team: 0, paint: 'goldie', name: 'Goldie' }], ['tinder', { team: 0, paint: 'deacon', name: 'Deacon' }]];
    this.warm = []; for (let i = 0; i < list.length; i++) { await tick(0.54 + i / list.length * 0.36, 'Painting aircraft'); this.warm.push(new PlaneView(fake(...list[i]), T, { px: Math.min(1024, this.q.skin) })); }
    await tick(0.93, 'Warming up the engine'); this.buildBackdrop(); this.resize(); step(1, 'Ready');
  }

  setQuality(name) { const n = name === 'auto' ? this.auto : name; if (this.q === QUALITY[n]) { this.resize(); return; } this.q = QUALITY[n]; this.resize(); if (this.m) { const m = this.m, f = this.fcam; this.unload(true); this.load(m, f); } }
  /** Automatic only. Sharpness goes first, then the next preset down. */
  stepDown() {
    const s = this.scaleDown || 1;
    if (this.q.name !== 'low' && s > 0.9) { this.scaleDown = 0.84; this.resize(); return; }
    const n = this.q.name === 'high' ? 'medium' : this.q.name === 'medium' ? 'low' : null;
    if (!n) { if (s > 0.8) { this.scaleDown = 0.75; this.resize(); } return; }
    this.auto = n; this.scaleDown = 1; const q = QUALITY[n], keep = this.q; this.q = { ...keep, ...q, trees: keep.trees, puffs: keep.puffs, layers: keep.layers }; this.q.name = n; this.resize(); this.applyShadow();
  }
  /** The last step bought nothing, so something else is capping the frame rate. Put the sharpness back. */
  stepBack() { if (this.scaleDown < 1) { this.scaleDown = 1; this.resize(); } }
  resize() {
    const w = innerWidth, h = innerHeight, auto = this.settings.quality === 'auto';
    // On Automatic, big screens get a pixel budget instead of a slideshow.
    const cap = auto ? Math.sqrt({ high: 4.2e6, medium: 1.45e6, low: 0.9e6 }[this.q.name] / (w * h)) : 9;
    const pr = Math.min(devicePixelRatio || 1, this.q.pr, cap) * (auto ? this.scaleDown || 1 : 1); this.r.setPixelRatio(1); this.w = Math.max(2, Math.round(w * pr)); this.h = Math.max(2, Math.round(h * pr)); this.r.setSize(this.w, this.h, false); this.post?.setSize(this.w, this.h, { samples: this.q.samples, bloom: this.q.bloom, shafts: this.q.shafts }); if (this.cam0) { this.cam0.aspect = w / h; this.cam0.updateProjectionMatrix(); }
  }

  /* ------------------------------------------------ scenes */
  makeScene(env, o = {}) {
    setAtmos(env); const s = new THREE.Scene(); const sky = new Sky(this.tex); sky.mat.uniforms.uCirrus.value = env.night ? 0.2 : 0.8; s.add(sky.mesh); s.environment = sky.bake(this.r); s.environmentIntensity = env.amb;
    const sun = new THREE.DirectionalLight(new THREE.Color(...env.sunCol), env.sunI); const e = o.shadow || 210; Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 20, far: 1500 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.35; s.add(sun, sun.target); s.userData = { sky, sun, env };
    this.sunL = sun; this.applyShadow(); return s;
  }
  applyShadow() { const on = this.q.shadow > 0; this.r.shadowMap.enabled = on; if (this.sunL) { this.sunL.castShadow = on; if (on) { this.sunL.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sunL.shadow.map?.dispose(); this.sunL.shadow.map = null; } } }
  aimSun(s, p) { const { sun, env } = s.userData, st = 12; _a.set(Math.round(p.x / st) * st, Math.round(p.y / st) * st, Math.round(p.z / st) * st); sun.target.position.copy(_a); sun.position.copy(env.sun).multiplyScalar(700).add(_a); sun.target.updateMatrixWorld(); }

  addShip(s, type, team) {
    const S = SHIPS[type], g = new THREE.Group(), body = new THREE.Mesh(shipGeometry(type, team), this.kit); body.castShadow = body.receiveShadow = true; g.add(body); g.turrets = [];
    for (const p of S.turrets || []) { const t = new THREE.Mesh(turretGeometry(type === 'battleship', team), this.kit); t.position.set(...p); t.rotation.y = t.home = p[2] > 0 ? Math.PI : 0; t.castShadow = true; g.add(t); g.turrets.push(t); }
    const w = g.wake = wakeMesh(S.L, S.B, this.tex); s.add(w); s.add(g); return g;
  }

  buildBackdrop() {
    const env = ENVS.dawn, s = this.back = this.makeScene(env, { shadow: 34 }); s.userData.sun.shadow.camera.far = 900; const o = this.backSea = new Ocean(this.tex); const flat = { h: new Float32Array(385 * 385).fill(-30) }; o.load(flat, env); s.add(o.mesh);
    const c = this.backShip = this.addShip(s, 'everlight', 0); c.wake.material.uniforms.uSpd.value = 0.8; const d = this.addShip(s, 'lampost', 0); d.position.set(260, 0, -330); d.wake.position.copy(d.position); d.wake.material.uniforms.uSpd.value = 0.8; this.backT = 0;
  }
  setBackdrop(mode, save) { this.mode = mode; if (save) this.showPlane(save.plane, save); }
  showPlane(id, d) {
    const s = this.back; if (this.show) { s.remove(this.show.root); this.show.dispose(); }
    const p = this.fake(id, { isPlayer: true, team: 0, name: 'Talon', paint: d.paint[id] || 'fleet', emblem: d.emblem, noseArt: d.noseArt[id] || 'none', killMarks: Math.min(30, d.kills), gearPos: 1, rpm: 0, holes: { engine: 0, wingL: 0, wingR: 0, tail: 0, tank: 0, pilot: 0 }, stores: { rocket: 8, dive: 2, torpedo: 2 }, maxStores: { rocket: 8 }, weapon: id === 'brineback' ? 'torpedo' : 'dive' });
    p.pos.set(-1, 18.72, -40); p.quat.setFromAxisAngle(UP, 0.1); p.quat.multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), 0.1)); this.show = new PlaneView(p, this.tex, { hero: true, px: this.q.low ? 1024 : 2048 }); s.add(this.show.root);
  }
  backdrop(dt) {
    if (!this.back) return; const env = ENVS.dawn; if (this.live !== 'back') { setAtmos(env); this.post.u.uExp.value = env.exposure; this.live = 'back'; this.sunL = this.back.userData.sun; this.applyShadow(); for (const k of ['uBlack', 'uHurt', 'uOil', 'uNerve', 'uCloud', 'uRain', 'uFade']) this.post.u[k].value = 0; }
    this.backT += dt; const t = this.backT; atmos.uTime.value = t; const c = this.cam0, h = this.mode === 'hangar'; this.show?.update(dt, null);
    const a = h ? 2.5 + t * 0.16 : 2.62 + Math.sin(t * 0.07) * 0.16, r = this.show ? this.show.p.spec.radius : 7, dist = h ? r * 2.5 + 3 : r * 2.2 + 3.4, y = h ? 21.6 + Math.sin(t * 0.11) * 0.9 : 20.4;
    const wide = c.aspect > 1.1, side = wide ? (h ? 0.36 : -0.38) : 0; _a.set(-1, 19.1, -40); c.fov = wide ? 42 : 62; c.position.set(_a.x + Math.sin(a) * dist, y, _a.z + Math.cos(a) * dist); c.lookAt(_a); c.updateProjectionMatrix(); c.setViewOffset(this.w, this.h, this.w * side * 0.5, h ? 0 : this.h * -0.06, this.w, this.h); c.updateMatrixWorld();
    atmos.uCam.value.copy(c.position); this.eye.copy(c.position); this.aimSun(this.back, _a); this.backSea.update(c); this.r.info.reset(); this.backSea.reflect(this.r, this.back, c, [this.back.userData.sky.mesh], this.q.mirror); this.post.begin(); this.r.render(this.back, c); this.post.end(c, null);
  }

  /* ------------------------------------------------ a mission */
  load(m, fcam) {
    this.m = m; this.fcam = fcam; const w = this.world = m.w, env = this.env = m.env, q = this.q, s = this.scene = this.makeScene(env); this.live = 'game'; this.post.u.uExp.value = env.exposure;
    this.sea = new Ocean(this.tex); this.sea.load(w.map, env); s.add(this.sea.mesh); this.land = new Terrain(w.map, this.tex, q); s.add(this.land.group); this.cloud = new CloudView(w.clouds, this.tex, q.puffs); s.add(this.cloud.mesh);
    this.struct = new StructView(this, w); this.ships = new Map(); this.chutes = []; this.bombs = new Map(); this.zones = new Map();
    this.smoke = new Particles(q.smoke, this.tex); this.fast = new Particles(q.fast, this.tex); this.tracers = new Tracers(700); this.decals = new Decals(90, this.tex); this.ribbons = new Ribbons(12, 34); s.add(this.decals.mesh, this.ribbons.mesh, this.smoke.mesh, this.fast.mesh, this.tracers.mesh);
    this.lights = []; for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffa050, 0, 200, 1.9); s.add(l); this.lights.push(l); }
    if (env.rain) { this.rain = new Rain(Math.round(q.rain * (env.rain > 0.5 ? 1 : 0.4))); this.rain.u.uK.value = env.rain > 0.5 ? 1 : 0.55; s.add(this.rain.mesh); } else this.rain = null; this.bolt = rand(6, 14);
    if (w.boss) this.addBoss(w.boss);
    this.fx = new Fx(this); this.fx.bind(w); this.guncam.reset();
    w.bus.on('planeDown', ({ plane, killer }) => { if (killer?.isPlayer && plane.team === 1 && (plane.ace?.def || plane.spec.bomber || m.nerve.active > 0 || plane.pos.distanceTo(w.player.pos) < 120)) this.guncam.mark(plane.ace?.def ? 3 : 1); });
    w.bus.on('targetDown', ({ target, src }) => { if (src?.isPlayer && (target.score || 0) >= 300) this.guncam.mark(2); }); w.bus.on('bossDown', () => this.guncam.mark(9));
    this.cockpit = null; this.hideInMirror = [s.userData.sky.mesh, this.cloud.mesh, this.smoke.mesh, this.fast.mesh, this.tracers.mesh, this.decals.mesh, this.ribbons.mesh]; if (this.rain) this.hideInMirror.push(this.rain.mesh);
    this.sync(0, 0.016, fcam); this.precompile();
  }
  /** Compile every shader up front, then draw one hidden frame. */
  precompile() { const add = []; for (const v of this.warm) { v.root.position.copy(this.eye).add(_a.set(0, 0, -60)); v.root.visible = true; this.scene.add(v.root); add.push(v.root); } const c = this.fcam.cam; this.r.compile(this.scene, c); for (const o of add) this.scene.remove(o); }

  view(p) {
    let v = this.views.get(p); if (v) return v; v = new PlaneView(p, this.tex, { hero: p.isPlayer, low: this.q.low && !p.isPlayer, px: p.isPlayer ? (this.q.low ? 1024 : this.q.name === 'high' ? 2048 : 1024) : Math.min(1024, this.q.skin) }); this.views.set(p, v); this.scene.add(v.root);
    if (p.isPlayer) { this.cockpit = new CockpitView(p, planeParts()); v.root.add(this.cockpit.root); } return v;
  }
  addWreck(p, part) {
    if (this.wrecks.length > 10) this.scene.remove(this.wrecks.shift().v.root); const f = { ...p, isPlayer: true, gearPos: 0, dying: 0, lostWing: 0, lostTail: false, spec: p.spec, input: p.input, holes: { ...p.holes } }; const v = new PlaneView(Object.assign(this.fake(p.type), { paint: this.views.get(p)?.paint, holes: f.holes, emblem: p.emblem, noseArt: p.noseArt, killMarks: p.killMarks, isPlayer: p.isPlayer, name: p.name }), this.tex, { px: Math.min(1024, this.q.skin) });
    const h = v.mat.userData.u.uHide.value, keep = { wingL: 1, wingR: 2, tail: 3 }[part]; for (let i = 0; i < 7; i++) h[i] = i === keep ? 0 : 1; v.glass.visible = false; for (const q of v.props) q.g.visible = false;
    const w = { v, part, pos: p.pos.clone(), quat: p.quat.clone(), vel: p.vel.clone().multiplyScalar(0.8).add(_a.set(rand(-14, 14), rand(0, 12), rand(-14, 14))), ax: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), sp: rand(3, 9), t: 0 }; v.root.scale.copy(this.views.get(p)?.root.scale || _s); this.scene.add(v.root); this.wrecks.push(w);
  }
  addBoss(b) {
    const g = this.boss = new THREE.Group(), body = new THREE.Mesh(leviathanGeometry(), this.kit); body.castShadow = body.receiveShadow = true; g.add(body); g.parts = []; const C = planeParts();
    b.parts.gun.forEach((t, i) => { const m = new THREE.Mesh(levPart('gun'), this.kit); m.position.set(...LEV.guns[i]); if (LEV.guns[i][1] < 0) m.rotation.z = Math.PI; g.add(m); g.parts.push([m, t, 'gun']); }); b.parts.engine.forEach((t, i) => { const m = new THREE.Mesh(levPart('engine'), this.kit), d = new THREE.Mesh(C.discGeo, C.discMat), bl = new THREE.Mesh(C.blades[4], C.ghost); m.position.set(...LEV.engines[i]); d.scale.setScalar(5.6); bl.scale.set(5.6, 5.6, 5); d.position.z = bl.position.z = -7; m.add(d, bl); m.spin = [d, bl]; g.add(m); g.parts.push([m, t, 'engine']); }); const bay = new THREE.Mesh(levPart('bay'), this.kit); bay.position.set(...LEV.bay); g.add(bay); g.parts.push([bay, b.parts.bay, 'bay']); this.scene.add(g);
  }

  sync(dt, real, fcam) {
    const w = this.world, s = this.scene, cam = fcam.cam, p = w.player; atmos.uTime.value = w.time; cam.getWorldPosition(this.eye); atmos.uCam.value.copy(this.eye);
    for (const q of w.planes) this.view(q); const inside = fcam.view === 'cockpit' && !p.down;
    for (const [q, v] of this.views) { if (!q.alive) { if (!q.isPlayer || true) { s.remove(v.root); v.dispose(); this.views.delete(q); } continue; } v.update(dt, this.eye); if (q.isPlayer) { v.glass.visible = !inside; v.mat.userData.u.uHide.value[6] = inside ? 1 : 0; v.mat.userData.u.uCut.value = inside ? this.cockpit.cut : 99; this.cockpit.show(inside, dt, q, this); } }
    for (let i = this.wrecks.length - 1; i >= 0; i--) { const k = this.wrecks[i]; k.t += dt; k.vel.y -= 9.8 * dt; k.vel.multiplyScalar(1 - 0.35 * dt); k.pos.addScaledVector(k.vel, dt); k.quat.multiply(_q.setFromAxisAngle(k.ax, k.sp * dt)); k.v.root.position.copy(k.pos); k.v.root.quaternion.copy(k.quat); if (k.pos.y < w.map.surface(k.pos.x, k.pos.z) || k.t > 9) { if (k.t < 9) { if (w.map.heightAt(k.pos.x, k.pos.z) <= 0) this.fx.splash(k.pos, 1.2, 8); else this.fx.puff(k.pos, 5, 0.35, 0.3, 0.25, 2, 0.7); } s.remove(k.v.root); k.v.dispose(); this.wrecks.splice(i, 1); } }
    this.struct.update(dt); this.syncShips(dt, w, s); this.syncBombs(w, s); this.syncChutes(dt, w, s); this.syncZones(dt, w, s); if (this.boss) this.syncBoss(dt, w.boss);
    this.fx.update(dt, w); this.smoke.flush(); this.fast.flush(); this.tracers.sync(w.guns); this.ribbons.update(cam); this.sea.update(cam); this.land.update(cam); this.cloud.sort(this.eye); this.aimSun(s, p.alive ? p.pos : this.eye);
    if (this.rain) { this.rain.update(dt, this.camV(real)); this.rain.mesh.visible = true; } this.lightning(dt, w);
    const u = this.post.u, k = damp(8, real); u.uBlack.value = lerp(u.uBlack.value, p.down ? 0 : p.blackout, k); u.uHurt.value = lerp(u.uHurt.value, clamp((w.time - p.lastHitT < 0.4 ? 0.5 : 0) + (p.worst < 0.3 && !p.down ? 0.24 : 0)), k); u.uOil.value = lerp(u.uOil.value, clamp((1 - p.frac('engine') - 0.25) * (inside ? 0.62 : 0.2)), 0.05); u.uNerve.value = lerp(u.uNerve.value, this.m.nerve.active > 0 ? 1 : 0, k); u.uCloud.value = lerp(u.uCloud.value, w.clouds.density(this.eye), damp(5, real)); u.uRain.value = this.env.rain && inside ? this.env.rain : 0; this.real = real;
  }
  camV(real) { const v = this.cv ||= new V3(), l = this.cl ||= this.eye.clone(); if (real > 0) v.lerp(_a.copy(this.eye).sub(l).divideScalar(Math.max(real, 0.004)), 0.4); l.copy(this.eye); if (v.lengthSq() > 90000) v.set(0, 0, 0); return v; }
  lightning(dt, w) { if (!this.env.night && !(this.env.rain && this.env.chop)) return; this.bolt -= dt; const f = atmos.uFlash; f.value = Math.max(0, f.value - dt * 5); if (this.bolt < 0) { this.bolt = rand(9, 24); if (this.flashOk) f.value = this.env.night ? 1 : 0.4; w.bus.emit('thunder', { delay: rand(0.6, 2.6) }); } if (this.flashOk && this.bolt > 9 && f.value > 0.3 && Math.random() < 0.05) f.value = 1; }

  syncShips(dt, w, s) {
    for (const t of w.targets) { if (!t.isShip) continue; let g = this.ships.get(t); if (!g) { if (t.gone) continue; g = this.addShip(s, t.shipType, t.team); this.ships.set(t, g); } if (t.gone) { if (g.parent) { s.remove(g, g.wake); } continue; } g.position.copy(t.pos); g.quaternion.copy(t.quat); g.wake.position.set(t.pos.x, 0, t.pos.z); g.wake.quaternion.setFromAxisAngle(UP, -t.heading); const u = g.wake.material.uniforms.uSpd; u.value = lerp(u.value, clamp(t.v / 7), 0.02); if (t.sinking > 9) u.value *= 0.98; const tg = t.team === 1 ? w.carrier : null; for (const q of g.turrets) { let a = q.home; if (tg && t.alive && tg.pos.distanceTo(t.pos) < 4200) { a = -(Math.atan2(tg.pos.x - t.pos.x, -(tg.pos.z - t.pos.z)) - t.heading); while (a - q.home > Math.PI) a -= TAU; while (a - q.home < -Math.PI) a += TAU; a = clamp(a, q.home - 2.2, q.home + 2.2); } q.rotation.y += clamp(a - q.rotation.y, -1, 1) * dt * 0.3; } }
  }
  syncBombs(w, s) {
    if (!this.bg) this.bg = { dive: bombGeometry(0.42, 2.4, '#4f564c', '#d9a53a'), carpet: bombGeometry(0.26, 1.4, '#4f564c', '#4f564c'), skip: bombGeometry(0.5, 1.6, '#6a4a34', '#b9b4a4'), torpedo: bombGeometry(0.36, 5, '#5b6468', '#a83a26'), fire: bombGeometry(0.38, 2, '#8d3a24', '#c98a3a'), rocket: bombGeometry(0.12, 1.8, '#565c56', '#8d3a24') };
    for (const m of this.bombs.values()) m.on = false; for (const b of w.ordnance.items) { let m = this.bombs.get(b); if (!m) { m = new THREE.Mesh(this.bg[b.type], planeParts().plain); this.bombs.set(b, m); s.add(m); } m.geometry = this.bg[b.type]; m.position.copy(b.pos); m.quaternion.copy(b.quat); if (b.bounces) m.rotateX(w.time * 14); m.visible = m.on = true; } for (const m of this.bombs.values()) if (!m.on) m.visible = false;
  }
  syncChutes(dt, w, s) {
    if (!this.cg) { const g = new THREE.SphereGeometry(3.1, 16, 7, 0, TAU, 0, 1.25); g.translate(0, 2.6, 0); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length / 3; i++) { const k = Math.floor((Math.atan2(g.attributes.position.getZ(i), g.attributes.position.getX(i)) + Math.PI) / TAU * 8) % 2; c.set(k ? [0.92, 0.88, 0.78] : [0.75, 0.42, 0.2], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.cg = g; this.cm = planeParts().plain.clone(); this.cm.side = THREE.DoubleSide; this.cm.onBeforeCompile = planeParts().plain.onBeforeCompile; this.cm.customProgramCacheKey = () => 'plainD'; const L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; L.push(Math.cos(a) * 2.95, 3.55, Math.sin(a) * 2.95, 0, -2.2, 0); } this.cl2 = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); this.clm = new THREE.LineBasicMaterial({ color: 0x3a362e, fog: false }); this.cman = new THREE.CapsuleGeometry(0.3, 1, 3, 8); this.cman.translate(0, -2.9, 0); this.cman.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.cman.attributes.position.count * 3).fill(0.22), 3)); }
    while (this.chutes.length < w.chutes.length) { const g = new THREE.Group(), c = new THREE.Mesh(this.cg, this.cm), l = new THREE.LineSegments(this.cl2, this.clm), m = new THREE.Mesh(this.cman, planeParts().plain); g.add(c, l, m); g.c = c; g.l = l; s.add(g); this.chutes.push(g); }
    this.chutes.forEach((g, i) => { const c = w.chutes[i]; g.visible = !!c; if (!c) return; const o = clamp((c.t - 0.5) / 1.1); g.position.copy(c.pos); g.c.scale.set(0.1 + o * 0.9, 0.3 + o * 0.7, 0.1 + o * 0.9); g.l.visible = o > 0.5; g.rotation.set(Math.sin(c.t * 1.1 + c.seed) * 0.2, c.seed, Math.cos(c.t * 0.9) * 0.2); });
  }
  syncZones(dt, w, s) {
    for (const z of w.zones) { let g = this.zones.get(z); if (!g) { g = new THREE.Group(); const ring = z.type === 'ring'; g.h = hoopMesh(z.radius * (ring ? 0.86 : 0.5), ring ? 0xfff0d0 : 0x9fe08a, this.tex); g.add(g.h); if (!ring) { const b = g.b = new THREE.Mesh(structGeometry('balloon'), this.kit); b.scale.setScalar(z.blimp ? 2.4 : 1.2); b.position.y = z.radius * 0.5 + (z.blimp ? 16 : 9); g.add(b); const c = new THREE.Mesh(structGeometry('drone'), this.kit); c.visible = false; g.add(c); } g.position.copy(z.pos); if (ring) g.rotation.y = -(z.face || 0); this.zones.set(z, g); s.add(g); }
      if (z.off_) { if (z.type === 'ring' && g.h.material.uniforms.uA.value > 0) g.h.material.uniforms.uA.value = Math.max(0, g.h.material.uniforms.uA.value - dt); else g.visible = false; continue; } if (z.type === 'supply') { const p = w.player; g.h.rotation.y = Math.atan2(p.pos.x - z.pos.x, p.pos.z - z.pos.z); g.h.material.uniforms.uA.value = z.cool > 0 ? 0.25 : 1; g.b.rotation.y = z.t * 0.05; } else { const next = z === w.zones.find((q) => q.type === 'ring' && !q.off_); g.h.material.uniforms.uC.value.set(next ? 0xffb648 : 0xcfc9ba); g.h.material.uniforms.uA.value = next ? 1 : 0.4; } }
  }
  syncBoss(dt, b) {
    const g = this.boss; g.visible = b.alive || b.pos.y > -40; g.position.copy(b.pos); g.quaternion.copy(b.quat); for (const [m, t, k] of g.parts) { if (k === 'engine') { const on = t.alive; if (on) { m.spin[1].rotation.z += dt * 21; m.spin[0].rotation.z += dt * 9; } else m.spin[1].rotation.z += dt * 0.6; m.spin[0].visible = on; m.spin[1].material = on ? planeParts().ghost : planeParts().bladeMat; } if (!t.alive && !m.dead) { m.dead = true; m.material = this.char; } if (k === 'gun' && t.alive && t.turret.target) { const l = _b.copy(t.turret.aim).applyQuaternion(_q.copy(b.quat).invert()); m.rotation.y = Math.atan2(-l.x, -l.z) * (LEV.guns[t.idx][1] < 0 ? -1 : 1); } }
  }

  render(real, cam) {
    if (!this.scene || !this.m) return; const r = this.r; r.info.reset(); if (this.q.mirror) { this.flip = !this.flip; if (this.flip || !this.sea.rt) this.sea.reflect(r, this.scene, cam, this.hideInMirror, this.q.mirror); } else this.sea.u.uMir.value = 0;
    this.post.begin(); r.render(this.scene, cam); this.post.end(cam, null);
    if (this.settings.gunCam && real) { this.guncam.capture(real); this.guncam.draw(real, this.w, this.h, true); } else if (!real && this.guncam.play >= 0) this.guncam.draw(0.001, this.w, this.h, true);
  }
  hasReel() { return this.guncam.has && this.settings.gunCam; }
  reelPhoto() { if (!this.hasReel()) return null; return this.guncam.frame(document.createElement('canvas'), Math.round(this.guncam.frames * 0.62), true); }
  playReel(cv) { clearInterval(this.reelT); let k = 0; const N = this.guncam.frames; this.reelT = setInterval(() => { if (!cv.isConnected || k >= N) { clearInterval(this.reelT); return; } this.guncam.frame(cv, k++); }, 110); }

  unload(keep) {
    if (!this.scene) return; for (const v of this.views.values()) v.dispose(); this.views.clear(); this.wrecks = []; this.boss = null; this.land.dispose(); this.cloud.dispose(); this.struct.dispose(); this.sea.hTex?.dispose(); this.sea.rt?.dispose(); this.sea.mesh.geometry.dispose(); this.scene.userData.sky.env?.dispose(); this.sunL?.shadow.map?.dispose(); for (const q of [this.smoke, this.fast, this.decals, this.ribbons, this.tracers]) { q.mesh.geometry.dispose(); q.mat.dispose(); } this.fx.clear(); this.scene = null; this.cv = this.cl = null; if (!keep) this.m = null; this.live = '';
  }
}
