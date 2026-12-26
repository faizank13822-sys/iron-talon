import * as THREE from 'three';
import { SPECS, wingY } from './specs.js';
import { patch, BEND_GLSL } from '../world/atmosphere.js';
import { rng, TAU, clamp, lerp } from '../core/math.js';
import { makeNoise } from '../core/noise.js';
import { PAINTS, EMBLEMS, NOSE_ART, drawObsidian } from '../ui/art.js';

/* Atlas: fuselage strip on top, then wing top, wing underside, tail, and a white corner for plain-coloured parts. */
const A = { fus: [0, 0, 1, 0.5], wt: [0, 0.5, 1, 0.2], wb: [0, 0.7, 1, 0.2], tail: [0, 0.9, 0.94, 0.1], white: [0.965, 0.965] };
const PART = { engine: 0, wingL: 1, wingR: 2, tail: 3, tank: 4, pilot: 5 };
const _c = new THREE.Color();

class Mesh {
  constructor() { this.p = []; this.uv = []; this.c = []; this.a = []; this.h = []; this.i = []; this.col = [1, 1, 1]; this.part = 4; }
  tint(h) { _c.set(h); this.col = [_c.r, _c.g, _c.b]; return this; }
  v(x, y, z, u, w, surf = 0, hy = 0, hz = 0, hx = 0) { this.p.push(x, y, z); this.uv.push(u, w); this.c.push(...this.col); this.a.push(this.part, surf); this.h.push(hx, hy, hz); return this.p.length / 3 - 1; }
  grid(rows, flip) { const m = rows[0].length; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; flip ? this.i.push(a, b, d, a, d, c) : this.i.push(a, d, b, a, c, d); } }
  /** Solid of revolution along z in a plain colour. */
  tube(pts, x, y, n = 12, uv = A.white) { const rows = pts.map(([z, r]) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU; return this.v(x + Math.cos(a) * r, y + Math.sin(a) * r, z, typeof uv === 'function' ? uv(z, i / n)[0] : uv[0], typeof uv === 'function' ? uv(z, i / n)[1] : uv[1]); })); this.grid(rows, true); return this; }
  box(w, h, d, x, y, z) { const s = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; for (const [a, b, c] of s) { const u = [b || c ? 1 : 0, a ? 1 : 0, 0], q = [a * u[1] - b * u[0], 0, 0]; const U = a ? [0, 1, 0] : [1, 0, 0], V = [b * U[2] - c * U[1], c * U[0] - a * U[2], a * U[1] - b * U[0]]; const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => this.v(x + (a + U[0] * m + V[0] * n) * w / 2, y + (b + U[1] * m + V[1] * n) * h / 2, z + (c + U[2] * m + V[2] * n) * d / 2, ...A.white)); this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); } return this; }
  rod(a, b, r, n = 6) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d); const rows = [a, b].map((P) => Array.from({ length: n + 1 }, (_, i) => { const q = i / n * TAU, c = Math.cos(q) * r, e = Math.sin(q) * r; return this.v(P[0] + s.x * c + t.x * e, P[1] + s.y * c + t.y * e, P[2] + s.z * c + t.z * e, ...A.white); })); this.grid(rows, false); return this; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aPS', new THREE.Float32BufferAttribute(this.a, 2)); g.setAttribute('aHinge', new THREE.Float32BufferAttribute(this.h, 3)); g.setIndex(this.i);
    smoothNormals(g); g.computeBoundingSphere(); return g;
  }
}
/** Weld by position and angle so seams vanish but hard edges stay. */
function smoothNormals(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`; (map.get(k) || map.set(k, []).get(k)).push(i); }
  const o = new Float32Array(n.array);
  for (const l of map.values()) if (l.length > 1) for (const i of l) { let x = 0, y = 0, z = 0; const ax = n.getX(i), ay = n.getY(i), az = n.getZ(i); for (const j of l) { const bx = n.getX(j), by = n.getY(j), bz = n.getZ(j); if (ax * bx + ay * by + az * bz > 0.55) { x += bx; y += by; z += bz; } } const q = Math.hypot(x, y, z) || 1; o[i * 3] = x / q; o[i * 3 + 1] = y / q; o[i * 3 + 2] = z / q; }
  n.array.set(o);
}

const cat = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
/** Fuselage cross-section at z, smoothed between the design rows. */
function section(f, z) {
  let i = 0; while (i < f.length - 2 && z > f[i + 1][0]) i++;
  const t = clamp((z - f[i][0]) / (f[i + 1][0] - f[i][0])), P = f[Math.max(0, i - 1)], Q = f[i], R = f[i + 1], S = f[Math.min(f.length - 1, i + 2)];
  const lo = i === 0 || i === f.length - 2;
  return [1, 2, 3, 4].map((k) => (lo ? lerp(Q[k], R[k], t) : cat(P[k], Q[k], R[k], S[k], t)));
}
const foil = (c, th) => 5 * th * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
const CH = [0, 0.012, 0.04, 0.1, 0.2, 0.34, 0.5, 0.66, 0.77, 0.775, 0.9, 1];

/** Build one plane as a single mesh plus propellers and glass. */
function buildBody(type, low) {
  const S = SPECS[type], d = S.design, m = new Mesh(), f = d.fus, z0 = f[0][0], z1 = f.at(-1)[0], len = z1 - z0;
  const N = low ? 14 : 26, ZN = low ? 18 : 40, cut = d.booms ? 1 : 0.73;
  const uz = (z) => (z - z0) / len;
  const ring = (z) => { const [w, h, y, n] = section(f, z), e = 2 / n; return Array.from({ length: N + 1 }, (_, i) => { const a = i / N * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return m.v(Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * h, z, uz(z), i / N * 0.5); }); };
  const span = (a, b, n, part) => { const rows = []; for (let i = 0; i <= n; i++) { const t = i / n; m.part = part; rows.push(ring(z0 + len * lerp(a, b, t))); } m.grid(rows, true); return rows; };
  const eng = d.eng[0], front = eng.x === 0 && !eng.pusher;
  const e1 = front ? 0.3 : 0.24;
  span(0, e1, Math.ceil(ZN * 0.36), PART.engine); span(e1, 0.52, Math.ceil(ZN * 0.28), PART.pilot); span(0.52, cut, Math.ceil(ZN * 0.24), PART.tank); if (cut < 1) span(cut, 1, Math.ceil(ZN * 0.24), PART.tail);
  if (cut === 1) { m.part = PART.tank; const [w, h, y] = section(f, z1); m.tint('#3a3a3a').tube([[z1, Math.min(w, h)], [z1 + 0.02, 0.02]], 0, y, N); m.tint('#fff'); }

  /* wings */
  const W = d.wing, half = W.span;
  const chord = (q) => lerp(lerp(W.root, W.tip, q), W.root * Math.sqrt(Math.max(0, 1 - q * q * 0.94)), W.ell);
  const le = (q) => W.z0 + W.sweep * q + (W.root - chord(q)) * 0.32 * W.ell;
  const wing = (s, qs, part) => {
    m.part = part;
    for (const up of [1, -1]) {
      const R = up > 0 ? A.wt : A.wb, rows = [];
      for (const q of qs) {
        const tip = clamp((1 - q) / 0.045), c = chord(q) * (0.62 + 0.38 * Math.sqrt(tip)), z = le(q) + chord(q) * (1 - c / chord(q)) * 0.5, y = wingY(W, q), th = W.thick * lerp(1, 0.75, q) * Math.sqrt(tip) + 0.004;
        const surf = q > 0.549 && q < 0.93 ? (s < 0 ? 1 : 2) : q > 0.12 && q < 0.5 ? 5 : 0, hz = z + c * 0.77;
        rows.push(CH.map((k, j) => m.v(s * (q * half), y + up * foil(k, th) * c + (up > 0 ? 0.03 : 0.03) * c * Math.sin(k * Math.PI), z + k * c, R[0] + (0.5 + s * q * 0.5) * R[2], R[1] + (0.04 + k * 0.92) * R[3], j >= 9 ? surf : 0, y, hz)));
      }
      m.grid(rows, (s > 0) === (up > 0));
    }
  };
  const inner = low ? [0, 0.13, 0.28] : [0, 0.06, 0.119, 0.121, 0.2, 0.28], outer = low ? [0.28, 0.5, 0.551, 0.75, 0.93, 1] : [0.28, 0.38, 0.499, 0.501, 0.549, 0.551, 0.66, 0.78, 0.88, 0.929, 0.931, 0.962, 0.982, 0.994, 1];
  if (W.kink) inner.push(W.kink.at), inner.sort((a, b) => a - b);
  for (const s of [-1, 1]) { wing(s, inner.filter((q) => q <= 0.28), PART.tank); if (W.kink && W.kink.at > 0.28) outer.splice(1, 0, W.kink.at); wing(s, outer, s < 0 ? PART.wingL : PART.wingR); }

  /* tailplane and fins */
  m.part = d.booms ? PART.tail : PART.tail;
  const T = d.tail, tu = (u, v) => [A.tail[0] + u * A.tail[2], A.tail[1] + v * A.tail[3]];
  const flat = (qs, fn, surf, cutK, flipUp) => { for (const up of [1, -1]) { const rows = qs.map((q) => [0, 0.03, 0.15, 0.4, cutK - 0.005, cutK, 1].map((k, j) => { const P = fn(q, k, up); return m.v(P[0], P[1], P[2], P[3], P[4], j >= 5 ? surf : 0, P[5] || 0, P[6] || 0, P[7] || 0); })); m.grid(rows, up > 0 ? flipUp : !flipUp); } };
  for (const s of [-1, 1]) flat([0, 0.3, 0.7, 0.94, 1], (q, k, up) => { const tip = q > 0.95 ? 0.72 : 1, c = lerp(T.root, T.tip, q) * tip, z = T.z + T.sweep * q + (1 - tip) * 0.3; const uv = tu(0.25 + s * q * 0.24, k); return [s * q * T.span, T.y + up * foil(k, 0.1 * (q > 0.95 ? 0.4 : 1)) * c, z + k * c, uv[0], uv[1], T.y, z + c * 0.6]; }, 3, 0.6, s > 0);
  for (const F of d.fins) { const uv0 = F.x > 0 ? 0.76 : 0.53; flat([0, 0.3, 0.7, 0.93, 1], (q, k, up) => { const tip = q > 0.95 ? 0.66 : 1, c = lerp(F.root, F.tip, q) * tip, z = F.z + F.sweep * q + (1 - tip) * 0.25; const uv = tu(uv0 + q * 0.22, k); return [F.x + up * foil(k, 0.11 * (q > 0.95 ? 0.4 : 1)) * c, F.y + q * F.h, z + k * c, uv[0], uv[1], 0, z + c * 0.6, F.x]; }, 4, 0.6, false); }
  for (const b of d.booms || []) { m.part = PART.tail; const mid = (b.z0 + b.z1) / 2; m.tube([[b.z0, 0.05], [b.z0 + 0.4, b.r * 1.15], [mid, b.r], [b.z1 - 0.8, b.r * 0.62], [b.z1, 0.04]], b.x, b.y, low ? 8 : 14, (z, t) => [0.4 + (z - b.z0) / (b.z1 - b.z0) * 0.3, t * 0.5]); }

  /* engines */
  const props = [];
  for (const e of d.eng) {
    m.part = PART.engine;
    const n = low ? 12 : 22, p = e.pusher ? 1 : -1;
    if (e.x !== 0) { const L = e.len || 4, uv = (z, t) => [clamp((z - e.z) / L, 0, 1) * 0.3, t * 0.5]; m.tube([[e.z, e.r * 0.8], [e.z + 0.12, e.r * 0.97], [e.z + 0.6, e.r * 1.04], [e.z + 1.5, e.r], [e.z + L * 0.65, e.r * 0.82], [e.z + L * 0.88, e.r * 0.45], [e.z + L, 0.05]], e.x, e.y, n, uv); }
    if (e.kind === 'radial') {
      m.tint('#17181a').tube([[e.z + 0.02, e.r * 0.8], [e.z + 0.55, e.r * 0.76], [e.z + 0.56, 0.02]].map(([z, r]) => [z, r]).reverse(), e.x, e.y, n);
      if (!low) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.tint(i % 2 ? '#9a958a' : '#b5afa2').rod([e.x + Math.cos(a) * e.r * 0.2, e.y + Math.sin(a) * e.r * 0.2, e.z + 0.22], [e.x + Math.cos(a) * e.r * 0.74, e.y + Math.sin(a) * e.r * 0.74, e.z + 0.22], 0.085, 6); }
      m.tint('#6b6a66').tube([[e.z + 0.35, 0.22], [e.z - 0.05, 0.17], [e.z - 0.1, 0.02]].reverse(), e.x, e.y, 10);
      if (!low) for (let i = 0; i < 10; i++) { const a = -0.4 - i / 9 * 2.35, r = e.r * 1.03; m.tint('#2a2725').rod([e.x + Math.cos(a) * r * 0.96, e.y + Math.sin(a) * r * 0.96, e.z + 0.95], [e.x + Math.cos(a) * r * 1.03, e.y + Math.sin(a) * r * 1.03, e.z + 1.32], 0.055, 5); }
    } else if (!low) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = e.pusher ? e.z - 1.5 + i * 0.22 : e.z + 0.9 + i * 0.27, w = section(f, z)[0]; m.tint('#2a2725').rod([e.x + s * w * 0.93, e.y + 0.16, z], [e.x + s * (w + 0.1), e.y + 0.12, z + 0.16], 0.05, 5); }
    const sp = e.pusher ? 0.62 : 0.55, sr = e.kind === 'inline' ? e.r * 0.93 : 0.2;
    m.tint('#c9c3b2');
    const zz = e.z + (e.kind === 'inline' ? 0.05 * p * -1 : 0.02), pts = [[0, sr], [0.3, sr * 0.92], [0.62, sr * 0.62], [0.85, sr * 0.25], [0.92, 0.01]].map(([k, r]) => [zz + p * k * sp, r]);
    m.spinA = m.p.length / 3; m.tube(e.pusher ? pts : pts.reverse(), e.x, e.y, 12); m.spins = (m.spins || []).concat([[m.spinA, m.p.length / 3]]);
    props.push({ x: e.x, y: e.y, z: zz + p * 0.14, r: e.prop, blades: e.blades, pusher: !!e.pusher, kind: e.kind, er: e.r });
  }
  /* details */
  m.part = PART.pilot;
  for (const k of ['mg', 'cannon']) for (const g of S.guns[k]) { m.part = Math.abs(g[0]) > half * 0.28 ? (g[0] < 0 ? 1 : 2) : 4; const r = k === 'mg' ? 0.04 : 0.065, L = k === 'mg' ? 0.55 : 0.85; m.tint('#26282a').rod([g[0], g[1], g[2]], [g[0], g[1], g[2] + L], r, 6); }
  if (d.scoop) { m.part = 4; const q = d.scoop; m.tint('#fff'); const rows = [[0, 0.7], [0.08, 1], [0.7, 0.95], [1, 0.1]].map(([t, k]) => Array.from({ length: 11 }, (_, i) => { const a = i / 10 * TAU; return m.v(q.x + Math.cos(a) * q.w * k, q.y + Math.sin(a) * q.h * k, q.z + t * q.l, 0.4 + t * 0.1, 0.03); })); m.grid(rows, true); m.tint('#121314').tube([[q.z + 0.02, q.w * 0.75], [q.z + 0.2, 0.02]].reverse(), q.x, q.y, 10); }
  if (d.spats) for (const q of d.spats) { m.part = 4; m.tint('#fff'); m.rod([q.x * 0.98, wingY(W, Math.abs(q.x) / half) - 0.1, q.z], [q.x, -1.25, q.z - 0.1], 0.1); m.tube([[q.z - 0.75, 0.03], [q.z - 0.5, 0.3], [q.z, 0.38], [q.z + 0.8, 0.22], [q.z + 1.4, 0.03]], q.x, -1.35, 10, () => [0.45, 0.03]); m.tint('#1a1a1a').tube([[q.z - 0.3, 0.01], [q.z - 0.28, 0.3], [q.z + 0.28, 0.3], [q.z + 0.3, 0.01]], q.x, -1.56, 10); }
  if (d.skids) for (const s of [-1, 1]) { m.part = 4; m.tint('#3a3a38').rod([s * 0.35, -0.5, -1.4], [s * 0.75, -1.25, -1.3], 0.05).rod([s * 0.35, -0.5, 0.2], [s * 0.75, -1.25, 0.1], 0.05).rod([s * 0.75, -1.25, -1.9], [s * 0.75, -1.28, 0.8], 0.07); }
  if (d.wing.y > 0.3 && !S.bomber) for (const s of [-1, 1]) { m.tint('#3f403e'); m.part = 4; m.rod([s * 0.4, -0.3, -0.9], [s * half * 0.27, wingY(W, 0.27) - 0.05, -0.8], 0.045); }
  m.part = 3; m.tint('#2b2c2c').rod([0, section(f, 0)[2] + section(f, 0)[1] + 0.5, 0.9], [0, (d.fins[0].x ? T.y + 0.5 : d.fins[0].y + d.fins[0].h * 0.96), d.fins[0].z + d.fins[0].root * 0.7], 0.012, 4);

  /* canopy frames, pilot and gunners */
  const C = d.canopy, cz = (t) => lerp(C.z0, C.z1, t), prof = (t) => Math.pow(Math.sin(Math.PI * clamp(Math.pow(t, Math.log(0.5) / Math.log(C.peak)))), 0.55);
  const cpt = (t, a) => [Math.cos(a) * C.w * (0.35 + 0.65 * prof(t)), C.y + Math.sin(a) * C.h * prof(t), cz(t)];
  m.part = PART.pilot;
  if (!low) {
    const nb = Math.max(3, Math.round((C.z1 - C.z0) / 0.75));
    m.tint('#7d8584');
    for (let i = 0; i <= nb; i++) { const t = lerp(0.06, 0.94, i / nb); for (let j = 0; j < 7; j++) m.rod(cpt(t, j / 7 * Math.PI), cpt(t, (j + 1) / 7 * Math.PI), 0.024, 4); }
    for (const a of [0.02, Math.PI * 0.3, Math.PI * 0.7, Math.PI - 0.02]) for (let i = 0; i < 9; i++) m.rod(cpt(lerp(0.06, 0.94, i / 9), a), cpt(lerp(0.06, 0.94, (i + 1) / 9), a), 0.02, 4);
    const man = (z, back) => { m.part = 6; m.tint('#4b3420').tube([[z - 0.17, 0.02], [z - 0.13, 0.12], [z, 0.165], [z + 0.13, 0.12], [z + 0.17, 0.02]], 0, C.y + C.h * 0.5, 9); m.tint('#c99a74').box(0.2, 0.15, 0.06, 0, C.y + C.h * 0.44, z + (back ? 0.15 : -0.15)); m.tint('#20262a').box(0.25, 0.08, 0.06, 0, C.y + C.h * 0.56, z + (back ? 0.17 : -0.17)); m.tint('#5a4630').box(0.5, 0.4, 0.3, 0, C.y + C.h * 0.06, z + 0.04); m.part = PART.pilot; };
    man(cz(S.gunner && !S.bomber ? 0.24 : 0.42)); if (S.gunner && !S.bomber) man(cz(0.78), true);
  }
  m.tint('#1a1d1f'); const deck = [0.04, 0.25, 0.5, 0.75, 0.96].map((t) => [-1, 1].map((s) => m.v(s * C.w * 0.9 * (0.4 + 0.6 * prof(t)), C.y + 0.015, cz(t), ...A.white))); m.grid(deck, true);
  for (const g of S.gunner || []) { m.part = 4; if (S.bomber) { m.tint('#2f3436').tube([[g.pos[2] - 0.6, 0.05], [g.pos[2] - 0.45, 0.45], [g.pos[2], 0.62], [g.pos[2] + 0.45, 0.45], [g.pos[2] + 0.6, 0.05]], g.pos[0], g.pos[1] - Math.sign(g.pos[1] || 1) * 0.35, 12); } m.tint('#202325'); for (const s of [-0.09, 0.09]) m.rod([g.pos[0] + s, g.pos[1], g.pos[2]], [g.pos[0] + s + g.dir[0] * 1.2, g.pos[1] + g.dir[1] * 1.1, g.pos[2] + g.dir[2] * 1.2], 0.03, 5); }
  const geo = m.build(); geo.userData = { props, spins: m.spins, len };

  /* glass */
  const gm = new Mesh(), rows = []; const gn = low ? 5 : 12, gt = low ? 6 : 14;
  for (let i = 0; i <= gt; i++) { const t = i / gt; rows.push(Array.from({ length: gn + 1 }, (_, j) => { const P = cpt(clamp(t, 0.005, 0.995), j / gn * Math.PI); return gm.v(P[0] * 0.985, P[1], P[2], 0, 0); })); }
  gm.grid(rows, true);
  if (S.bomber) { const r = f[1]; gm.tube([[z0 - 0.35, 0.04], [z0 - 0.2, r[1] * 0.55], [z0 + 0.1, r[1] * 0.85], [z0 + 0.5, r[1] * 1.03]], 0, r[3], 14); }
  return { geo, glass: gm.build() };
}

/* ------------------------------------------------------------ paint */

const PX = 1024;
/** Paint a skin on canvas: colour, height and roughness/metal. */
function paintSkin(type, o, px) {
  const S = SPECS[type], d = S.design, P = PAINTS[o.paint] || PAINTS.fleet, foe = S.side === 'obsidian' || o.foe;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(px / PX, px / PX); return g; };
  const c = mk(), h = mk(), m = mk(), r = rng(type.length * 97 + (o.paint || '').length * 31 + type.charCodeAt(1));
  const n = makeNoise(type.charCodeAt(0) + 7);
  const bare = P.metal > 0.8, metal = bare ? P.metal : 0.06;
  c.fillStyle = P.top; c.fillRect(0, 0, PX, PX); h.fillStyle = '#969696'; h.fillRect(0, 0, PX, PX); const mr = bare ? 84 : 118; m.fillStyle = `rgb(${mr},${metal * 255 | 0},0)`; m.fillRect(0, 0, PX, PX);
  const F = 512, WT = 512, WB = 717, WH = 205, TL = 922, TH = 102, TW = 962;
  // Camouflage: broad soft-edged shapes.
  if (P.cam && !P.stripes) {
    // Draw the pattern small, then let the canvas smooth it on the way up.
    const q = document.createElement('canvas'); q.width = q.height = 256; const g = q.getContext('2d'), im = g.createImageData(256, 256); _c.set(P.cam); const [cr, cg, cb] = [1, 3, 5].map((k) => parseInt(P.cam.slice(k, k + 2), 16));
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const x = i * 4, y = j * 4, v = n.fbm(x / 210, (y + (y < F ? Math.abs(y - F / 2) * 0.4 : 900)) / 190, 3); const on = P.split ? (y < F ? Math.abs(y / F - 0.5) > 0.19 : y > WT + 120) : clamp((v - 0.06) * 22), o4 = (j * 256 + i) * 4; im.data[o4] = cr; im.data[o4 + 1] = cg; im.data[o4 + 2] = cb; im.data[o4 + 3] = +on * 255; }
    g.putImageData(im, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(q, 0, 0, PX, PX);
  }
  // Undersides.
  c.fillStyle = P.low; c.fillRect(0, WB, PX, WH);
  if (!P.split) for (let x = 0; x < PX; x += 4) { const e = 0.17 + n(x / 90, 3) * 0.022, y1 = F * e; const g = c.createLinearGradient(0, y1 - 10, 0, y1 + 10); g.addColorStop(0, P.low); g.addColorStop(1, P.low + '00'); c.fillStyle = P.low; c.fillRect(x, 0, 4.5, y1 - 9); c.fillStyle = g; c.fillRect(x, y1 - 10, 4.5, 20); const y2 = F * (1 - e), g2 = c.createLinearGradient(0, y2 - 10, 0, y2 + 10); g2.addColorStop(0, P.low + '00'); g2.addColorStop(1, P.low); c.fillStyle = P.low; c.fillRect(x, y2 + 9, 4.5, F - y2); c.fillStyle = g2; c.fillRect(x, y2 - 10, 4.5, 20); }
  if (P.stripes) { c.fillStyle = P.cam; for (let i = 0; i < 11; i++) { c.save(); c.beginPath(); c.rect(0, 0, 330, F); c.clip(); c.translate(i * 62, 0); c.transform(1, 0, -0.35, 1, 90, 0); c.fillRect(0, 0, 28, F); c.restore(); } for (const s of [0, 1]) for (let i = 0; i < 4; i++) { c.save(); c.translate(s ? 1024 : 0, WT); c.scale(s ? -1 : 1, 1); c.beginPath(); c.moveTo(40 + i * 76, 0); c.lineTo(74 + i * 76, 0); c.lineTo(114 + i * 76, WH); c.lineTo(80 + i * 76, WH); c.fill(); c.restore(); } }
  // Colour bands, wing tips and spinner ring.
  c.fillStyle = P.band; c.fillRect(PX * 0.735, 0, 34, F); if (foe) { c.fillRect(0, WT, 62, WH); c.fillRect(PX - 62, WT, 62, WH); } else { c.fillRect(70, WT, 24, WH); c.fillRect(PX - 94, WT, 24, WH); }
  c.fillRect(TW * 0.55, TL, 30, TH); c.fillRect(TW * 0.53 + TW * 0.17, TL, 34, TH);
  if (d.eng[0].x === 0 && !d.eng[0].pusher && d.eng[0].kind === 'radial') c.fillRect(0, 0, 26, F);

  /* markings. side: -1 left, +1 right; v is the height on the side, .5 = mid. */
  const L = d.fus.at(-1)[0] - d.fus[0][0], ppx = PX / L, sec = section(d.fus, d.fus[0][0] + L * 0.6), circ = Math.PI * (sec[0] + sec[1]), ppy = F / circ;
  const side = (s, u, v, size, fn) => { c.save(); c.translate(u * PX, (s > 0 ? v * 0.5 : 1 - v * 0.5) * F); c.scale(size * ppx / 100, size * ppy / 100); if (s > 0) c.scale(-1, -1); c.translate(-50, -50); fn(c); c.restore(); };
  const emblem = (g) => { if (foe) drawObsidian(g, P.split || o.paint === 'ace_undertaker' ? '#0d0e11' : '#0d0e11'); else (EMBLEMS[o.emblem] || EMBLEMS.lantern).draw(g); };
  for (const s of [-1, 1]) side(s, 0.645, 0.52, Math.min(1.15, sec[1] * 1.5), emblem);
  const wc = (d.wing.root + d.wing.tip) / 2, wpx = PX / (d.wing.span * 2), wpy = WH * 0.92 / wc;
  for (const [y0, fl] of [[WT, 1], [WB, -1]]) for (const s of [-1, 1]) { const sz = Math.min(1.9, wc * 0.72); c.save(); c.translate(PX / 2 + s * PX * 0.31, y0 + WH * 0.46); c.scale(sz * wpx / 100, sz * wpy / 100 * fl); c.translate(-50, -50); emblem(c); c.restore(); }
  if (!foe && !o.paint?.startsWith('ace')) for (const s of [-1, 1]) side(s, 0.82, 0.55, 1.0, (g) => { g.fillStyle = P.band; g.font = '100px "League Gothic", Impact'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.letter || 'T', 50, 54); });
  if (o.noseArt && o.noseArt !== 'none') for (const s of [-1, 1]) side(s, 0.215, 0.56, 1.25, (g) => { if (s < 0) { g.translate(100, 0); g.scale(-1, 1); } NOSE_ART[o.noseArt].draw(g); });
  if (o.kills) for (const s of [-1, 1]) for (let i = 0; i < Math.min(30, o.kills); i++) side(s, 0.36 + (i % 10) * 0.0165, 0.69 - Math.floor(i / 10) * 0.075, 0.14, (g) => drawObsidian(g));
  if (P.bones) { c.fillStyle = '#17171a'; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { c.save(); c.translate(PX / 2 + s * (150 + i * 42), WT + WH * 0.42); c.beginPath(); c.ellipse(0, 0, 8, 70 - i * 4, s * 0.16, 0, TAU); c.fill(); c.restore(); } }

  /* panel lines and rivets */
  const line = (x0, y0, x1, y1, w = 1.5) => { c.strokeStyle = 'rgba(12,14,16,.5)'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.moveTo(x0 + 1.4, y0 + 1.4); c.lineTo(x1 + 1.4, y1 + 1.4); c.stroke(); h.strokeStyle = '#2c2c2c'; h.lineWidth = w + 0.5; h.beginPath(); h.moveTo(x0, y0); h.lineTo(x1, y1); h.stroke(); };
  const dots = (x0, y0, x1, y1, gap = 9) => { const l = Math.hypot(x1 - x0, y1 - y0), k = Math.floor(l / gap); for (let i = 0; i <= k; i++) { const x = lerp(x0, x1, i / k), y = lerp(y0, y1, i / k); h.fillStyle = '#d6d6d6'; h.beginPath(); h.arc(x, y, 1.5, 0, TAU); h.fill(); c.fillStyle = 'rgba(10,12,14,.22)'; c.fillRect(x, y + 0.6, 1.5, 1.2); } };
  for (const u of [0.06, 0.13, 0.2, 0.29, 0.38, 0.47, 0.56, 0.64, 0.73, 0.8, 0.87, 0.94]) { line(u * PX, 0, u * PX, F); dots(u * PX + 6, 4, u * PX + 6, F - 4); }
  for (const v of [0.08, 0.2, 0.33, 0.42, 0.58, 0.67, 0.8, 0.92]) { line(PX * 0.06, v * F, PX * 0.96, v * F, 1.1); dots(PX * 0.06, v * F + 5, PX * 0.96, v * F + 5, 11); }
  for (const y0 of [WT, WB]) { for (const k of [0.2, 0.42, 0.62]) { line(8, y0 + WH * k, PX - 8, y0 + WH * k); dots(8, y0 + WH * k + 5, PX - 8, y0 + WH * k + 5, 10); } line(8, y0 + WH * 0.755, PX - 8, y0 + WH * 0.755, 2.6); for (let i = 0; i <= 18; i++) { const x = i / 18 * PX; line(x, y0 + 4, x, y0 + WH - 4, 1.1); dots(x + 4, y0 + 4, x + 4, y0 + WH - 8, 12); } for (const q of [0.12, 0.5, 0.55, 0.93]) for (const s of [-1, 1]) line(PX / 2 + s * q * PX / 2, y0 + WH * 0.75, PX / 2 + s * q * PX / 2, y0 + WH, 3); }
  for (let i = 0; i <= 14; i++) line(i / 14 * TW, TL, i / 14 * TW, PX, 1); line(0, TL + TH * 0.6, TW, TL + TH * 0.6, 2.4);
  // Access hatches.
  for (let i = 0; i < 15; i++) { const x = r() * PX * 0.9, y = 20 + r() * (F - 60), w = 16 + r() * 34, q = 12 + r() * 20; c.strokeStyle = 'rgba(12,14,16,.42)'; h.strokeStyle = '#3a3a3a'; c.lineWidth = h.lineWidth = 1.3; c.strokeRect(x, y, w, q); h.strokeRect(x, y, w, q); }

  /* weathering */
  const fade = o.fresh ? 0.5 : 1;
  for (let i = 0; i < 260 * fade; i++) { const y = r() * TL, x = r() * PX, fus = y < F, l = 14 + r() * 74; const g = fus ? c.createLinearGradient(x, 0, x + l, 0) : c.createLinearGradient(0, y, 0, y + l * 0.7); const k = r() < 0.6 ? '14,13,12' : '225,220,205'; g.addColorStop(0, `rgba(${k},${0.05 + r() * 0.13})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; fus ? c.fillRect(x, y, l, 1 + r() * 3) : c.fillRect(x, y, 1 + r() * 3, l * 0.7); }
  // Exhaust soot and engine oil.
  const soot = (x, y, l, w, a) => { const g = c.createRadialGradient(x, y, 0, x, y, l); g.addColorStop(0, `rgba(12,10,9,${a})`); g.addColorStop(1, 'rgba(12,10,9,0)'); c.save(); c.translate(x, y); c.scale(1, w / l); c.translate(-x, -y); c.fillStyle = g; c.fillRect(x - l * 0.12, y - l, l * 1.12, l * 2); c.restore(); };
  for (const v of [0.17, 0.83]) { soot(PX * 0.15, v * F, 340, 40, 0.62 * fade); soot(PX * 0.17, v * F, 190, 24, 0.7 * fade); }
  for (let i = 0; i < 40 * fade; i++) { const x = r() * PX * 0.12, y = (r() < 0.5 ? r() * 0.16 : 1 - r() * 0.16) * F, l = 60 + r() * 230, g = c.createLinearGradient(x, 0, x + l, 0); g.addColorStop(0, 'rgba(18,12,7,.5)'); g.addColorStop(1, 'rgba(18,12,7,0)'); c.fillStyle = g; c.fillRect(x, y, l, 1 + r() * 3.4); m.fillStyle = 'rgba(50,60,0,.5)'; m.fillRect(x, y, l * 0.7, 2); }
  for (const k of ['mg', 'cannon']) for (const g of S.guns[k]) if (Math.abs(g[0]) > 0.9) for (const y0 of [WT, WB]) { const x = PX / 2 + g[0] / d.wing.span * PX / 2, q = c.createLinearGradient(0, y0, 0, y0 + 150); q.addColorStop(0, 'rgba(10,9,8,.34)'); q.addColorStop(1, 'rgba(10,9,8,0)'); c.fillStyle = q; c.fillRect(x - 5, y0, 10, 150); }
  // Chipped paint down to bare metal where hands, boots and air wear it away.
  const chip = (x, y, s) => { c.fillStyle = bare ? 'rgba(70,74,76,.6)' : r() < 0.6 ? '#8f9592' : '#6b5344'; m.fillStyle = 'rgb(86,235,0)'; h.fillStyle = '#6a6a6a'; const a = r() * 3; for (const g of [c, m, h]) { g.beginPath(); g.ellipse(x, y, s, s * 0.55, a, 0, TAU); g.fill(); } };
  for (let i = 0; i < 210 * fade; i++) { const x = r() * PX, y0 = r() < 0.7 ? WT : WB; chip(x, y0 + 3 + r() * r() * 26, 0.6 + r() * r() * 2.6); }
  for (let i = 0; i < 110 * fade; i++) { const s = r() < 0.5 ? -1 : 1; chip(PX / 2 + s * (r() * 90 + 20), WT + r() * WH * 0.75, 0.8 + r() * 2.8); }
  for (let i = 0; i < 230 * fade; i++) chip((r() < 0.5 ? r() * 0.06 : [0.13, 0.2, 0.29, 0.38][Math.floor(r() * 4)] + (r() - 0.5) * 0.012) * PX, r() * F, 0.7 + r() * 2.4);
  for (let i = 0; i < 90 * fade; i++) chip((0.3 + r() * 0.22) * PX, (0.34 + r() * 0.32) * F, 0.7 + r() * 2);
  for (let i = 0; i < 70 * fade; i++) chip(r() * TW, TL + r() * 14, 0.6 + r() * 1.8);
  // White corner for plain parts.
  c.fillStyle = '#fff'; c.fillRect(TW + 2, TL, PX - TW, TH); h.fillStyle = '#969696'; h.fillRect(TW + 2, TL, PX - TW, TH); m.fillStyle = 'rgb(125,110,0)'; m.fillRect(TW + 2, TL, PX - TW, TH);
  return { c, h, m };
}

