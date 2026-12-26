import * as THREE from 'three';
import { blit } from './post.js';

const W = 320, H = 180, N = 34, RATE = 1 / 11;

/** Keeps the last few seconds of flying on film and plays them back after big kills. */
export class GunCamera {
  constructor(renderer, post) {
    this.r = renderer; this.post = post; const mk = () => { const t = new THREE.WebGLArrayRenderTarget(W, H, N, { depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false; return t; };
    this.live = mk(); this.reel = mk(); this.head = 0; this.count = 0; this.t = 0; this.play = -1; this.wait = -1; this.has = false; this.best = -1; this.cool = 0;
    const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.copy = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: V, uniforms: { t: { value: null }, i: { value: 0 } }, fragmentShader: 'precision highp sampler2DArray; varying vec2 vUv; uniform sampler2DArray t; uniform float i; void main(){ gl_FragColor = vec4(texture(t, vec3(vUv, i)).rgb, 1.); }' });
    this.film = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, vertexShader: V, uniforms: { t: { value: this.reel.texture }, i: { value: 0 }, s: { value: 0 }, a: { value: 1 }, edge: { value: 1 } }, fragmentShader: `precision highp sampler2DArray; varying vec2 vUv; uniform sampler2DArray t; uniform float i, s, a, edge;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ float f = floor(s * 14.); vec2 u = (vUv - .5) * vec2(1., 1. + edge * .16) + .5; if(edge > .5 && (u.y < .0 || u.y > 1.)){ float x = fract(vUv.x * 13. + .5); float hole = step(.3, x) * step(x, .7) * step(.022, min(vUv.y, 1. - vUv.y)) * step(min(vUv.y, 1. - vUv.y), .052); gl_FragColor = vec4(vec3(.035 + hole * .75), a); return; }
        vec2 j = vec2(h(vec2(f, 1.)) - .5, h(vec2(f, 2.)) - .5) * vec2(.004, .011); vec2 q = (clamp(u + j, 0., 1.) - .5) * .74 + vec2(.5, .53); vec3 c = texture(t, vec3(q, floor(i + .5))).rgb; float l = dot(c, vec3(.3, .55, .15)); l = smoothstep(.04, .86, l); l += (h(gl_FragCoord.xy + f * 17.) - .5) * .24; l *= .9 + .14 * h(vec2(f, 3.));
        float sx = h(vec2(f, 5.)); l += smoothstep(.0016, .0, abs(u.x - sx)) * .35 * step(.45, h(vec2(f, 6.))); vec2 d = vec2(h(vec2(f, 8.)), h(vec2(f, 9.))); l -= smoothstep(.02, .008, length((u - d) * vec2(1.7, 1.))) * .6 * step(.6, h(vec2(f, 7.)));
        vec2 k = (u - .5) * vec2(1.75, 1.); float r = length(k); float cr = step(abs(r - .2), .0035) + step(abs(k.x), .0025) * step(abs(k.y), .32) * step(.03, abs(k.y)) + step(abs(k.y), .003) * step(abs(k.x), .32) * step(.03, abs(k.x)); l = mix(l, .04, min(cr, 1.) * .65); l *= smoothstep(1.15, .35, r); gl_FragColor = vec4(vec3(l) * vec3(1., .985, .94), a); }` });
    this.out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); this.buf = new Uint8Array(W * H * 4);
  }
  reset() { this.count = 0; this.head = 0; this.play = -1; this.wait = -1; this.has = false; this.best = -1; this.cool = 0; }
  /** Ask for a replay. Bigger moments replace smaller ones as the front-page photo. */
  mark(weight) { if (this.wait >= 0 || this.cool > 0) return; this.wait = 0.95; this.w = weight; }
  capture(dt) {
    this.cool -= dt; this.t -= dt;
    if (this.t <= 0 && this.play < 0) { this.t = RATE; const o = this.post.u; const n = [o.uBlack.value, o.uNerve.value]; o.uBlack.value = 0; blit(this.r, this.post.final, this.live, this.head); [o.uBlack.value, o.uNerve.value] = n; this.head = (this.head + 1) % N; this.count = Math.min(N, this.count + 1); }
    if (this.wait >= 0) { this.wait -= dt; if (this.wait < 0 && this.count > 12) { this.copy.uniforms.t.value = this.live.texture; for (let k = 0; k < N; k++) { this.copy.uniforms.i.value = (this.head + k) % N; blit(this.r, this.copy, this.reel, k); } this.has = true; this.play = 0; this.first = N - this.count; this.cool = 16; } }
  }
  /** Picture-in-picture while you keep flying. Returns true while the film runs. */
  draw(dt, w, h, on) {
    if (this.play < 0) return false; this.play += dt; const D = 4.4; if (this.play > D || !on) { this.play = -1; return false; }
    const u = this.film.uniforms, pw = Math.round(Math.min(w * 0.29, h * 0.52)), ph = Math.round(pw * 0.64), x = w - pw - Math.round(h * 0.033), y = h - ph - Math.round(h * 0.2); u.i.value = Math.min(N - 1, this.first + this.play / (D - 0.5) * (N - this.first)); u.s.value = this.play; u.a.value = Math.min(1, this.play * 6, (D - this.play) * 5); u.edge.value = 1;
    const r = this.r; r.setRenderTarget(null); r.setViewport(x, y, pw, ph); r.setScissor(x, y, pw, ph); r.setScissorTest(true); blit(r, this.film, null); r.setScissorTest(false); r.setViewport(0, 0, w, h); return true;
  }
  /** One frame as a canvas, for the newspaper and the results replay. */
  frame(canvas, k, raw) {
    this.copy.uniforms.t.value = this.reel.texture; this.copy.uniforms.i.value = Math.max(this.first || 0, Math.min(N - 1, k)); const u = this.film.uniforms; u.i.value = Math.max(this.first || 0, Math.min(N - 1, k)); u.s.value = k / 9; u.a.value = 1; u.edge.value = 0; const pr = this.r.getPixelRatio(); this.r.setPixelRatio(1); blit(this.r, raw ? this.copy : this.film, this.out); this.r.setPixelRatio(pr);
    this.r.readRenderTargetPixels(this.out, 0, 0, W, H, this.buf); this.r.setRenderTarget(null); canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'), im = c.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(this.buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; c.putImageData(im, 0, 0); return canvas;
  }
  get frames() { return N; }
}
