import * as THREE from 'three';
import { atmos, ATMOS_GLSL } from './atmosphere.js';
import { rng, TAU } from '../core/math.js';

/** Lit puffs clustered into clouds. The layout comes from CloudField, so what you see is where you can hide. */
export class CloudView {
  constructor(field, tex, per) {
    const items = []; 
    for (const c of field.list) { const r = rng(c.seed); for (const b of c.blobs) for (let i = 0; i < per; i++) { const a = r() * TAU, e = Math.acos(r() * 2 - 1), k = b.r * (i ? 0.62 : 0.1); const x = b.x + Math.cos(a) * Math.sin(e) * k, y = b.y + Math.cos(e) * k * 0.55, z = b.z + Math.sin(a) * Math.sin(e) * k; items.push({ x: c.pos.x + x, y: c.pos.y + y, z: c.pos.z + z, s: b.r * r.range(1.5, 2.1) * (per < 3 ? 1.25 : 1), rot: r() * TAU, v: r.int(0, 7), up: (y / c.ry + 0.6) / 1.7, ox: x / c.rx, oz: z / c.rz }); } }
    const n = this.n = items.length; this.items = items; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = n;
    this.order = new Uint32Array(n).map((_, i) => i); this.key = new Float32Array(n); this.t = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...atmos, tP: { value: tex.puffs } },
      vertexShader: `${ATMOS_GLSL} attribute vec4 aA; attribute vec4 aB; varying vec2 vU, vC; varying vec3 vP; varying vec4 vS; varying float vA; varying vec2 vR;
        void main(){ vec3 c = aA.xyz; vec4 mv = viewMatrix * vec4(c, 1.); float d = -mv.z; float s = aA.w; vA = smoothstep(s * .12, s * 1.15, length(mv.xyz)) * smoothstep(9500., 7000., d); float cs = cos(aB.x), sn = sin(aB.x); vec2 q = mat2(cs, sn, -sn, cs) * position.xy; vR = vec2(cs, sn); mv.xy += position.xy * s; vC = position.xy;
          vU = q * .5 + .5; float v = aB.y; vS = vec4(mod(v, 4.) * .25, floor(v / 4.) * .5, aB.z, aB.w); vP = c + (inverse(viewMatrix) * vec4(position.xy * s, 0., 0.)).xyz; gl_Position = projectionMatrix * mv; if(vA < .004) gl_Position = vec4(0., 0., -9., 1.); }`,
      fragmentShader: `${ATMOS_GLSL} uniform sampler2D tP; uniform vec3 uCloudCol, uCloudDark; varying vec2 vU, vC, vR; varying vec3 vP; varying vec4 vS; varying float vA;
        void main(){ vec4 t = texture2D(tP, vS.xy + clamp(vU, .004, .996) * vec2(.25, .5)); float a = t.a * vA; if(a < .01) discard; vec2 n = t.rg * 2. - 1.; n = mat2(vR.x, -vR.y, vR.y, vR.x) * n; vec3 N = normalize(vec3(n * 1.1 + vC * .55, .62)); vec3 L = (viewMatrix * vec4(uSunDir, 0.)).xyz;
          float lit = clamp(dot(N, L) * .5 + .5, 0., 1.); lit = mix(lit, 1., .1); float sh = clamp(vS.z * .75 + vS.w * .5 + .12, 0., 1.); vec3 d = normalize(vP - uCam); float s = max(dot(d, uSunDir), 0.);
          vec3 c = mix(uCloudDark, uCloudCol, lit * (.35 + sh * .75)); c += uSunCol * (pow(s, 5.) * .5 * (1. - t.a * .75) + pow(lit, 3.) * sh * .22); c = mix(c, uHaze * .9, .12) + vec3(.6, .66, .85) * uFlash * .8;
          c = applyAir(min(c, vec3(1.22)), vP, .85); gl_FragColor = vec4(c * a, a) * .97; }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.sort(new THREE.Vector3(), true);
  }
  /** Draw order from far to near, refreshed a few times a second. */
  sort(p, force) {
    if (!force && this.t++ % 14) return; const it = this.items, k = this.key, s = atmos.uSunDir.value;
    for (let i = 0; i < this.n; i++) { const q = it[i]; k[i] = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; }
    this.order.sort((a, b) => k[b] - k[a]); const A = this.a.array, B = this.b.array;
    for (let i = 0; i < this.n; i++) { const q = it[this.order[i]], j = i * 4; A[j] = q.x; A[j + 1] = q.y; A[j + 2] = q.z; A[j + 3] = q.s; B[j] = q.rot; B[j + 1] = q.v; B[j + 2] = q.up; B[j + 3] = (q.ox * s.x + q.oz * s.z) * 0.8; }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
