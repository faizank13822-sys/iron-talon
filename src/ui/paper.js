import { clamp, rng } from '../core/math.js';
import { HALF } from '../world/maps.js';
import { getMap } from '../missions/runner.js';

const cache = new Map();

/** A printed chart of the battle area, drawn from the real terrain, with the route inked on top. */
export function drawChart(canvas, def) {
  const S = 640; canvas.width = canvas.height = S;
  const c = canvas.getContext('2d');
  let base = cache.get(def.map);
  if (!base) {
    const m = getMap(def.map);
    base = document.createElement('canvas'); base.width = base.height = S;
    const b = base.getContext('2d'), im = b.createImageData(S, S), d = im.data, r = rng(9);
    const step = 60;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const wx = (x / S * 2 - 1) * HALF, wz = (y / S * 2 - 1) * HALF, k = 2 * HALF / S;
      const h = m.heightAt(wx, wz), hx = m.heightAt(wx + k, wz), hy = m.heightAt(wx, wz + k);
      const i = (y * S + x) * 4, g = (r() - 0.5) * 9;
      let R, G, B;
      if (h <= 0) { const sh = clamp(1 + h / 26); R = 176 + sh * 22; G = 190 + sh * 16; B = 178 + sh * 4; if ((hx > 0) || (hy > 0)) { R = 60; G = 62; B = 56; } } else {
        const t = clamp(h / 700); R = 222 - t * 26; G = 207 - t * 46; B = 170 - t * 56;
        const slope = clamp((hx - h) * 0.012 + (hy - h) * 0.012, -0.24, 0.24); R -= slope * 110; G -= slope * 110; B -= slope * 96;
        if (Math.floor(h / step) !== Math.floor(hx / step) || Math.floor(h / step) !== Math.floor(hy / step)) { const s = Math.floor(h / step) % 4 === 3 ? 58 : 32; R -= s; G -= s * 1.05; B -= s * 1.1; }
        if (hx <= 0 || hy <= 0) { R = 60; G = 62; B = 56; }
      }
      d[i] = R + g; d[i + 1] = G + g; d[i + 2] = B + g; d[i + 3] = 255;
    }
    b.putImageData(im, 0, 0);
    b.strokeStyle = 'rgba(70,60,40,.22)'; b.lineWidth = 1;
    for (let i = 1; i < 8; i++) { const q = i * S / 8; b.beginPath(); b.moveTo(q, 0); b.lineTo(q, S); b.moveTo(0, q); b.lineTo(S, q); b.stroke(); }
    b.fillStyle = 'rgba(60,50,34,.55)'; b.font = '12px "Special Elite"'; for (let i = 0; i < 8; i++) { b.fillText('ABCDEFGH'[i], 5, (i + 0.5) * S / 8); b.fillText(String(i + 1), (i + 0.5) * S / 8, 14); }
    if (m.rail) { b.strokeStyle = '#3a2f22'; b.lineWidth = 2; b.beginPath(); m.rail.pts.forEach((p, i) => { const x = (p.x / HALF + 1) / 2 * S, y = (p.z / HALF + 1) / 2 * S; i ? b.lineTo(x, y) : b.moveTo(x, y); }); b.stroke(); b.setLineDash([2, 7]); b.lineWidth = 7; b.stroke(); b.setLineDash([]); }
    // Folds and a coffee ring. It has been a long war.
    for (const q of [S / 3, S * 2 / 3]) { const g = b.createLinearGradient(q - 9, 0, q + 9, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(50,35,15,.16)'); g.addColorStop(0.55, 'rgba(255,250,235,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = g; b.fillRect(q - 9, 0, 18, S); }
    b.strokeStyle = 'rgba(95,55,20,.2)'; b.lineWidth = 7; b.beginPath(); b.arc(S * 0.86, S * 0.87, 44, 0.3, 6); b.stroke();
    cache.set(def.map, base);
  }
  return (t) => {
    c.drawImage(base, 0, 0);
    const pts = (def.route || []).map(([x, z]) => [(x / HALF + 1) / 2 * S, (z / HALF + 1) / 2 * S]);
    if (pts.length < 2) return;
    let len = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); len += l; }
    let left = len * clamp(t); c.strokeStyle = '#b5301c'; c.lineWidth = 4; c.lineCap = 'round'; c.setLineDash([12, 9]); c.beginPath(); c.moveTo(...pts[0]);
    let tip = pts[0], an = 0;
    for (let i = 0; i < seg.length && left > 0; i++) { const f = Math.min(1, left / seg[i]); tip = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; an = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); c.lineTo(...tip); left -= seg[i]; }
    c.stroke(); c.setLineDash([]);
    c.save(); c.translate(...tip); c.rotate(an); c.fillStyle = '#b5301c'; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -10); c.lineTo(-3, 0); c.lineTo(-8, 10); c.fill(); c.restore();
    const pin = (x, y, col) => { c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + 6, y + 5, 9, 5, 0.4, 0, 7); c.fill(); c.strokeStyle = '#8d8778'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 4, y - 16); c.stroke(); c.fillStyle = col; c.beginPath(); c.arc(x + 5, y - 20, 8, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(x + 2.6, y - 23, 2.4, 0, 7); c.fill(); };
    pin(...pts[0], '#e0a035'); if (t > 0.96) pin(...pts.at(-1), '#b5301c');
  };
}

/** Halftone press photo. Uses the gun-camera frame when there is one. */
export function pressPhoto(canvas, src) {
  const W = canvas.width = 480, H = canvas.height = 288, c = canvas.getContext('2d');
  const t = document.createElement('canvas'); t.width = W / 3; t.height = H / 3; const q = t.getContext('2d');
  if (src) q.drawImage(src, 0, 0, t.width, t.height); else {
    const g = q.createLinearGradient(0, 0, 0, t.height); g.addColorStop(0, '#777'); g.addColorStop(0.7, '#d8d8d8'); g.addColorStop(1, '#666'); q.fillStyle = g; q.fillRect(0, 0, t.width, t.height);
    q.fillStyle = '#1c1c1c'; q.save(); q.translate(80, 46); q.rotate(-0.18); q.fillRect(-56, -3, 112, 7); q.fillRect(-7, -26, 14, 58); q.fillRect(-20, 24, 40, 5); q.restore();
    q.fillStyle = '#444'; q.fillRect(0, 88, 160, 8);
  }
  const d = q.getImageData(0, 0, t.width, t.height).data;
  let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 16) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; lo = Math.min(lo, l); hi = Math.max(hi, l); }
  c.fillStyle = '#d9cfb8'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d1a16';
  for (let y = 0; y < t.height; y++) for (let x = (y & 1) * 0.5; x < t.width; x++) {
    const i = (y * t.width + (x | 0)) * 4, l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 - lo) / Math.max(30, hi - lo);
    const r = Math.sqrt(clamp(1 - Math.pow(l, 0.85))) * 2.15; if (r > 0.3) { c.beginPath(); c.arc(x * 3 + 1.5, y * 3 + 1.5, r, 0, 7); c.fill(); }
  }
}
