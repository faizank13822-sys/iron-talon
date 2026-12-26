import * as THREE from 'three';

/** One set of light and air settings shared by every shader in the game. */
export const atmos = {
  uSunDir: { value: new THREE.Vector3(0.3, 0.3, -1).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
  uZenith: { value: new THREE.Color(0x4a6f9c) },
  uHorizon: { value: new THREE.Color(0xe9b98c) },
  uHaze: { value: new THREE.Color(0xffc78e) },
  uGround: { value: new THREE.Color(0x4c5d6b) },
  uCloudCol: { value: new THREE.Color(1, 1, 1) },
  uCloudDark: { value: new THREE.Color(0.4, 0.4, 0.5) },
  uFog: { value: 0.0001 },
  uCam: { value: new THREE.Vector3() },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uFlash: { value: 0 },
  uStars: { value: 0 },
};

export const ATMOS_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uHaze; uniform vec3 uGround;
uniform float uFog; uniform vec3 uCam; uniform float uTime; uniform float uNight; uniform float uFlash;
vec3 skyBase(vec3 d){
  float h = clamp(d.y, 0., 1.);
  vec3 c = mix(uHorizon, uZenith, pow(h, .46));
  float s = max(dot(d, uSunDir), 0.);
  float low = pow(1. - h, 5.);
  c = mix(c, uHaze, low * (.18 + .82 * s * s * s) * .85);
  c += uSunCol * (pow(s, 7.) * .13 + pow(s, 48.) * .22) * (1. - uNight * .6);
  c = mix(c, uGround, smoothstep(.0, -.22, d.y));
  return c + vec3(.55, .62, .8) * uFlash * (.35 + .65 * h);
}
float airDepth(vec3 v, float dist){
  float b = v.y / 1100.;
  float f = abs(b) < .002 ? 1. : (1. - exp(-b)) / b;
  return uFog * dist * exp(-max(uCam.y, 0.) / 1100.) * f;
}
vec3 applyAir(vec3 col, vec3 wp, float k){
  vec3 v = wp - uCam; float dist = max(length(v), .001); vec3 d = v / dist;
  float a = 1. - exp(-airDepth(v, dist) * k);
  return mix(col, skyBase(vec3(d.x, abs(d.y) * .6 + .015, d.z)), a);
}
`;

/** Load a time-of-day preset into the shared uniforms. */
export function setAtmos(env) {
  const a = atmos;
  a.uSunDir.value.copy(env.sun);
  a.uSunCol.value.setRGB(...env.sunCol).multiplyScalar(env.night ? 0.5 : 1);
  a.uZenith.value.set(env.zenith); a.uHorizon.value.set(env.horizon); a.uHaze.value.set(env.haze); a.uGround.value.set(env.ground);
  a.uCloudCol.value.set(env.cloudCol); a.uCloudDark.value.set(env.cloudDark);
  a.uFog.value = env.fog; a.uNight.value = env.night ? 1 : 0; a.uStars.value = env.stars || 0; a.uFlash.value = 0;
}

/**
 * Hooks a standard material into our air. Also keeps reflections below the
 * bloom threshold, so only things that truly emit light can glow.
 */
export function patch(mat, o = {}) {
  mat.fog = false;
  const extra = o.uniforms || {};
  mat.userData.u = extra;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, atmos, extra);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${o.vPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vMain || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wp_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n wp_ = instanceMatrix * wp_;\n#endif\n vWP = (modelMatrix * wp_).xyz;\n${o.vEnd || ''}`);
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${ATMOS_GLSL}\n${o.fPars || ''}`)
      .replace('#include <fog_fragment>', `if(!(gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < 4e4)) gl_FragColor.rgb = vec3(.1); gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vWP, ${(o.air ?? 1).toFixed(2)});`)
      .replace('#include <opaque_fragment>', `${o.fOut || ''}\n outgoingLight = min(outgoingLight - totalEmissiveRadiance, vec3(1.25)) + totalEmissiveRadiance;\n#include <opaque_fragment>`);
    if (o.fMap) f = f.replace('#include <map_fragment>', o.fMap);
    if (o.fColor) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${o.fColor}`);
    if (o.fRough) f = f.replace('#include <roughnessmap_fragment>', o.fRough);
    if (o.fMetal) f = f.replace('#include <metalnessmap_fragment>', o.fMetal);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', o.fNormal);
    if (o.fEmis) f = f.replace('#include <emissivemap_fragment>', o.fEmis);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => o.key || 'air';
  return mat;
}

/** Bends a normal by a tangent-space offset using screen derivatives, so no tangents are needed. */
export const BEND_GLSL = /* glsl */`
vec3 bendNormal(vec3 N, vec3 P, vec2 uv, vec2 n, float k){
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)); float sc = d <= 1e-20 ? 0. : inversesqrt(d);
  vec3 r = N + (T * n.x + B * n.y) * sc * k; return dot(r, r) > 1e-6 ? normalize(r) : N;
}
`;
