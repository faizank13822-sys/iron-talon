import { V3, rng, clamp } from '../core/math.js';

/**
 * Where the clouds are. The simulation uses it for hiding and the renderer
 * uses the same list to draw them, so cover you can see is cover you can use.
 */
export class CloudField {
  constructor(env, seed = 1, half = 7000) {
    const r = rng(seed * 77 + 5);
    this.list = [];
    const n = env.cloudN || 40;
    for (let i = 0; i < n; i++) {
      // Even spread with jitter keeps gaps between clouds.
      const g = Math.ceil(Math.sqrt(n)), cx = (i % g + r()) / g, cz = (Math.floor(i / g) + r()) / g;
      const big = 0.6 + r() * r() * 1.3;
      const c = { pos: new V3((cx - 0.5) * half * 2.1, env.cloudAlt + r.range(-130, 170), (cz - 0.5) * half * 2.1), rx: 250 * big, ry: 74 * big * r.range(0.8, 1.3), rz: 210 * big, seed: r.int(1, 1e6), blobs: [] };
      const m = 4 + Math.floor(big * 4);
      for (let k = 0; k < m; k++) {
        const a = r() * 6.283, q = Math.sqrt(r()) * 0.75;
        const s = (1 - q * 0.45) * r.range(0.6, 1);
        c.blobs.push({ x: Math.cos(a) * q * c.rx, y: r.range(-0.15, 0.55) * c.ry * (1 - q * 0.6), z: Math.sin(a) * q * c.rz, r: c.ry * 1.25 * s + 34 });
      }
      this.list.push(c);
    }
  }
  /** 0 outside, 1 deep inside. */
  density(p) {
    let m = 0;
    for (const c of this.list) {
      const dx = p.x - c.pos.x, dz = p.z - c.pos.z, dy = p.y - c.pos.y;
      if (Math.abs(dx) > c.rx + 90 || Math.abs(dz) > c.rz + 90 || Math.abs(dy) > c.ry + 100) continue;
      for (const b of c.blobs) {
        const x = dx - b.x, y = (dy - b.y) * 1.25, z = dz - b.z;
        const d = 1 - Math.sqrt(x * x + y * y + z * z) / b.r;
        if (d > 0) m = Math.max(m, clamp(d * 3.2));
      }
      if (m >= 1) return 1;
    }
    return m;
  }
  nearest(p) {
    let best = null, bd = 2200;
    for (const c of this.list) { const d = c.pos.distanceTo(p); if (d < bd) { bd = d; best = c; } }
    return best?.pos;
  }
}
