import { rng } from './math.js';

const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
const GX = [1, -1, 1, -1, 1, -1, 0, 0, 0.7, -0.7, 0.7, -0.7];
const GY = [0, 0, 1, 1, -1, -1, 1, -1, 0.7, 0.7, -0.7, -0.7];

/** Seeded 2D simplex noise with a few fractal helpers. */
export function makeNoise(seed) {
  const r = rng(seed);
  const p = new Uint8Array(512);
  const a = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = a[i & 255];
  function noise(x, y) {
    const s = (x + y) * F2;
    const i = Math.floor(x + s), j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - i + t, y0 = y - j + t;
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0;
    let q = 0.5 - x0 * x0 - y0 * y0;
    if (q > 0) { const g = p[ii + p[jj]] % 12; q *= q; n += q * q * (GX[g] * x0 + GY[g] * y0); }
    q = 0.5 - x1 * x1 - y1 * y1;
    if (q > 0) { const g = p[ii + i1 + p[jj + j1]] % 12; q *= q; n += q * q * (GX[g] * x1 + GY[g] * y1); }
    q = 0.5 - x2 * x2 - y2 * y2;
    if (q > 0) { const g = p[ii + 1 + p[jj + 1]] % 12; q *= q; n += q * q * (GX[g] * x2 + GY[g] * y2); }
    return 70 * n;
  }
  noise.fbm = (x, y, oct = 5, gain = 0.5, lac = 2) => {
    let s = 0, amp = 1, f = 1, m = 0;
    for (let o = 0; o < oct; o++) { s += amp * noise(x * f, y * f); m += amp; amp *= gain; f *= lac; }
    return s / m;
  };
  noise.ridge = (x, y, oct = 5, gain = 0.5, lac = 2) => {
    let s = 0, amp = 1, f = 1, m = 0, prev = 1;
    for (let o = 0; o < oct; o++) {
      let v = 1 - Math.abs(noise(x * f, y * f));
      v *= v;
      s += amp * v * prev; m += amp; prev = v; amp *= gain; f *= lac;
    }
    return s / m;
  };
  return noise;
}

/** Tileable value noise on a w x w grid, used for texture generation. */
export function tileNoise(w, cells, seed) {
  const r = rng(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(w * w);
  for (let y = 0; y < w; y++) {
    const fy = (y / w) * cells, iy = Math.floor(fy);
    let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    const a = (iy % cells) * cells, b = ((iy + 1) % cells) * cells;
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cells, ix = Math.floor(fx);
      let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
      const c = ix % cells, d = (ix + 1) % cells;
      const top = g[a + c] + (g[a + d] - g[a + c]) * tx;
      const bot = g[b + c] + (g[b + d] - g[b + c]) * tx;
      out[y * w + x] = top + (bot - top) * ty;
    }
  }
  return out;
}

/** Tileable fractal noise, normalised to 0..1. */
export function tileFbm(w, cells, oct, seed, gain = 0.5) {
  const out = new Float32Array(w * w);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const c = cells << o;
    if (c > w) break;
    const n = tileNoise(w, c, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
