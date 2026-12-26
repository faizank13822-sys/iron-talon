import * as THREE from 'three';
import { patch, BEND_GLSL } from './atmosphere.js';
import { LAYER } from './textures.js';
import { TAU, lerp } from '../core/math.js';

const _c = new THREE.Color();

/**
 * Small modelling kit. Boxes, cylinders, lofts and hulls are merged into one
 * geometry with a texture layer per face, so even a battleship is one draw call.
 */
export class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.l = []; this.idx = []; this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.stack = []; this.tint(0xffffff); this.emi = 0; }
  tint(h, k = 1) { _c.set(h); this.col = [_c.r * k, _c.g * k, _c.b * k]; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.stack.push(this.m.clone()); const t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)); this.m.multiply(t); this.nm.getNormalMatrix(this.m); return this; }
  pop() { this.m.copy(this.stack.pop()); this.nm.getNormalMatrix(this.m); return this; }
  vert(x, y, z, nx, ny, nz, u, v, layer) {
    const e = this.m.elements, q = this.nm.elements;
    this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    let a = q[0] * nx + q[3] * ny + q[6] * nz, b = q[1] * nx + q[4] * ny + q[7] * nz, c = q[2] * nx + q[5] * ny + q[8] * nz; const l = Math.hypot(a, b, c) || 1;
    this.n.push(a / l, b / l, c / l); this.uv.push(u, v); this.c.push(...this.col); this.l.push(layer, this.emi);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  /** Four corners in counter-clockwise order, uv by size. */
  face(P, layer, s = 8, o = {}) {
    const [A, B, C, D] = P;
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const w = o.fit ? 1 : Math.hypot(ux, uy, uz) / s, h = o.fit ? 1 : Math.hypot(vx, vy, vz) / s;
    const a = this.vert(...A, nx, ny, nz, 0, 0, layer), b = this.vert(...B, nx, ny, nz, w, 0, layer), c = this.vert(...C, nx, ny, nz, w, h, layer), d = this.vert(...D, nx, ny, nz, 0, h, layer);
    this.quad(a, b, c, d);
    return this;
  }
  /** Box centred on x and z with its base at y. taper shrinks the top. */
  box(w, h, d, x = 0, y = 0, z = 0, layer = LAYER.PLATE, o = {}) {
    const a = w / 2, c = d / 2, t = o.taper ?? 1, ta = a * (o.tx ?? t), tc = c * (o.tz ?? t), s = o.s || 8, top = o.top ?? layer, oz = o.lean || 0;
    this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0);
    this.face([[-a, 0, c], [a, 0, c], [ta, h, tc + oz], [-ta, h, tc + oz]], layer, s); this.face([[a, 0, -c], [-a, 0, -c], [-ta, h, -tc + oz], [ta, h, -tc + oz]], layer, s);
    this.face([[a, 0, c], [a, 0, -c], [ta, h, -tc + oz], [ta, h, tc + oz]], layer, s); this.face([[-a, 0, -c], [-a, 0, c], [-ta, h, tc + oz], [-ta, h, -tc + oz]], layer, s);
    if (o.topTint) { const k = this.col; this.tint(o.topTint); this.face([[-ta, h, tc + oz], [ta, h, tc + oz], [ta, h, -tc + oz], [-ta, h, -tc + oz]], top, s); this.col = k; } else this.face([[-ta, h, tc + oz], [ta, h, tc + oz], [ta, h, -tc + oz], [-ta, h, -tc + oz]], top, s);
    if (o.bottom) this.face([[-a, 0, -c], [a, 0, -c], [a, 0, c], [-a, 0, c]], layer, s);
    return this.pop();
  }
  /** Pitched roof prism along z. */
  roof(w, h, d, x, y, z, layer = LAYER.ROOF, gable = LAYER.BRICK, s = 6) {
    const a = w / 2, c = d / 2, e = 0.5; this.push(x, y, z);
    this.face([[a + e, -0.3, c + e], [a + e, -0.3, -c - e], [0, h, -c - e], [0, h, c + e]], layer, s); this.face([[-a - e, -0.3, -c - e], [-a - e, -0.3, c + e], [0, h, c + e], [0, h, -c - e]], layer, s);
    for (const q of [1, -1]) { const i = this.vert(-a * q, 0, c * q, 0, 0, q, 0, 0, gable), j = this.vert(a * q, 0, c * q, 0, 0, q, w / s, 0, gable), k = this.vert(0, h, c * q, 0, 0, q, w / s / 2, h / s, gable); this.idx.push(i, j, k); }
    return this.pop();
  }
  /** Cylinder or cone along y. */
  cyl(r0, r1, h, x = 0, y = 0, z = 0, layer = LAYER.SMOOTH, o = {}) {
    const n = o.n || 12, s = o.s || 8; this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0);
    const sl = (r0 - r1) / h, rep = Math.max(1, Math.round(TAU * Math.max(r0, r1) / s)); let base = -1;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a); const k = this.vert(c * r0, 0, q * r0, c, sl, q, -i / n * rep, 0, layer); this.vert(c * r1, h, q * r1, c, sl, q, -i / n * rep, h / s, layer); if (i === 0) base = k; }
    for (let i = 0; i < n; i++) { const a = base + i * 2; this.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const cap = (r, y, up, ly) => { const m = this.vert(0, y, 0, 0, up, 0, 0.5, 0.5, ly); for (let i = 0; i <= n; i++) { const a = i / n * TAU; this.vert(Math.cos(a) * r, y, Math.sin(a) * r, 0, up, 0, 0.5 + Math.cos(a) * r / s, 0.5 + Math.sin(a) * r / s, ly); } for (let i = 1; i <= n; i++) up > 0 ? this.idx.push(m, m + i + 1, m + i) : this.idx.push(m, m + i, m + i + 1); };
    if (r1 > 0.01 && !o.open) cap(r1, h, 1, o.top ?? layer); if (o.bottom) cap(r0, 0, -1, layer);
    return this.pop();
  }
  /** Rod between two points. */
  rod(a, b, r, layer = LAYER.SMOOTH, n = 5) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1))); this.nm.getNormalMatrix(this.m);
    this.cyl(r, r, l, 0, 0, 0, layer, { n, open: true, s: 4 }); return this.pop();
  }
  /** Rows of points skinned together. Each row is a list of [x,y,z]. */
  loft(rows, layer, o = {}) {
    const m = rows[0].length, s = o.s || 8, base = this.p.length / 3, wrap = o.wrap;
    for (let i = 0; i < rows.length; i++) { let u = 0; for (let j = 0; j < m; j++) {
      const P = rows[i][j], A = rows[Math.max(0, i - 1)][j], B = rows[Math.min(rows.length - 1, i + 1)][j], C = rows[i][wrap ? (j - 1 + m - 1) % (m - 1) : Math.max(0, j - 1)], D = rows[i][wrap ? (j + 1) % (m - 1) : Math.min(m - 1, j + 1)];
      const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], bx = D[0] - C[0], by = D[1] - C[1], bz = D[2] - C[2];
      let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; if (o.flip) { nx = -nx; ny = -ny; nz = -nz; }
      if (j) { const Q = rows[i][j - 1]; u += Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]); }
      const lay = typeof layer === 'function' ? layer(P, i, j) : layer; if (o.tint) this.tint(o.tint(P, i, j));
      this.vert(...P, nx, ny, nz, o.uvz ? P[2] / s : i * (o.du || 0.5), o.uvy ? P[1] / s : u / s, lay); } }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = base + i * m + j, b = a + 1, c = a + m, d = c + 1; o.flip ? this.idx.push(a, b, d, a, d, c) : this.idx.push(a, d, b, a, c, d); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aLay', new THREE.Float32BufferAttribute(this.l, 2));
    g.setIndex(this.idx); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** The one material used by every Kit model. */
