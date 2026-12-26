import * as THREE from 'three';
import { atmos } from '../world/atmosphere.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const qScene = new THREE.Scene(); qScene.add(quad); const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
export function blit(r, m, rt, layer) { quad.material = m; r.setRenderTarget(rt, layer); r.render(qScene, qCam); }

/** Film pipeline: bloom from real light sources, sun shafts, tone mapping, grade, grain. */
export class Post {
  constructor(renderer, tex) {
    this.r = renderer; this.opts = { samples: 4, bloom: 5, shafts: true };
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.bright = mat('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); float w = 0.; for(int i = 0; i < 4; i++){ vec2 o = vec2(i == 0 || i == 2 ? -.5 : .5, i < 2 ? -.5 : .5); vec3 s = texture2D(t, vUv + o * px).rgb; if(!(s.r + s.g + s.b < 4e4)) s = vec3(0.); float l = max(s.r, max(s.g, s.b)); float k = max(l - 1.32, 0.) / max(l, .001); s = min(s * k, vec3(9.)); float q = 1. / (1. + l * .35); c += s * q; w += q; } gl_FragColor = vec4(c / w, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.down = mat('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.; c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv - vec2(px.x, -px.y)).rgb; gl_FragColor = vec4(c / 8., 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = mat('varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.); c += texture2D(t, vUv + vec2(-2., 0.) * px).rgb + texture2D(t, vUv + vec2(2., 0.) * px).rgb + texture2D(t, vUv + vec2(0., 2.) * px).rgb + texture2D(t, vUv + vec2(0., -2.) * px).rgb; c += 2. * (texture2D(t, vUv + vec2(-1., 1.) * px).rgb + texture2D(t, vUv + vec2(1., 1.) * px).rgb + texture2D(t, vUv + vec2(1., -1.) * px).rgb + texture2D(t, vUv + vec2(-1., -1.) * px).rgb); gl_FragColor = vec4(c / 12. * k + texture2D(b, vUv).rgb, 1.); }', { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.9 } });
    this.mask = mat('varying vec2 vUv; uniform sampler2D t; uniform vec2 s; uniform float asp; void main(){ vec3 c = texture2D(t, vUv).rgb; if(!(c.r + c.g + c.b < 4e4)) c = vec3(0.); float l = dot(c, vec3(.3, .59, .11)); vec2 d = (vUv - s) * vec2(asp, 1.); gl_FragColor = vec4(c * smoothstep(.62, 1.15, l) * smoothstep(.75, .05, length(d)), 1.); }', { t: { value: null }, s: { value: new THREE.Vector2() }, asp: { value: 1.7 } });
    this.rays = mat('varying vec2 vUv; uniform sampler2D t; uniform vec2 s; float n(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } void main(){ vec2 d = (s - vUv) / 26. * .92; vec2 p = vUv + d * n(gl_FragCoord.xy); vec3 c = vec3(0.); float w = 1.; for(int i = 0; i < 26; i++){ c += texture2D(t, p).rgb * w; w *= .945; p += d; } gl_FragColor = vec4(c / 13., 1.); }', { t: { value: null }, s: { value: new THREE.Vector2() } });
    this.u = {
      t: { value: null }, tBloom: { value: this.black }, tRays: { value: this.black }, tOil: { value: tex.oil }, uTime: atmos.uTime, uRays: { value: 0 }, uBloom: { value: 0.62 }, uExp: { value: 1 }, uRes: { value: new THREE.Vector2() }, asp: { value: 1.7 },
      uBlack: { value: 0 }, uHurt: { value: 0 }, uOil: { value: 0 }, uNerve: { value: 0 }, uCloud: { value: 0 }, uCloudCol: atmos.uCloudCol, uCloudDark: atmos.uCloudDark, uFade: { value: 0 }, uNightG: atmos.uNight, uRain: { value: 0 }, tNoise: { value: tex.noise }, uWarm: { value: 1 },
    };
    this.final = mat(`varying vec2 vUv; uniform sampler2D t, tBloom, tRays, tOil, tNoise; uniform float uTime, uRays, uBloom, uExp, asp, uBlack, uHurt, uOil, uNerve, uCloud, uFade, uNightG, uRain, uWarm; uniform vec2 uRes; uniform vec3 uCloudCol, uCloudDark;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){
        vec2 uv = vUv; vec2 c = uv - .5; float r = length(c * vec2(asp, 1.));
        if(uRain > .01){ vec4 w = texture2D(tNoise, vec2(uv.x * 7., uv.y * 1.6 + uTime * .35)); uv += (w.rg - .5) * .006 * uRain * smoothstep(.62, .7, w.b); }
        vec3 col = texture2D(t, uv).rgb; if(!(col.r + col.g + col.b < 4e4)){ col = texture2D(t, uv + vec2(.004)).rgb; if(!(col.r + col.g + col.b < 4e4)) col = vec3(2.); }
        if(uNerve > .01){ vec2 d = c * .014 * uNerve * r; col = mix(col, vec3(texture2D(t, uv - d).r, col.g, texture2D(t, uv + d).b), .8); }
        vec3 bl = texture2D(tBloom, uv).rgb, ry = texture2D(tRays, uv).rgb;
        if(uCloud > .002){ float n = texture2D(tNoise, uv * vec2(asp, 1.) * .55 + vec2(uTime * .22, uTime * .05)).g * .6 + texture2D(tNoise, uv * vec2(asp, 1.) * 1.3 + vec2(uTime * .6, 0.)).r * .4; vec3 k = mix(uCloudDark, uCloudCol, .35 + uv.y * .35 + n * .35); col = mix(col, k, clamp(uCloud * (.62 + n * .42), 0., .93)); }
        col += bl * uBloom + ry * uRays;
        col = film(col * uExp * .98);
        float l = dot(col, vec3(.299, .587, .114));
        // Warm, slightly faded print: amber highlights, cool shadows, lifted blacks.
        col = mix(vec3(l), col, .86 - uNerve * .35);
        col *= mix(vec3(1.), mix(vec3(.93, 1., 1.05), vec3(1.055, 1.005, .915), smoothstep(.12, .78, l)), uWarm);
        col = mix(col, col * col * (3. - 2. * col), .22); col = col * .955 + vec3(.022, .021, .024);
        if(uOil > .01){ float o = texture2D(tOil, vec2(uv.x * 1.1, 1. - uv.y)).r; float k = smoothstep(1. - uOil, 1.08 - uOil, o) ; col = mix(col, vec3(.045, .03, .018) + col * .16, k * .9); }
        float v = smoothstep(1.25, .32, r); col *= mix(.72, 1., v);
        col = mix(col, vec3(.5, .06, .02) * (.4 + l), uHurt * smoothstep(.35, 1.05, r));
        col *= 1. - uBlack * smoothstep(1.02 - uBlack * 1.05, 1.18 - uBlack * .72, r + uBlack * .35);
        col += vec3(.95, .6, .2) * uNerve * smoothstep(.62, 1.2, r) * .1;
        float g = h(gl_FragCoord.xy + fract(uTime * 7.31) * 512.); col += (g - .5) * (.015 + .011 * (1. - l)) * (1. - uNightG * .25);
        col *= 1. - uFade;
        gl_FragColor = vec4(pow(max(col, 0.), vec3(1. / 2.2)), 1.);
      }`, this.u);
    this.mips = [];
  }
  setSize(w, h, o) {
    Object.assign(this.opts, o); this.w = w; this.h = h;
    this.main?.dispose(); for (const m of this.mips) { m.a.dispose(); m.b?.dispose(); } this.ra?.dispose(); this.rb?.dispose();
    const T = THREE.HalfFloatType, base = { type: T, depthBuffer: false, generateMipmaps: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: T, samples: this.opts.samples, depthBuffer: true });
    this.mips = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < this.opts.bloom; i++) { this.mips.push({ a: new THREE.WebGLRenderTarget(a, b, base), b: new THREE.WebGLRenderTarget(a, b, base), w: a, h: b }); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); }
    const q = [Math.max(2, w >> 2), Math.max(2, h >> 2), base]; if (this.opts.shafts) { this.ra = new THREE.WebGLRenderTarget(...q); this.rb = new THREE.WebGLRenderTarget(...q); } else this.ra = this.rb = null;
    this.u.asp.value = w / h; this.u.uRes.value.set(w, h);
  }
  begin() { this.r.setRenderTarget(this.main); this.r.clear(); }
  end(cam, out = null) {
    const r = this.r, M = this.mips; let prev = this.main;
    if (M.length) {
      M.forEach((m, i) => { const q = i ? this.down : this.bright; q.uniforms.t.value = prev.texture; q.uniforms.px.value.set(1 / prev.width, 1 / prev.height); blit(r, q, m.a); prev = m.a; });
      for (let i = M.length - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = (i === M.length - 2 ? M[i + 1].a : M[i + 1].b).texture; u.b.value = M[i].a.texture; u.px.value.set(1 / M[i + 1].w, 1 / M[i + 1].h); blit(r, this.up, M[i].b); }
      this.u.tBloom.value = M[0].b.texture;
    } else this.u.tBloom.value = this.black;
    // Light shafts only when the sun is on screen.
    this.u.uRays.value = 0; this.u.tRays.value = this.black;
    if (this.ra && cam && atmos.uNight.value < 0.5) {
      const s = this.sun ||= new THREE.Vector3(); s.copy(atmos.uSunDir.value).multiplyScalar(1e4).add(cam.position).project(cam);
      const d = this.dir ||= new THREE.Vector3(); cam.getWorldDirection(d); const f = d.dot(atmos.uSunDir.value);
      if (f > 0.3 && Math.abs(s.x) < 1.6 && Math.abs(s.y) < 1.6) {
        const x = s.x * 0.5 + 0.5, y = s.y * 0.5 + 0.5; this.mask.uniforms.t.value = this.main.texture; this.mask.uniforms.s.value.set(x, y); this.mask.uniforms.asp.value = this.w / this.h; blit(r, this.mask, this.ra);
        this.rays.uniforms.t.value = this.ra.texture; this.rays.uniforms.s.value.set(x, y); blit(r, this.rays, this.rb); this.u.tRays.value = this.rb.texture; this.u.uRays.value = 0.5 * Math.min(1, (f - 0.3) * 2.2);
      }
    }
    this.u.t.value = this.main.texture; blit(r, this.final, out);
  }
}
