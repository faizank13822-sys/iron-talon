import * as THREE from 'three';
import { structGeometry, hasStruct, wreckGeometry, bridgeGeometry, trackGeometry, runwayGeometry } from '../world/structmodels.js';
import { carGeometry } from '../world/shipmodels.js';
import { beamMesh } from './weather.js';
import { V3, clamp, quatLook, UP, smooth } from '../core/math.js';

const _m = new THREE.Matrix4(), _p = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _r = new THREE.Quaternion(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const INST = new Set(['fueltank', 'ammodump', 'warehouse', 'factory', 'hangar', 'parked', 'gunnest', 'flakgun', 'tower', 'crane', 'drydock', 'truck', 'searchlight']);

/** Buildings and vehicles. Repeated things are instanced, one draw call per kind. */
export class StructView {
  constructor(gfx, w) {
    this.g = gfx; this.w = w; const s = this.scene = gfx.scene; this.kinds = new Map(); this.solo = []; this.own = []; this.lamps = [];
    const by = {}; for (const t of w.targets) if (INST.has(t.type)) (by[t.type] ||= []).push(t); for (const k in by) this.addKind(k, by[k]);
    for (const t of w.targets) if (!INST.has(t.type)) this.addSolo(t);
    const sc = {}; for (const o of w.scenery || []) (sc[o.type] ||= []).push(o);
    for (const k in sc) { if (!hasStruct(k)) continue; const m = new THREE.InstancedMesh(structGeometry(k), gfx.kit, sc[k].length); sc[k].forEach((o, i) => { m.setMatrixAt(i, _m.compose(_p.set(o.x, o.y, o.z), _q.setFromAxisAngle(UP, -o.rot), _s.set(o.sx, o.sy, o.sz))); m.setColorAt(i, col.setHSL(0.07 + o.tint * 0.06, 0.16 + (o.tint * 7 % 1) * 0.22, 0.6 + (o.tint * 13 % 1) * 0.22)); }); if (k === 'quay' || k === 'pier') m.instanceColor = null; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); s.add(m); this.own.push(m); }
    const R = w.map.rail; if (R) for (let i = 0; i < R.pts.length - 1; i += 40) { const m = new THREE.Mesh(trackGeometry(R.pts, i, Math.min(R.pts.length - 1, i + 40)), gfx.kit); m.receiveShadow = true; s.add(m); this.own.push(m); m.userData.geo = 1; }
    w.bus.on('target', (t) => { if (INST.has(t.type)) { this.addKind(t.type + '#' + this.kinds.size, [t], t.type); } else this.addSolo(t); });
  }
  addKind(key, list, type = key) {
    const n = list.length, a = new THREE.InstancedMesh(structGeometry(type), this.g.kit, n), b = new THREE.InstancedMesh(wreckGeometry(type, list[0].boxes), this.g.char, n); a.castShadow = a.receiveShadow = b.castShadow = b.receiveShadow = true;
    const K = { a, b, list, done: new Uint8Array(n) }; list.forEach((t, i) => { a.setMatrixAt(i, _m.compose(t.pos, t.quat, _s.set(1, 1, 1))); b.setMatrixAt(i, ZERO); if (t.def.lamp) this.addLamp(t); if (!t.alive) this.settle(K, i, 1); }); a.computeBoundingSphere(); b.boundingSphere = a.boundingSphere; this.scene.add(a, b); this.own.push(a, b); this.kinds.set(key, K);
  }
  addLamp(t) { const g = new THREE.Group(), h = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.15, 1.9, 18), this.g.steel ||= new THREE.MeshStandardMaterial({ color: 0x555a5c, roughness: 0.5, metalness: 0.6 })), l = new THREE.Mesh(new THREE.CircleGeometry(1.2, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 7, 8.5), fog: false })); l.rotation.x = -Math.PI / 2; l.position.y = 0.97; const b = beamMesh(1500, 1.2, 46); b.position.y = 1; g.add(h, l, b); g.position.set(t.pos.x, t.pos.y + 3.6, t.pos.z); this.scene.add(g); this.lamps.push({ g, t, b, l }); this.own.push(g); }
  addSolo(t) {
    if (t.isShip || t.boss) return; let m; const K = this.g.kit;
    if (t.type === 'runway') { m = new THREE.Mesh(runwayGeometry(t.boxes[0][3] * 2, t.boxes[0][5] * 2), K); } else if (t.type === 'bridge') { m = new THREE.Mesh(bridgeGeometry(t.len, Math.max(8, t.railY + 6)), K); m.userData.geo = 1; } else if (t.car) { m = new THREE.Mesh(carGeometry(t.car), K); } else if (hasStruct(t.type)) m = new THREE.Mesh(structGeometry(t.type), K); else return;
    m.castShadow = m.receiveShadow = true; this.scene.add(m); const o = { m, t }; this.solo.push(o); this.own.push(m);
    if (t.def.cable) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 4), this.g.wire ||= new THREE.MeshBasicMaterial({ color: 0x1c1d1e, fog: false })); this.scene.add(c); this.own.push(c); o.cable = c; }
  }
  /** Collapse animation: some things topple, the rest sink into their own dust. */
  settle(K, i, k) {
    const t = K.list[i], e = k * k; if (k >= 1) { K.a.setMatrixAt(i, ZERO); K.b.setMatrixAt(i, _m.compose(_p.copy(t.pos), t.quat, _s.set(1, 1, 1))); K.done[i] = 1; } else if (t.def.topple) { const h = Math.sin(t.pos.x) * 3; _r.setFromAxisAngle(_p.set(Math.cos(h), 0, Math.sin(h)), e * 1.45); K.a.setMatrixAt(i, _m.compose(t.pos, _q.copy(_r).multiply(t.quat), _s.set(1, 1, 1))); } else { K.a.setMatrixAt(i, _m.compose(_p.copy(t.pos).setY(t.pos.y - e * t.boxes[0][4] * 1.5), _q.copy(t.quat), _s.set(1, 1 - e * 0.55, 1))); K.b.setMatrixAt(i, _m.compose(t.pos, t.quat, _s.set(1, Math.max(0.01, e), 1))); }
    K.a.instanceMatrix.needsUpdate = K.b.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    for (const K of this.kinds.values()) for (let i = 0; i < K.list.length; i++) { const t = K.list[i]; if (!t.alive && !K.done[i]) this.settle(K, i, t.fallen); }
    for (const o of this.solo) {
      const { m, t } = o;
      if (t.car) { m.position.copy(t.pos); m.quaternion.copy(t.quat); if (!t.alive && !o.dead) { o.dead = true; m.material = this.g.char; } if (!t.alive && !t.wreck) { m.position.y -= t.fallen * 0.35; m.rotateZ(t.fallen * 0.16 * (t.off % 2 > 1 ? 1 : -1)); } continue; }
      if (t.type === 'runway') { m.position.copy(t.pos); m.quaternion.copy(t.quat); continue; }
      if (t.type === 'bridge') { if (!o.set) { o.set = true; m.position.copy(t.pos).setY(t.pos.y + 0.2); m.quaternion.copy(t.quat); } if (!t.alive) { if (!o.dead) { o.dead = true; m.material = this.g.char; } const e = t.fallen; m.position.y = t.pos.y - e * e * 34; m.rotation.z = e * 0.5; m.visible = e < 1; } continue; }
      m.position.copy(t.pos); m.quaternion.copy(t.quat);
      if (t.airborne) { m.visible = t.alive; if (o.cable) { const g = this.w.map.surface(t.pos.x, t.pos.z), l = Math.max(1, t.pos.y - g - 4); o.cable.visible = t.alive; o.cable.position.set(t.pos.x, g + l / 2, t.pos.z); o.cable.scale.y = l; } } else { m.position.y -= t.alive ? 0 : t.fallen * 3; if (t.type === 'raft') m.position.y += Math.sin(t.t) * 0.3; m.visible = t.alive || t.fallen < 1; }
    }
    for (const L of this.lamps) { const on = L.t.alive && L.t.on; L.b.visible = L.l.visible = on; L.g.visible = L.t.alive; if (L.t.alive) L.g.quaternion.setFromUnitVectors(UP, L.t.beam); if (on) L.b.material.uniforms.uK.value = L.t.lockT > 0 ? 1.5 : 0.95; }
  }
  dispose() { for (const m of this.own) { this.scene.remove(m); m.dispose?.(); if (m.userData?.geo) m.geometry.dispose(); } }
}
const col = new THREE.Color();
export { quatLook, clamp, smooth };
