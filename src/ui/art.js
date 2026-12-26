import { rng, TAU } from '../core/math.js';

/* Every picture here is drawn from scratch with canvas paths. All drawings fit a 100 x 100 box. */

const P = (c, pts, close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const oval = (c, x, y, a, b, r = 0) => { c.beginPath(); c.ellipse(x, y, a, b, r, 0, TAU); };

/** Lantern Squadron and unlockable emblems. */
export const EMBLEMS = {
  lantern: { name: 'The Lantern', price: 0, draw(c) {
    c.fillStyle = '#16343c'; hex(c, 50, 50, 48); c.fill(); c.strokeStyle = '#e8a33a'; c.lineWidth = 5; hex(c, 50, 50, 43); c.stroke();
    c.fillStyle = '#e9e0cc'; c.fillRect(34, 70, 32, 6); c.fillRect(38, 26, 24, 5); c.strokeStyle = '#e9e0cc'; c.lineWidth = 3.5; c.beginPath(); c.arc(50, 26, 9, Math.PI, 0); c.stroke();
    P(c, [[38, 31], [62, 31], [66, 70], [34, 70]]); c.stroke();
    c.fillStyle = '#f0a22e'; c.beginPath(); c.moveTo(50, 36); c.bezierCurveTo(64, 50, 60, 66, 50, 67); c.bezierCurveTo(40, 66, 38, 54, 50, 36); c.fill();
    c.fillStyle = '#ffe7a6'; oval(c, 50, 60, 4, 6); c.fill();
  } },
  moth: { name: 'Night Moth', price: 250, draw(c) {
    c.fillStyle = '#3a2338'; disc(c, 50, 50, 47); c.fill(); c.strokeStyle = '#d8c39a'; c.lineWidth = 4; disc(c, 50, 50, 42); c.stroke();
    c.fillStyle = '#d8c39a';
    for (const s of [-1, 1]) { c.save(); c.translate(50, 50); c.scale(s, 1); c.beginPath(); c.moveTo(2, -6); c.bezierCurveTo(14, -34, 38, -26, 34, -6); c.bezierCurveTo(32, 6, 16, 6, 2, 2); c.fill(); c.beginPath(); c.moveTo(2, 2); c.bezierCurveTo(20, 6, 28, 18, 18, 28); c.bezierCurveTo(10, 30, 4, 18, 2, 10); c.fill(); c.fillStyle = '#b5452c'; disc(c, 22, -13, 5); c.fill(); c.fillStyle = '#d8c39a'; c.strokeStyle = '#d8c39a'; c.lineWidth = 2; c.beginPath(); c.moveTo(1, -14); c.quadraticCurveTo(6, -26, 13, -30); c.stroke(); c.restore(); }
    oval(c, 50, 54, 4, 17); c.fill();
  } },
  kettle: { name: 'Kettle Club', price: 250, draw(c) {
    c.fillStyle = '#6d2f22'; shield(c); c.fill(); c.strokeStyle = '#ecdcb6'; c.lineWidth = 4; shield(c, 0.88); c.stroke();
    c.fillStyle = '#ecdcb6'; oval(c, 48, 58, 20, 16); c.fill(); P(c, [[64, 52], [82, 40], [84, 45], [68, 64]]); c.fill(); c.fillRect(42, 38, 12, 5); disc(c, 48, 35, 3.5); c.fill();
    c.strokeStyle = '#ecdcb6'; c.lineWidth = 4; c.beginPath(); c.arc(48, 44, 17, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); c.lineWidth = 2.5;
    for (const x of [78, 86]) { c.beginPath(); c.moveTo(x, 34); c.bezierCurveTo(x - 5, 28, x + 5, 24, x, 17); c.stroke(); }
  } },
  comet: { name: 'Comet Cat', price: 350, draw(c) {
    c.fillStyle = '#1d3f6b'; disc(c, 50, 50, 47); c.fill();
    c.fillStyle = '#f0b64a'; P(c, [[8, 74], [52, 40], [60, 62]]); c.fill(); c.fillStyle = '#f7dd9a'; P(c, [[18, 70], [54, 46], [58, 58]]); c.fill();
    c.fillStyle = '#efe6d2'; disc(c, 62, 46, 19); c.fill(); P(c, [[46, 38], [46, 16], [60, 29]]); c.fill(); P(c, [[64, 28], [78, 16], [80, 38]]); c.fill();
    c.fillStyle = '#16202c'; oval(c, 56, 44, 2.6, 5); c.fill(); oval(c, 70, 44, 2.6, 5); c.fill(); P(c, [[60, 52], [66, 52], [63, 56]]); c.fill();
    c.strokeStyle = '#16202c'; c.lineWidth = 1.5; for (const s of [-1, 1]) for (const d of [-2, 2]) { c.beginPath(); c.moveTo(63 + s * 8, 54 + d); c.lineTo(63 + s * 24, 53 + d * 2.4); c.stroke(); }
  } },
  anchor: { name: 'Bent Anchor', price: 300, draw(c) {
    c.fillStyle = '#dcd3bd'; hex(c, 50, 50, 48); c.fill(); c.strokeStyle = '#1f3b46'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(47, 34); c.bezierCurveTo(56, 48, 42, 60, 52, 78); c.stroke(); c.beginPath(); c.arc(50, 58, 26, 0.5, Math.PI - 0.35); c.stroke(); c.lineWidth = 5; disc(c, 46, 26, 7); c.stroke(); c.beginPath(); c.moveTo(34, 42); c.lineTo(62, 40); c.stroke();
    c.fillStyle = '#b5452c'; P(c, [[70, 64], [84, 66], [76, 78]]); c.fill(); c.lineCap = 'butt';
  } },
  talon: { name: 'Iron Talon', price: 900, draw(c) {
    c.fillStyle = '#17191c'; disc(c, 50, 50, 48); c.fill(); c.strokeStyle = '#b5452c'; c.lineWidth = 4; disc(c, 50, 50, 43); c.stroke();
    const g = c.createLinearGradient(0, 15, 0, 85); g.addColorStop(0, '#e6e8e6'); g.addColorStop(1, '#6f7a7d'); c.fillStyle = g;
    for (const [x, r] of [[34, -0.3], [50, 0], [66, 0.3]]) { c.save(); c.translate(x, 34); c.rotate(r); c.beginPath(); c.moveTo(-7, -12); c.bezierCurveTo(9, -10, 12, 22, -3, 44); c.bezierCurveTo(0, 22, -6, 12, -7, -12); c.fill(); c.restore(); }
    c.fillRect(24, 20, 52, 8);
  } },
};
function hex(c, x, y, r) { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + TAU / 12; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
function shield(c, k = 1) { c.beginPath(); c.moveTo(50 - 42 * k, 50 - 42 * k); c.lineTo(50 + 42 * k, 50 - 42 * k); c.bezierCurveTo(50 + 42 * k, 60, 50 + 28 * k, 50 + 34 * k, 50, 50 + 46 * k); c.bezierCurveTo(50 - 28 * k, 50 + 34 * k, 50 - 42 * k, 60, 50 - 42 * k, 50 - 42 * k); c.closePath(); }

/** The Obsidian Fleet mark: a split black shard with an ember core. */
export function drawObsidian(c, body = '#0d0e11', core = '#c2371f', edge = '#cfc9bb') {
  c.fillStyle = edge; P(c, [[50, 2], [88, 42], [58, 98], [42, 98], [12, 42]]); c.fill();
  c.fillStyle = body; P(c, [[50, 9], [81, 43], [55, 91], [45, 91], [19, 43]]); c.fill();
  c.fillStyle = core; P(c, [[50, 24], [57, 46], [50, 78], [43, 46]]); c.fill();
}

/** Paintings for the nose. */
export const NOSE_ART = {
  none: { name: 'Bare metal', price: 0, draw() {} },
  goose: { name: 'Angry Goose', price: 200, draw(c) {
    c.fillStyle = '#f2ecdc'; oval(c, 42, 66, 28, 17, -0.1); c.fill(); c.lineWidth = 12; c.strokeStyle = '#f2ecdc'; c.beginPath(); c.moveTo(60, 60); c.bezierCurveTo(74, 48, 58, 34, 68, 24); c.stroke(); disc(c, 69, 22, 9); c.fill();
    c.fillStyle = '#e58a25'; P(c, [[76, 18], [96, 20], [76, 24]]); c.fill(); P(c, [[76, 26], [93, 30], [75, 30]]); c.fill(); c.fillStyle = '#16181a'; disc(c, 71, 20, 2.2); c.fill(); c.strokeStyle = '#16181a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(64, 13); c.lineTo(75, 17); c.stroke();
    c.strokeStyle = '#b9b3a2'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(36 + i * 7, 62, 13, 0.4, 2.2); c.stroke(); } c.fillStyle = '#e58a25'; c.fillRect(36, 82, 4, 11); c.fillRect(48, 82, 4, 11);
  } },
  teapot: { name: 'Lucky Teapot', price: 200, draw(c) {
    c.fillStyle = '#c8452f'; oval(c, 48, 58, 25, 20); c.fill(); P(c, [[68, 52], [90, 36], [93, 42], [72, 66]]); c.fill(); c.lineWidth = 6; c.strokeStyle = '#c8452f'; c.beginPath(); c.arc(22, 56, 12, 1.6, 4.9); c.stroke(); c.fillStyle = '#a03323'; c.fillRect(36, 36, 24, 5); disc(c, 48, 32, 4); c.fill();
    c.fillStyle = '#f3e9cf'; for (let i = 0; i < 4; i++) { c.save(); c.translate(48, 57); c.rotate(i * TAU / 4); oval(c, 0, -7, 5, 6.5); c.fill(); c.restore(); }
    c.strokeStyle = '#f3e9cf'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(90, 30); c.bezierCurveTo(84, 22, 96, 18, 89, 8); c.stroke();
  } },
  pie: { name: 'Sunday Pie', price: 250, draw(c) {
    c.fillStyle = '#c98b3c'; c.beginPath(); c.arc(50, 56, 32, Math.PI, 0); c.fill(); c.fillStyle = '#8d5a26'; P(c, [[16, 56], [84, 56], [76, 74], [24, 74]]); c.fill(); c.strokeStyle = '#8d5a26'; c.lineWidth = 3; for (const x of [36, 50, 64]) { c.beginPath(); c.moveTo(x, 36); c.lineTo(x, 46); c.stroke(); }
    c.fillStyle = '#f1ead9'; for (const s of [-1, 1]) { c.save(); c.translate(50 + s * 34, 50); c.scale(s, 1); P(c, [[0, 4], [16, -14], [15, -5], [20, -4], [14, 2], [16, 7], [4, 10]]); c.fill(); c.restore(); }
  } },
  claw: { name: 'Claw Marks', price: 300, draw(c) { c.fillStyle = '#d6dcda'; for (let i = 0; i < 4; i++) { const x = 18 + i * 19; c.beginPath(); c.moveTo(x + 12, 8 + i * 3); c.quadraticCurveTo(x + 6, 50, x - 6, 92 - i * 5); c.quadraticCurveTo(x - 1, 50, x + 12, 8 + i * 3); c.fill(); } } },
  clock: { name: 'Quarter to Trouble', price: 300, draw(c) {
    c.fillStyle = '#efe4c8'; disc(c, 50, 52, 30); c.fill(); c.strokeStyle = '#3a2d1c'; c.lineWidth = 5; disc(c, 50, 52, 30); c.stroke(); c.lineWidth = 2.5; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; c.beginPath(); c.moveTo(50 + Math.cos(a) * 24, 52 + Math.sin(a) * 24); c.lineTo(50 + Math.cos(a) * 27, 52 + Math.sin(a) * 27); c.stroke(); }
    c.lineWidth = 4; c.beginPath(); c.moveTo(50, 52); c.lineTo(31, 52); c.moveTo(50, 52); c.lineTo(61, 41); c.stroke(); c.fillStyle = '#b5452c'; for (const s of [-1, 1]) { c.save(); c.translate(50 + s * 20, 22); c.rotate(s * 0.7); c.beginPath(); c.arc(0, 0, 10, Math.PI, 0); c.fill(); c.restore(); }
  } },
};

