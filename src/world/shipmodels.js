import * as THREE from 'three';
import { Kit, hull } from './kit.js';
import { LAYER as L } from './textures.js';
import { SHIPS, CARS } from './targets.js';
import { LEV } from '../enemies/leviathan.js';
import { rng, TAU, lerp } from '../core/math.js';

const win = (k, w, h, d, x, y, z, tint, o = {}) => { k.tint(tint).box(w, h, d, x, y, z, L.HULL, { top: L.SMOOTH, s: 6, ...o }); k.tint(0x20292e); const n = Math.max(2, Math.round(w / 1.5)); for (const s of [1, -1]) for (let i = 0; i < n; i++) k.box(w / n * 0.62, 0.8, 0.12, x + (i + 0.5 - n / 2) * w / n, y + h * 0.58, z + s * (d / 2 + 0.02), L.GLASS); const m = Math.max(2, Math.round(d / 1.7)); for (const s of [1, -1]) for (let i = 0; i < m; i++) k.box(0.12, 0.8, d / m * 0.62, x + s * (w / 2 + 0.02), y + h * 0.58, z + (i + 0.5 - m / 2) * d / m, L.GLASS); };
const aa = (k, x, y, z, a = 0) => { k.push(x, y, z, a); k.tint(0x6d7476).cyl(1.7, 1.7, 1.1, 0, 0, 0, L.PLATE, { open: true, n: 10 }).tint(0x3b4042).cyl(0.4, 0.3, 1.2, 0, 0, 0, L.SMOOTH, { n: 6 }); for (const s of [-0.25, 0.25]) k.rod([s, 1.2, 0], [s, 2.3, -2], 0.09, L.SMOOTH); k.box(1.1, 0.8, 0.12, 0, 0.9, -0.5, L.PLATE); k.pop(); };
const rail = (k, pts, y) => { k.tint(0x9da2a1); for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; k.rod([a[0], y + 1, a[1]], [b[0], y + 1, b[1]], 0.05, L.SMOOTH, 3); k.rod([a[0], y, a[1]], [a[0], y + 1, a[1]], 0.05, L.SMOOTH, 3); } };
const boat = (k, x, y, z) => { k.tint(0xb9b3a0); k.push(x, y, z); k.loft([[0, 0.1], [1.4, 0.8], [3, 1], [5, 0.9], [6.4, 0.5]].map(([q, w]) => [[-w, 1, q - 3.2], [-w * 0.7, 0.2, q - 3.2], [0, 0, q - 3.2], [w * 0.7, 0.2, q - 3.2], [w, 1, q - 3.2]]), L.PLATE, { flip: false }); k.tint(0x6f7b66).box(1.7, 0.2, 5.6, 0, 1, 0, L.CLOTH); k.pop(); };
const funnel = (k, x, y, z, r, h, tint, band, lean = 0) => { k.tint(tint).cyl(r, r * 0.92, h, x, y, z, L.PLATE, { n: 16, open: true, rx: lean }); k.tint(band).cyl(r * 0.965, r * 0.955, h * 0.16, x, y + h * 0.72, z + Math.sin(lean) * h * 0.72, L.SMOOTH, { n: 16, open: true, rx: lean }); k.tint(0x0a0a0a).cyl(r * 0.88, r * 0.3, -0.6, x, y + h - 0.1, z + Math.sin(lean) * h, L.RUST, { n: 16 }); k.tint(0x6b6f6e); k.rod([x + r * 0.9, y, z - r * 0.6], [x + r * 0.9, y + h + 1, z - r * 0.6 + Math.sin(lean) * h], 0.14, L.SMOOTH); };
const mast = (k, x, y, z, h, lamp) => { k.tint(0x5d6363); k.rod([x, y, z], [x, y + h, z], 0.22, L.SMOOTH, 6).rod([x - 2.2, y, z + 2], [x, y + h * 0.72, z], 0.12, L.SMOOTH).rod([x + 2.2, y, z + 2], [x, y + h * 0.72, z], 0.12, L.SMOOTH).rod([x - 3.4, y + h * 0.72, z], [x + 3.4, y + h * 0.72, z], 0.1, L.SMOOTH).rod([x - 2.2, y + h * 0.88, z], [x + 2.2, y + h * 0.88, z], 0.08, L.SMOOTH); k.box(2, 1.1, 2, x, y + h * 0.5, z, L.PLATE, { bottom: true }); if (lamp) { k.emi = 5; k.tint(0xffa040).cyl(0.5, 0.5, 1.2, x, y + h, z, L.SMOOTH, { n: 8 }); k.emi = 0; k.tint(0x3a3a38).cyl(0.75, 0.1, 0.7, x, y + h + 1.2, z, L.SMOOTH, { n: 8 }); } };

