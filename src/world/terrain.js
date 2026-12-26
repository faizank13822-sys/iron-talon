import * as THREE from 'three';
import { patch, BEND_GLSL } from './atmosphere.js';
import { LAYER } from './textures.js';
import { N, HALF } from './maps.js';
import { clamp, lerp, smooth, rng, TAU } from '../core/math.js';

const CH = 32, NC = (N - 1) / CH;      // chunk size in cells, chunks per side

/** Land in chunks with four detail levels, plus instanced forests on top. */
export class Terrain {
  constructor(map, tex, q) {
    this.map = map; this.group = new THREE.Group(); this.chunks = []; this.q = q;
    const d = map.def, H = map.h, n = map.noise, cell = map.cell, snow = d.snow || 1e9;
    const u = { tAlb: { value: tex.albedo }, tNrm: { value: tex.normal }, tNoise: { value: tex.noise }, uSnow: { value: snow } };
    this.mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.8 }), {
      key: 'land' + (q.low ? 'l' : ''), uniforms: u, vPars: 'varying vec3 vNw;', vMain: 'vNw = normal;',
      fPars: `precision highp sampler2DArray; uniform sampler2DArray tAlb, tNrm; uniform sampler2D tNoise; uniform float uSnow; varying vec3 vNw; vec2 gN; float gR;\n${BEND_GLSL}`,
      fMap: `vec3 nw = normalize(vNw); float sl = 1. - nw.y; float br = texture2D(tNoise, vWP.xz * .0021).g, mid = texture2D(tNoise, vWP.xz * .013).r; float dist = length(vWP - uCam); float nr = exp(-dist * .0014);
        float rock = smoothstep(.16, .34, sl + (mid - .5) * .2), sand = smoothstep(7., 2.5, vWP.y + (br - .5) * 5.) * (1. - rock), snw = smoothstep(uSnow - 60., uSnow + 90., vWP.y + (mid - .5) * 190.) * (1. - smoothstep(.26, .46, sl));
        vec2 uv = vWP.xz * .045; vec2 cuv = (abs(nw.x) > abs(nw.z) ? vWP.zy : vWP.xy) * vec2(.012, .02) + mid * .05;
        vec3 g = texture(tAlb, vec3(uv, 16.)).rgb * mix(1., texture(tAlb, vec3(uv * .17, 16.)).r * 1.5, .7); vec3 r = texture(tAlb, vec3(cuv, 17.)).rgb * mix(1., texture(tAlb, vec3(cuv.yx * .23 + .4, 17.)).r * 1.7, .75);
        vec3 base = diffuseColor.rgb; vec3 land = base * g * (.7 + br * .6); vec3 c = mix(land, r * vec3(.46, .42, .37) * (.75 + br * .5), rock); c = mix(c, texture(tAlb, vec3(uv, 18.)).rgb * vec3(.72, .64, .47), sand); c = mix(c, vec3(.82, .86, .92), snw); diffuseColor.rgb = c; diffuseColor.rgb *= mix(.45, 1., smoothstep(-.5, 1.6, vWP.y));
        gR = mix(.96, .55, snw); gN = vec2(0.); ${q.low ? '' : 'gN = mix(texture(tNrm, vec3(uv, 16.)).xy, texture(tNrm, vec3(cuv, 17.)).xy, rock) * 2. - 1.; gN *= nr * (1. - snw * .7);'}`,
      fColor: '', fRough: 'float roughnessFactor = gR;', fNormal: q.low ? '' : 'normal = bendNormal(normal, -vViewPosition, vWP.xz * .045, gN, 1.1);',
    });
    // The colour attribute is applied by us, before texturing.
    const old = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>\n', '').replace('vec3 nw = normalize(vNw);', 'diffuseColor.rgb *= vColor.rgb; vec3 nw = normalize(vNw);'); };
    this.mat.customProgramCacheKey = () => 'land' + (q.low ? 'l' : '');

    const idx = [1, 2, 4, 8].map((s) => this.index(s));
    const c1 = new THREE.Color(), pal = { grass: new THREE.Color(d.alpine ? 0x6e7a46 : 0x7f8a4c), dry: new THREE.Color(d.alpine ? 0x93905e : 0xb0a263), wood: new THREE.Color(d.alpine ? 0x3b4a30 : 0x4f5d35), town: new THREE.Color(0x8d8474), dirt: new THREE.Color(0x8a7450) };
    const near = (x, z) => { let m = 1e9; for (const f of d.flats || []) m = Math.min(m, Math.hypot(x - f.x, z - f.z) - f.r); return m; };
    const wood = this.wood = (x, z, h) => (n.fbm(x / 620 + 9, z / 620, 4) + 0.1 + (d.alpine ? 0.16 : 0)) * smooth(4, 16, h) * smooth(snow + 40, snow - 130, h) * d.trees;
    this.trees = [];
    for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
      let mx = -1e9; const i0 = ci * CH, j0 = cj * CH; for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) mx = Math.max(mx, H[(j0 + j) * N + i0 + i]);
      if (mx < -3) continue;
      const W = CH + 3, P = new Float32Array(W * W * 3), Nn = new Float32Array(W * W * 3), C = new Float32Array(W * W * 3);
      const at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const ii = clamp(i - 1, 0, CH) + i0, jj = clamp(j - 1, 0, CH) + j0, k = (j * W + i) * 3, skirt = i === 0 || j === 0 || i === W - 1 || j === W - 1;
        const x = -HALF + ii * cell, z = -HALF + jj * cell, h = at(ii, jj); P[k] = x; P[k + 1] = h - (skirt ? 34 : 0); P[k + 2] = z;
        const nx = at(ii - 1, jj) - at(ii + 1, jj), nz = at(ii, jj - 1) - at(ii, jj + 1), l = Math.hypot(nx, 2 * cell, nz); Nn[k] = nx / l; Nn[k + 1] = 2 * cell / l; Nn[k + 2] = nz / l;
        const dry = n.fbm(x / 1300, z / 1300 + 4, 3) * 0.5 + 0.5; c1.copy(pal.grass).lerp(pal.dry, clamp(dry * 1.3 - 0.2)); c1.lerp(pal.wood, clamp(wood(x, z, h) * 3.4));
        if (d.farms && h > 6 && l < 2 * cell * 1.03) { const fx = Math.floor((x + z * 0.24) / 190), fz = Math.floor((z - x * 0.24) / 150), v = Math.abs(Math.sin(fx * 12.98 + fz * 78.2) * 437.5) % 1; if (v < 0.72 && x > -3100) c1.lerp(_t.setHSL(0.09 + v * 0.17, 0.32 + v * 0.16, 0.36 + (v * 7 % 1) * 0.2), 0.75 * clamp(1 - wood(x, z, h) * 4)); }
        const f = near(x, z); if (f < 160) c1.lerp(d.city ? pal.town : pal.dirt, (d.city ? 0.62 : 0.3) * smooth(160, -60, f));
        if (map.rail) { map.nearRail(x, z, _o); c1.lerp(pal.dirt, 0.6 * smooth(70, 10, _o.railD)); }
        C[k] = c1.r; C[k + 1] = c1.g; C[k + 2] = c1.b;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(idx[0]); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push({ m, g, idx, c: g.boundingSphere.center.clone(), lod: 0, ci, cj, trees: [] });
    }
    this.plant(tex);
  }
  index(s) {
    const W = CH + 3, a = [0]; for (let i = 0; i <= CH; i += s) a.push(i + 1); a.push(W - 1); const I = [];
    for (let j = 0; j < a.length - 1; j++) for (let i = 0; i < a.length - 1; i++) { const p = a[j] * W + a[i], q = a[j] * W + a[i + 1], r = a[j + 1] * W + a[i], t = a[j + 1] * W + a[i + 1]; I.push(p, r, q, q, r, t); }
    return new THREE.BufferAttribute(new Uint16Array(I), 1);
  }

  plant(tex) {
    const map = this.map, d = map.def, r = rng(d.seed + 3), max = this.q.trees; if (!max) return;
    const geo = [conifer(), broadleaf()], mat = this.tMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.55 }), { key: 'tree', fOut: 'outgoingLight += diffuseColor.rgb * uSunCol * .035 * (1. - uNight);' });
    const flats = d.flats || [], cw = CH * map.cell; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const land = this.chunks.filter((c) => c.g.boundingSphere.center.y > -20), per = Math.min(420, Math.ceil(max / Math.max(1, land.length) * 1.5));
    for (const c of land) {
      const x0 = -HALF + c.ci * cw, z0 = -HALF + c.cj * cw, lists = [[], []];
      for (let t = 0; t < per * 5 && lists[0].length + lists[1].length < per ; t++) {
        const x = x0 + r() * cw, z = z0 + r() * cw, h = map.heightAt(x, z); if (h < 5) continue; const w = this.wood(x, z, h); if (r() > w * 4.6) continue; if (map.slopeAt(x, z) > 0.62) continue;
        if (flats.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + 40)) continue; if (map.rail) { map.nearRail(x, z, _o); if (_o.railD < 26) continue; }
        lists[d.alpine || h > 210 || r() < 0.3 ? 0 : 1].push([x, h, z]);
      }
      lists.forEach((l, k) => { if (!l.length) return; const im = new THREE.InstancedMesh(geo[k], mat, l.length); l.forEach(([x, h, z], i) => { const s = r.range(0.75, 1.5) * (k ? 1 : 1.25); M.compose(P.set(x, h - 0.6, z), Q.setFromAxisAngle(Y, r() * TAU), S.set(s, s * r.range(0.85, 1.3), s)); im.setMatrixAt(i, M); col.setHSL(k ? 0.17 + r() * 0.08 : 0.25 + r() * 0.06, 0.3, 0.2 + r() * 0.17); im.setColorAt(i, col); }); im.computeBoundingSphere(); im.matrixAutoUpdate = false; this.group.add(im); c.trees.push(im); });
    }
  }
  update(cam) {
    for (const c of this.chunks) {
      const d = Math.hypot(cam.position.x - c.c.x, (cam.position.y - c.c.y) * 0.7, cam.position.z - c.c.z), l = d < 1500 * this.q.lod ? 0 : d < 3000 * this.q.lod ? 1 : d < 5600 * this.q.lod ? 2 : 3;
      if (l !== c.lod) { c.lod = l; c.g.setIndex(c.idx[l]); }
      for (const t of c.trees) t.visible = d < this.q.treeDist;
    }
  }
  dispose() { for (const c of this.chunks) { c.g.dispose(); for (const t of c.trees) t.dispose(); } this.mat.dispose(); this.tMat?.dispose(); }
}
const _o = { railD: 0, railH: 0 }, _t = new THREE.Color();

