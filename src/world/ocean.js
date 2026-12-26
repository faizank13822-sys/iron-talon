import * as THREE from 'three';
import { atmos, ATMOS_GLSL } from './atmosphere.js';
import { HALF, N } from './maps.js';

/**
 * Reflective sea. A camera-centred grid carries real swell close by, and
 * tiled wave normals carry the detail to the horizon. The mirror pass adds
 * ships and islands on High.
 */
export class Ocean {
  constructor(tex) {
    this.mirror = { value: null }; this.u = {
      ...atmos, tWave: { value: tex.waves }, tNoise: { value: tex.noise }, tH: { value: null }, uWater: { value: new THREE.Color(0x123a4c) }, uChop: { value: 1 }, tMir: { value: null }, uMir: { value: 0 }, uMirM: { value: new THREE.Matrix4() }, uOff: { value: new THREE.Vector2() },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `${ATMOS_GLSL}
        uniform vec2 uOff; uniform float uChop; uniform mat4 uMirM; varying vec3 vP; varying float vH; varying vec4 vM;
        vec3 wave(vec2 p, vec2 d, float l, float a, float s){ float k = 6.2832 / l, f = k * (dot(d, p) - s * uTime); return vec3(d.x * a * .7 * cos(f), a * sin(f), d.y * a * .7 * cos(f)); }
        void main(){
          vec3 p = position; p.xz += uOff; float dist = length(p.xz - uCam.xz); float k = uChop * smoothstep(1500., 60., dist);
          vec3 w = wave(p.xz, vec2(.82, .57), 74., .55, 9.) + wave(p.xz, vec2(-.35, .94), 41., .34, 7.) + wave(p.xz, vec2(.98, -.2), 23., .2, 5.2);
          p += w * k; vH = w.y * k; vP = p; vM = uMirM * vec4(p.x, 0., p.z, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `${ATMOS_GLSL}
        uniform sampler2D tWave, tNoise, tH, tMir; uniform vec3 uWater; uniform float uChop, uMir; varying vec3 vP; varying float vH; varying vec4 vM;
        void main(){
          vec3 V = uCam - vP; float dist = length(V); V /= dist; vec2 q = vP.xz;
          vec4 a = texture2D(tWave, q * .021 + uTime * vec2(.011, .007)), b = texture2D(tWave, q.yx * .0063 - uTime * vec2(.0035, .0052)), c = texture2D(tWave, q * .00137 + uTime * vec2(.0009, -.0007));
          vec4 e = texture2D(tWave, q * .083 + uTime * vec2(-.03, .021));
          float f0 = exp(-dist * .0016), f1 = exp(-dist * .00035), f2 = exp(-dist * .0085);
          vec2 n = (a.rg * 2. - 1.) * (.18 + .34 * f0) + (b.rg * 2. - 1.) * (.2 + .3 * f1) + (c.rg * 2. - 1.) * .3 + (e.rg * 2. - 1.) * .36 * f2;
          n *= .43 * mix(.8, 1.25, uChop * .6); vec3 Nn = normalize(vec3(n.x, 1., n.y));
          float fr = .02 + .98 * pow(1. - max(dot(Nn, V), 0.), 5.); fr = min(fr, .86);
          vec3 R = reflect(-V, Nn); R.y = abs(R.y) + .012; R = normalize(R);
          vec3 sky = skyBase(R) * (1. - uNight * .25);
          if(uMir > .5){ vec2 s = vM.xy / vM.w * .5 + .5 + n * vec2(.055, .11) * min(1., 220. / dist + .25); vec4 m = texture2D(tMir, clamp(s, .002, .998)); sky = mix(sky, m.rgb, m.a * .92); }
          // Depth from the map gives pale shallows and a surf line.
          vec2 huv = (q + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)} * ${((N - 1) / N).toFixed(6)} + ${(0.5 / N).toFixed(6)}; float land = texture2D(tH, huv).r; if(any(greaterThan(abs(q), vec2(${HALF.toFixed(1)})))) land = -30.; float depth = -land;
          float shal = smoothstep(17., 0., depth);
          vec3 deep = uWater * (.62 + .5 * max(uSunDir.y, 0.)) * (1. - uNight * .62); vec3 teal = mix(uWater * 1.9, vec3(.18, .42, .4), .55) * (.35 + .75 * max(dot(uSunCol, vec3(.33)), 0.)) * (1. - uNight * .85);
          float sss = pow(max(dot(V, -uSunDir) * .5 + .5, 0.), 3.) * max(vH * .5 + .4, 0.) * .32 * f1; vec3 body = mix(deep, teal, shal * .8) + teal * sss;
          vec3 col = mix(body, sky, fr);
          // Sun glitter: many small mirrors, wide near the horizon.
          vec3 H = normalize(V + uSunDir); float nh = max(dot(normalize(vec3(n.x * 1.5, 1., n.y * 1.5)), H), 0.); float gl = pow(nh, 420.) * 3.6 + pow(nh, 70.) * .34; float spk = smoothstep(.5, .95, e.a * .6 + a.a * .5); col += uSunCol * gl * (.45 + spk * 1.1) * smoothstep(-.02, .08, uSunDir.y) * (1. - uNight * .5);
          // Foam: whitecaps where waves steepen, and surf at the shore.
          float cap = smoothstep(.6, 1., a.b * .62 + b.b * .55 - (1. - uChop * .42) * .34 + vH * .22) * (.2 + .8 * f1) * smoothstep(.25, .75, e.b * .8 + a.a * .45); float surf = smoothstep(5.5, .2, depth + sin(uTime * .7 + b.a * 9.) * 1.5) * smoothstep(.24, .66, a.b * .6 + e.b * .4 + .16); float foam = clamp(cap * .42 * uChop + surf * .9, 0., 1.);
          vec3 fc = (uHorizon * .55 + uSunCol * max(uSunDir.y + .18, .12) * .95) * (1. - uNight * .62); col = mix(col, fc, foam);
          col = min(col, vec3(1.3)); col = applyAir(col, vP, 1.); gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(this.grid(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -50;
  }
  /** Rings that grow with distance: fine near the camera, cheap at the horizon. */
  grid() {
    const P = [], I = [], seg = 96, R = [0]; let r = 5; while (r < 30000) { R.push(r); r *= r < 900 ? 1.09 : 1.5; }
    for (const q of R) for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a) * q, 0, Math.sin(a) * q); }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; I.push(a, b, d, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
  }
  load(map, env) {
    this.hTex?.dispose(); const t = this.hTex = new THREE.DataTexture(map.h, N, N, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.u.tH.value = t; this.u.uWater.value.set(env.water); this.u.uChop.value = env.chop || 1;
  }
  update(cam) { this.u.uOff.value.set(Math.round(cam.position.x / 4) * 4, Math.round(cam.position.z / 4) * 4); }

  /** Draw what stands on the water upside down into a small texture. */
  reflect(renderer, scene, cam, hide, size) {
    if (!size || cam.position.y > 420) { this.u.uMir.value = 0; return; }
    if (!this.rt || this.rt.width !== size) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(size, size >> 1, { type: THREE.HalfFloatType }); this.vcam = new THREE.PerspectiveCamera(); }
    const v = this.vcam; v.copy(cam, false); v.position.y = -cam.position.y; const e = this.e ||= new THREE.Euler(); e.setFromQuaternion(cam.quaternion, 'YXZ'); e.x = -e.x; e.z = -e.z; v.quaternion.setFromEuler(e); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    this.u.uMirM.value.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    const was = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); this.mesh.visible = false;
    const clip = this.clip ||= [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.4)]; renderer.clippingPlanes = clip; const cc = renderer.getClearColor(this.cc ||= new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.clear(); const cy = atmos.uCam.value.y; atmos.uCam.value.y = -cy; renderer.render(scene, v); atmos.uCam.value.y = cy;
    renderer.clippingPlanes = []; renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = sh; hide.forEach((o, i) => (o.visible = was[i])); this.mesh.visible = true; this.u.tMir.value = this.rt.texture; this.u.uMir.value = 1;
  }
}