/** Main gun house. The barrels point along -z. */
export function turretGeometry(big, foe) {
  const k = new Kit(), t = foe ? 0x5a5d60 : 0x8d9698, s = big ? 1 : 0.52; k.push(0, 0, 0, 0, 0, 0, s);
  k.tint(t).cyl(5.4, 5.4, 1.4, 0, -1.2, 0, L.PLATE, { n: 18 }); k.box(9.4, 3.4, 10.4, 0, 0, 0.8, L.HULL, { tx: 0.86, tz: 0.74, lean: 0.9, top: L.PLATE }); k.tint(foe ? 0x44474a : 0x767e80).box(8.6, 0.4, 3, 0, 3.3, 2.4, L.PLATE);
  for (const x of big ? [-2.6, 0, 2.6] : [-1.7, 1.7]) { k.tint(0x44484a).rod([x, 1.7, -3], [x, 2.5, -8], 0.62, L.SMOOTH, 9).rod([x, 2.5, -8], [x, 3.6, -15.5], 0.42, L.SMOOTH, 9); k.tint(0x15171a).cyl(0.46, 0.46, 0.3, x, 3.6, -15.5, L.SMOOTH, { n: 9, rx: -1.42 }); }
  return k.build();
}

const make = {
  /* The worn-out carrier: patched deck, leaning funnel, one lamp always lit. */
  everlight(k, S) {
    const r = rng(12); hull(k, S.L, S.B * 0.94, S.H, { paint: 0x8d9aa0, boot: 0x6b3026, bow: 0.3, stern: 0.16, square: true, deck: L.PLATE, deckTint: 0x777e7e });
    const D = S.deck, y = D.y, w = D.w, z0 = D.z0 - 4, z1 = D.z1 + 4;
    k.tint(0x7d8586).box(w * 2, 1.5, z1 - z0, 0, y - 1.62, (z0 + z1) / 2, L.PLATE, { bottom: true, top: L.DECK, topTint: 0xb3a58a, s: 10 });
    k.tint(0x6d7474); for (let i = 0; i < 15; i++) { const z = lerp(z0 + 8, z1 - 8, i / 14); for (const s of [-1, 1]) k.rod([s * (w - 0.6), y - 1.5, z], [s * S.B * 0.42, S.H * 0.72, z], 0.28, L.RUST, 4); }
    // Patches, stains and faded paint on the deck.
    for (let i = 0; i < 17; i++) { k.tint([0x8f8a80, 0x9c7a5a, 0x7c7468, 0xa89a80][i % 4]).box(r.range(2, 6), 0.05, r.range(3, 9), r.range(-w + 4, w - 4), y - 0.12, r.range(z0 + 10, z1 - 10), i % 3 ? L.PLATE : L.RUST); }
    k.tint(0xd9d2bd); for (let z = z0 + 14; z < z1 - 14; z += 13) k.box(0.55, 0.06, 7, 0, y - 0.11, z, L.SMOOTH); for (const s of [-1, 1]) k.box(0.5, 0.06, z1 - z0 - 8, s * (w - 1.6), y - 0.11, 0, L.SMOOTH);
    k.tint(0xe0a23c); for (let i = 0; i < 6; i++) k.box(1.5, 0.06, 5, -w + 4 + i * (w * 2 - 8) / 5, y - 0.1, z1 - 7, L.SMOOTH);
    k.tint(0x34383a); for (let i = 0; i < 6; i++) k.rod([-w + 1, y + 0.06, z1 - 26 - i * 9], [w - 1, y + 0.06, z1 - 26 - i * 9], 0.06, L.SMOOTH, 4);
    k.tint(0x5f6666).box(13, 0.06, 15, 0, y - 0.11, -52, L.PLATE).box(13, 0.06, 15, 0, y - 0.11, 38, L.PLATE);
    // Bow numeral built from strips: a lantern.
    k.tint(0xe0a23c).box(5, 0.07, 0.8, 0, y - 0.1, z0 + 12, L.SMOOTH).box(5, 0.07, 0.8, 0, y - 0.1, z0 + 20, L.SMOOTH).box(0.8, 0.07, 8, -2.3, y - 0.1, z0 + 16, L.SMOOTH).box(0.8, 0.07, 8, 2.3, y - 0.1, z0 + 16, L.SMOOTH).box(1.8, 0.07, 3.6, 0, y - 0.1, z0 + 16, L.SMOOTH);
    // Island.
    k.tint(0x8d9aa0); k.box(7.5, 5.5, 31, w + 1.6, y - 0.4, 12, L.HULL, { bottom: true, s: 8 }); win(k, 6.6, 4, 15, w + 1.6, y + 5, 4, 0x95a2a7); win(k, 7.6, 3, 8, w + 1.4, y + 9, 1.5, 0x9ba8ac); k.tint(0x6a7376).box(8.6, 0.35, 10, w + 1.4, y + 12, 1.5, L.PLATE); rail(k, [[w - 2.8, -3.2], [w - 2.8, 6.2], [w + 5.6, 6.2], [w + 5.6, -3.2], [w - 2.8, -3.2]], y + 12.3);
    funnel(k, w + 2, y + 5, 17.5, 3, 14, 0x808c91, 0xe0a23c, 0.07); mast(k, w + 1.6, y + 12.3, 3, 17, true);
    for (let i = 0; i < 4; i++) k.tint(0x9a5a34).box(0.12, 2, 1.6, w - 2.2, y + 0.6, -1 + i * 7, L.RUST);
    for (const [x, , z] of S.aa) { const s = Math.sign(x); k.tint(0x747c7e).box(4.4, 0.6, 7, x + s * 1.6, y - 3.2, z, L.PLATE, { bottom: true }); aa(k, x + s * 1.8, y - 2.6, z, -s * 1.57); }
    for (const z of [-34, -22, 52, 64]) boat(k, -w - 1.2, y - 5.2, z);
    k.tint(0xa79a7c); for (let i = 0; i < 9; i++) k.box(1.6, 1.5, 1.6, w - 3 - (i % 3) * 1.9, y - 0.1 + (i > 7 ? 1.5 : 0), 33 + Math.floor(i / 3) * 1.9, L.CRATE, { s: 1.6 }); k.tint(0x56604f).box(2.2, 1.7, 4.4, w - 3.2, y - 0.1, 44, L.PLATE);
    k.tint(0x73563a).box(1.2, 3.6, 9, -9, S.H * 0.4, -S.L * 0.36, L.RUST);
  },
  nightglass(k, S) {
    hull(k, S.L, S.B * 0.96, S.H, { paint: 0x4c5055, boot: 0x4a1c18, bow: 0.26, stern: 0.1, square: true, rake: 0.09, deck: L.PLATE, deckTint: 0x3f4346 });
    const y = 18.6, w = 16; k.tint(0x44484c).box(w * 2, 1.6, S.L + 6, 0, y - 1.7, 0, L.PLATE, { bottom: true, top: L.TARMAC, topTint: 0x777a7c, s: 14 }); k.tint(0x3a3e41); for (let i = 0; i < 15; i++) for (const s of [-1, 1]) k.rod([s * (w - 0.6), y - 1.6, -110 + i * 15.6], [s * 12.6, 11, -110 + i * 15.6], 0.3, L.PLATE, 4);
    k.tint(0xc23a22); for (let z = -108; z < 108; z += 15) k.box(0.7, 0.06, 8, 0, y - 0.1, z, L.SMOOTH); k.tint(0xb7b1a2); for (const s of [-1, 1]) k.box(0.6, 0.06, S.L - 8, s * 13, y - 0.1, 0, L.SMOOTH);
    k.tint(0xb7b1a2); k.push(0, y - 0.08, -88); k.face([[0, 0, 11], [7, 0, 0], [0, 0, -13], [-7, 0, 0]], L.SMOOTH); k.tint(0x1a1b1d).push(0, 0.02, 0).face([[0, 0, 9], [5.6, 0, 0], [0, 0, -11], [-5.6, 0, 0]], L.SMOOTH).pop(); k.tint(0xc23a22).push(0, 0.04, 0).face([[0, 0, 6], [1.7, 0, 0], [0, 0, -5], [-1.7, 0, 0]], L.SMOOTH).pop(); k.pop();
    k.tint(0x505459).box(8, 7, 38, -w - 1.6, y - 0.6, 6, L.HULL, { bottom: true }); win(k, 7, 5, 17, -w - 1.6, y + 6.4, -3, 0x55595e, { taper: 0.92 }); win(k, 6, 3.6, 9, -w - 1.6, y + 11.4, -5, 0x5b6065, { taper: 0.9 }); for (const z of [12, 21]) funnel(k, -w - 2, y + 6, z, 2.6, 12, 0x4a4e52, 0xc23a22, 0.16); mast(k, -w - 1.6, y + 15, -4, 19); k.tint(0x505459).box(5, 5, 11, w + 1.6, y - 0.6, 46, L.HULL, { bottom: true });
    for (const [x, , z] of [...S.aa, ...S.flak]) { const s = Math.sign(x); k.tint(0x44484c).box(5, 0.7, 8, x + s * 2.4, y - 3, z, L.PLATE, { bottom: true }); aa(k, x + s * 2.6, y - 2.3, z, -s * 1.57); }
    for (let i = 0; i < 5; i++) { k.push(6 - (i % 2) * 4, y + 0.9, 70 + i * 8, 0.5); k.tint(0x3d4044).box(1.1, 1.2, 7, 0, 0, 0, L.PLATE).box(10, 0.2, 1.8, 0, 0.4, -1, L.PLATE).box(3.4, 0.15, 1, 0, 0.6, 3.2, L.PLATE).box(0.15, 1.5, 1.1, 0, 0.7, 3.2, L.PLATE).pop(); }
  },
  battleship(k, S) {
    const top = hull(k, S.L, S.B, S.H, { paint: 0x55595d, boot: 0x4a1c18, bow: 0.36, stern: 0.2, flare: 0.32, sheer: 0.34, rake: 0.1, draft: 8, deckTint: 0x8f8069 });
    k.tint(0x5a5e62).box(18, 3.6, 74, 0, S.H, 4, L.HULL, { taper: 0.94 }); k.cyl(6, 6, 4.4, 0, S.H, -44, L.PLATE, { n: 18 });
    win(k, 13, 5, 26, 0, S.H + 3.6, -10, 0x5e6266, { taper: 0.92 }); win(k, 10, 4.4, 15, 0, S.H + 8.6, -14, 0x62666a, { taper: 0.9 }); win(k, 8, 4, 9, 0, S.H + 13, -16, 0x666a6e, { taper: 0.88 }); win(k, 9.4, 3, 7, 0, S.H + 17, -16.5, 0x6a6e72); k.tint(0x4b4f53).cyl(1.6, 1.4, 6, 0, S.H + 20, -16, L.PLATE); k.box(9, 1.6, 1.8, 0, S.H + 25, -16, L.PLATE, { bottom: true });
    mast(k, 0, S.H + 20, -11, 17); for (const z of [5, 17]) funnel(k, 0, S.H + 3.6, z, 3.6, 15, 0x505458, 0xc23a22, 0.12); win(k, 9, 6, 12, 0, S.H + 3.6, 32, 0x5e6266, { taper: 0.9 }); mast(k, 0, S.H + 9.6, 33, 20);
    for (const [x, , z] of S.aa) aa(k, x || 0, x ? S.H + 3.6 : S.H + 0.2, z, x ? -Math.sign(x) * 1.2 : 0); for (const s of [-1, 1]) for (const z of [-24, -4, 14, 28]) { k.push(s * 10.6, S.H, z, -s * 1.4); k.tint(0x5a5e62).box(4, 2.6, 4.6, 0, 0, 0, L.HULL, { taper: 0.86 }); for (const q of [-0.7, 0.7]) k.rod([q, 1.4, -2], [q, 2.4, -6.4], 0.2, L.SMOOTH); k.pop(); }
    for (const z of [22, 38]) for (const s of [-1, 1]) boat(k, s * 7.4, S.H + 4.4, z); rail(k, top.filter((_, i) => i % 2 === 0).map(([w, , z]) => [w * 0.97, z]), S.H + 0.6); rail(k, top.filter((_, i) => i % 2 === 0).map(([w, , z]) => [-w * 0.97, z]), S.H + 0.6);
  },
  destroyer(k, S, foe) {
    const p = foe ? 0x5b5f63 : 0x92a0a6, b = foe ? 0xc23a22 : 0xe0a23c; const top = hull(k, S.L, S.B, S.H, { paint: p, boot: foe ? 0x4a1c18 : 0x6b3026, bow: 0.42, stern: 0.16, flare: 0.36, sheer: 0.55, rake: 0.13, draft: 4, deck: L.PLATE, deckTint: foe ? 0x4c4f52 : 0x7c8586 });
    win(k, 7.6, 3.4, 14, 0, S.H, -21, p, { taper: 0.94 }); win(k, 6.6, 3, 8, 0, S.H + 3.4, -21.5, p, { taper: 0.92 }); win(k, 7.4, 2.4, 5, 0, S.H + 6.4, -22, p); mast(k, 0, S.H + 8.8, -18, 13, !foe); for (const z of [-7, 7]) funnel(k, 0, S.H, z, 2, 9, p, b, 0.17); k.tint(p).box(5.6, 2.6, 13, 0, S.H, 24, L.HULL, { taper: 0.95 });
    for (const z of [0, 14.5]) { k.push(0, S.H + 0.2, z, 0.35); k.tint(foe ? 0x44474a : 0x77807f).cyl(1.6, 1.6, 0.6, 0, 0, 0, L.PLATE); for (const q of [-1.2, 0, 1.2]) k.rod([q, 1.1, -3.4], [q, 1.1, 3.4], 0.5, L.SMOOTH, 8); k.pop(); }
    for (const [x, , z] of [...S.aa, ...(S.flak || [])]) aa(k, x, z > 15 && z < 31 ? S.H + 2.6 : S.H + 0.4, z, z > 0 ? Math.PI : 0); for (const s of [-1, 1]) boat(k, s * 4.4, S.H + 1.4, -2); rail(k, top.map(([w, , z]) => [w * 0.95, z]), S.H + 0.2); rail(k, top.map(([w, , z]) => [-w * 0.95, z]), S.H + 0.2);
  },
  freighter(k, S) {
    hull(k, S.L, S.B, S.H, { paint: 0x5d5147, boot: 0x6b3026, bow: 0.2, stern: 0.14, flare: 0.14, sheer: 0.3, draft: 5, deck: L.PLATE, deckTint: 0x7a6455 });
    win(k, 12, 4, 15, 0, S.H, 28, 0xcfc5ae); win(k, 10, 3.4, 10, 0, S.H + 4, 27, 0xd6ccb6); win(k, 12.4, 2.6, 5, 0, S.H + 7.4, 24.5, 0xd6ccb6); funnel(k, 0, S.H + 7, 31, 2.3, 8, 0x2c2c2e, 0xc23a22);
    for (const z of [-32, -14, 5]) { k.tint(0x7b7263).box(8.6, 1.4, 11, 0, S.H, z, L.PLATE, { top: L.CLOTH, topTint: 0x7d7a66 }); } for (const z of [-23, -4.5]) { k.tint(0xb29a62).rod([0, S.H, z], [0, S.H + 17, z], 0.42, L.SMOOTH, 7); for (const s of [-1, 1]) for (const q of [-1, 1]) { k.rod([s * 0.8, S.H + 2.4, z], [s * 4, S.H + 13, z + q * 8], 0.18, L.SMOOTH); k.rod([0, S.H + 16.6, z], [s * 4, S.H + 13, z + q * 8], 0.04, L.SMOOTH, 3); } }
    k.tint(0xa79a7c); for (let i = 0; i < 12; i++) k.box(2.2, 2, 2.2, -4 + (i % 4) * 2.6, S.H + 1.4 + (i > 7 ? 2 : 0), -15 + Math.floor((i % 8) / 4) * 2.4, L.CRATE, { s: 2.2 }); aa(k, 0, S.H + 2, -44); for (const s of [-1, 1]) boat(k, s * 6, S.H + 5, 33);
  },
  tanker(k, S) {
    hull(k, S.L, S.B, S.H, { paint: 0x4d4a48, boot: 0x7a2f22, bow: 0.18, stern: 0.12, flare: 0.1, sheer: 0.3, draft: 6, deck: L.PLATE, deckTint: 0x7d4a38 });
    win(k, 12, 4.4, 14, 0, S.H, 41, 0xcfc5ae); win(k, 10, 3.2, 9, 0, S.H + 4.4, 40, 0xd6ccb6); funnel(k, 0, S.H + 7, 45, 2.4, 7, 0x2c2c2e, 0xc23a22); win(k, 9, 5.4, 6, 0, S.H + 2, -6, 0xcfc5ae); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.tint(0x8a5a46).cyl(1.7, 1.7, 1.1, s * 3.6, S.H, -44 + i * 11, L.PLATE, { n: 10 }); k.tint(0x9b8f7a); for (const x of [-0.9, 0, 0.9]) k.rod([x, S.H + 1.5, -46], [x, S.H + 1.5, 32], 0.24, L.SMOOTH, 6); mast(k, 0, S.H + 7, -6, 10); aa(k, 0, S.H + 1.6, -49);
  },
  submarine(k, S) {
    const rows = []; for (let i = 0; i <= 18; i++) { const t = i / 18, z = lerp(-S.L / 2, S.L / 2, t), r = 3.4 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0.012, t * 0.985 + 0.01))), 0.52); rows.push(Array.from({ length: 15 }, (_, j) => { const a = j / 14 * TAU; return [Math.cos(a) * r, 0.7 + Math.sin(a) * r * 0.92, z]; })); } k.loft(rows, L.HULL, { wrap: true, tint: (P) => (P[1] > 0.4 ? 0x4a4e50 : 0x3a2320), s: 9 });
    k.tint(0x44484a).box(3, 0.7, 52, 0, 3.4, 0, L.PLATE, { taper: 0.9 }).box(3.2, 5, 11, 0, 3.9, -3, L.HULL, { tx: 0.8, tz: 0.8 }).box(4.4, 1.1, 5, 0, 8.7, -3, L.PLATE, { bottom: true }); k.tint(0x6a6f70).rod([0, 9, -3.5], [0, 14, -3.5], 0.16, L.SMOOTH).rod([0.5, 9, -2], [0.5, 12.6, -2], 0.12, L.SMOOTH).rod([0, 9.6, -3], [0, 4.4, -31], 0.05, L.SMOOTH, 3).rod([0, 9.6, -3], [0, 4.2, 30], 0.05, L.SMOOTH, 3); k.push(0, 4, -13); k.tint(0x3d4143).cyl(0.7, 0.5, 1.2, 0, 0, 0, L.SMOOTH).rod([0, 1.4, 1], [0, 2, -4.4], 0.17, L.SMOOTH).pop(); k.tint(0xc9c2ae).box(0.06, 1.5, 0.5, 1.4, 5.4, -5, L.SMOOTH).box(0.06, 1.5, 0.5, 1.4, 5.4, -4, L.SMOOTH);
  },
  patrol(k, S) { hull(k, S.L, S.B, S.H, { paint: 0x5b5f63, bow: 0.5, stern: 0.05, square: true, flare: 0.3, sheer: 0.4, rake: 0.16, draft: 1.4, deck: L.PLATE, deckTint: 0x55585b }); win(k, 3.6, 2.4, 6, 0, S.H, 0.5, 0x64686c, { taper: 0.88 }); mast(k, 0, S.H + 2.4, 2, 5); aa(k, 0, S.H + 0.4, -7); k.tint(0x44484a); for (const s of [-1, 1]) k.rod([s * 2.2, S.H + 0.7, 2], [s * 2.2, S.H + 0.7, 9], 0.36, L.SMOOTH, 8); },
};
const geos = new Map();
export function shipGeometry(type, team) {
  const key = type + team; if (geos.has(key)) return geos.get(key); const S = SHIPS[type], k = new Kit(); make[S.model || type](k, S, team === 1); const g = k.build(); geos.set(key, g); return g;
}

