import { V3, clamp, rand, pick } from '../core/math.js';
import { lanternFleet, reachRange, portCinderholm } from '../world/layouts.js';
import { ACES } from '../enemies/aces.js';

const air = (x, y, z, heading = 0, speed = 95) => ({ pos: new V3(x, y, z), heading, speed });
const flying = (l) => l.filter((e) => e.alive && !e.dying).length;

/** Furball upgrades. Three are offered after every wave. */
export const PERKS = [
  { id: 'guns', name: 'Hot loads', text: 'Guns hit 20% harder', apply: (p) => { p.dmgMul *= 1.2; } },
  { id: 'cool', name: 'Bigger radiators', text: 'Guns and engine heat 25% slower', apply: (p) => { p.heatMul *= 0.75; p.coolBoost = (p.coolBoost || 1) * 0.75; } },
  { id: 'thrust', name: 'Tuned engine', text: '12% more power', apply: (p) => { p.thrustMul *= 1.12; } },
  { id: 'turn', name: 'Trimmed controls', text: 'Turn 10% tighter', apply: (p) => { p.turnMul *= 1.1; } },
  { id: 'armour', name: 'Extra plating', text: '25% more armour, fully patched', apply: (p) => { for (const k in p.parts) { p.parts[k].max *= 1.25; p.parts[k].hp = p.parts[k].max; } } },
  { id: 'patch', name: 'Field repairs', text: 'Repair everything and rearm', apply: (p) => { p.service(1, 1); } },
  { id: 'rockets', name: 'Rocket crate', text: 'Six more rockets, now and every refill', apply: (p) => { p.maxStores.rocket += 6; p.stores.rocket = p.maxStores.rocket; p.weapon ||= 'rocket'; } },
  { id: 'nerve', name: 'Cold blood', text: 'Nerve fills 50% faster', apply: (p, m) => { m.nerve.gain *= 1.5; } },
  { id: 'cannon', name: 'Cannon belts', text: '80 more cannon rounds', apply: (p) => { p.maxCannon += 80; p.cannonAmmo = p.maxCannon; } },
  { id: 'wing', name: 'Reinforcements', text: 'Goldie and Deacon return, patched up', apply: (p, m) => { m.data.callWing = true; } },
  { id: 'tank', name: 'Self-sealing tank', text: 'Fuel tank doubles its toughness', apply: (p) => { p.parts.tank.max *= 2; p.parts.tank.hp = p.parts.tank.max; p.leak = 0; } },
  { id: 'pay', name: 'Hazard pay', text: '200 credits on the spot', apply: (p, m) => { m.credits += 200; } },
];

