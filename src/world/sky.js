import * as THREE from 'three';
import { atmos, ATMOS_GLSL } from './atmosphere.js';

/** Sky dome: gradient, sun or moon, high thin cloud, stars. */
export class Sky {
  constructor(tex) {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...atmos, tNoise: { value: tex.noise }, uCirrus: { value: 0.5 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `${ATMOS_GLSL}
        varying vec3 vD; uniform sampler2D tNoise; uniform float uCirrus; uniform float uStars; uniform vec3 uCloudCol;
        float h21(vec2 p){ p = fract(p * vec2(233.34, 851.7)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        void main(){
          vec3 d = normalize(vD); vec3 c = skyBase(d);
          float s = dot(d, uSunDir);
          if(uNight < .5){ c += uSunCol * smoothstep(.99955, .99985, s) * 1.1; c += uSunCol * pow(max(s, 0.), 900.) * .5; }
          else {
            float m = smoothstep(.99925, .99945, s); float cr = texture2D(tNoise, d.xy * 9.).r; c += vec3(.75, .82, .95) * m * (.55 + cr * .5); c += vec3(.12, .17, .28) * pow(max(s, 0.), 60.);
            vec2 g = d.xz / (abs(d.y) + .35) * 70.; vec2 id = floor(g); float r = h21(id); float st = smoothstep(.985, 1., r) * smoothstep(.12, .0, length(fract(g) - .5)); c += st * uStars * smoothstep(0., .3, d.y);
          }
          if(d.y > .015){
            vec2 q = d.xz / (d.y + .12); float n = texture2D(tNoise, q * .035 + uTime * .00012).a; float n2 = texture2D(tNoise, q * vec2(.16, .05) + n * .12).a;
            float k = smoothstep(.5, .82, n * .62 + n2 * .5) * uCirrus * smoothstep(.015, .22, d.y);
            c = mix(c, uCloudCol * (.72 + .5 * pow(max(s, 0.), 3.)) , k * .55 * (1. - uNight * .75));
          }
          gl_FragColor = vec4(min(c, vec3(1.28)), 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -100;
  }
  /** Reflections for metal and glass, baked from this sky. */
  bake(renderer) {
    const s = new THREE.Scene(); const m = new THREE.Mesh(this.mesh.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: atmos, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 50., 1.); }', fragmentShader: `${ATMOS_GLSL} varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, .55); c += uSunCol * smoothstep(.985, .998, dot(d, uSunDir)) * 5. * (1. - uNight); gl_FragColor = vec4(c, 1.); }` }));
    s.add(m); const g = new THREE.PMREMGenerator(renderer); const rt = g.fromScene(s, 0.02, 0.1, 200); g.dispose(); m.material.dispose(); this.env?.dispose(); this.env = rt; return rt.texture;
  }
}