/* ------------------------------------------------------------ railway */
export function carGeometry(type) {
  const key = 'car' + type; if (geos.has(key)) return geos.get(key); const k = new Kit(), C = CARS[type], n = C.len - 1.4; const steel = 0x55585a;
  const wheels = (l, r, c) => { k.tint(0x2e2f30); for (let i = 0; i < c; i++) for (const s of [-1, 1]) k.cyl(r, r, 0.22, s * 0.86 + (s < 0 ? -0.2 : 0), r, -l / 2 + (i + 0.5) * l / c, L.SMOOTH, { n: 12, rz: -Math.PI / 2, bottom: true }); };
  if (type === 'loco') {
    wheels(n - 3, 0.78, 6); k.tint(0x3b3e40).box(2.5, 0.5, n, 0, 1.3, 0, L.PLATE, { bottom: true }); k.push(0, 2.9, -n / 2 + 0.6, 0, Math.PI / 2).tint(0x44484a).cyl(1.28, 1.28, 11.6, 0, 0, 0, L.PLATE, { n: 18, bottom: true }).pop(); k.tint(0x5b5f61); for (const z of [-7, -4.6, -2.2, 0.2]) { k.push(0, 2.9, z, 0, Math.PI / 2).cyl(1.34, 1.34, 0.18, 0, 0, 0, L.SMOOTH, { n: 18 }).pop(); }
    k.tint(0x2b2c2d).cyl(0.42, 0.56, 1.1, 0, 4.1, -n / 2 + 1.8, L.RUST, { n: 12, open: true }).cyl(0.5, 0.42, 0.7, 0, 4.1, -n / 2 + 5, L.PLATE).cyl(0.5, 0.42, 0.7, 0, 4.1, -n / 2 + 8, L.PLATE); win(k, 2.9, 2.9, 3.6, 0, 1.8, n / 2 - 4.4, 0x4b4f51); k.tint(0x3a3d3f).box(3.2, 0.2, 4.2, 0, 4.7, n / 2 - 4.4, L.PLATE); k.tint(0x4b4f51).box(2.7, 2.1, 2.8, 0, 1.8, n / 2 - 1.2, L.PLATE, { top: L.CLIFF, topTint: 0x222222 });
    k.tint(0xc23a22).box(2.7, 0.35, 0.25, 0, 1.1, -n / 2 - 0.1, L.SMOOTH); k.tint(0x55595b).box(2.9, 1.5, 9, 0, 1.6, -3, L.HULL, { tx: 0.98 }); k.emi = 4; k.tint(0xffd9a0).cyl(0.24, 0.24, 0.1, 0, 3.1, -n / 2 - 0.05, L.SMOOTH, { n: 10, rx: -Math.PI / 2 }); k.emi = 0; for (const s of [-1, 1]) k.tint(0x8c8f90).rod([s * 1.05, 0.75, -6], [s * 1.05, 0.75, 4], 0.09, L.SMOOTH);
  } else {
    wheels(n - 2, 0.5, 4); k.tint(0x3b3e40).box(2.6, 0.5, n, 0, 0.9, 0, L.PLATE, { bottom: true });
    if (type === 'box') { k.tint(0x7a4a36).box(2.7, 2.7, n - 0.3, 0, 1.4, 0, L.DECK); k.tint(0x54453a).box(2.9, 0.35, n, 0, 4.1, 0, L.PLATE, { tx: 0.6 }); k.tint(0x5d3828).box(2.8, 2.2, 2.4, 0, 1.5, 0, L.CRATE); }
    if (type === 'ammo') { k.tint(steel).box(2.8, 2.6, n - 0.3, 0, 1.4, 0, L.HULL, { tx: 0.86 }); k.tint(0xd9a522); for (const z of [-4, 0, 4]) k.box(2.86, 0.5, 1.2, 0, 2.4, z, L.SMOOTH); }
    if (type === 'tank') { k.push(0, 2.6, -n / 2 + 0.6, 0, Math.PI / 2).tint(0x6b3a2a).cyl(1.25, 1.25, n - 1.2, 0, 0, 0, L.PLATE, { n: 16, bottom: true }).pop(); k.tint(0x55595b).cyl(0.5, 0.5, 0.6, 0, 3.7, 0, L.PLATE); }
    if (type === 'gun' || type === 'flak') { k.tint(steel).box(2.8, 1.7, n - 0.3, 0, 1.4, 0, L.HULL); for (const z of type === 'gun' ? [-3.6, 0, 3.6] : [-3, 3]) { k.push(0, 3.1, z, z * 0.4); k.tint(0x4b4f52).cyl(1.15, 1, 0.9, 0, 0, 0, L.PLATE, { n: 12 }); for (const s of [-0.3, 0.3]) k.rod([s, 0.6, 0], [s, 2, -2.4], type === 'flak' ? 0.14 : 0.08, L.SMOOTH); k.pop(); } }
  }
  const g = k.build(); geos.set(key, g); return g;
}

