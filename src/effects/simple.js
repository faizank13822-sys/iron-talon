import * as THREE from 'three';
import { SPECS } from '../flight/specs.js';

/** Stage 1 look: boxes for planes and lines for tracers. */
export function simplePlane(type, color) {
  const d = SPECS[type].design, g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color });
  const zn = d.fus[0][0], zt = d.fus.at(-1)[0];
  const add = (w, h, l, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); g.add(b); };
  add(1.2, 1.3, zt - zn, 0, 0, (zn + zt) / 2);
  add(d.wing.span * 2, 0.18, 1.8, 0, d.wing.y, d.wing.z0 + 1);
  add(d.tail.span * 2, 0.12, 1, 0, d.tail.y, d.tail.z + 0.5);
  for (const f of d.fins) add(0.12, f.h, 1.1, f.x, f.y + f.h / 2, f.z + 0.6);
  return g;
}

export function simpleBoxes(t) {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: t.team ? 0x6a5a50 : 0x8a8f70 });
  for (const b of t.boxes) { const q = new THREE.Mesh(new THREE.BoxGeometry(b[3] * 2, b[4] * 2, b[5] * 2), m); q.position.set(b[0], b[1], b[2]); g.add(q); }
  return g;
}
