import * as THREE from 'three';
import { V3, clamp, lerp, smooth } from '../core/math.js';
import { makeNoise } from '../core/noise.js';

export const N = 385;                 // height samples per side
export const HALF = 7000;             // half the size of the playable square

const gauss = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

/** Islands from noise, faded towards the map edge. */
function islands(n, x, z, scale, cut) {
  const v = n.fbm(x / scale, z / scale, 5) * 0.5 + 0.5;
  const e = smooth(HALF * 1.02, HALF * 0.7, Math.hypot(x, z));
  return (v - cut) * e - (1 - e) * 0.4;
}
const edgeFall = (x, z, a = 0.98, b = 0.78) => smooth(HALF * a, HALF * b, Math.max(Math.abs(x), Math.abs(z)));

const RAIL_K = [[-5600, 4300], [-4300, 3500], [-3300, 2200], [-2600, 900], [-1300, 250], [100, 500], [1300, 100], [2100, -1100], [2600, -2300], [3700, -3000], [5000, -3300], [5900, -4200]];

export const MAPS = {
  reach: {
    name: 'Lantern Reach', seed: 11, trees: 0.8,
    strips: [{ x: 2600, z: -1900, w: 46, l: 620, rot: 0.5, h: 16, team: 0 }],
    flats: [{ x: 2600, z: -1900, r: 520, h: 16, b: 420 }],
    h(n, x, z) {
      let v = islands(n, x + 900, z - 300, 2700, 0.6) * 520;
      const clear = smooth(1100, 2300, Math.hypot(x, z));
      v = v * clear - 26 * (1 - clear);
      v += 330 * gauss(x, z, -3400, -2700, 900) * (0.7 + 0.5 * n.ridge(x / 900, z / 900, 4));
      v += 95 * gauss(x, z, 2600, -1900, 1050);
      v += 240 * gauss(x, z, 3900, 2500, 760) * (0.7 + 0.5 * n.ridge(x / 700, z / 700, 4));
      return v > 0 ? v + n.fbm(x / 300, z / 300, 4) * Math.min(20, v * 0.35) : v;
    },
  },
  cinderholm: {
    name: 'Port Cinderholm', seed: 23, trees: 0.7, city: true,
    strips: [{ x: 2550, z: -3150, w: 50, l: 720, rot: 1.32, h: 22, team: 1 }],
    flats: [
      { x: -80, z: -2560, r: 720, h: 7, b: 420 }, { x: -1150, z: -1950, r: 380, h: 7, b: 300 }, { x: 1020, z: -1950, r: 360, h: 7, b: 300 },
      { x: 2550, z: -3150, r: 560, h: 22, b: 420 }],
    h(n, x, z) {
      const coast = -1350 + n.fbm(x / 1500, 3.3, 3) * 420 + 260 * Math.cos(x / 1900);
      const bay = 1250 * gauss(x, z, 0, -1650, 980);
      const inland = coast - z - bay;
      let v = clamp(inland / 420, -1, 1) * 26;
      const hills = smooth(500, 3000, inland);
      v += hills * (60 + 420 * n.ridge(x / 2200, z / 2200, 5)) * edgeFall(x, z, 1, 0.8);
      v += 120 * gauss(x, z, -1750, -1300, 380) + 105 * gauss(x, z, 1720, -1330, 380);
      v -= smooth(HALF * 0.84, HALF, Math.max(Math.abs(x), Math.abs(z))) * 460;
      return v > 1 ? v + n.fbm(x / 260, z / 260, 4) * Math.min(16, v * 0.3) : v;
    },
  },
  kessler: {
    name: 'Kessler Pass', seed: 37, trees: 1, snow: 480, alpine: true,
    rail: { pts: RAIL_K, h: [30, 44, 60, 72, 84, 92, 92, 80, 70, 56, 40, 30] },
    gorges: [{ x: -1950, z: 560, dx: 0.35, dz: -1, w: 95 }, { x: 1720, z: -500, dx: 0.9, dz: 0.55, w: 105 }],
    h(n, x, z, ctx) {
      const e = edgeFall(x, z, 0.99, 0.84);
      const r = n.ridge(x / 2600 + 4, z / 2600, 5, 0.45);
      let v = 90 + r * 820 + n.fbm(x / 700, z / 700, 4) * 70;
      const d = ctx.railD;
      const k = smooth(110, 1050, d);
      v = lerp(ctx.railH + Math.min(22, d * 0.02), v, Math.pow(k, 1.25));
      v = v * e - (1 - e) * 60;
      return v;
    },
  },
  longcoast: {
    name: 'The Long Coast', seed: 53, trees: 0.8, farms: true,
    rail: { pts: [[-2900, 5600], [-1900, 3600], [-1700, 1500], [-1300, -700], [-1700, -2800], [-1500, -4300]], h: [24, 28, 28, 26, 30, 28] },
    flats: [{ x: -1250, z: -4300, r: 780, h: 26, b: 500 }],
    h(n, x, z, ctx) {
      const coast = 500 + n.fbm(z / 1700, 7.7, 4) * 900 + 260 * Math.sin(z / 1500);
      const inland = coast - x;
      let v = clamp(inland / 300, -1, 1) * 24;
      v += smooth(300, 1600, inland) * (10 + n.fbm(x / 900, z / 900, 4) * 32);
      v += smooth(2300, 5000, inland) * 520 * n.ridge(x / 2100, z / 2100, 5);
      v += 170 * gauss(x, z, 3600, 700, 700) * (0.8 + 0.4 * n.fbm(x / 400, z / 400, 3));
      const k = smooth(60, 520, ctx.railD);
      if (v > 0) v = lerp(ctx.railH, v, k);
      v -= smooth(HALF * 0.86, HALF, Math.max(Math.abs(x), Math.abs(z))) * 420;
      return v;
    },
  },
  vellmar: {
    name: 'Vellmar Works', seed: 71, trees: 0.5, city: true,
    strips: [{ x: -2350, z: -2250, w: 50, l: 760, rot: 0.25, h: 18, team: 1 }],
    flats: [{ x: -2350, z: -2250, r: 620, h: 18, b: 420 }, { x: 350, z: -2350, r: 1050, h: 14, b: 500 }, { x: 2300, z: -1700, r: 520, h: 16, b: 380 }],
    h(n, x, z) {
      const coast = 300 + n.fbm(x / 1600, 1.7, 4) * 520;
      const inland = coast - z;
      let v = clamp(inland / 320, -1, 1) * 20;
      v += smooth(600, 2600, inland) * (14 + n.fbm(x / 1100, z / 1100, 4) * 40);
      v += smooth(3300, 5400, inland) * 460 * n.ridge(x / 2300, z / 2300, 5);
      const rx = 1450 + 420 * Math.sin(z / 1300);
      const river = Math.abs(x - rx);
      v = lerp(-14, v, smooth(70, 230, river));
      v -= smooth(HALF * 0.86, HALF, Math.max(Math.abs(x), Math.abs(z))) * 420;
      return v;
    },
  },
  deep: {
    name: 'The Everlight Deep', seed: 97, trees: 0.3,
    h(n, x, z) {
      const r = Math.hypot(x, z);
      let v = islands(n, x, z, 2300, 0.68) * 600;
      v = lerp(-40, v, smooth(3000, 4600, r));
      return v > 0 ? v + n.ridge(x / 500, z / 500, 4) * Math.min(120, v * 1.4) : v;
    },
  },
  roof: {
    name: 'Roof of the World', seed: 131, trees: 0.6, snow: 520, alpine: true,
    h(n, x, z) {
      const e = edgeFall(x, z, 0.98, 0.6);
      const v = islands(n, x, z, 3600, 0.5) * 900 * e + smooth(0.5, 0.98, n.ridge(x / 3600, z / 3600, 3, 0.4)) * 620 * e;
      return v - 34;
    },
  },
};

