import * as THREE from 'three';
import { V3, clamp } from './math.js';
import { Input } from './input.js';
import { Save } from '../progression/save.js';
import { PlayerControl } from '../flight/control.js';
import { FlightCamera } from '../flight/camera.js';
import { ROUNDS } from '../weapons/guns.js';
import { leadPoint, G } from './math.js';
import { simplePlane, simpleBoxes } from '../effects/simple.js';
import { Mission } from '../missions/runner.js';
import { missionById } from '../missions/campaign.js';
import { WEAPON_ORDER, ORDNANCE } from '../weapons/ordnance.js';

/** Stage 2: every weapon, damage, enemies and a harbour full of targets, still in simple shapes. */
export class Game {
  boot() {
    this.canvas = document.getElementById('view');
    this.hud = document.getElementById('hud').getContext('2d');
    this.ui = document.getElementById('ui');
    this.save = new Save();
    this.input = new Input(this.canvas);
    this.input.onUnlock = () => this.pause();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.fcam = new FlightCamera();
    this.control = new PlayerControl();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec4dc);
    this.scene.fog = new THREE.Fog(0x9ec4dc, 800, 7000);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6a80, 2), new THREE.DirectionalLight(0xfff0d0, 2));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), new THREE.MeshLambertMaterial({ color: 0x2f5f78 }));
    sea.rotation.x = -Math.PI / 2; this.scene.add(sea);
    const grid = new THREE.GridHelper(14000, 140, 0x6d94a6, 0x4f7f95); grid.position.y = 1; this.scene.add(grid);
    
    this.tracers = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd070 }));
    this.tracers.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1400 * 6), 3));
    this.tracers.frustumCulled = false; this.scene.add(this.tracers);
    this.meshes = new Map();
    addEventListener('resize', () => this.resize()); this.resize();
    this.state = 'menu';
    this.panel('IRON TALON', 'Mouse steers. W and S throttle. Left click fires.', 'PLAY', () => this.start());
    let last = performance.now();
    this.renderer.setAnimationLoop((t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; this.frame(dt); });
  }
  panel(title, text, btn, fn) {
    this.ui.innerHTML = `<div class="panel"><h1>${title}</h1><p>${text}</p><button>${btn}</button></div>`;
    this.ui.querySelector('button').onclick = () => { this.ui.innerHTML = ''; fn(); };
  }
  start() {
    for (const m of this.meshes.values()) this.scene.remove(m);
    this.meshes.clear();
    this.mission = new Mission(missionById('harbor_fire'), { save: this.save, plane: 'anvil', onEnd: (r) => this.finish(r.won) });
    const w = this.world = this.mission.w, p = w.player;
    this.control.reset(p); this.fcam.reset(p, this.control);
    this.state = 'play'; this.input.enabled = true; this.input.requestLock();
  }
  finish(won) {
    if (this.state !== 'play') return;
    this.state = 'over'; this.input.enabled = false; this.input.releaseLock();
    this.panel(won ? 'SPLASH ONE' : 'SHOT DOWN', '', 'AGAIN', () => this.start());
  }
  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused'; this.input.enabled = false;
    this.panel('PAUSED', '', 'RESUME', () => { this.state = 'play'; this.input.enabled = true; this.input.requestLock(); });
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.fcam.cam.aspect = innerWidth / innerHeight; this.fcam.cam.updateProjectionMatrix();
    this.hud.canvas.width = innerWidth; this.hud.canvas.height = innerHeight;
  }
  sim(dt) {
    const w = this.world, p = w.player;
    const inp = this.input.read(this.save.settings);
    if (this.input.take('camera')) this.fcam.cycle();
    if (this.input.take('flaps')) p.flaps = !p.flaps;
    for (let i = 1; i <= 4; i++) if (this.input.take('gun' + i)) p.gunMode = i;
    this.control.update(dt, inp, p, w.veteran);
    if (inp.wheel) { let i = WEAPON_ORDER.indexOf(p.weapon); for (let k = 0; k < 6; k++) { i = (i + Math.sign(inp.wheel) + 6) % 6; if (p.maxStores[WEAPON_ORDER[i]] > 0) break; } p.weapon = WEAPON_ORDER[i]; }
    w.ordnance.playerRelease(p, dt, inp.secondary, this.input.take('secondaryDown'), this.input.take('secondaryUp'));
    this.mission.step(dt);
    this.fcam.update(dt, p, this.control, inp.look, { shake: 1, ground: (x, z) => w.map.surface(x, z) });
    this.input.endFrame();
  }
  frame(dt) {
    if (this.state === 'play') this.sim(dt);
    if (this.world) this.draw();
    this.renderer.render(this.scene, this.fcam.cam);
  }
  draw() {
    const w = this.world, h = this.hud, W = innerWidth, H = innerHeight, cam = this.fcam.cam;
    for (const p of w.planes) {
      if (!this.meshes.has(p)) { const m = simplePlane(p.type, p.team ? 0x333338 : 0xc8a050); this.scene.add(m); this.meshes.set(p, m); }
    }
    for (const t of w.targets) if (!t.hidden && !this.meshes.has(t)) { const m = simpleBoxes(t); this.scene.add(m); this.meshes.set(t, m); }
    for (const b of w.ordnance.items) if (!this.meshes.has(b)) { const m = simpleBoxes({ boxes: [[0, 0, 0, 0.5, 0.5, 1.5]], team: 0 }); this.scene.add(m); this.meshes.set(b, m); }
    for (const [p, m] of this.meshes) { m.visible = p.alive; m.position.copy(p.pos); m.quaternion.copy(p.quat); }
    const a = this.tracers.geometry.attributes.position, g = w.guns;
    for (let i = 0; i < g.n; i++) for (let k = 0; k < 3; k++) { const on = g.life[i] > 0; a.array[i * 6 + k] = on ? g.pos[i * 3 + k] : 0; a.array[i * 6 + 3 + k] = on ? g.pos[i * 3 + k] - g.vel[i * 3 + k] * 0.02 : 0; }
    a.needsUpdate = true;
    h.clearRect(0, 0, W, H);
    const p = w.player; if (!p.alive) return;
    const put = (v, fn) => { const q = v.clone().project(cam); if (q.z < 1) fn((q.x * 0.5 + 0.5) * W, (-q.y * 0.5 + 0.5) * H); };
    h.lineWidth = 2; h.font = '16px Georgia';
    put(p.pos.clone().addScaledVector(p.fwd, 300), (x, y) => { h.strokeStyle = '#ffe9b0'; h.beginPath(); h.arc(x, y, 9, 0, 7); h.stroke(); });
    put(p.pos.clone().addScaledVector(this.control.aimDir, 1000), (x, y) => { h.strokeStyle = '#ffffff88'; h.beginPath(); h.arc(x, y, 22, 0, 7); h.stroke(); });
    for (const e of w.planes) if (e.team && e.alive && !e.dying) {
      put(e.pos, (x, y) => { h.strokeStyle = '#ff6a4a'; h.strokeRect(x - 14, y - 14, 28, 28); h.fillStyle = '#ff6a4a'; h.fillText(Math.round(e.pos.distanceTo(p.pos)) + ' m', x + 18, y); });
      put(leadPoint(p.pos, p.vel, e.pos, e.vel, ROUNDS.mg.speed, new V3(), G), (x, y) => { h.strokeStyle = '#ffd24a'; h.beginPath(); h.arc(x, y, 6, 0, 7); h.stroke(); });
    }
    h.fillStyle = '#fff';
    h.fillText(`SPD ${Math.round(p.speed * 3.6)}  ALT ${Math.round(p.pos.y)}  THR ${Math.round(p.throttle * 100)}  HEAT ${Math.round(p.heat)}  GUN ${Math.round(p.gunHeat)}  HP ${Math.round(p.health * 100)}  ${ORDNANCE[p.weapon].name} ${p.stores[p.weapon]}${p.stall > 0 ? '  STALL' : ''}`, 20, H - 24);
  }
}
