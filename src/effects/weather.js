import * as THREE from 'three';
import { atmos, ATMOS_GLSL } from '../world/atmosphere.js';

/** Rain that wraps around the camera and leans with your speed. */
export class Rain {
  constructor(n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 3); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
    this.u = { ...atmos, uVel: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uK: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `${ATMOS_GLSL} attribute vec3 aS; uniform vec3 uVel, uOff; varying float vA; void main(){ vec3 B = vec3(46., 34., 46.); vec3 p = (fract(aS + uOff / B) - .5) * B; vec3 r = normalize(uVel) ; float l = min(length(uVel) * .021, 3.4); vec4 a = viewMatrix * vec4(uCam + p + r * l * position.y, 1.); vec2 d = (viewMatrix * vec4(r, 0.)).xy; d = length(d) > .02 ? normalize(d) : vec2(0., 1.); a.xy += vec2(-d.y, d.x) * position.x * .011; vA = smoothstep(23., 9., length(p)) * smoothstep(1., 3.5, length(p)) * (1. - position.y * .6); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `${ATMOS_GLSL} varying float vA; uniform float uK; void main(){ gl_FragColor = vec4((uHorizon * 1.5 + .06 + uFlash * .7) * vA * .75 * uK, 1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
  }
  update(dt, camVel) { this.u.uVel.value.set(4 - camVel.x, -24 - camVel.y, 2 - camVel.z).negate(); this.u.uOff.value.addScaledVector(this.v ||= new THREE.Vector3(), 0).add(this.v.set(4 - camVel.x, -24 - camVel.y, 2 - camVel.z).multiplyScalar(dt)); }
}

/** Searchlight or landing-lamp cone with soft edges. */
export function beamMesh(len, r0, r1) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 28, 1, true); g.translate(0, len / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...atmos, uK: { value: 1 }, uLen: { value: len } },
    vertexShader: 'varying vec3 vN, vV; varying float vT; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); vT = uv.y; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vT; uniform float uK; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.2) * pow(1. - vT, 1.7); gl_FragColor = vec4(vec3(.78, .88, 1.05) * (a * .5 + a * pow(1. - vT, 14.) * 4.) * uK, 1.); }' });
  const me = new THREE.Mesh(g, m); me.renderOrder = 15; me.frustumCulled = false; return me;
}

/** Smoke hoops for training and supply drops. */
export function hoopMesh(r, color, tex) {
  const g = new THREE.TorusGeometry(r, r * 0.075, 12, 64); const u = { ...atmos, tNoise: { value: tex.noise }, uC: { value: new THREE.Color(color) }, uA: { value: 1 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: `${ATMOS_GLSL} varying vec2 vU; varying vec3 vN, vV, vP; void main(){ vU = uv; vec3 q = position + normal * sin(uv.x * 40. + uTime * 1.7) * ${(r * 0.012).toFixed(2)}; vP = (modelMatrix * vec4(q, 1.)).xyz; vec4 p = modelViewMatrix * vec4(q, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `${ATMOS_GLSL} uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vU; varying vec3 vN, vV, vP; void main(){ float n = texture2D(tNoise, vU * vec2(7., 1.) + vec2(uTime * .03, uTime * .11)).r; float f = abs(dot(normalize(vN), normalize(vV))); float a = smoothstep(.0, .85, f) * smoothstep(.22, .75, n + f * .25) * uA; gl_FragColor = vec4(applyAir(min(uC * (.55 + n * .7), vec3(1.25)), vP, .7), a * .92); }` })); m.renderOrder = 14; return m;
}