/** Four paint schemes for each plane plus wingman and ace liveries. */
export const PAINTS = {
  fleet: { name: 'Fleet blue', price: 0, top: '#4a6478', low: '#b7bfba', band: '#e8a33a', cam: '#3a5162', metal: 0.35 },
  bare: { name: 'Bare metal', price: 400, top: '#aab0b0', low: '#a3a9aa', band: '#b5452c', cam: null, metal: 0.92 },
  desert: { name: 'Sandstorm', price: 300, top: '#b59a6c', low: '#a9bcc0', band: '#3b5d63', cam: '#8a6a45', metal: 0.3 },
  forest: { name: 'Hedgerow', price: 300, top: '#55603f', low: '#a8ab98', band: '#d9c48a', cam: '#3b452f', metal: 0.3 },
  midnight: { name: 'Midnight oil', price: 450, top: '#23272e', low: '#2d323a', band: '#e8a33a', cam: '#1a1d23', metal: 0.4 },
  signal: { name: 'Signal red', price: 600, top: '#a83a26', low: '#d8ccb2', band: '#f0e4c6', cam: '#8d2d1c', metal: 0.4 },
  goldie: { name: '', hidden: true, top: '#c4933a', low: '#c9c2ac', band: '#31424a', cam: '#a97a2a', metal: 0.4 },
  deacon: { name: '', hidden: true, top: '#4d5f5a', low: '#b3b7ab', band: '#d8d2bf', cam: '#3f4f4b', metal: 0.35 },
  drayhorse: { name: '', hidden: true, top: '#5b6656', low: '#a9ada0', band: '#e8a33a', cam: '#4a5446', metal: 0.35 },
  obsidian: { name: '', hidden: true, top: '#3c3f42', low: '#7e827f', band: '#c2371f', cam: '#2a2c2f', metal: 0.4 },
  obsidianLight: { name: '', hidden: true, top: '#5a564c', low: '#969285', band: '#c2371f', cam: '#444037', metal: 0.35 },
  obsidianDark: { name: '', hidden: true, top: '#2b2d31', low: '#4e5155', band: '#c2371f', cam: '#1f2124', metal: 0.45 },
  ace_magpie: { name: '', hidden: true, top: '#17191d', low: '#eceae2', band: '#2f7f8f', cam: '#eceae2', metal: 0.45, split: true },
  ace_hammer: { name: '', hidden: true, top: '#d9a522', low: '#c9b583', band: '#1a1a1a', cam: '#1a1a1a', metal: 0.35, stripes: true },
  ace_needle: { name: '', hidden: true, top: '#a81f1f', low: '#c8bdb0', band: '#f2efe6', cam: '#861616', metal: 0.5 },
  ace_ghost: { name: '', hidden: true, top: '#a9b4bb', low: '#c3cccf', band: '#dfe8ea', cam: '#93a0a8', metal: 0.3 },
  ace_undertaker: { name: '', hidden: true, top: '#dcd8cc', low: '#d2cdc0', band: '#17171a', cam: '#c6c1b3', metal: 0.35, bones: true },
};