/** White water behind and around a hull. */
export function wakeMesh(L, B, tex) {
  const g = new THREE.PlaneGeometry(1, 1, 2, 18); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; const len = L * 3.1;
  for (let i = 0; i < p.count; i++) { const t = p.getZ(i) + 0.5, s = Math.sign(p.getX(i)); const z = -L * 0.56 + t * len; const w = t < 0.06 ? 0.7 : t < 0.34 ? 1.35 : 1.35 + (t - 0.34) * 4.2; p.setXYZ(i, s * B * 0.62 * w, 0, z); uv.setXY(i, s * 0.5 + 0.5, t); }
  const u = { ...atmos, tWave: { value: tex.waves }, tNoise: { value: tex.noise }, uSpd: { value: 0 }, uLen: { value: len }, uHull: { value: L / len } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); w.y = .7; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z -= .00006 * gl_Position.w; }',
    fragmentShader: `${ATMOS_GLSL} varying vec2 vU; varying vec3 vP; uniform sampler2D tWave, tNoise; uniform float uSpd, uLen, uHull; void main(){ float x = abs(vU.x - .5) * 2., t = vU.y; float n = texture2D(tWave, vP.xz * .03 + vec2(0., uTime * .02)).b * .7 + texture2D(tWave, vP.xz * .09 - uTime * .03).b * .6; float past = smoothstep(uHull * .85, uHull * 1.05, t);
      float along = smoothstep(.54, .62, x) * smoothstep(.9, .64, x) * (1. - past), vee = smoothstep(.74, .9, x) * smoothstep(1., .92, x) * smoothstep(.02, .12, t), mid = smoothstep(.7, .0, x) * past;
      float a = (along * .95 + vee * .6 + mid) * uSpd * (1. - smoothstep(.2, 1., t)); a = clamp(a * smoothstep(.34, .98, n + a * .42) * 1.5, 0., 1.) + along * .22 * smoothstep(.5, .9, n) * (1. - uSpd); vec3 c = (uHorizon * .6 + uSunCol * max(uSunDir.y + .2, .12)) * (1. - uNight * .6); gl_FragColor = vec4(applyAir(min(c, vec3(1.2)), vP, 1.), clamp(a, 0., .92)); }` });
  const me = new THREE.Mesh(g, m); me.renderOrder = -40; me.frustumCulled = false; return me;
}
