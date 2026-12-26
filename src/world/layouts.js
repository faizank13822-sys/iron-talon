import { V3, rng, TAU } from '../core/math.js';
import { Target, Ship } from './targets.js';

/** Helper that places things on the ground and remembers scenery for the renderer. */
export class Builder {
  constructor(w, seed = 5) {
    this.w = w; this.r = rng(seed); this.map = w.map;
    w.scenery = w.scenery || [];
  }
  ground(x, z) { return this.map.surface(x, z); }
  t(type, x, z, o = {}) {
    const y = o.y ?? this.ground(x, z);
    return this.w.addTarget(new Target(this.w, type, { x, y, z, ...o }));
  }
  ship(type, x, z, heading, o = {}) { return this.w.addTarget(new Ship(this.w, type, { x, y: 0, z, heading, ...o })); }
  s(type, x, z, rot = 0, o = {}) { this.w.scenery.push({ type, x, y: o.y ?? this.ground(x, z), z, rot, sx: o.sx || o.s || 1, sy: o.sy || o.s || 1, sz: o.sz || o.s || 1, tint: this.r() }); }
  balloon(x, z, alt = 210) { return this.t('balloon', x, z, { y: this.ground(x, z) + alt, rot: this.r() * TAU }); }
  /** Four or five tanks close enough to set each other off. */
  depot(x, z, o = {}) {
    const g = o.group || 'depot' + x;
    const list = [];
    for (const [dx, dz] of [[-13, -13], [13, -13], [-13, 13], [13, 13], [38, 0]].slice(0, o.n || 4)) list.push(this.t('fueltank', x + dx, z + dz, { group: g, mark: o.mark }));
    this.s('pump', x, z - 32, 0);
    return list;
  }
  /** Rows of houses that skip water, slopes and anything already built. */
  town(cx, cz, w, l, o = {}) {
    const step = o.step || 34, r = this.r;
    for (let x = -w / 2; x < w / 2; x += step) for (let z = -l / 2; z < l / 2; z += step * 0.8) {
      if (Math.round((x + w / 2) / step) % 4 === 0) continue;             // streets
      const px = cx + x + r.range(-3, 3), pz = cz + z + r.range(-3, 3);
      const d = Math.hypot(x / (w / 2), z / (l / 2));
      if (r() < d * d * 0.8 + 0.06) continue;
      const h = this.map.heightAt(px, pz);
      if (h < 4 || this.map.slopeAt(px, pz) > 0.25) continue;
      if (this.w.targets.some((t) => t.type !== 'runway' && Math.abs(t.pos.x - px) < 34 && Math.abs(t.pos.z - pz) < 34)) continue;
      if (o.avoid?.(px, pz)) continue;
      const tall = r() > d + 0.35;
      this.s(tall ? 'block' : 'house', px, pz, (r() < 0.5 ? 0 : Math.PI / 2) + r.range(-0.05, 0.05), { sx: r.range(0.85, 1.2), sy: r.range(0.8, tall ? 1.7 : 1.15), sz: r.range(0.85, 1.25) });
    }
  }
  airfield(strip, o = {}) {
    const c = Math.cos(strip.rot), s = Math.sin(strip.rot);
    const at = (lx, lz) => [strip.x + lx * c - lz * s, strip.z + lx * s + lz * c];
    const out = { parked: [], hangars: [] };
    const team = o.team ?? 1;
    out.runway = this.t('runway', strip.x, strip.z, { rot: strip.rot, team, y: strip.h, boxes: [[0, 0, 0, strip.w / 2, 1, strip.l / 2]] });
    for (let i = 0; i < (o.hangars ?? 3); i++) { const [x, z] = at(92, -150 + i * 62); out.hangars.push(this.t('hangar', x, z, { rot: strip.rot - Math.PI / 2, team })); }
    for (let i = 0; i < (o.parked ?? 6); i++) { const [x, z] = at(52, 40 + i * 24); out.parked.push(this.t('parked', x, z, { rot: strip.rot - 0.9, team, group: 'parked' })); }
    const [tx, tz] = at(78, 90); out.tower = this.t('tower', tx, tz, { rot: strip.rot, team });
    return out;
  }
}

/** Friendly carrier group. */
export function lanternFleet(w, x, z, heading, o = {}) {
  const b = new Builder(w, 3);
  const carrier = b.ship('everlight', x, z, heading, { team: 0, skill: 0.4, speed: o.speed ?? 5, ...o.carrier });
  const f = new V3(Math.sin(heading), 0, -Math.cos(heading)), r = new V3(Math.cos(heading), 0, Math.sin(heading));
  const at = (a, c) => [x + f.x * a + r.x * c, z + f.z * a + r.z * c];
  const escorts = [];
  for (const [a, c, n] of (o.escorts || [[210, 330, 'ANS Lamplighter'], [-60, -380, 'ANS Tallow']])) {
    const [ex, ez] = at(a, c);
    escorts.push(b.ship('lampost', ex, ez, heading, { team: 0, name: n, speed: o.speed ?? 5, skill: 0.3 }));
  }
  w.carrier = carrier;
  return { carrier, escorts, at, f, r };
}