const skins = new Map(), bodies = new Map();
function getSkin(type, o, px) {
  const key = [type, o.paint, o.emblem, o.noseArt, o.kills || 0, o.letter, px].join('|');
  if (skins.has(key)) return skins.get(key);
  const { c, h, m } = paintSkin(type, o, px);
  const map = new THREE.CanvasTexture(c.canvas); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 8;
  const H = h.getImageData(0, 0, px, px).data, M = m.getImageData(0, 0, px, px).data, out = new Uint8Array(px * px * 4), k = px / 1024 * 0.55;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const i = (y * px + x) * 4, a = H[(y * px + Math.min(px - 1, x + 1)) * 4] - H[(y * px + Math.max(0, x - 1)) * 4], b = H[(Math.min(px - 1, y + 1) * px + x) * 4] - H[(Math.max(0, y - 1) * px + x) * 4]; out[i] = clamp(128 - a * k, 0, 255); out[i + 1] = clamp(128 - b * k, 0, 255); out[i + 2] = M[i]; out[i + 3] = M[i + 1]; }
  const nrm = new THREE.DataTexture(out, px, px, THREE.RGBAFormat); nrm.minFilter = THREE.LinearMipmapLinearFilter; nrm.magFilter = THREE.LinearFilter; nrm.generateMipmaps = true; nrm.anisotropy = 4; nrm.needsUpdate = true;
  const s = { map, nrm, key }; 
  if (skins.size > 26) { const [k0, s0] = skins.entries().next().value; if (!s0.keep) { s0.map.dispose(); s0.nrm.dispose(); skins.delete(k0); } }
  skins.set(key, s); return s;
}
export function getBody(type, low) { const k = type + (low ? 'l' : ''); if (!bodies.has(k)) bodies.set(k, buildBody(type, low)); return bodies.get(k); }