/** Height field plus everything the simulation needs to know about the ground. */
export class GameMap {
  constructor(id) {
    const d = MAPS[id];
    this.id = id; this.def = d; this.name = d.name; this.half = HALF; this.n = N;
    this.strips = d.strips || [];
    this.cell = (HALF * 2) / (N - 1);
    const n = this.noise = makeNoise(d.seed);
    if (d.rail) this.rail = this.makePath(d.rail);
    const H = this.h = new Float32Array(N * N);
    const ctx = { railD: 1e9, railH: 0 };
    let max = 0;
    for (let j = 0; j < N; j++) {
      const z = -HALF + j * this.cell;
      for (let i = 0; i < N; i++) {
        const x = -HALF + i * this.cell;
        if (this.rail) this.nearRail(x, z, ctx);
        let v = d.h(n, x, z, ctx);
        for (const f of d.flats || []) {
          const q = Math.hypot(x - f.x, z - f.z);
          if (q < f.r + f.b) v = lerp(f.h, v, smooth(f.r, f.r + f.b, q));
        }
        for (const g of d.gorges || []) {
          const l = Math.hypot(g.dx, g.dz), px = x - g.x, pz = z - g.z;
          const side = Math.abs((px * g.dz - pz * g.dx) / l);
          const along = Math.abs((px * g.dx + pz * g.dz) / l);
          const w = g.w * (1 + 0.25 * n(x / 340, z / 340));
          v = lerp(-9, v, Math.max(smooth(w * 0.55, w * 1.35, side), smooth(1300, 2100, along)));
        }
        if (v < -30) v = -30;
        H[j * N + i] = v;
        if (v > max) max = v;
      }
    }
    // Two gentle passes remove single-sample spikes and leave ridges alone.
    for (let pass = 0; pass < 2; pass++) {
      const src = H.slice();
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const k = j * N + i; if (src[k] < 14) continue;
        const e = (src[k - 1] + src[k + 1] + src[k - N] + src[k + N]) * 0.16 + (src[k - N - 1] + src[k - N + 1] + src[k + N - 1] + src[k + N + 1]) * 0.09;
        H[k] = src[k] * 0.35 + e * 0.65;
      }
    }
    max = 0; for (const v of H) if (v > max) max = v;
    this.maxHeight = max;
  }

  makePath(r) {
    const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z], i) => new V3(x, r.h[i], z)), false, 'centripetal');
    const len = curve.getLength();
    const count = Math.ceil(len / 24);
    const pts = curve.getSpacedPoints(count);
    return { curve, len, pts, step: len / count };
  }
  nearRail(x, z, out) {
    const P = this.rail.pts;
    let bd = 1e18, bi = 0;
    for (let i = 0; i < P.length; i += 4) {
      const dx = P[i].x - x, dz = P[i].z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    const a = Math.max(0, bi - 4), b = Math.min(P.length - 1, bi + 4);
    for (let i = a; i <= b; i++) {
      const dx = P[i].x - x, dz = P[i].z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    out.railD = Math.sqrt(bd); out.railH = P[bi].y; out.railI = bi;
  }
  /** Position and direction at a distance along the rail. */
  railAt(s, pos, dir) {
    const R = this.rail, f = clamp(s / R.step, 0, R.pts.length - 1.001);
    const i = Math.floor(f), t = f - i;
    pos.copy(R.pts[i]).lerp(R.pts[i + 1], t);
    if (dir) dir.copy(R.pts[i + 1]).sub(R.pts[i]).normalize();
    return pos;
  }

  heightAt(x, z) {
    const u = (x + HALF) / this.cell, v = (z + HALF) / this.cell;
    if (u < 0 || v < 0 || u >= N - 1 || v >= N - 1) return -30;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.h, k = j * N + i;
    // Match the triangles that are actually drawn.
    return a + b < 1
      ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b
      : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b);
  }
  surface(x, z) { const h = this.heightAt(x, z); return h > 0 ? h : 0; }
  slopeAt(x, z) {
    const e = this.cell * 0.6;
    const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z), dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }
}