export function portCinderholm(w, o = {}) {
  const b = new Builder(w, 23), out = { depots: [], cranes: [], subs: [], ships: [] };
  // Waterfront: one long quay and three piers.
  b.s('quay', -80, -1712, 0, { y: 0, sx: 15.2, sz: 1 });
  for (const x of [-420, -60, 300]) { b.s('pier', x, -1600, 0, { y: 0 }); }
  for (const [x, z] of [[-470, -1722], [-300, -1722], [-10, -1722], [200, -1722], [430, -1722]]) out.cranes.push(b.t('crane', x, z, { y: 7.4, rot: 0, group: 'crane' }));
  for (let i = 0; i < 11; i++) b.t('warehouse', -560 + i * 98, i % 2 ? -1800 : -1788, { rot: i % 3 ? 0 : Math.PI / 2 });
  for (let i = 0; i < 6; i++) b.t('warehouse', -470 + i * 170, -1880, { rot: Math.PI / 2 });
  for (const [x, z, r] of [[-860, -1800, 0.1], [-930, -1790, 0], [-1010, -1900, 1.57], [720, -1800, 0], [790, -1795, 0], [880, -1870, 1.57]]) b.t('warehouse', x, z, { rot: r });
  for (let i = 0; i < 14; i++) b.t('truck', -620 + i * 92, -1752 + (i % 3) * 6, { rot: Math.PI / 2 + (i % 2) * Math.PI });
  out.depots.push(b.depot(-960, -1990, { mark: true, group: 'A' }), b.depot(-1220, -2080, { mark: true, group: 'B' }), b.depot(840, -2030, { mark: true, group: 'C' }), b.depot(1130, -1900, { mark: true, group: 'D' }));
  out.ammo = [b.t('ammodump', -700, -1960), b.t('ammodump', 640, -1900)];
  out.dock = b.t('drydock', -760, -1690, { y: 0, mark: true, hp: 900 });
  out.subs.push(b.ship('submarine', -760, -1684, Math.PI, { moving: false, group: 'sub', name: 'Submarine Eel' }), b.ship('submarine', -398, -1596, Math.PI, { moving: false, group: 'sub', name: 'Submarine Leech' }));
  out.ships.push(b.ship('freighter', -86, -1560, Math.PI, { moving: false }), b.ship('freighter', 326, -1580, Math.PI, { moving: false }), b.ship('tanker', 560, -1330, 2.2, { moving: false }));
  out.basalt = b.ship('destroyer', 120, -1240, 2.9, { moving: false, name: 'Basalt' });
  b.ship('patrol', -300, -1180, 1.2, { path: [[500, -1000], [300, -700], [-500, -750], [-450, -1150]], loop: true });
  out.flak = [[-1740, -1310], [1710, -1340], [-150, -1960], [520, -2230], [-640, -2300]].map(([x, z]) => b.t('flakgun', x, z));
  out.nests = [[-600, -1730], [560, -1730], [-1010, -1830], [960, -1800], [60, -1760]].map(([x, z]) => b.t('gunnest', x, z));
  out.field = b.airfield(w.map.strips[0], { parked: 6 });
  out.fieldFlak = [b.t('flakgun', 2380, -2900), b.t('gunnest', 2760, -3330)];
  b.t('factory', 60, -2140, { rot: 0.1 }); b.t('tower', 330, -1960);
  b.balloon(-540, -1500, 230); b.balloon(-180, -1430, 260); b.balloon(180, -1450, 230); b.balloon(520, -1560, 260); b.balloon(-900, -1760, 250); b.balloon(860, -1720, 240);
  b.town(-40, -2330, 1700, 860, { step: 31 }); b.town(-1180, -2280, 520, 320, { step: 32 }); b.town(1080, -2180, 460, 340, { step: 32 }); b.town(-780, -1880, 420, 160, { step: 30 }); b.town(1000, -1780, 380, 160, { step: 30 });
  b.s('church', -140, -2060, 0); b.s('church', 420, -2520, 1.2);
  return out;
}

export function kesslerPass(w) {
  const b = new Builder(w, 37), R = w.map.rail, out = {};
  const near = (s, side, off) => { const p = w.map.railAt(s, new V3(), new V3()), d = new V3(); w.map.railAt(s, p, d); return [p.x + d.z * -off * side, p.z + d.x * off * side]; };
  out.flak = [0.3, 0.52, 0.78].map((f, i) => { const [x, z] = near(R.len * f, i % 2 ? 1 : -1, 70); return b.t('flakgun', x, z); });
  out.nests = [0.2, 0.42, 0.63, 0.86].map((f, i) => { const [x, z] = near(R.len * f, i % 2 ? -1 : 1, 55); return b.t('gunnest', x, z); });
  for (const f of [0.08, 0.36, 0.7]) {
    const [x, z] = near(R.len * f, 1, 120);
    for (let i = 0; i < 12; i++) { const px = x + b.r.range(-90, 90), pz = z + b.r.range(-90, 90); if (b.map.slopeAt(px, pz) < 0.35 && b.map.heightAt(px, pz) > 2) b.s('house', px, pz, b.r() * 3); }
    const [sx, sz] = near(R.len * f, -1, 26); b.t('warehouse', sx, sz, { rot: Math.atan2(R.pts[Math.floor(f * R.pts.length)].x - R.pts[Math.floor(f * R.pts.length) + 3].x, 1) });
  }
  return out;
}