function skinMaterial(skin, tex) {
  const u = { tN: { value: skin.nrm }, uDmg: { value: new Float32Array(7) }, uHide: { value: new Float32Array(7) }, uSurf: { value: new Float32Array(6) }, uBurn: { value: 0 }, uHit: { value: 0 }, uRim: { value: 0 }, uCut: { value: 99 }, tHoles: { value: tex.holes }, tNoise: { value: tex.noise } };
  const m = new THREE.MeshStandardMaterial({ map: skin.map, vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.35 });
  return patch(m, {
    key: 'plane', uniforms: u, air: 0.62,
    vPars: `attribute vec2 aPS; attribute vec3 aHinge; uniform float uHide[7]; uniform float uSurf[6]; varying float vPart; varying vec2 vPUv; varying vec3 vLp;
      vec3 swing(vec3 p, float a){ float c = cos(a), s = sin(a); return aPS.y > 3.5 && aPS.y < 4.5 ? vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) : vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }`,
    vNormal: 'if(aPS.y > .5) objectNormal = swing(objectNormal, uSurf[int(aPS.y + .5)]);',
    vMain: 'if(aPS.y > .5){ vec3 q = vec3(aHinge.x, aHinge.y, aHinge.z); if(aPS.y < 3.5 || aPS.y > 4.5) q.x = transformed.x; else q.y = transformed.y; transformed = q + swing(transformed - q, uSurf[int(aPS.y + .5)]); } vPart = aPS.x; vPUv = uv; vLp = position;',
    vEnd: 'if(uHide[int(aPS.x + .5)] > .5) gl_Position = vec4(0., 0., -9., 1.);',
    fPars: `uniform sampler2D tN; uniform sampler2D tHoles; uniform sampler2D tNoise; uniform float uDmg[7]; uniform float uBurn; uniform float uHit; uniform float uRim; uniform float uCut; varying float vPart; varying vec2 vPUv; varying vec3 vLp;\n${BEND_GLSL}`,
    fMap: `if(vLp.z > uCut && abs(vLp.x) < 1.15 && vLp.z < uCut + 3.6 && vLp.y > -.42) discard;
      #include <map_fragment>
      vec4 tn_ = texture2D(tN, vPUv); int pt = int(vPart + .5); float dm = uDmg[pt];
      vec2 huv = vPUv * vec2(7., 6.) + vPart * .37; vec4 ho = texture2D(tHoles, huv); float seen = step(ho.r * 1.02, dm);
      float hole = ho.g * seen, rim = ho.b * seen; float nz = texture2D(tNoise, vPUv * vec2(5., 4.)).r;
      float scorch = smoothstep(.25, 1.1, dm * .9 + nz * .55) * .75 + uBurn * smoothstep(.2, .62, nz);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022, .019, .017), clamp(scorch, 0., .93)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62), rim * .85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004), smoothstep(.45, .9, hole));`,
    fRough: 'float roughnessFactor = clamp(tn_.b + scorch * .3, .08, 1.); roughnessFactor = mix(roughnessFactor, .32, rim);', fMetal: 'float metalnessFactor = mix(tn_.a, 1., rim) * (1. - scorch * .8);',
    fNormal: 'normal = bendNormal(normal, -vViewPosition, vPUv, tn_.xy * 2. - 1.004, 1.);',
    fEmis: 'totalEmissiveRadiance += vec3(1., .85, .6) * uHit * .5 + vec3(1., .28, .04) * uBurn * smoothstep(.6, .78, nz) * 1.6 + uRim * pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.) * skyBase(vec3(0., .3, -1.)) * .5;',
  });
}

