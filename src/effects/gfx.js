import * as THREE from 'three';
import { simplePlane, simpleBoxes } from './simple.js';

/** Stage 3 renderer: plain shapes behind the finished menus and missions. */
export class Gfx {
  constructor(canvas) { this.r = new THREE.WebGLRenderer({ canvas, antialias: true }); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 1, 20000); this.cam.position.set(0, 60, 0); }
  async init(cb) { cb(1, 'Ready'); this.scene.fog = new THREE.Fog(0x9ec4dc, 800, 8000); this.scene.background = new THREE.Color(0x9ec4dc); this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6a80, 3)); const s = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), new THREE.MeshLambertMaterial({ color: 0x2f5f78 })); s.rotation.x = -Math.PI / 2; this.scene.add(s); }
  setBackdrop() {} showPlane() {} setQuality() {} stepDown() {}
  resize() { this.r.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }
  load(m) {
    this.w = m.w; this.map = new Map(); const M = m.map, n = 128, g = new THREE.PlaneGeometry(M.half * 2, M.half * 2, n, n); g.rotateX(-Math.PI / 2); const a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, M.heightAt(a.getX(i), a.getZ(i))); g.computeVertexNormals(); this.land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x6a7a55, flatShading: true })); this.scene.add(this.land);
    this.tr = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd070 })); this.tr.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1400 * 6), 3)); this.tr.frustumCulled = false; this.scene.add(this.tr);
  }
  unload() { for (const o of this.map.values()) this.scene.remove(o); this.scene.remove(this.land, this.tr); this.map.clear(); this.w = null; }
  sync() {
    const w = this.w, put = (o, mk) => { let m = this.map.get(o); if (!m) { m = mk(); this.scene.add(m); this.map.set(o, m); } m.position.copy(o.pos); if (o.quat) m.quaternion.copy(o.quat); m.visible = o.alive !== false; m.seen = true; };
    for (const m of this.map.values()) m.seen = false;
    for (const p of w.planes) put(p, () => simplePlane(p.type, p.team === 1 ? 0x333338 : 0xc8a050));
    for (const t of w.targets) if (!t.hidden) put(t, () => simpleBoxes(t));
    for (const b of w.ordnance.items) put(b, () => simpleBoxes({ boxes: [[0, 0, 0, 0.5, 0.5, 1.5]], team: 0 }));
    for (const [k, m] of this.map) if (!m.seen) { this.scene.remove(m); this.map.delete(k); }
    const a = this.tr.geometry.attributes.position, g = w.guns; for (let i = 0; i < g.n; i++) for (let k = 0; k < 3; k++) { const on = g.life[i] > 0; a.array[i * 6 + k] = on ? g.pos[i * 3 + k] : 0; a.array[i * 6 + 3 + k] = on ? g.pos[i * 3 + k] - g.vel[i * 3 + k] * 0.02 : 0; } a.needsUpdate = true;
  }
  render(dt, cam) { this.r.render(this.scene, cam); }
  backdrop() { this.r.render(this.scene, this.cam); }
}
