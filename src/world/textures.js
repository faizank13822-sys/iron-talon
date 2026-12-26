import * as THREE from 'three';
import { rng, TAU, clamp } from '../core/math.js';
import { tileFbm, tileNoise } from '../core/noise.js';

/** Material layers. Every building, ship and vehicle uses one shared texture array. */
export const LAYER = { PLATE: 0, CORR: 1, BRICK: 2, CONC: 3, WIN: 4, DECK: 5, ROOF: 6, RUST: 7, TARMAC: 8, CLOTH: 9, HULL: 10, FACADE: 11, GRID: 12, CRATE: 13, SMOOTH: 14, GLASS: 15, GRASS: 16, CLIFF: 17, SAND: 18, SNOW: 19 };
const COUNT = 20;

const mk = (s) => { const c = document.createElement('canvas'); c.width = c.height = s; return c.getContext('2d', { willReadFrequently: true }); };
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

/**
 * Each painter draws three things at 256 units: colour (c), height (h) and
 * roughness/metal (m, red = rough, green = metal). Normals come from height.
 */
const PAINT = {
  [LAYER.PLATE](c, h, m, r) {
    fill(c, '#d6d6d2'); fill(h, grey(150)); fill(m, 'rgb(150,18,0)');
    for (let y = 0; y < 256; y += 64) for (let x = y % 128 ? -32 : 0; x < 256; x += 64) { const v = 200 + r() * 34; c.fillStyle = grey(v | 0, 0.5); c.fillRect(x, y, 64, 64); }
    seams(c, h, 64, 64, r); rivets(c, h, 64, 8, r); chips(c, m, r, 60, '#8b8f90'); streaks(c, r, 34, 'rgba(96,58,32,', 0.16);
  },
  [LAYER.CORR](c, h, m, r) {
    fill(c, '#cfcfc9'); fill(m, 'rgb(168,40,0)');
    for (let x = 0; x < 256; x++) { const v = Math.sin(x / 256 * TAU * 16); h.fillStyle = grey(128 + v * 90 | 0); h.fillRect(x, 0, 1, 256); c.fillStyle = `rgba(0,0,0,${0.13 - v * 0.13})`; c.fillRect(x, 0, 1, 256); }
    for (const y of [0, 128]) { c.fillStyle = 'rgba(30,24,18,.5)'; c.fillRect(0, y, 256, 2); h.fillStyle = grey(60); h.fillRect(0, y, 256, 2); }
    streaks(c, r, 70, 'rgba(120,62,30,', 0.3);
  },
  [LAYER.BRICK](c, h, m, r) {
    fill(c, '#8d8378'); fill(h, grey(90)); fill(m, 'rgb(225,0,0)');
    for (let j = 0; j < 32; j++) for (let i = -1; i < 16; i++) { const x = i * 16 + (j & 1) * 8, y = j * 8, v = r(); c.fillStyle = `rgb(${150 + v * 60 | 0},${92 + v * 42 | 0},${72 + v * 30 | 0})`; c.fillRect(x + 0.7, y + 0.7, 14.6, 6.6); h.fillStyle = grey(150 + r() * 60 | 0); h.fillRect(x + 1, y + 1, 14, 6); }
    streaks(c, r, 30, 'rgba(30,26,24,', 0.22);
  },
  [LAYER.CONC](c, h, m, r) {
    fill(c, '#c9c6bd'); fill(h, grey(140)); fill(m, 'rgb(230,0,0)'); speckle(c, h, r, 2400, 26);
    for (const q of [0, 128]) { c.fillStyle = 'rgba(40,38,34,.5)'; c.fillRect(q, 0, 2, 256); c.fillRect(0, q, 256, 2); h.fillStyle = grey(50); h.fillRect(q, 0, 2, 256); h.fillRect(0, q, 256, 2); }
    streaks(c, r, 40, 'rgba(50,44,38,', 0.2); cracks(c, h, r, 5);
  },
  [LAYER.WIN](c, h, m, r, e) {
    PAINT[LAYER.BRICK](c, h, m, r);
    for (const y of [28, 156]) for (let i = 0; i < 4; i++) { const x = 12 + i * 64; c.fillStyle = '#b5ada0'; c.fillRect(x - 4, y - 5, 48, 74); h.fillStyle = grey(210); h.fillRect(x - 4, y - 5, 48, 74); c.fillStyle = '#20282d'; c.fillRect(x, y, 40, 62); h.fillStyle = grey(60); h.fillRect(x, y, 40, 62); m.fillStyle = 'rgb(40,20,0)'; m.fillRect(x, y, 40, 62); e.fillStyle = '#fff'; if (r() < 0.62) e.fillRect(x, y, 40, 62); c.fillStyle = '#6d675c'; for (let k = 1; k < 3; k++) c.fillRect(x + k * 13.3 - 1, y, 2, 62); for (let k = 1; k < 4; k++) c.fillRect(x, y + k * 15.5 - 1, 40, 2); e.fillStyle = '#000'; for (let k = 1; k < 3; k++) e.fillRect(x + k * 13.3 - 1, y, 2, 62); for (let k = 1; k < 4; k++) e.fillRect(x, y + k * 15.5 - 1, 40, 2); }
  },
  [LAYER.DECK](c, h, m, r) {
    fill(c, '#a08d70'); fill(h, grey(150)); fill(m, 'rgb(205,0,0)');
    for (let i = 0; i < 16; i++) { const v = r(); c.fillStyle = `rgb(${138 + v * 46 | 0},${118 + v * 40 | 0},${90 + v * 34 | 0})`; c.fillRect(i * 16, 0, 15, 256); h.fillStyle = grey(140 + v * 50 | 0); h.fillRect(i * 16, 0, 14.5, 256); for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(60,42,24,${r() * 0.24})`; c.fillRect(i * 16 + r() * 14, 0, 0.8, 256); } const y = r() * 256; c.fillStyle = 'rgba(25,18,12,.8)'; c.fillRect(i * 16, y, 15, 1.6); h.fillStyle = grey(40); h.fillRect(i * 16, y, 15, 1.6); }
    c.fillStyle = 'rgba(25,18,12,.85)'; h.fillStyle = grey(30); for (let i = 0; i < 16; i++) { c.fillRect(i * 16 - 0.8, 0, 1.6, 256); h.fillRect(i * 16 - 0.8, 0, 1.6, 256); }
    blots(c, r, 12, 'rgba(24,18,14,', 0.22);
  },
  [LAYER.ROOF](c, h, m, r) {
    fill(c, '#7d6f66'); fill(h, grey(70)); fill(m, 'rgb(215,0,0)');
    for (let j = 0; j < 16; j++) for (let i = -1; i < 17; i++) { const x = i * 16 + (j & 1) * 8, y = j * 16, v = r(); c.fillStyle = `rgb(${170 + v * 46 | 0},${128 + v * 40 | 0},${108 + v * 34 | 0})`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 15, y); c.lineTo(x + 15, y + 11); c.quadraticCurveTo(x + 7.5, y + 19, x, y + 11); c.fill(); const g = h.createLinearGradient(0, y, 0, y + 16); g.addColorStop(0, grey(80)); g.addColorStop(1, grey(220)); h.fillStyle = g; h.fillRect(x + 0.5, y, 14, 15); }
    blots(c, r, 16, 'rgba(48,58,34,', 0.2);
  },
  [LAYER.RUST](c, h, m, r) { fill(c, '#a5673c'); fill(h, grey(130)); fill(m, 'rgb(235,40,0)'); speckle(c, h, r, 5200, 50); blots(c, r, 60, 'rgba(62,30,18,', 0.35); blots(c, r, 26, 'rgba(214,140,80,', 0.24); },
  [LAYER.TARMAC](c, h, m, r) { fill(c, '#8b8a86'); fill(h, grey(128)); fill(m, 'rgb(232,0,0)'); speckle(c, h, r, 9000, 30); cracks(c, h, r, 9); blots(c, r, 14, 'rgba(22,20,18,', 0.25); },
  [LAYER.CLOTH](c, h, m, r) { fill(c, '#d3d0c6'); fill(h, grey(130)); fill(m, 'rgb(170,30,0)'); for (let i = 0; i < 8; i++) { h.fillStyle = grey(200); h.fillRect(i * 32, 0, 3, 256); c.fillStyle = 'rgba(40,36,30,.3)'; c.fillRect(i * 32, 0, 2, 256); } speckle(c, h, r, 900, 12); },
  [LAYER.HULL](c, h, m, r) {
    fill(c, '#cfd0cd'); fill(h, grey(150)); fill(m, 'rgb(172,12,0)');
    for (let y = 0; y < 256; y += 32) for (let x = (y / 32 & 1) ? -40 : 0; x < 256; x += 80) { c.fillStyle = grey(186 + r() * 50 | 0, 0.5); c.fillRect(x, y, 80, 32); c.fillStyle = 'rgba(28,26,24,.5)'; c.fillRect(x, y, 1.4, 32); h.fillStyle = grey(70); h.fillRect(x, y, 1.6, 32); }
    for (let y = 0; y < 256; y += 32) { c.fillStyle = 'rgba(28,26,24,.55)'; c.fillRect(0, y, 256, 1.5); h.fillStyle = grey(60); h.fillRect(0, y, 256, 1.8); }
    streaks(c, r, 74, 'rgba(116,58,28,', 0.34); streaks(c, r, 24, 'rgba(30,28,26,', 0.25); rivets(c, h, 32, 5, r);
  },
  [LAYER.FACADE](c, h, m, r, e) {
    fill(c, '#ded6c4'); fill(h, grey(150)); fill(m, 'rgb(220,0,0)'); speckle(c, h, r, 1500, 14);
    for (const y of [36, 164]) for (const x of [34, 162]) { c.fillStyle = '#8a7a63'; c.fillRect(x - 5, y - 5, 70, 78); h.fillStyle = grey(205); h.fillRect(x - 5, y - 5, 70, 78); c.fillStyle = '#28323a'; c.fillRect(x, y, 60, 66); h.fillStyle = grey(70); h.fillRect(x, y, 60, 66); m.fillStyle = 'rgb(36,20,0)'; m.fillRect(x, y, 60, 66); if (r() < 0.5) { e.fillStyle = '#fff'; e.fillRect(x, y, 60, 66); e.fillStyle = '#000'; e.fillRect(x + 28, y, 4, 66); e.fillRect(x, y + 30, 60, 4); } c.fillStyle = '#d4c8b0'; c.fillRect(x + 28, y, 4, 66); c.fillRect(x, y + 30, 60, 4); for (const s of [-26, 65]) { c.fillStyle = '#6f7f72'; c.fillRect(x + s, y - 2, 20, 70); c.fillStyle = 'rgba(20,24,20,.35)'; for (let k = 0; k < 11; k++) c.fillRect(x + s + 2, y + 2 + k * 6, 16, 1.6); h.fillStyle = grey(220); h.fillRect(x + s, y - 2, 20, 70); } }
    streaks(c, r, 34, 'rgba(70,60,46,', 0.2); c.fillStyle = 'rgba(60,50,40,.5)'; c.fillRect(0, 126, 256, 3); c.fillRect(0, 254, 256, 2);
  },
  [LAYER.GRID](c, h, m, r) { fill(c, '#77797a'); fill(h, grey(60)); fill(m, 'rgb(160,60,0)'); c.strokeStyle = '#c4c4bf'; h.strokeStyle = grey(210); c.lineWidth = h.lineWidth = 7; for (let i = 0; i <= 256; i += 64) for (const g of [c, h]) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i, 128); g.lineTo(i + 64, 192); g.moveTo(i + 64, 64); g.lineTo(i, 128); g.moveTo(i + 64, 192); g.lineTo(i, 256); g.stroke(); } },
  [LAYER.CRATE](c, h, m, r) { PAINT[LAYER.DECK](c, h, m, r); for (const g of [c, h]) { g.fillStyle = g === c ? '#b59a6c' : grey(230); for (const q of [0, 116, 236]) { g.fillRect(0, q, 256, 20); } g.fillRect(0, 0, 20, 256); g.fillRect(236, 0, 20, 256); } },
  [LAYER.SMOOTH](c, h, m, r) { fill(c, '#e2e2df'); fill(h, grey(128)); fill(m, 'rgb(148,24,0)'); speckle(c, h, r, 500, 8); chips(c, m, r, 14, '#a4a7a7'); },
  [LAYER.GLASS](c, h, m) { fill(c, '#3b4a50'); fill(h, grey(128)); fill(m, 'rgb(22,60,0)'); },
  [LAYER.GRASS](c, h, m, r) { fill(c, '#b9bba6'); fill(h, grey(120)); fill(m, 'rgb(240,0,0)'); noiseFill(c, h, 8, 5, 3, 0.42, 130); blots(c, r, 40, 'rgba(70,74,44,', 0.16); for (let i = 0; i < 2200; i++) { const x = r() * 256, y = r() * 256; c.fillStyle = `rgba(${r() < 0.5 ? '235,232,196' : '58,66,38'},${r() * 0.3})`; c.fillRect(x, y, 1.2, 2.6); h.fillStyle = grey(200, 0.4); h.fillRect(x, y, 1, 2.4); } },
  [LAYER.CLIFF](c, h, m, r) { fill(c, '#bcb6ab'); fill(h, grey(120)); fill(m, 'rgb(225,0,0)'); for (let y = 0; y < 256; y += 1) { const v = Math.sin(y * 0.29) * 9 + Math.sin(y * 0.11 + 2) * 14; c.fillStyle = v > 0 ? `rgba(255,248,232,${v / 160})` : `rgba(26,24,22,${-v / 110})`; c.fillRect(0, y, 256, 1); h.fillStyle = grey(120 + v * 3 | 0, 0.7); h.fillRect(0, y, 256, 1); } noiseFill(c, h, 3, 6, 11, 0.36, 200); cracks(c, h, r, 26); },
  [LAYER.SAND](c, h, m, r) { fill(c, '#d5cbb2'); fill(h, grey(128)); fill(m, 'rgb(235,0,0)'); noiseFill(c, h, 6, 5, 21, 0.2, 70); speckle(c, h, r, 2600, 20); },
  [LAYER.SNOW](c, h, m) { fill(c, '#eef1f3'); fill(h, grey(128)); fill(m, 'rgb(180,0,0)'); noiseFill(c, h, 4, 5, 31, 0.09, 80); },
};
function fill(c, s) { c.fillStyle = s; c.fillRect(0, 0, 256, 256); }
function seams(c, h, w, k) { for (let y = 0; y < 256; y += k) { c.fillStyle = 'rgba(24,24,22,.55)'; c.fillRect(0, y, 256, 1.5); h.fillStyle = grey(50); h.fillRect(0, y, 256, 1.8); for (let x = y % 128 ? -32 : 0; x < 256; x += w) { c.fillRect(x, y, 1.5, k); h.fillRect(x, y, 1.8, k); } } }
function rivets(c, h, row, gap) { for (let y = 0; y < 256; y += row) for (let x = gap / 2; x < 256; x += gap) for (const o of [4, -4]) { h.fillStyle = grey(225); h.beginPath(); h.arc(x, (y + o + 256) % 256, 1.1, 0, TAU); h.fill(); c.fillStyle = 'rgba(30,28,26,.2)'; c.fillRect(x - 0.6, (y + o + 257) % 256, 1.3, 1); } }
function chips(c, m, r, n, col) { for (let i = 0; i < n; i++) { const x = r() * 256, y = r() * 256, s = 0.6 + r() * r() * 5; c.fillStyle = col; m.fillStyle = 'rgb(110,190,0)'; for (const g of [c, m]) { g.beginPath(); g.ellipse(x, y, s, s * 0.6, x, 0, TAU); g.fill(); } } }
function streaks(c, r, n, col, a) { for (let i = 0; i < n; i++) { const x = r() * 256, y = r() * 200, l = 16 + r() * 90, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `${col}${a})`); g.addColorStop(1, `${col}0)`); c.fillStyle = g; c.fillRect(x, y, 0.8 + r() * 4, l); } }
function blots(c, r, n, col, a) { for (let i = 0; i < n; i++) { const x = r() * 256, y = r() * 256, s = 5 + r() * 34; for (const [ox, oy] of wrap(x, y, s)) { const g = c.createRadialGradient(ox, oy, 0, ox, oy, s); g.addColorStop(0, `${col}${a})`); g.addColorStop(1, `${col}0)`); c.fillStyle = g; c.fillRect(ox - s, oy - s, s * 2, s * 2); } } }
function wrap(x, y, s) { const o = [[x, y]]; if (x < s) o.push([x + 256, y]); if (x > 256 - s) o.push([x - 256, y]); if (y < s) o.push([x, y + 256]); if (y > 256 - s) o.push([x, y - 256]); return o; }
function speckle(c, h, r, n, k) { for (let i = 0; i < n; i++) { const x = r() * 256, y = r() * 256, v = r() < 0.5; c.fillStyle = v ? `rgba(255,250,240,${k / 255})` : `rgba(20,18,16,${k / 255})`; c.fillRect(x, y, 1.6, 1.6); h.fillStyle = grey(v ? 200 : 60, 0.35); h.fillRect(x, y, 1.6, 1.6); } }
function cracks(c, h, r, n) { for (let i = 0; i < n; i++) { let x = r() * 256, y = r() * 256, a = r() * TAU; c.strokeStyle = 'rgba(24,22,20,.55)'; h.strokeStyle = grey(40); c.lineWidth = h.lineWidth = 0.9; for (const g of [c, h]) { g.beginPath(); g.moveTo(x, y); } for (let k = 0; k < 12; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 7; y += Math.sin(a) * 7; c.lineTo(x, y); h.lineTo(x, y); } c.stroke(); h.stroke(); } }
function noiseFill(c, h, cells, oct, seed, k, hk) { const n = tileFbm(256, cells, oct, seed, 0.56); for (const [g, q, mode] of [[c, k, 0], [h, hk / 255, 1]]) { const im = g.getImageData(0, 0, 256, 256), d = im.data; for (let i = 0; i < n.length; i++) { const v = (n[i] - 0.5) * 2, f = mode ? v * hk : 0; for (let j = 0; j < 3; j++) d[i * 4 + j] = mode ? clamp(d[i * 4 + j] + f, 0, 255) : clamp(d[i * 4 + j] * (1 + v * q), 0, 255); } g.putImageData(im, 0, 0); } }

/** Builds the shared albedo and normal/roughness/metal arrays. */
export async function buildLayers(size, onStep) {
  const alb = new Uint8Array(size * size * 4 * COUNT), nrm = new Uint8Array(size * size * 4 * COUNT);
  const C = mk(size), H = mk(size), M = mk(size), E = mk(size);
  for (let l = 0; l < COUNT; l++) {
    const r = rng(l * 971 + 13);
    for (const g of [C, H, M, E]) { g.setTransform(size / 256, 0, 0, size / 256, 0, 0); }
    fill(E, '#000');
    PAINT[l](C, H, M, r, E);
    const c = C.getImageData(0, 0, size, size).data, h = H.getImageData(0, 0, size, size).data, m = M.getImageData(0, 0, size, size).data, e = E.getImageData(0, 0, size, size).data;
    const o = l * size * size * 4, k = l >= 16 ? 2.4 : 1.9;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4, a = h[(y * size + (x + 1) % size) * 4] - h[(y * size + (x + size - 1) % size) * 4], b = h[(((y + 1) % size) * size + x) * 4] - h[(((y + size - 1) % size) * size + x) * 4];
      alb[o + i] = c[i]; alb[o + i + 1] = c[i + 1]; alb[o + i + 2] = c[i + 2]; alb[o + i + 3] = 255 - e[i];
      nrm[o + i] = clamp(128 - a * 0.5 * k, 0, 255); nrm[o + i + 1] = clamp(128 + b * 0.5 * k, 0, 255); nrm[o + i + 2] = m[i]; nrm[o + i + 3] = m[i + 1];
    }
    if (l % 4 === 3) await onStep?.(l / COUNT);
  }
  const tex = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, COUNT); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { albedo: tex(alb, true), normal: tex(nrm, false) };
}

const dataTex = (d, w, h, o = {}) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = o.aniso || 1; t.needsUpdate = true; return t; };

/** Smoke, cloud and fire puffs. RG normal, B heat, A density. 4 x 2 variants in one sheet. */
export function buildPuffs(size = 256) {
  const W = size * 4, Ht = size * 2, out = new Uint8Array(W * Ht * 4);
  for (let v = 0; v < 8; v++) {
    const a = tileFbm(size, 3, 6, 41 + v * 7, 0.58), b = tileFbm(size, 6, 5, 97 + v * 13, 0.6), w = tileFbm(size, 2, 3, 15 + v * 5, 0.5);
    const den = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2;
      const rr = Math.hypot(dx, dy) + (a[i] - 0.5) * 0.85 + (w[i] - 0.5) * 0.45;
      den[i] = clamp(1 - rr * 1.12) * clamp((1 - Math.hypot(dx, dy)) * 5);
    }
    const ox = (v % 4) * size, oy = Math.floor(v / 4) * size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, s = (q, p) => den[clamp(p, 0, size - 1) * size + clamp(q, 0, size - 1)];
      const nx = (s(x - 3, y) - s(x + 3, y)) * 3.4 + (b[i] - 0.5) * 0.3, ny = (s(x, y - 3) - s(x, y + 3)) * 3.4 + (a[i] - 0.5) * 0.3;
      const o = ((oy + y) * W + ox + x) * 4;
      out[o] = clamp(128 + nx * 110, 0, 255); out[o + 1] = clamp(128 + ny * 110, 0, 255); out[o + 2] = clamp(den[i] * 1.5 * (0.35 + b[i] * 1.3), 0, 1) * 255; out[o + 3] = clamp(Math.pow(den[i], 0.62) * 1.12) * 255;
    }
  }
  return dataTex(out, W, Ht, { clamp: true });
}

/** Tiling wave normals (RG), foam (B) and fine ripple height (A). */
export function buildWaves(size = 512) {
  const hgt = new Float32Array(size * size), r = rng(77);
  const waves = Array.from({ length: 46 }, () => { const a = r.range(-1.1, 1.1) + 0.6, k = Math.floor(3 + r() * r() * 34); return { kx: Math.round(Math.cos(a) * k), ky: Math.round(Math.sin(a) * k), p: r() * TAU, a: 1 / Math.pow(k, 1.15) }; });
  for (const w of waves) for (let y = 0; y < size; y++) { const fy = y / size * TAU * w.ky + w.p; for (let x = 0; x < size; x++) { const s = Math.sin(x / size * TAU * w.kx + fy); hgt[y * size + x] += w.a * (1 - Math.abs(s)) * 1.6 - w.a; } }
  const f1 = tileFbm(size, 10, 5, 5, 0.62), f2 = tileFbm(size, 22, 4, 8, 0.6), out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, a = hgt[y * size + (x + 1) % size] - hgt[y * size + (x + size - 1) % size], b = hgt[((y + 1) % size) * size + x] - hgt[((y + size - 1) % size) * size + x];
    const foam = clamp(1 - Math.abs(f1[i] - 0.5) * 9) * 0.7 + clamp(1 - Math.abs(f2[i] - 0.5) * 8) * 0.5;
    out[i * 4] = clamp(128 - a * 620, 0, 255); out[i * 4 + 1] = clamp(128 - b * 620, 0, 255); out[i * 4 + 2] = clamp(foam) * 255; out[i * 4 + 3] = clamp(f1[i]) * 255;
  }
  return dataTex(out, size, size, { aniso: 8 });
}

/** Noise used all over: R fine, G broad, B cells, A cirrus. */
export function buildNoise(size = 256) {
  const a = tileFbm(size, 8, 5, 3), b = tileFbm(size, 3, 5, 9), c = tileNoise(size, 32, 17), d = tileFbm(size, 4, 6, 27, 0.62), o = new Uint8Array(size * size * 4);
  for (let i = 0; i < a.length; i++) { o[i * 4] = a[i] * 255; o[i * 4 + 1] = b[i] * 255; o[i * 4 + 2] = c[i] * 255; o[i * 4 + 3] = d[i] * 255; }
  return dataTex(o, size, size, { aniso: 2 });
}

/** Bullet holes. R when each hole appears, G the hole, B the bright torn rim. */
export function buildHoles(size = 256) {
  const c = mk(size), r = rng(5); c.setTransform(size / 256, 0, 0, size / 256, 0, 0); c.fillStyle = 'rgb(255,0,0)'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) { const x = 14 + r() * 228, y = 14 + r() * 228, s = 2.2 + r() * 2.8, t = Math.floor(12 + i / 26 * 225); c.fillStyle = `rgb(${t},0,0)`; c.beginPath(); c.arc(x, y, s * 3.4, 0, TAU); c.fill(); c.fillStyle = `rgb(${t},60,0)`; c.beginPath(); c.arc(x, y, s * 2.5, 0, TAU); c.fill(); c.fillStyle = `rgb(${t},0,255)`; c.beginPath(); for (let k = 0; k < 11; k++) { const a = k / 11 * TAU, q = s * (k % 2 ? 1.25 : 2); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); c.fillStyle = `rgb(${t},255,0)`; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill(); }
  const t = new THREE.CanvasTexture(c.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}

/** Splashes of oil for the windscreen. */
export function buildOil(size = 512) {
  const c = mk(size), r = rng(8); c.setTransform(size / 256, 0, 0, size / 256, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) { const x = r() * 256, y = r() * 256, s = 0.6 + r() * r() * r() * 17, t = 70 + Math.floor(r() * 185); c.fillStyle = `rgb(${t},${t},${t})`; c.beginPath(); c.ellipse(x, y, s, s * (0.7 + r() * 0.5), r() * 3, 0, TAU); c.fill(); if (s > 3) { const g = c.createLinearGradient(0, y, 0, y + s * 9); g.addColorStop(0, `rgba(${t},${t},${t},.9)`); g.addColorStop(1, `rgba(${t},${t},${t},0)`); c.fillStyle = g; c.fillRect(x - s * 0.3, y, s * 0.6, s * 9); for (let k = 0; k < 7; k++) { c.fillStyle = `rgb(${t},${t},${t})`; c.beginPath(); c.arc(x + (r() - 0.5) * s * 5, y + (r() - 0.5) * s * 5, r() * s * 0.25, 0, TAU); c.fill(); } } }
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.NoColorSpace; return t;
}