export function longCoast(w) {
  const b = new Builder(w, 53), out = {};
  out.belts = [
    [[-250, 2700], [120, 2450], [-520, 2350], [-120, 2150]],
    [[-420, -500], [80, -760], [-700, -900], [-200, -1200]],
  ].map((l) => l.map(([x, z], i) => { const px = clampLand(w, x, z); return b.t(i === 3 ? 'gunnest' : 'flakgun', px, z, { group: 'belt' }); }));
  const cx = -1250, cz = -4300;
  out.factories = [b.t('factory', cx - 80, cz - 60, { mark: true }), b.t('factory', cx + 90, cz + 40, { mark: true, rot: 0.2 }), b.t('factory', cx + 40, cz - 210, { mark: true })];
  out.depot = b.depot(cx - 260, cz + 90);
  for (let i = 0; i < 8; i++) b.t('warehouse', cx - 230 + i * 66, cz + 210, { rot: 0 });
  b.t('ammodump', cx + 260, cz - 60);
  out.gate = [[cx - 330, cz + 380], [cx + 330, cz + 330], [cx, cz + 480], [cx + 420, cz - 120]].map(([x, z], i) => b.t(i % 2 ? 'gunnest' : 'flakgun', x, z));
  for (const [x, z] of [[cx - 160, cz + 260], [cx + 190, cz + 240], [cx, cz - 330]]) b.balloon(x, z, 260);
  b.town(-700, 1250, 460, 360); b.town(-950, -2500, 420, 340); b.town(-560, 3800, 420, 360); b.town(cx + 480, cz + 260, 320, 360);
  for (let i = 0; i < 26; i++) { const x = b.r.range(-3000, 300), z = b.r.range(-3600, 4600); if (b.map.heightAt(x, z) > 8 && b.map.slopeAt(x, z) < 0.12) b.s('farm', x, z, b.r() * 3); }
  b.ship('freighter', 1500, 1200, 0, { path: [[1500, -4000]] }); b.ship('patrol', 1250, 900, 0, { path: [[1250, -2500], [1700, 1500]], loop: true });
  return out;
}
function clampLand(w, x, z) { while (w.map.heightAt(x, z) < 6 && x > -3000) x -= 60; return x; }

export function vellmarWorks(w) {
  const b = new Builder(w, 71), out = {};
  const lit = (x, z) => b.t('searchlight', x, z, { group: 'lamp' });
  out.lamps = [lit(-900, -240), lit(200, -120), lit(1050, -420), lit(-250, -1250), lit(820, -1500), lit(-1500, -1500), lit(2050, -1150), lit(260, -2850)];
  out.flak = [[-620, -420], [560, -520], [0, -1500], [1120, -1900], [-1750, -1900], [2050, -1900], [-300, -2700]].map(([x, z]) => b.t('flakgun', x, z));
  out.nests = [[-120, -820], [720, -2050], [-2000, -1850], [2480, -1500], [420, -1900]].map(([x, z]) => b.t('gunnest', x, z));
  out.factories = [b.t('factory', 180, -2250, { mark: true }), b.t('factory', 330, -2420, { mark: true, rot: 0.15 }), b.t('factory', 60, -2480, { mark: true })];
  out.depots = [b.depot(2250, -1650, { mark: true, n: 5 }), b.depot(2400, -1850, { mark: true }), b.depot(620, -2250, { mark: true })];
  b.t('ammodump', 2150, -1900); b.t('ammodump', -100, -2200);
  for (let i = 0; i < 8; i++) b.t('warehouse', -330 + i * 70, -2090 - (i % 2) * 30, { rot: 0 });
  out.field = b.airfield(w.map.strips[0], { parked: 8 });
  for (const [x, z] of [[-200, -1900], [450, -2000], [150, -2650], [2300, -1500], [2600, -1800], [700, -2450]]) b.balloon(x, z, 250);
  b.town(-180, -1000, 1500, 900, { step: 36, avoid: (x) => Math.abs(x - 1450) < 260 }); b.town(620, -2750, 760, 520); b.town(-700, -2350, 560, 640); b.town(2300, -900, 700, 520);
  b.s('church', -200, -960, 0);
  return out;
}

export function reachRange(w) {
  const b = new Builder(w, 11), out = {};
  const st = w.map.strips[0];
  out.field = b.airfield(st, { team: 0, parked: 3, hangars: 2 });
  for (const h of out.field.hangars) h.friendly = true;
  b.town(st.x + 330, st.z + 330, 320, 300, { step: 38 });
  b.s('lighthouse', -3400, -2700, 0);
  return out;
}