/* ------------------------------------------------------------ propellers, wheels and glass */

let shared = null;
function common() {
  if (shared) return shared;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); c.translate(128, 128);
  for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; c.save(); c.rotate(a); const k = 0.09 + 0.1 * Math.pow(Math.abs(Math.sin(a * 1.5)), 5); const g = c.createLinearGradient(14, 0, 124, 0); g.addColorStop(0, `rgba(25,24,22,${k * 1.5})`); g.addColorStop(0.86, `rgba(40,38,34,${k})`); g.addColorStop(0.93, `rgba(40,38,34,${k * 0.8})`); g.addColorStop(0.94, `rgba(200,160,70,${k * 1.1})`); g.addColorStop(0.985, `rgba(200,160,70,${k})`); g.addColorStop(1, 'rgba(230,180,60,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 124, 0, TAU / 88); c.fill(); c.restore(); }
  const disc = new THREE.CanvasTexture(cv); disc.colorSpace = THREE.SRGBColorSpace;
  const discMat = new THREE.MeshBasicMaterial({ map: disc, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const bladeMat = patch(new THREE.MeshStandardMaterial({ color: 0x201f1d, roughness: 0.55, metalness: 0.4, vertexColors: true }), { key: 'blade' });
  const ghost = patch(new THREE.MeshStandardMaterial({ color: 0x201f1d, roughness: 0.55, metalness: 0.4, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }), { key: 'blade' });
  const glass = patch(new THREE.MeshStandardMaterial({ color: 0x9fb8bd, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.26, envMapIntensity: 2.4, depthWrite: false }), { key: 'glass', fOut: 'diffuseColor.a = clamp(opacity + pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5) * .6, 0., .9);' });
  const plain = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 }), { key: 'plain' });
  const blades = {}; 
  for (const n of [2, 3, 4]) { const m = new Mesh(); for (let b = 0; b < n; b++) { const a = b / n * TAU, ca = Math.cos(a), sa = Math.sin(a); const rows = [0.08, 0.25, 0.5, 0.75, 0.86, 0.861, 0.96, 1].map((t) => { m.tint(t > 0.86 ? '#e0ad3a' : '#fff'); const w = 0.115 * Math.sin(Math.PI * clamp(t * 0.86 + 0.12)) + 0.015, tw = lerp(1.0, 0.3, t); return [[-w, 0], [0, 0.018], [w, 0], [0, -0.018], [-w, 0]].map(([x, y]) => { const px = x * Math.cos(tw), pz = x * Math.sin(tw) + y; return m.v(ca * t - sa * px, sa * t + ca * px, pz, 0, 0); }); }); m.grid(rows, false); } blades[n] = m.build(); }
  return (shared = { discGeo: new THREE.CircleGeometry(1, 40), discMat, bladeMat, ghost, glass, plain, blades });
}