export const MODES = {
  furball: {
    id: 'furball', mode: true, name: 'Endless Furball', map: 'reach', env: 'coast', goalText: 'Survive as many waves as you can', skill: 0.34, par: 999, reward: 0,
    blurb: 'Big dogfights that never stop. Pick an upgrade after every wave.',
    headline: ['ONE LANTERN AGAINST THE SKY'], where: 'Lantern Reach', extra: (m) => ({ waves: m.data.wave - 1 }),
    setup(m) { lanternFleet(m.w, 0, 1500, 0.35, {}); reachRange(m.w); m.data.wave = 0; m.data.list = []; m.data.perks = []; m.data.next = 3; m.supply(-900, 420, 300); m.supply(1400, 420, -600); m.w.director.max += 1; },
    start: () => air(0, 700, 400, 0),
    update(m, dt) {
      const d = m.data;
      if (d.waiting) return;
      if (d.wave > 0 && flying(d.list) === 0 && !d.cleared) {
        d.cleared = true;
        m.add(150 * d.wave, 25 + d.wave * 12);
        m.save.data.best.furball = Math.max(m.save.data.best.furball, d.wave);
        m.after(1.6, () => { if (m.state !== 'play') return; d.waiting = true; m.bus.emit('perks', { cards: shuffle(PERKS.filter((p) => p.id !== 'wing' || (m.data.wingLost || 0) > 0)).slice(0, 3), wave: d.wave }); });
        return;
      }
      if (d.cleared || d.wave === 0) { d.next -= dt; if (d.next <= 0) MODES.furball.launch(m); }
    },
    choose(m, perk) {
      const d = m.data;
      perk.apply(m.w.player, m); d.perks.push(perk); d.waiting = false; d.next = 2.5;
      if (d.callWing) { d.callWing = false; d.wingLost = 0; m.bus.emit('callWing'); }
    },
    launch(m) {
      const d = m.data; d.wave++; d.cleared = false; d.list = [];
      const n = Math.min(11, 2 + d.wave), sk = clamp(0.26 + d.wave * 0.035, 0, 0.85);
      const pool = d.wave < 2 ? ['midge'] : d.wave < 4 ? ['midge', 'midge', 'shard'] : ['midge', 'shard', 'maul'];
      let left = n;
      if (d.wave % 4 === 0) { const ids = Object.keys(ACES); d.list.push(m.ace(ids[(d.wave / 4 - 1) % ids.length], { canFlee: false, bearing: 0.2 })); left -= 1; }
      if (d.wave % 5 === 0) { d.list.push(...m.wave('monolith', 2, { dist: 2400, skill: sk, formation: true, ai: { role: 'formation', path: [new V3(3000, 800, -2500), new V3(-3000, 800, 2500)], loopPath: true }, aware: true, quiet: true })); left -= 2; }
      while (left > 0) { const k = Math.min(left, d.wave > 5 ? 4 : 3); d.list.push(...m.wave(pick(pool), k, { bearing: rand(-1.4, 1.4), dist: rand(1700, 2300), skill: sk, aware: true, quiet: left !== n })); left -= k; }
      m.goals = [];
      m.goal(`Wave ${d.wave}`, d.list.length, () => d.list.length - flying(d.list));
      m.bus.emit('waveStart', d.wave);
    },
  },

  bombing: {
    id: 'bombing', mode: true, name: 'Bombing Run', map: 'cinderholm', env: 'coast', goalText: 'Do as much damage as you can in three minutes', skill: 0.3, par: 180, reward: 0, wingmen: false, quickEnd: true, suggest: 'anvil',
    blurb: 'Three minutes over a harbour full of targets. Your racks refill in the air.',
    headline: ['HARBOURMASTER RESIGNS'], where: 'Port Cinderholm', extra: (m) => ({ damage: Math.round(m.data.dmg) }),
    setup(m) {
      m.data.port = portCinderholm(m.w); m.data.dmg = 0; m.data.left = 180;
      for (const t of m.w.turrets.list) t.skill *= 0.7;
      m.bus.on('targetDown', ({ target, src }) => { if (src?.isPlayer && target.team === 1) { m.data.dmg += target.score || 0; m.data.combo = (m.w.time - (m.data.lastT || -9) < 4 ? (m.data.combo || 1) + 1 : 1); m.data.lastT = m.w.time; if (m.data.combo > 2) { const x = m.data.combo * 15; m.data.dmg += x; m.bus.emit('award', { text: `CHAIN x${m.data.combo}`, pts: x }); } } });
    },
    start: () => air(0, 800, 1300, 0, 105),
    update(m, dt) {
      const d = m.data, p = m.w.player;
      d.left -= dt; m.clock = Math.max(0, d.left);
      d.refill = (d.refill || 0) + dt;
      if (d.refill > 5) { d.refill = 0; for (const k in p.stores) if (p.maxStores[k]) p.stores[k] = Math.min(p.maxStores[k], p.stores[k] + Math.max(1, Math.round(p.maxStores[k] * 0.3))); p.cannonAmmo = Math.min(p.maxCannon, p.cannonAmmo + 25); }
      if (!m.goals.length) m.goal('Damage', 1e9, () => Math.round(d.dmg));
      if (d.left <= 0) { m.save.data.best.bombing = Math.max(m.save.data.best.bombing, Math.round(d.dmg)); m.win(); }
    },
  },

  duel: {
    id: 'duel', mode: true, name: 'Ace Duel', map: 'deep', env: 'noon', goalText: 'Guns only. One on one.', skill: 0.7, par: 150, reward: 200, wingmen: false, quickEnd: true, suggest: 'tinder',
    blurb: 'Guns only, one on one, against any ace you can name.',
    headline: ['TWO WENT UP, ONE CAME DOWN'], where: 'Open sea',
    setup(m) { m.o.gunsOnly = true; },
    start: () => air(0, 900, 1100, 0, 100),
    update(m) {
      const d = m.data;
      if (!d.foe) {
        const saved = m.save.data.aces[m.o.ace];
        d.foe = m.ace(m.o.ace || 'magpie', { bearing: 0, dist: 2000, canFlee: false });
        d.saved = saved;
        m.goal('Shoot down ' + d.foe.name, 1, () => (d.foe.alive && !d.foe.dying ? 0 : 1));
        m.marker(d.foe.pos, d.foe.name.toUpperCase(), { unit: d.foe });
      }
      if (m.goals[0]?.done) {
        // Duels are practice: they do not change what happened in the campaign.
        if (d.saved) m.save.data.aces[m.o.ace] = d.saved; else delete m.save.data.aces[m.o.ace];
        m.save.data.best.duel++; m.win();
      }
    },
  },

  free: {
    id: 'free', mode: true, name: 'Free Flight', map: 'reach', env: 'noon', goalText: 'No enemies. Go and look around.', par: 9999, reward: 0, peaceful: true,
    blurb: 'Pick a place and a sky. Nobody is shooting at you.',
    headline: ['PILOT SEEN ENJOYING HERSELF'], where: 'Anywhere',
    setup(m) {
      if (['reach', 'deep', 'cinderholm', 'longcoast', 'vellmar', 'roof'].includes(m.map.id)) {
        const at = { reach: [0, 1500, 0.35], deep: [0, 1500, 0], cinderholm: [0, 2600, 0], longcoast: [2600, 1500, 0], vellmar: [0, 2600, 0], roof: [0, 2600, 0] }[m.map.id];
        let [x, z] = at;
        for (let i = 0; i < 40 && m.map.heightAt(x, z) > -8; i++) z += 160;
        lanternFleet(m.w, x, z, at[2]);
      }
      if (m.map.id === 'reach') reachRange(m.w);
      m.supply(0, 400, 0);
      m.w.peaceful = true;
    },
    start: (m) => (m.w.carrier ? m.deckSpawn(m.w.carrier) : air(-5200, 900, 4600, 0.8)),
    update(m) { if (!m.goals.length) m.goal('Enjoy the view', 0, null); },
  },
};
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
