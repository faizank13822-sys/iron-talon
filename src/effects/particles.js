import * as THREE from 'three';
import { atmos, ATMOS_GLSL } from '../world/atmosphere.js';

export const K = { SMOKE: 0, FIRE: 1, SPARK: 2, GLOW: 3, SPLASH: 4, CHIP: 5 };

/**
 * Pooled particles that live entirely on the GPU. The CPU only writes a
 * particle once, at birth. The shader works out where it is from its age.
 */
export class Particles {
  constructor(cap, tex) {
    this.cap = cap; this.head = 0; this.lo = cap; this.hi = -1; this.wrapped = false;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['aP', 'aV', 'aS', 'aC', 'aD'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.at[0].array.fill(-999); g.instanceCount = cap;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...atmos, tP: { value: tex.puffs } },
      vertexShader: `${ATMOS_GLSL} attribute vec4 aP, aV, aS, aC, aD; varying vec2 vU, vQ; varying vec4 vC; varying vec4 vI; varying vec3 vP; varying vec2 vR;
        void main(){
          float age = uTime - aP.w, k = age / aV.w; vI = vec4(k, aD.z, aD.w, 0.); vC = aC; vQ = position.xy; vR = vec2(1., 0.);
          if(age < 0. || k >= 1.){ gl_Position = vec4(0., 0., -9., 1.); return; }
          float dr = max(aD.x, .001); vec3 p = aP.xyz + aV.xyz * (1. - exp(-dr * age)) / dr; p.y += .5 * aD.y * age * age; if(aD.z < 1.5) p.xz += vec2(3.2, 1.4) * age * min(1., k * 2.);
          float s = mix(aS.x, aS.y, 1. - (1. - k) * (1. - k)); vec4 mv = viewMatrix * vec4(p, 1.); vP = p; float d = length(mv.xyz);
          if(aD.z > 1.5 && aD.z < 2.5){ vec3 v = aV.xyz * exp(-dr * age) + vec3(0., aD.y * age, 0.); vec3 vv = (viewMatrix * vec4(v, 0.)).xyz; vec2 dir = length(vv.xy) > .01 ? normalize(vv.xy) : vec2(1., 0.); mv.xy += dir * position.x * (s + length(vv.xy) * .022) + vec2(-dir.y, dir.x) * position.y * max(s * .35, d * .0011); vU = position.xy * .5 + .5; }
          else { float a = aS.z + aS.w * age; vec2 cs = vec2(cos(a), sin(a)); vR = cs; if(aD.z > 4.5) s = max(s, d * .0012); if(aD.z > 2.5 && aD.z < 3.5 && s > 5.){ float f = clamp(1. - s * .8 / d, .25, 1.); mv.xyz *= f; s *= f; } mv.xy += mat2(cs.x, cs.y, -cs.y, cs.x) * position.xy * s; vU = position.xy * .5 + .5; }
          vI.w = smoothstep(s * .25, s * 1.3, d); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `${ATMOS_GLSL} uniform sampler2D tP; varying vec2 vU, vQ; varying vec4 vC; varying vec4 vI; varying vec3 vP; varying vec2 vR;
        void main(){
          float k = vI.x; int kind = int(vI.y + .5); float f = vI.z; vec3 col; float a;
          if(kind == 2){ float g = max(0., 1. - abs(vQ.y)) * max(0., 1. - vQ.x * vQ.x); col = vC.rgb * g * (1. - k) * vC.a; gl_FragColor = vec4(col, 0.); return; }
          if(kind == 3){ float r = length(vQ); float g = exp(-r * r * 5.) - .0067; col = vC.rgb * max(g, 0.) * (1. - k) * (1. - k) * vC.a; gl_FragColor = vec4(col, 0.); return; }
          if(kind == 5){ gl_FragColor = vec4(applyAir(vC.rgb * (.5 + .5 * fract(k * 23.)), vP, 1.), 1.) * smoothstep(1., .8, k); return; }
          vec4 t = texture2D(tP, vec2(mod(f, 4.), floor(f / 4.)) * vec2(.25, .5) + clamp(vU, .004, .996) * vec2(.25, .5)); a = t.a;
          vec2 n = (t.rg * 2. - 1.); n = mat2(vR.x, vR.y, -vR.y, vR.x) * n; vec3 N = normalize(vec3(n + vQ * .4, .7)); vec3 L = (viewMatrix * vec4(uSunDir, 0.)).xyz; float lit = clamp(dot(N, L) * .55 + .5, 0., 1.);
          vec3 amb = (mix(uHorizon, uZenith, .5) * .6 + .05) * (.7 + .4 * N.y), sun = uSunCol * (.12 + lit * lit * 1.35) * (1. - uNight * .55); float fade = smoothstep(0., .08, k) * pow(1. - k, 1.35);
          if(kind == 1){
            // Hot core, orange body, then soot. Blended over itself so a stack of puffs keeps its shape instead of burning to white.
            float heat = clamp(t.b * 1.35 + .3 - k * 1.9, 0., 1.); vec3 fire = mix(vec3(1.5, .2, .025), vec3(3.5, 1.7, .5), heat * heat) * heat * 1.5; vec3 sm = vC.rgb * (amb + sun * .8) + fire * .0; a = clamp(a * fade * vC.a * 1.5, 0., 1.);
            col = applyAir(sm, vP, 1.) * a * (1. - heat * .8) + fire * a; gl_FragColor = vec4(col * vI.w, a * vI.w * mix(1., .82, heat)); return; }
          a = clamp(a * fade * vC.a * 1.4, 0., 1.) * vI.w; if(a < .004) discard; a *= smoothstep(-1.2, 1.6, vP.y);
          col = applyAir(vC.rgb * (amb + sun), vP, .9); gl_FragColor = vec4(col * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
  }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, drag = 1, grav = 0, spin = 0, frame = Math.random() * 8 | 0, t = atmos.uTime.value) {
    const i = this.head, j = i * 4, [P, V, S, C, D] = this.at.map((q) => q.array); this.head = (i + 1) % this.cap; if (this.head === 0) this.wrapped = true;
    P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = t; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; V[j + 3] = life;
    S[j] = s0; S[j + 1] = s1; S[j + 2] = Math.random() * 6.28; S[j + 3] = spin; C[j] = r; C[j + 1] = g; C[j + 2] = b; C[j + 3] = a; D[j] = drag; D[j + 1] = grav; D[j + 2] = kind; D[j + 3] = frame;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  flush() {
    if (this.hi < 0) return;
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; }
    this.lo = this.cap; this.hi = -1;
  }
  clear() { this.at[0].array.fill(-999); for (const a of this.at) { a.clearUpdateRanges(); a.needsUpdate = true; } this.lo = this.cap; this.hi = -1; }
}

/** Bullets drawn as glowing streaks, straight from the gun pool. */
export class Tracers {
  constructor(n) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.v = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.p.setUsage(THREE.DynamicDrawUsage); this.v.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.p); g.setAttribute('aV', this.v);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: atmos,
      vertexShader: `attribute vec4 aP; attribute vec3 aV; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy; float c = floor(aP.w); vC = c < .5 ? vec3(4.6, 2.5, .7) : c < 1.5 ? vec3(6., 4.4, 2.2) : c < 2.5 ? vec3(5.2, .95, .35) : c < 3.5 ? vec3(6., 1.7, .7) : vec3(4.4, 1.35, .5);
        float big = c > .5 && c < 1.5 || c > 2.5 && c < 3.5 ? 1.7 : 1.; vec3 tail = aP.xyz - aV / max(length(aV), .01) * (c > .5 && c < 1.5 ? 13. : 17.) * position.x; vec4 a = viewMatrix * vec4(tail, 1.); vec4 b = viewMatrix * vec4(aP.xyz, 1.); vec2 d = (viewMatrix * vec4(aV, 0.)).xy; d = length(d) > .001 ? normalize(d) : vec2(1., 0.); float w = max(.11 * big, -a.z * .00135 * big); a.xy += vec2(-d.y, d.x) * position.y * w; gl_Position = projectionMatrix * a; if(-b.z < 3.) gl_Position = vec4(0., 0., -9., 1.); }`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float x = clamp(1. - vQ.x, 0., 1.), g = max(0., 1. - vQ.y * vQ.y) * pow(x, 1.4); gl_FragColor = vec4(mix(vC, vec3(7., 6., 4.4), pow(x, 6.) * .5) * g, 1.); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
  }
  sync(guns) {
    let c = 0; const P = this.p.array, V = this.v.array; for (let i = 0; i < guns.n; i++) { if (guns.life[i] <= 0) continue; const j = i * 3, q = c * 4, r = c * 3; P[q] = guns.pos[j]; P[q + 1] = guns.pos[j + 1]; P[q + 2] = guns.pos[j + 2]; P[q + 3] = guns.kind[i].color + 0.1; V[r] = guns.vel[j]; V[r + 1] = guns.vel[j + 1]; V[r + 2] = guns.vel[j + 2]; c++; }
    this.mesh.geometry.instanceCount = c; this.mesh.visible = c > 0; if (!c) return; for (const [a, s] of [[this.p, 4], [this.v, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * s); a.needsUpdate = true; }
  }
}