export function kitMaterial(tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: o.side || THREE.FrontSide });
  const u = { tAlb: { value: tex.albedo }, tNrm: { value: tex.normal }, uChar: { value: o.char || 0 }, tNoise: { value: tex.noise } };
  return patch(m, {
    key: 'kit' + (o.char ? 'c' : ''), uniforms: u,
    vPars: 'attribute vec2 aLay; varying vec2 vLay; varying vec2 vKUv; varying float vRnd;',
    vMain: 'vLay = aLay; vKUv = uv;\n#ifdef USE_INSTANCING\n vRnd = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 437.5);\n#else\n vRnd = .5;\n#endif',
    fPars: `precision highp sampler2DArray; uniform sampler2DArray tAlb; uniform sampler2DArray tNrm; uniform sampler2D tNoise; uniform float uChar; varying vec2 vLay; varying vec2 vKUv; varying float vRnd;\n${BEND_GLSL}`,
    fMap: `float lay = floor(vLay.x + .5); vec4 tA = texture(tAlb, vec3(vKUv, lay)); vec4 tN = texture(tNrm, vec3(vKUv, lay));
      diffuseColor.rgb *= tA.rgb * (.86 + .28 * vRnd); float grime = texture2D(tNoise, vWP.xz * .011 + vWP.y * .017).g; diffuseColor.rgb *= .78 + grime * .44;
      ${o.char ? 'float ch = smoothstep(.2, .75, grime * .7 + texture2D(tNoise, vKUv * .6).r * .5); diffuseColor.rgb = mix(diffuseColor.rgb * .35, vec3(.018, .016, .015), ch * .9);' : ''}`,
    fRough: 'float roughnessFactor = clamp(tN.b * (.9 + grime * .2), .06, 1.);', fMetal: 'float metalnessFactor = tN.a;',
    fNormal: 'normal = bendNormal(normal, -vViewPosition, vKUv, tN.xy * 2. - 1.004, 1.15);',
    fEmis: `float lit = step(.42, fract(vRnd * 7.3 + floor(vKUv.x) * .37 + floor(vKUv.y) * .73));
      totalEmissiveRadiance += vec3(1., .62, .26) * (1. - tA.a) * uNight * lit * ${o.char ? '0.' : '1.15'}; totalEmissiveRadiance += diffuseColor.rgb * vLay.y;`,
  });
}

