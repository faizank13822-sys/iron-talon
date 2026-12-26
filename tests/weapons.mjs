// Fires every weapon at a sensible target, from a sensible position, and checks that it does its job.
globalThis.localStorage ||= { getItem: () => null, setItem() {} };
import { Mission } from '../src/missions/runner.js';
import { MODES } from '../src/missions/modes.js';
import { CAMPAIGN } from '../src/missions/campaign.js';
import { Save } from '../src/progression/save.js';
import { Builder } from '../src/world/layouts.js';
import { dirFrom, quatLook, UP, V3 } from '../src/core/math.js';

let bad = 0;
const report = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(34)} ${note}`); };
const D = new V3();
function range(plane = 'anvil', map = 'deep') { const m = new Mission(MODES.free, { save: new Save(), plane, mapId: map, env: 'noon', onEnd() {} }); const w = m.w; for (const p of w.planes) if (!p.isPlayer) w.despawn(p); return { m, w, p: w.player, b: new Builder(w, 3) }; }
function place(p, x, y, z, heading, pitch, speed) { p.pos.set(x, y, z); quatLook(dirFrom(heading, pitch, D), UP, p.quat); p.syncAxes?.(); p.fwd.copy(D); p.vel.copy(D).multiplyScalar(speed); p.grounded = false; p.throttle = 0.8; p.om?.set?.(0, 0, 0); }
const run = (m, sec, each) => { for (let i = 0; i < sec * 60; i++) { each?.(i / 60); m.step(1 / 60); } };

// Guns: hold them on a drone plane that flies straight ahead.
for (const [mode, label] of [[1, '1 Machine guns'], [2, '2 Cannons'], [3, '3 Burst mode'], [4, '4 All guns']]) {
  const { m, w, p } = range('tinder'); let dealt = 0, shots = 0; place(p, 0, 700, 0, 0, 0, 100);
  const e = w.spawn('carrion', { pos: new V3(0, 700, -260), heading: 0, speed: 100 }); e.pilot = null;
  m.bus.on('planeHit', (h) => { if (h.plane === e && h.src === p) dealt += h.dmg; }); m.bus.on('gunshot', (g) => { if (g.plane === p) shots++; });
  p.gunMode = mode; const heat0 = p.gunHeat; run(m, 2.5, () => { D.copy(e.pos).addScaledVector(e.vel, 0.28).sub(p.pos); D.y += 0.4; quatLook(D.normalize(), UP, p.quat); p.vel.copy(e.vel); e.pos.set(0, 700, e.pos.z); e.vel.set(0, 0, -100); p.trigger = true; });
  report(label, dealt > 20 && shots > 3, `${shots} trigger pulls, ${dealt | 0} damage, heat ${heat0 | 0} to ${p.gunHeat | 0}`);
}
// Things that drop. Each case: weapon, target, approach.
const drops = [
  ['5 Rockets', 'rocket', 'patrol', { alt: 220, dist: 640, pitch: -0.33, speed: 120, auto: true, n: 3 }],
  ['6 Dive bomb', 'dive', 'destroyer', { alt: 700, dist: 265, pitch: -1.2, speed: 130, auto: true }],
  ['7 Carpet bombs', 'carpet', 'freighter', { alt: 260, pitch: 0, speed: 110, auto: true, early: 45 }],
  ['8 Skip bomb', 'skip', 'freighter', { alt: 22, dist: 520, pitch: 0, speed: 118 }],
  ['9 Torpedo', 'torpedo', 'nightglass', { alt: 32, dist: 900, pitch: 0, speed: 84, plane: 'brineback', wait: 45 }],
];
for (const [label, type, ship, o] of drops) {
  const { m, w, p, b } = range(o.plane || 'anvil'); const t = b.ship(ship, 0, -1500, Math.PI / 2, { speed: 0 }); if (t.def.speed) { t.speed = 0; t.path = null; }
  let dealt = 0, bounced = 0, ran = 0; m.bus.on('targetHit', (h) => { if (h.target === t && h.src === p) dealt += h.dmg; }); m.bus.on('skipBounce', () => bounced++); m.bus.on('torpedoRun', () => ran++);
  p.weapon = type; const Z = -1500 + (o.dist || (o.pitch ? 300 : 900)); place(p, 0, o.alt, Z, 0, o.pitch, o.speed); let dropped = 0; const hit = new V3();
  run(m, o.wait || 14, (s) => { if (s < 8 && !p.down) { if (s < 0.5 || (o.auto && dropped < (o.n || 1))) { quatLook(dirFrom(0, o.pitch, D), UP, p.quat); p.vel.copy(D).multiplyScalar(o.speed); if (!o.pitch) p.pos.y = o.alt; } let press = false; if (o.auto) { if (dropped < (o.n || 1) && p.relCool <= 0 && w.ordnance.predict(p, type, hit) && hit.z <= -1500 + (o.early || 4)) press = true; } else if (dropped < (o.n || 1) && s > 0.05 && p.relCool <= 0) press = true; if (press) dropped++; w.ordnance.playerRelease(p, 1 / 60, false, press, false); if (dropped >= (o.n || 1) && s > (o.auto ? 5 : 1)) { p.pos.y = 900; p.vel.set(100, 0, 0); } } });
  report(label, dealt > 60, `${dealt | 0} damage to ${ship}${bounced ? `, ${bounced} bounces` : ''}${ran ? ', ran true' : ''}, ${t.alive ? `${Math.round(t.hp / t.max * 100)}% left` : 'sunk'}`);
}
{ // Fire bombs keep burning on land.
  const { m, w, p } = range('anvil', 'cinderholm'); const land = [0, -2600]; let g = w.map.heightAt(...land); p.weapon = 'fire'; place(p, 0, Math.max(g, 0) + 260, -2100, 0, -0.5, 110); let burn = 0; run(m, 9, (s) => { w.ordnance.playerRelease(p, 1 / 60, false, s > 0.05 && s < 0.08, false); if (s > 1) { p.pos.y = 900; p.vel.set(100, 0, 0); } if (w.fires.length) burn += 1 / 60; });
  report('10 Fire bombs', burn > 4, `burned for ${burn.toFixed(1)} s and counting`);
}
{ // Rear gunner fires without the player doing anything.
  const { m, w, p } = range('anvil'); let shots = 0, dealt = 0; place(p, 0, 700, 0, 0, 0, 100); const e = w.spawn('midge', { pos: new V3(0, 715, 190), heading: 0, speed: 100 }); e.pilot = null; m.bus.on('turretFire', (t) => { if (t.player) shots++; }); m.bus.on('planeHit', (h) => { if (h.plane === e) dealt += h.dmg; });
  run(m, 8, () => { e.pos.set(p.pos.x, p.pos.y + 15, p.pos.z + 190); e.vel.copy(p.vel); p.pos.y = 700; quatLook(dirFrom(0, 0.02, D), UP, p.quat); }); report('Rear gunner', shots > 2 && dealt > 0, `${shots} shots, ${dealt | 0} damage${e.down ? ', shot it down' : ''}`);
}
{ // Rearm in a supply zone.
  const { m, w, p } = range('anvil'); m.supply(0, 600, -300); p.stores.rocket = 0; p.mgAmmo = 5; place(p, 0, 600, 0, 0, 0, 100); run(m, 6, () => { p.pos.y = 600; p.vel.set(0, 0, -100); }); report('Supply zone rearms', p.stores.rocket > 0 && p.mgAmmo > 100, `${p.stores.rocket} rockets, ${p.mgAmmo} rounds`);
}
{ // A restart must leave nothing behind.
  let clean = true, note = []; for (const d of CAMPAIGN) { const mk = () => new Mission(d, { save: new Save(), plane: d.suggest, onEnd() {} }); const a = mk(), snap = (m) => [m.stageI, m.score | 0, m.w.planes.length, m.w.targets.filter((t) => t.alive).length, m.w.player.health.toFixed(2), m.kills.air, Math.round(m.w.time)].join(); const s0 = snap(a); run(a, 20, () => (a.w.player.throttle = 1)); a.score = 500; a.kills.air = 4; const s1 = snap(mk()); if (s0 !== s1) { clean = false; note.push(`${d.id}: ${s0} vs ${s1}`); } } report('Restart resets every mission', clean, note.join(' | '));
}
{ // Doing nothing at all has to lose sooner or later when the fight is on.
  for (const d of CAMPAIGN) { let res = null; const m = new Mission(d, { save: new Save(), plane: d.suggest, veteran: true, onEnd: (r) => (res = r) }); let t = 0; while (!res && t < 1500) { m.w.player.throttle = 0.7; m.step(1 / 60); t += 1 / 60; } report(`${d.name} can be lost`, res && !res.won, res ? `${res.reason} after ${t | 0} s` : 'never ended'); }
}
console.log(bad ? `${bad} problem(s)` : 'All good'); process.exit(bad ? 1 : 0);