/** Marks on the ground and sea: craters, scorch, foam rings, shock rings. */
export const D = { CRATER: 0, SCORCH: 1, RING: 2, FOAM: 3 };
export class Decals {
  constructor(n, tex) {
    this.n = n; this.i = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-9), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.setAttribute('aN', this.c);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...atmos, tNoise: { value: tex.noise } },
      vertexShader: `${ATMOS_GLSL} attribute vec4 aA, aB; attribute vec3 aN; varying vec2 vQ; varying vec4 vB; varying vec3 vP; void main(){ float k = (uTime - aB.x) / aB.y; vB = vec4(k, aB.z, aB.w, 0.); vQ = position.xz; float s = aA.w * (aB.z > 1.5 ? mix(.15, 1., 1. - pow(1. - clamp(k, 0., 1.), 3.)) : 1.); vec3 n = normalize(aN), t = normalize(cross(n, vec3(0., 0., 1.))), b = cross(t, n); vP = aA.xyz + (t * position.x + b * position.z) * s + n * (aB.z > 1.5 ? .6 : .35); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z -= .00012 * gl_Position.w; if(k < 0. || k > 1.) gl_Position = vec4(0., 0., -9., 1.); }`,
      fragmentShader: `${ATMOS_GLSL} uniform sampler2D tNoise; varying vec2 vQ; varying vec4 vB; varying vec3 vP; void main(){ float r = length(vQ), n = texture2D(tNoise, vP.xz * .05 + vB.z).r, k = vB.x; vec3 c; float a; float e = r + (n - .5) * .5;
        if(vB.y < .5){ float in_ = smoothstep(.55, .3, e), lip = smoothstep(.75, .55, e) - in_; c = mix(vec3(.2, .16, .12), vec3(.035, .03, .026), in_) + lip * .05; a = smoothstep(1., .5, e) * .95; }
        else if(vB.y < 1.5){ c = vec3(.03, .027, .024); a = smoothstep(1., .25, e) * .85; }
        else if(vB.y < 2.5){ c = (uHorizon + .3) * .8; a = smoothstep(.72, .92, r) * smoothstep(1., .94, r) * (1. - k) * .6; }
        else { c = uHorizon * .6 + uSunCol * .3; a = (smoothstep(.55, .9, e) * smoothstep(1., .9, r) + smoothstep(.7, .0, e) * .6 * smoothstep(.45, .7, n)) * (1. - k) * (1. - k) * .95; c *= 1. - uNight * .6; }
        gl_FragColor = vec4(applyAir(c, vP, 1.), a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -20;
  }
  add(type, x, y, z, s, life, nx = 0, ny = 1, nz = 0) { const i = this.i, j = i * 4; this.i = (i + 1) % this.n; const A = this.a.array, B = this.b.array, C = this.c.array; A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + 3] = s; B[j] = atmos.uTime.value; B[j + 1] = life; B[j + 2] = type; B[j + 3] = Math.random() * 9; C[i * 3] = nx; C[i * 3 + 1] = ny; C[i * 3 + 2] = nz; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
  clear() { this.b.array.fill(-9); this.b.needsUpdate = true; }
}

/** Thin vapour ribbons off the wingtips in hard turns. */
export class Ribbons {
  constructor(n, len) {
    this.n = n; this.len = len; const V = n * len * 2, g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3); this.al = new THREE.BufferAttribute(new Float32Array(V), 1); this.pos.setUsage(THREE.DynamicDrawUsage); this.al.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aA', this.al);
    const I = []; for (let r = 0; r < n; r++) for (let i = 0; i < len - 1; i++) { const a = (r * len + i) * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setIndex(I);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: atmos, vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vA; uniform vec3 uHorizon; uniform float uNight; void main(){ gl_FragColor = vec4((uHorizon * .5 + .5) * (1. - uNight * .6), vA); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.lines = Array.from({ length: n }, () => ({ pts: [], key: null }));
  }
  get(key) { let l = this.lines.find((q) => q.key === key); if (!l) { l = this.lines.find((q) => q.key === null || q.idle > 1.5); if (l) { l.key = key; l.pts = []; l.idle = 0; } } return l; }
  push(key, x, y, z, a, dt) { const l = this.get(key); if (!l) return; l.idle = a > 0.01 ? 0 : (l.idle || 0) + dt; l.pts.unshift([x, y, z, a]); if (l.pts.length > this.len) l.pts.pop(); }
  update(cam) {
    const P = this.pos.array, A = this.al.array; this.lines.forEach((l, r) => { const n = l.pts.length; for (let i = 0; i < this.len; i++) { const j = (r * this.len + i) * 2, q = l.pts[Math.min(i, n - 1)]; if (!q || n < 2 || l.key === null) { A[j] = A[j + 1] = 0; continue; } const w = 0.035 + i * 0.008; P[j * 3] = q[0]; P[j * 3 + 1] = q[1] + w; P[j * 3 + 2] = q[2]; P[j * 3 + 3] = q[0]; P[j * 3 + 4] = q[1] - w; P[j * 3 + 5] = q[2]; const a = i >= n ? 0 : q[3] * (1 - i / this.len) * 0.3; A[j] = a; A[j + 1] = a; } }); this.pos.needsUpdate = this.al.needsUpdate = true;
  }
  clear() { for (const l of this.lines) { l.key = null; l.pts = []; } }
}