/** Simple flat portraits in the style of a printed squadron card. */
const FACES = {
  halloran: { bg: '#23434c', skin: '#b98a66', coat: '#1a2a33', cap: 'officer', hair: '#8d8f8e', scarf: '#d8cfb8' },
  goldie: { bg: '#a5642a', skin: '#e2b48c', coat: '#5a3a22', cap: 'leather', hair: '#d99c3a', scarf: '#c8452f', grin: true, goggles: 'up' },
  deacon: { bg: '#3f4f43', skin: '#6d4a35', coat: '#33291f', cap: 'leather', hair: '#1a1512', scarf: '#d9d2bd', beard: '#2a211b', goggles: 'up' },
  pip: { bg: '#6c6a3a', skin: '#e0b795', coat: '#4a4030', cap: 'leather', hair: '#a5522c', scarf: '#6d8a86', goggles: 'down', small: true },
  drayhorse: { bg: '#4d5a4a', skin: '#c99b78', coat: '#3a3a2c', cap: 'headset', hair: '#4b3526', scarf: '#b9b09a', beard: '#4b3526' },
  magpie: { bg: '#20303a', skin: '#d8b08e', coat: '#111318', cap: 'none', hair: '#15161a', scarf: '#eceae2', grin: true, mono: true },
  hammer: { bg: '#8a6416', skin: '#c58f70', coat: '#20201e', cap: 'leather', hair: '#7b3a1e', scarf: '#d9a522', beard: '#7b3a1e', wide: true, goggles: 'up' },
  needle: { bg: '#6d1a1a', skin: '#e3c3a8', coat: '#1f1a1c', cap: 'none', hair: '#c9c4ba', scarf: '#a81f1f', sharp: true },
  ghost: { bg: '#2c3c48', skin: '#cfc7bd', coat: '#39444c', cap: 'hood', hair: '#dfe3e4', scarf: '#5b6b75' },
  undertaker: { bg: '#2a2a2c', skin: '#d6b79c', coat: '#101012', cap: 'tophat', hair: '#3a3536', scarf: '#e4dfd2', sharp: true },
  talon: { bg: '#23434c', skin: '#c99a77', coat: '#4a3524', cap: 'leather', hair: '#4a2f1d', scarf: '#e8a33a', goggles: 'down' },
};
export function drawPortrait(c, id, size = 100) {
  const f = FACES[id] || FACES.talon;
  c.save(); c.scale(size / 100, size / 100);
  c.fillStyle = f.bg; c.fillRect(0, 0, 100, 100);
  c.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 9; i++) { c.save(); c.translate(50, 118); c.rotate(-1.2 + i * 0.3); P(c, [[-5, 0], [5, 0], [15, -150], [-15, -150]]); c.fill(); c.restore(); }
  const w = f.wide ? 1.16 : f.sharp ? 0.92 : 1, y = f.small ? 6 : 0;
  c.fillStyle = f.coat; c.beginPath(); c.moveTo(6, 100); c.bezierCurveTo(10, 78 + y, 32, 76 + y, 50, 76 + y); c.bezierCurveTo(68, 76 + y, 90, 78 + y, 94, 100); c.fill();
  c.fillStyle = f.skin; c.fillRect(41, 62 + y, 18, 16);
  c.fillStyle = f.scarf; c.beginPath(); c.moveTo(30, 80 + y); c.bezierCurveTo(40, 72 + y, 60, 72 + y, 70, 80 + y); c.lineTo(64, 89 + y); c.bezierCurveTo(56, 84 + y, 44, 84 + y, 36, 89 + y); c.fill(); P(c, [[56, 82 + y], [70, 100], [58, 100], [50, 84 + y]]); c.fill();
  c.save(); c.translate(50, 46 + y); c.scale(w, 1);
  if (f.cap === 'none' || f.cap === 'headset') { c.fillStyle = f.hair; oval(c, 0, -6, 23, 25); c.fill(); if (f.sharp) { P(c, [[-22, -4], [-24, 26], [-14, 14]]); c.fill(); P(c, [[22, -4], [24, 26], [14, 14]]); c.fill(); } }
  if (f.cap === 'hood') { c.fillStyle = f.coat; oval(c, 0, -3, 27, 31); c.fill(); }
  c.fillStyle = f.skin; oval(c, 0, 0, 18.5, 24); c.fill(); c.fillStyle = 'rgba(40,10,0,.16)'; c.beginPath(); c.ellipse(0, 0, 18.5, 24, 0, -1.2, 1.7); c.lineTo(4, 0); c.fill();
  c.fillStyle = f.hair; if (f.cap === 'none') { c.beginPath(); c.moveTo(-19, -4); c.bezierCurveTo(-16, -30, 16, -30, 19, -4); c.bezierCurveTo(8, -16, -4, -14, -19, -4); c.fill(); }
  if (f.beard) { c.fillStyle = f.beard; c.beginPath(); c.moveTo(-18, 4); c.bezierCurveTo(-17, 32, 17, 32, 18, 4); c.bezierCurveTo(9, 13, -9, 13, -18, 4); c.fill(); }
  c.fillStyle = '#1b1512'; if (f.goggles !== 'down') { oval(c, -7, -2, 2.1, 2.5); c.fill(); oval(c, 7, -2, 2.1, 2.5); c.fill(); }
  c.strokeStyle = '#1b1512'; c.lineWidth = 2; c.beginPath(); c.moveTo(-12, f.sharp ? -9 : -8); c.lineTo(-3, f.sharp ? -6.5 : -8.5); c.moveTo(12, f.sharp ? -9 : -8); c.lineTo(3, f.sharp ? -6.5 : -8.5); c.stroke();
  c.strokeStyle = 'rgba(60,20,8,.5)'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(1, -1); c.lineTo(3, 6); c.lineTo(-1, 7); c.stroke();
  c.strokeStyle = f.beard ? '#e8c9ab' : '#6d2f22'; c.lineWidth = 2; c.beginPath(); if (f.grin) c.arc(0, 9, 7, 0.25, Math.PI - 0.25); else { c.moveTo(-5, 14); c.lineTo(5, 13.4); } c.stroke();
  if (f.mono) { c.strokeStyle = '#d8b04a'; c.lineWidth = 1.6; disc(c, 7, -2, 5.5); c.stroke(); c.beginPath(); c.moveTo(12, 1); c.lineTo(18, 24); c.stroke(); }
  if (f.cap === 'leather') { c.fillStyle = '#5a3b22'; c.beginPath(); c.moveTo(-20, 12); c.bezierCurveTo(-27, -38, 27, -38, 20, 12); c.lineTo(16, 10); c.bezierCurveTo(18, -12, 12, -13, 0, -13); c.bezierCurveTo(-12, -13, -18, -12, -16, 10); c.fill(); c.strokeStyle = '#3a2413'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -27); c.lineTo(0, -13); c.stroke(); }
  if (f.cap === 'officer') { c.fillStyle = f.hair; c.fillRect(-19, -10, 5, 16); c.fillRect(14, -10, 5, 16); c.fillStyle = '#e4dcc6'; oval(c, 0, -21, 25, 9); c.fill(); c.fillStyle = '#101a20'; c.fillRect(-20, -18, 40, 7); c.beginPath(); c.ellipse(0, -11, 20, 5, 0, 0, Math.PI); c.fill(); c.fillStyle = '#e8a33a'; hex(c, 0, -17, 5); c.fill(); }
  if (f.cap === 'headset') { c.strokeStyle = '#22211d'; c.lineWidth = 4; c.beginPath(); c.arc(0, -4, 24, Math.PI, 0); c.stroke(); c.fillStyle = '#22211d'; c.fillRect(-27, -8, 8, 15); c.fillRect(19, -8, 8, 15); }
  if (f.cap === 'tophat') { c.fillStyle = '#0c0c0e'; c.fillRect(-17, -46, 34, 30); oval(c, 0, -16, 28, 5); c.fill(); c.fillStyle = f.scarf; c.fillRect(-17, -23, 34, 5); }
  if (f.goggles) { const gy = f.goggles === 'up' ? -19 : -2; c.fillStyle = '#2b2118'; c.fillRect(-20, gy - 3, 40, 5); for (const s of [-1, 1]) { c.fillStyle = '#c8a256'; disc(c, s * 8, gy, 7.5); c.fill(); c.fillStyle = f.goggles === 'up' ? '#4b6a72' : '#8fc2c8'; disc(c, s * 8, gy, 5.6); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; P(c, [[s * 8 - 3, gy + 2], [s * 8 + 1, gy - 4], [s * 8 + 3, gy - 3], [s * 8 - 1, gy + 3]]); c.fill(); } }
  c.restore();
  // Printed-card grain.
  const r = rng(id.length * 91 + id.charCodeAt(0)); c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 160; i++) c.fillRect(r() * 100, r() * 100, 1, 1);
  c.fillStyle = 'rgba(255,240,210,.1)'; for (let i = 0; i < 120; i++) c.fillRect(r() * 100, r() * 100, 1, 1);
  c.restore();
}

const cache = new Map();
/** Any drawing above as a data URL for the menus. */
export function artURL(kind, id, size = 96) {
  const key = kind + id + size;
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d');
  if (kind === 'face') drawPortrait(c, id, size); else {
    c.scale(size / 100, size / 100);
    if (kind === 'emblem') EMBLEMS[id].draw(c); else if (kind === 'nose') { if (id === 'none') { c.strokeStyle = '#8a7f66'; c.lineWidth = 3; c.setLineDash([6, 5]); c.strokeRect(14, 14, 72, 72); } else NOSE_ART[id].draw(c); } else if (kind === 'enemy') drawObsidian(c);
  }
  const u = cv.toDataURL(); cache.set(key, u); return u;
}