/* ------------------------------------------------------------ the Leviathan */
export function leviathanGeometry() {
  if (geos.has('lev')) return geos.get('lev'); const k = new Kit(), P = 0x55585c, D = 0x3b3e42, R = 0xc23a22;
  for (const x of [-14, 14]) { const rows = [[-31, 1.4], [-29, 3.2], [-24, 4.6], [-14, 5.6], [2, 6], [18, 5.4], [30, 3.8], [40, 2.4], [44, 1]].map(([z, r]) => Array.from({ length: 19 }, (_, j) => { const a = j / 18 * TAU, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.abs(c) ** 0.8 * r * 0.86, 1.4 + (z > 20 ? (z - 20) * 0.1 : 0) + Math.sign(s) * Math.abs(s) ** 0.8 * r * 1.12, z]; })); k.loft(rows, L.HULL, { wrap: true, s: 11, tint: (p) => (p[1] < -1 ? 0x7b7f82 : P) }); }
  const wing = (s) => { const st = [[0, 26, 4.4], [14, 26, 4.2], [30, 21, 3.2], [52, 16, 2.2], [72, 11, 1.3], [82, 7, 0.7], [84, 4, 0.2]]; const f = [[0, 0], [0.04, 0.5], [0.14, 0.9], [0.34, 1], [0.6, 0.76], [0.82, 0.4], [1, 0.02]]; for (const up of [1, -1]) k.loft(st.map(([x, c, t]) => f.map(([q, h]) => [s * x, 1.4 + x * 0.018 + up * h * t * (up > 0 ? 0.62 : 0.45), -15 + x * 0.16 + q * c])), L.HULL, { flip: (s > 0) === (up > 0), s: 11, tint: (p) => (Math.abs(p[0]) > 72 ? R : up > 0 ? P : 0x7b7f82) }); }; wing(1); wing(-1);
  k.tint(P).box(22, 9, 30, 0, -3.4, -2, L.HULL, { bottom: true, taper: 0.9 }); win(k, 13, 4.4, 9, 0, 5.4, -15, 0x5b5f63, { taper: 0.82 }); k.tint(0x1f262a).box(12, 1.8, 0.4, 0, 6.6, -19.8, L.GLASS); k.tint(D).cyl(4, 3.4, 3, 0, 9.6, 4, L.PLATE, { n: 18 });
  k.tint(P).box(54, 1.3, 9, 0, 4.6, 38, L.HULL, { bottom: true, taper: 0.94 }); for (const x of [-26, -14, 14, 26]) { k.tint(P).box(1, 13, 9.4, x, 5, 38.4, L.HULL, { tz: 0.62, lean: 1.6 }); k.tint(R).box(1.1, 2.6, 6.2, x, 14.6, 39.6, L.SMOOTH, { tz: 0.9 }); }
  for (const [x, y, z] of LEV.engines) { k.push(x, y, z); k.tint(P); k.loft([[-5.6, 2], [-5, 2.7], [-2, 2.9], [4, 2.3], [9, 0.5]].map(([q, r]) => Array.from({ length: 15 }, (_, j) => { const a = j / 14 * TAU; return [Math.cos(a) * r, Math.sin(a) * r, q]; })), L.PLATE, { wrap: true, s: 6 }); k.tint(0x15171a).cyl(2, 2, 0.1, 0, 0, -5.55, L.GRID, { n: 14, rx: -Math.PI / 2 }); k.tint(R).cyl(0.7, 0.05, 2, 0, 0, -5.5, L.SMOOTH, { n: 10, rx: -Math.PI / 2 }); k.pop(); }
  for (const s of [-1, 1]) { k.push(s * 44, 4.35, -1, 0); k.tint(0xcfc9bb).face([[0, 0, 5], [4, 0, 0], [0, 0, -6], [-4, 0, 0]], L.SMOOTH); k.tint(0x111214).push(0, 0.05, 0).face([[0, 0, 4], [3.1, 0, 0], [0, 0, -5], [-3.1, 0, 0]], L.SMOOTH).pop(); k.tint(R).push(0, 0.1, 0).face([[0, 0, 2.6], [0.9, 0, 0], [0, 0, -2.4], [-0.9, 0, 0]], L.SMOOTH).pop(); k.pop(); }
  k.tint(0x8c8f90); for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = 18 + (i >> 1) * 3; k.rod([s * x, 3.6, 4], [s * x, 4.6, 4], 0.1, L.SMOOTH, 3); }
  const g = k.build(); geos.set('lev', g); return g;
}
export function levPart(type) {
  const key = 'levp' + type; if (geos.has(key)) return geos.get(key); const k = new Kit();
  if (type === 'gun') { k.tint(0x34373a).cyl(2.6, 2.6, 1.4, 0, -1.4, 0, L.PLATE, { n: 14 }); const rows = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; rows.push(Array.from({ length: 13 }, (_, j) => { const b = j / 12 * TAU; return [Math.cos(b) * Math.cos(a) * 2.4, Math.sin(a) * 2.2, Math.sin(b) * Math.cos(a) * 2.4]; })); } k.tint(0x33444b).loft(rows, L.GLASS, { wrap: true, flip: true }); k.tint(0x1b1d1f); for (const s of [-0.5, 0.5]) k.rod([s, 0.7, 0], [s, 1.6, -4.4], 0.14, L.SMOOTH, 6); }
  if (type === 'engine') { k.tint(0xffffff); k.tint(0xd9a522); for (const a of [0, 1, 2, 3]) k.push(0, 0, -4.6, 0, 0, a * Math.PI / 2 + 0.4).box(0.35, 2.75, 0.5, 0, 0, 0, L.SMOOTH).pop(); }
  if (type === 'bay') { k.tint(0x2a2c2e).box(12, 1, 28, 0, -3.8, 0, L.GRID, { bottom: true }); k.tint(0xc23a22); for (const s of [-1, 1]) k.box(0.5, 1.4, 28, s * 6.2, -4.6, 0, L.SMOOTH, { bottom: true }); k.tint(0x6e4a34); for (let i = 0; i < 12; i++) k.push(-3.6 + (i % 3) * 3.6, -4.8, -10 + Math.floor(i / 3) * 6.6, 0, Math.PI / 2).cyl(0.8, 0.8, 4.2, 0, 0, 0, L.PLATE, { n: 9, bottom: true }).pop(); }
  const g = k.build(); geos.set(key, g); return g;
}