/** A visible aircraft that follows a Plane in the simulation. */
export class PlaneView {
  constructor(p, tex, o = {}) {
    const C = common(); this.p = p; this.type = p.type; const B = getBody(p.type, o.low), px = o.px || 1024;
    const paint = p.paint || (p.spec.side === 'obsidian' ? { midge: 'obsidianLight', shard: 'obsidian', maul: 'obsidianDark', carrion: 'obsidianLight', monolith: 'obsidianDark' }[p.type] : p.type === 'drayhorse' ? 'drayhorse' : 'fleet');
    this.paint = paint;
    const skin = getSkin(p.type, { paint, emblem: p.emblem || 'lantern', noseArt: p.noseArt, kills: p.killMarks, letter: p.isPlayer ? 'T' : (p.name || 'L')[0] }, px);
    this.root = new THREE.Group(); this.mat = skinMaterial(skin, tex);
    this.body = new THREE.Mesh(tintSpin(B.geo, paint), this.mat); this.body.castShadow = true; this.body.receiveShadow = !!o.hero;
    this.glass = new THREE.Mesh(B.glass, C.glass); this.glass.renderOrder = 3;
    this.root.add(this.body, this.glass); this.props = [];
    for (const q of B.geo.userData.props) {
      const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); const bl = new THREE.Mesh(C.blades[q.blades], C.bladeMat); bl.scale.set(q.r, q.r, 1); const di = new THREE.Mesh(C.discGeo, C.discMat); di.scale.setScalar(q.r); di.renderOrder = 4; g.add(bl, di); this.root.add(g); this.props.push({ g, bl, di, a: Math.random() * 6, dir: q.x > 0 ? -1 : 1, q });
    }
    if (o.hero) this.addHero(p, C);
    this.scale = 1; this.hit = 0;
  }
  addHero(p, C) {
    const d = p.spec.design, m = new Mesh(), yB = -Math.max(...d.fus.map((r) => r[2])) * 0.75, x = Math.min(1.7, d.wing.span * 0.24), wy = wingY(d.wing, x / d.wing.span);
    for (const s of [-1, 1]) { m.tint('#8e9493').rod([s * x, wy, -0.9], [s * x, -1.35, -1.1], 0.07, 8).rod([s * x, wy, -0.2], [s * x, -0.9, -1.0], 0.04, 6); m.tint('#1b1b1b'); const rows = [-0.1, -0.09, 0.09, 0.1].map((o, k) => Array.from({ length: 15 }, (_, i) => { const a = i / 14 * TAU, r = k % 3 ? 0.36 : 0.26; return m.v(s * x + o, -1.35 + Math.sin(a) * r, -1.1 + Math.cos(a) * r, 0, 0); })); m.grid(rows, true); m.tint('#a9aeac').box(0.21, 0.2, 0.2, s * x, -1.35, -1.1); }
    m.tint('#8e9493').rod([0, 0.0, d.fus.at(-2)[0]], [0, -0.45, d.fus.at(-2)[0] + 0.1], 0.05); m.tint('#1b1b1b').box(0.1, 0.24, 0.24, 0, -0.5, d.fus.at(-2)[0] + 0.1);
    this.gear = new THREE.Mesh(m.build(), C.plain); this.gear.castShadow = true; this.gear.visible = false; this.root.add(this.gear);
    const hk = new Mesh(); hk.tint('#d8d3c2').rod([0, 0, 0], [0, 0, 1.9], 0.045).tint('#2a2a2a').rod([0, 0, 1.9], [0, 0.16, 2.02], 0.06); this.hook = new THREE.Mesh(hk.build(), C.plain); this.hook.position.set(0, yB, d.fus.at(-1)[0] * 0.45); this.hook.visible = false; this.root.add(this.hook);
    // Rockets and the bomb you have selected hang under the plane.
    const rk = new Mesh(); rk.tint('#565c56').tube([[-0.75, 0.01], [-0.5, 0.075], [0.6, 0.075], [0.62, 0.02]], 0, 0, 8).tint('#8d3a24').box(0.32, 0.02, 0.22, 0, 0, 0.55).box(0.02, 0.32, 0.22, 0, 0, 0.55); const rg = rk.build(); this.rockets = [];
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, qx = d.wing.span * (0.36 + Math.floor(i / 2) * 0.075); const r = new THREE.Mesh(rg, C.plain); r.position.set(s * qx, wingY(d.wing, qx / d.wing.span) - 0.32, d.wing.z0 + d.wing.sweep * 0.4 + 0.7); this.root.add(r); this.rockets.push(r); }
    this.stores = {};
    for (const [k, r, l, col, tip] of [['dive', 0.3, 1.9, '#4f564c', '#d9a53a'], ['carpet', 0.2, 1.1, '#4f564c', '#4f564c'], ['skip', 0.36, 1.3, '#6a4a34', '#b9b4a4'], ['torpedo', 0.29, 4.4, '#5b6468', '#a83a26'], ['fire', 0.27, 1.6, '#8d3a24', '#c98a3a']]) { const b = bombMesh(r, l, col, tip); const q = new THREE.Mesh(b, C.plain); q.position.set(0, yB - r - 0.12, 0.1); q.visible = false; this.root.add(q); this.stores[k] = q; }
  }
  update(dt, cam, o = {}) {
    const p = this.p, u = this.mat.userData.u, r = this.root;
    r.position.copy(p.pos); r.quaternion.copy(p.quat);
    const d = cam ? r.position.distanceTo(cam) : 0;
    // Distant planes are drawn slightly larger so they stay readable.
    r.scale.setScalar(p.isPlayer || o.true ? 1 : 1 + clamp((d - 140) / 900) * 0.85);
    const s = u.uSurf.value, k = Math.min(1, dt * 12), i = p.input;
    s[1] += (-i.roll * 0.42 - s[1]) * k; s[2] += (i.roll * 0.42 - s[2]) * k; s[3] += (-i.pitch * 0.42 - s[3]) * k; s[4] += (i.yaw * 0.45 - s[4]) * k; s[5] += ((p.flapPos || 0) * 0.75 - s[5]) * k;
    const D = u.uDmg.value; D[0] = p.holes.engine; D[1] = p.holes.wingL; D[2] = p.holes.wingR; D[3] = p.holes.tail; D[4] = p.holes.tank; D[5] = p.holes.pilot;
    if (p.dying > 0 && p.burnLook) u.uBurn.value = Math.min(1, u.uBurn.value + dt * 0.7);
    this.hit = Math.max(0, this.hit - dt * 7); u.uHit.value = this.hit; u.uRim.value = p.team === 1 ? 1 : 0;
    if (p.lostWing) u.uHide.value[p.lostWing < 0 ? 1 : 2] = 1; if (p.lostTail) u.uHide.value[3] = 1;
    for (const q of this.props) { q.a += dt * (6 + p.rpm * 46) * q.dir; q.g.rotation.z = q.a; const fast = p.rpm > 0.32; q.bl.material = fast ? shared.ghost : shared.bladeMat; q.di.visible = fast; }
    if (this.gear) {
      const g = p.gearPos; this.gear.visible = g > 0.03; this.gear.scale.set(1, Math.max(0.05, g), 1); this.hook.visible = g > 0.03; this.hook.rotation.x = 0.75 * g;
      const n = Math.ceil((p.stores.rocket || 0) / Math.max(1, p.maxStores.rocket) * 8); this.rockets.forEach((q, j) => (q.visible = j < n)); for (const w in this.stores) this.stores[w].visible = p.weapon === w && p.stores[w] > 0;
    }
  }
  dispose() { this.mat.dispose(); }
}
function bombMesh(r, l, col, tip) { const m = new Mesh(); m.tint(tip).tube([[-l / 2, 0.01], [-l / 2 + r * 0.4, r * 0.6], [-l / 2 + r, r * 0.95]], 0, 0, 12); m.tint(col).tube([[-l / 2 + r, r * 0.95], [0, r], [l * 0.25, r * 0.85], [l / 2, r * 0.2]], 0, 0, 12).box(r * 2.2, 0.03, r * 1.1, 0, 0, l / 2 - 0.1).box(0.03, r * 2.2, r * 1.1, 0, 0, l / 2 - 0.1); return m.build(); }
export const bombGeometry = bombMesh;
const tinted = new Map();
/** Spinner colour follows the paint, so give each paint its own colour buffer. */
function tintSpin(geo, paint) {
  const k = geo.uuid + paint; if (tinted.has(k)) return tinted.get(k);
  const g = geo.clone(); g.userData = geo.userData; _c.set((PAINTS[paint] || PAINTS.fleet).band); const a = g.attributes.color;
  for (const [s, e] of geo.userData.spins) for (let i = s; i < e; i++) a.setXYZ(i, _c.r, _c.g, _c.b);
  tinted.set(k, g); return g;
}
export { common as planeParts, skinMaterial, Mesh as PartMesh };
