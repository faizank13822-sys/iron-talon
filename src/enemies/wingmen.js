import { V3 } from '../core/math.js';
import { ORDNANCE } from '../weapons/ordnance.js';

export const WINGMEN = {
  goldie: { id: 'goldie', name: 'Goldie', full: 'Marigold Voss', plane: 'quarrel', skill: 0.6, offset: [32, 4, 34], paint: 'goldie', bio: 'Loud, fast, always hungry. Paints a sandwich on her plane for every five kills.' },
  deacon: { id: 'deacon', name: 'Deacon', full: 'Tobias Hale', plane: 'tinder', skill: 0.66, offset: [-34, 5, 38], paint: 'deacon', bio: 'Former clock repairman. Says little, misses less.' },
};

/** Goldie and Deacon. They get shot up and sent home, but they do not die. */
export function spawnWingmen(world, leader, ids = ['goldie', 'deacon']) {
  const out = [];
  for (const id of ids) {
    const W = WINGMEN[id];
    const off = new V3(...W.offset);
    const pos = leader.grounded || leader.pos.y < 60
      ? new V3(leader.pos.x + off.x * 9, 380, leader.pos.z + 260)
      : leader.pos.clone().addScaledVector(leader.right, off.x).addScaledVector(leader.fwd, -off.z).add(new V3(0, off.y, 0));
    const p = world.spawn(W.plane, {
      pos, heading: Math.atan2(leader.fwd.x, -leader.fwd.z), team: 0, name: W.name, paint: W.paint,
      hpMul: world.veteran ? 2 : 2.8,
      ai: { skill: W.skill, role: 'wingman', leader, offset: off, aware: true, neverQuit: true },
      buff: { guns: 0.55 },
    });
    p.wingman = id;
    p.pilot.neverQuit = true;
    p.ace = {
      onDefeat(plane) {
        if (plane.retired) return false;
        plane.retired = true;
        for (const k in plane.parts) plane.parts[k].hp = Math.max(plane.parts[k].hp, plane.parts[k].max * 0.35);
        plane.lostWing = 0; plane.lostTail = false; plane.fire = 0;
        plane.pilot.role = 'leave'; plane.pilot.set('leave'); plane.team = 2; plane.invulnerable = true;
        world.bus.emit('wingmanOut', plane);
        return false;
      },
    };
    out.push(p);
  }
  world.wingmen = out;
  return out;
}

/** Orders: attack, cover, bomb. */
export function orderWingmen(world, order) {
  const list = (world.wingmen || []).filter((p) => p.alive && !p.retired);
  if (!list.length) return false;
  for (const p of list) {
    const ai = p.pilot;
    if (order === 'attack') {
      ai.order = 'attack'; ai.strike = null;
      if (world.trackTarget?.kind === 'plane' && !world.trackTarget.down) { ai.forced = world.trackTarget; ai.target = ai.forced; } else ai.target = null;
    } else if (order === 'cover') { ai.order = 'cover'; ai.target = null; ai.forced = null; ai.strike = null; } else {
      ai.order = 'bomb'; ai.forced = null;
      ai.strike = null; ai.bombs = Math.max(ai.bombs ?? 6, 0);
    }
  }
  world.bus.emit('order', { order, by: list[Math.floor(Math.random() * list.length)] });
  return true;
}

const _v = new V3();
/** Extra steering for wingmen on a bombing order. Returns true when it is in charge. */
export function wingmanStrike(ai, goal, dt) {
  const w = ai.world, p = ai.p;
  if (ai.order !== 'bomb') return false;
  if (!ai.strike || !ai.strike.alive) {
    let best = null, bd = 6000;
    for (const t of w.targets) {
      if (!t.alive || t.team !== 1 || t.airborne || t.shield || t.type === 'runway') continue;
      const taken = w.wingmen.some((o) => o !== p && o.pilot.strike === t) ? 900 : 0;
      const d = t.pos.distanceTo(p.pos) - (t.mark ? 1500 : 0) + taken;
      if (d < bd) { bd = d; best = t; }
    }
    ai.strike = best; ai.runT = 0;
    if (!best || ai.bombs <= 0) { ai.order = 'attack'; w.bus.emit('orderDone', { p, empty: ai.bombs <= 0 }); return false; }
  }
  const t = ai.strike;
  _v.copy(t.pos).sub(p.pos);
  const flat = Math.hypot(_v.x, _v.z);
  ai.runT += dt; ai.away = Math.max(0, (ai.away || 0) - dt);
  if (ai.away > 0) { goal.set(-_v.x, 0, -_v.z).normalize(); goal.y = 0.25; goal.normalize(); return true; }
  const alt = 330 + t.pos.y;
  if (flat > 620) { goal.set(_v.x, 0, _v.z).normalize(); goal.y = Math.max(-0.3, Math.min(0.3, (alt - p.pos.y) / 300)); goal.normalize(); return true; }
  goal.copy(_v).normalize();
  if (p.pos.y - t.pos.y < 170 || flat < 90) {
    if (p.fwd.dot(goal) > 0.9 && ai.bombs > 0) {
      ai.bombs--;
      const off = _v.copy(t.pos); off.x += (Math.random() - 0.5) * 26; off.z += (Math.random() - 0.5) * 26;
      const it = w.ordnance.make('dive', p);
      const tof = Math.max(0.6, (p.pos.y - t.pos.y) / Math.max(30, -p.vel.y));
      it.vel.set((off.x - p.pos.x) / tof, p.vel.y, (off.z - p.pos.z) / tof);
      it.dmgMul = 0.75;
      w.bus.emit('release', { type: 'dive', plane: p, item: it });
    }
    ai.away = 11;
  }
  return true;
}
export const bombName = (t) => ORDNANCE[t].name;