/** Ship hull skin from a few numbers. y = 0 is the waterline. */
export function hull(k, L, B, H, o = {}) {
  const N = o.n || 18, rows = [], draft = o.draft || H * 0.55, bow = o.bow ?? 0.26, stern = o.stern ?? 0.12, flare = o.flare ?? 0.25, sheer = o.sheer ?? 0.18;
  const top = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = lerp(-L / 2, L / 2, t);                  // -z is the bow
    const fb = Math.min(1, t / bow), fs = Math.min(1, (1 - t) / stern);
    const w = B / 2 * Math.pow(Math.sin(fb * Math.PI / 2), 0.8) * (o.square ? lerp(0.72, 1, Math.pow(fs, 0.5)) : Math.pow(Math.sin(fs * Math.PI / 2), 0.55)), wl = w * (1 - flare * (1 - fb * 0.7));
    const h = H * (1 + sheer * Math.pow(1 - fb, 2) + sheer * 0.35 * Math.pow(1 - fs, 2)), rake = (1 - fb) * (o.rake ?? 0.05) * L * 0.5;
    const d = draft * Math.min(1, 0.25 + fb) * Math.min(1, 0.4 + fs);
    const side = (s) => [[s * w, h, z - rake * 0.8], [s * lerp(wl, w, 0.6), h * 0.55, z - rake * 0.35], [s * wl, 0.02 * H, z], [s * wl * 0.98, -draft * 0.12, z], [s * wl * 0.7, -d * 0.8, z + rake * 0.4], [0, -d, z + rake * 0.6]];
    const R = side(1), Lf = side(-1); rows.push([...R, ...Lf.reverse().slice(1)]); top.push([w, h, z - rake * 0.8]);
  }
  const paint = o.paint || 0x8a9296, boot = o.boot || 0x5a2a22;
  k.loft(rows, (P) => (P[1] > 0.3 ? LAYER.HULL : LAYER.RUST), { s: 12, uvz: true, uvy: true, tint: (P) => (P[1] > 0.3 ? paint : boot) });
  // Transom and deck.
  const last = rows.at(-1); k.tint(paint); const c = k.vert(0, H * 0.4, L / 2, 0, 0, 1, 0.5, 0.5, LAYER.HULL), b0 = k.p.length / 3; for (const P of last) k.vert(...P, 0, 0, 1, P[0] / 12, P[1] / 12, LAYER.HULL); for (let i = 0; i < last.length; i++) k.idx.push(c, b0 + i, b0 + (i + 1) % last.length);
  if (o.deck !== null) { k.tint(o.deckTint || 0x9a8f7c); const lay = o.deck ?? LAYER.DECK, b = k.p.length / 3; for (const [w, h, z] of top) { k.vert(-w, h, z, 0, 1, 0, -w / 6, z / 6, lay); k.vert(w, h, z, 0, 1, 0, w / 6, z / 6, lay); } for (let i = 0; i < N; i++) { const a = b + i * 2; k.idx.push(a, a + 3, a + 1, a, a + 2, a + 3); } }
  return top;
}