function geoFrom(P, C, I) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
/** Trees come in small stands, which reads as forest for a fraction of the cost. */
function conifer() {
  const P = [], C = [], I = [], r = rng(6), n = 5;
  const cone = (x, y, z, q, h, k) => { const b = P.length / 3; P.push(x, y + h, z); C.push(0.6 * k, 0.66 * k, 0.42 * k); for (let i = 0; i < n; i++) { const a = i / n * TAU + x; P.push(x + Math.cos(a) * q, y, z + Math.sin(a) * q); C.push(0.2 * k, 0.24 * k, 0.15 * k); } for (let i = 0; i < n; i++) I.push(b, b + 1 + (i + 1) % n, b + 1 + i); };
  for (let i = 0; i < 7; i++) { const a = i * 2.4, d = i ? 5 + i * 1.7 : 0, s = 0.75 + r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, k = 0.8 + r() * 0.35; cone(x, 0.4, z, 3.4 * s, 7.4 * s, k * 0.85); cone(x, 4.6 * s, z, 2.3 * s, 7.6 * s, k * 1.1); }
  return geoFrom(P, C, I);
}
function broadleaf() {
  const P = [], C = [], I = [], r = rng(4), ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (let t = 0; t < 7; t++) { const a = t * 2.4, d = t ? 5.5 + t * 1.8 : 0, s = 3.1 + r() * 1.9, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = s * 0.85, m = new Map();
    for (let i = 0; i < ico.count; i++) { const k = `${ico.getX(i).toFixed(2)},${ico.getY(i).toFixed(2)},${ico.getZ(i).toFixed(2)}`; if (!m.has(k)) { m.set(k, P.length / 3); const j = s * (0.8 + r() * 0.45); P.push(cx + ico.getX(i) * j, cy + ico.getY(i) * j * 0.85, cz + ico.getZ(i) * j); const l = 0.26 + 0.52 * clamp((ico.getY(i) + 1) / 2) + r() * 0.14; C.push(l * 0.9, l, l * 0.52); } I.push(m.get(k)); } }
  return geoFrom(P, C, I);
}
