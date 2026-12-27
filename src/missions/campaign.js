import { V3, clamp, rand, headingOf } from '../core/math.js';
import { lanternFleet, reachRange, portCinderholm, kesslerPass, longCoast, vellmarWorks, Builder } from '../world/layouts.js';
import { Train, findBridges, addBridge } from '../world/targets.js';
import { Leviathan } from '../enemies/leviathan.js';
import { returningAces } from '../enemies/aces.js';

const alive = (l) => l.filter((t) => t.alive).length;
const dead = (l) => l.length - alive(l);
const depotsDown = (ds) => ds.filter((d) => alive(d) <= Math.floor(d.length / 4)).length;
const air = (x, y, z, heading = 0, speed = 95) => ({ pos: new V3(x, y, z), heading, speed });
const flying = (list) => list.filter((e) => e.alive && !e.dying).length;

/** Fighters scramble from a runway until somebody puts holes in it. */
function scramble(m, field, type, n, every, max) {
  const d = m.data;
  d.scr = d.scr ?? every * 0.55; d.scrN = d.scrN || 0;
  if (!field.runway.alive || d.scrN >= max || m.hostile > 5) return;
  d.scr -= 1 / 60;
  if (d.scr > 0) return;
  d.scr = every; d.scrN++;
  const s = m.map.strips[0];
  m.wave(type, n, { at: [s.x, s.h + 260, s.z], skill: 0.42, aware: true });
  if (d.scrN === 1) m.say('deacon', 'More coming off that runway. Holes in it would help.', 2);
}

export const CAMPAIGN = [
  /* ------------------------------------------------------------ 1 */
  {
    id: 'first_light', n: 1, name: 'First Light', map: 'reach', env: 'dawn', par: 420, reward: 300, skill: 0.24, suggest: 'tinder',
    where: 'Lantern Reach, 05:40', headline: ['ROOKIE DRAWS FIRST BLOOD AT DAWN', 'New Lantern pilot chases raiders off the Everlight'], lostHead: 'DAWN PATROL FAILS TO RETURN',
    brief: ['Morning, Talon. Welcome aboard the Everlight. She is old, she leaks, and she is all we have.', 'Take off, loosen up through the smoke rings, then shoot some holes in the practice targets.', 'Scouts have been sniffing around at sunrise. If they come today, say hello properly.'],
    goalText: 'Take off, train, and drive away the enemy scouts',
    route: [[0, 1400], [300, 300], [900, -900], [-300, -1700], [-1100, -300]],
    bonus: [
      { id: 'land', text: 'Land back on the Everlight', late: true, live: (m) => (m.data.homeLanded ? true : undefined), check: (m) => !!m.data.homeLanded },
      { id: 'aim', text: 'Finish with a hit rate of 18% or better', check: (m) => m.w.player.shotsFired > 60 && m.w.player.shotsHit / m.w.player.shotsFired >= 0.18 }],
    setup(m) {
      m.data.fleet = lanternFleet(m.w, 0, 1500, 0.35);
      m.data.range = reachRange(m.w);
      m.noWingmen = false;
    },
    start: (m) => m.deckSpawn(m.data.fleet.carrier),
    stages: [
      {
        title: 'Off the deck',
        enter(m) {
          m.goal('Throttle up and take off', 1, (q) => (!q.w.player.grounded && q.w.player.pos.y > 45 ? 1 : 0));
          m.say('halloran', 'Everlight to Talon. Deck is clear. Full throttle and let her run.', 1.2);
          m.say('halloran', 'Hold W to open the throttle. Ease the nose up once she wants to fly.', 6);
        },
        update: (m) => m.goals[0].done,
      },
      {
        title: 'Stretch your wings',
        enter(m) {
          const f = m.data.fleet, pts = [[560, 30, 130], [1080, 260, 240], [1620, -60, 380], [2160, -520, 250]];
          m.data.rings = pts.map(([a, c, y], i) => {
            const [x, z] = f.at(a, c);
            const zn = { type: 'ring', pos: new V3(x, y, z), radius: m.veteran ? 40 : 54, i, label: 'RING ' + (i + 1), onEnter: (q) => { if (!q.done && m.data.rings.findIndex((r) => !r.done) === q.i) { q.done = true; q.off_ = true; m.bus.emit('ring', q); } } };
            m.w.zones.push(zn); return zn;
          });
          for (let i = 0; i < 4; i++) { const a = m.data.rings[Math.max(0, i - 1)].pos, b = m.data.rings[i].pos; m.data.rings[i].face = headingOf(new V3().copy(i ? b : m.data.rings[1].pos).sub(i ? a : b)); }
          m.goal('Fly through the smoke rings', 4, () => m.data.rings.filter((r) => r.done).length);
          m.marker(m.data.rings[0].pos, 'RING');
          m.say('goldie', 'She floats! Somebody owes me a biscuit.', 1);
          m.say('goldie', 'Follow the smoke rings, rookie. Watch your speed in the climb.', 5);
        },
        update(m) {
          const r = m.data.rings.find((q) => !q.done);
          if (r) m.markers[0].pos = r.pos;
          return m.goals[0].done || m.stageT > 110;
        },
        skip(m) { m.data.ringsSkipped = true; },
      },
      {
        title: 'Gunnery practice', checkpoint: true, spawn: () => air(500, 420, -500, -0.3),
        enter(m) {
          for (const z of m.data.rings || []) z.off_ = true;
          const b = new Builder(m.w, 4);
          m.data.drones = [[-300, 330, -1500], [-120, 360, -1560], [60, 330, -1620], [240, 390, -1500], [-40, 440, -1700]].map(([x, y, z]) => b.t('drone', x, z, { y, mark: true }));
          m.data.raft = [b.t('raft', -900, -1200, { y: 0, mark: true })];
          m.goal('Pop the practice balloons', 4, () => dead(m.data.drones));
          m.goal('Sink the raft with a rocket or bomb', 1, () => dead(m.data.raft));
          m.say('deacon', 'Balloons ahead. Short bursts. Let them come to the sight.', 1);
          m.say('deacon', 'Pick a weapon with the wheel or R, then right mouse drops it. Try the raft.', 9);
        },
        update: (m) => m.goals.every((g) => g.done) || m.stageT > 150,
        skip() {},
      },
      {
        title: 'Company at sunrise', checkpoint: true, spawn: () => air(-200, 620, -700, 0.5),
        enter(m) {
          m.data.wave1 = m.wave('midge', 3, { bearing: 0.4, dist: 2300, skill: 0.2 });
          m.goal('Shoot down the scouts', 3, () => 3 - flying(m.data.wave1));
          m.say('halloran', 'Contacts from the east! Three scouts, coming in with the sun behind them.', 0.6);
          m.say('goldie', 'Not a drill, not a drill. Stay close, Talon.', 4);
        },
        update(m) {
          const d = m.data;
          if (!d.magpie && flying(d.wave1) <= 1 && m.stageT > 8) {
            d.magpie = m.ace('magpie', { bearing: -0.6 });
            d.wave2 = m.wave('midge', 1, { bearing: -0.7, skill: 0.24 });
            m.goal('Drive off the Magpie', 1, () => (d.magpie.alive && !d.magpie.dying ? 0 : 1));
            d.magT = m.time;
          }
          if (d.magpie && d.magpie.alive && !d.magpie.pilot.fleeing && (m.time - d.magT > 95 || d.magpie.worst < 0.4)) { d.magpie.pilot.fleeing = true; d.magpie.pilot.set('flee'); m.bus.emit('aceFlee', d.magpie); }
          return m.goals.length > 1 && m.goals.every((g) => g.done);
        },
      },
    ],
  },

  /* ------------------------------------------------------------ 2 */
  {
    id: 'harbor_fire', n: 2, name: 'Harbor Fire', map: 'cinderholm', env: 'sunset', par: 480, reward: 450, skill: 0.32, suggest: 'anvil', home: [0, 5600],
    where: 'Port Cinderholm, 19:05', headline: ['CINDERHOLM BURNS ALL NIGHT', 'Fuel for a season gone in one evening'], lostHead: 'HARBOUR RAID TURNED BACK',
    brief: ['Cinderholm feeds the whole Obsidian Fleet. Fuel, submarines, everything goes through that harbour.', 'Dive on the fuel depots and the dry dock. Tanks sit close together, so one good hit can do the work of four.', 'There is a runway in the hills to the east. Leave it alone and they will keep sending fighters. A friendly supply drop waits offshore.'],
    goalText: 'Destroy three fuel depots and the dry dock, then stop the destroyer',
    route: [[0, 4200], [0, 1200], [-900, -1700], [900, -1900], [200, -500]],
    bonus: [
      { id: 'runway', text: 'Crater the runway', live: (m) => (m.data.port.field.runway.alive ? undefined : true) },
      { id: 'subs', text: 'Sink both submarines', live: (m) => (dead(m.data.port.subs) === 2 ? true : undefined) }],
    setup(m) { m.data.port = portCinderholm(m.w); m.supply(-200, 260, 1700); },
    start: () => air(0, 950, 3900, 0),
    stages: [
      {
        title: 'Light the harbour',
        enter(m) {
          const P = m.data.port;
          m.goal('Destroy fuel depots', 3, () => depotsDown(P.depots));
          m.goal('Destroy the dry dock', 1, () => (P.dock.alive ? 0 : 1));
          m.data.pat = m.wave('midge', 3, { at: [300, 760, -900], heading: Math.PI, skill: 0.3 });
          m.say('halloran', 'There she is. Pick your weapon with the wheel or R. Dive steep, release, pull.', 1);
          m.say('goldie', 'I can smell the fuel from here. Somebody light a match.', 7);
        },
        update(m) { scramble(m, m.data.port.field, 'shard', 2, 58, 4); return m.goals.every((g) => g.done); },
        skip(m) { const P = m.data.port; for (const d of P.depots.slice(0, 3)) for (const t of d) { t.alive = false; t.fallen = 1; } P.dock.alive = false; P.dock.fallen = 1; },
      },
      {
        title: 'The Basalt runs', checkpoint: true, spawn: () => air(-200, 700, 1500, 0),
        enter(m) {
          const B = m.data.port.basalt; B.mark = true;
          B.path = [[250, -500], [450, 1200], [300, 3600], [0, 5600]]; B.pathI = 0; B.speedMax = 10;
          m.goal('Sink the destroyer Basalt', 1, () => (B.alive ? 0 : 1));
          m.marker(B.pos, 'BASALT', { unit: B });
          m.wave('shard', 2, { at: [900, 800, -1200], heading: Math.PI, skill: 0.4, aware: true });
          m.say('halloran', 'The destroyer Basalt is running for open water. Do not let her out.', 0.8);
          m.say('deacon', 'Skip bombs. Low and fast. Let them bounce into her side.', 7);
        },
        update(m) {
          const B = m.data.port.basalt;
          scramble(m, m.data.port.field, 'shard', 2, 80, 6);
          if (B.alive && B.pos.z > 5200) m.lose('The Basalt escaped to open sea.');
          return m.goals[0].done && m.stageT > 3;
        },
      },
    ],
  },

  /* ------------------------------------------------------------ 3 */
  {
    id: 'iron_rails', n: 3, name: 'Iron Rails', map: 'kessler', env: 'alpine', par: 460, reward: 550, skill: 0.4, suggest: 'anvil', home: [-6300, 5600],
    where: 'Kessler Pass, 10:20', headline: ['ARMOURED TRAIN GONE FROM TIMETABLE', 'Mountain line silent after Lantern attack'], lostHead: 'TRAIN REACHES FORTRESS UNTOUCHED',
    brief: ['An armoured train is carrying engine parts for something very large. We would like it to be late.', 'Strip the gun cars first or they will shred you on every pass. The ammo car is in the middle, and it hates sparks.', 'The line crosses two gorges. A train cannot cross a bridge that is not there.'],
    goalText: 'Stop the armoured train before it reaches the fortress',
    route: [[-6200, 5200], [-4300, 3500], [-2600, 900], [100, 500], [2600, -2300], [5000, -3300]],
    bonus: [
      { id: 'derail', text: 'Drop a bridge from under the train', live: (m) => (m.data.train?.derailed ? true : undefined) },
      { id: 'ammo', text: 'Set off the ammo car', live: (m) => { const c = m.data.train?.cars.find((q) => q.car === 'ammo'); return c && !c.alive ? true : undefined; } }],
    setup(m) {
      const w = m.w;
      m.data.pass = kesslerPass(w);
      m.data.bridges = findBridges(m.map).map((b) => addBridge(w, b));
      const s = [1500, 4200, 6400][m.o.checkpoint || 0] ?? 1500;
      m.data.train = new Train(w, ['loco', 'flak', 'box', 'gun', 'ammo', 'tank', 'box', 'gun', 'box', 'flak'], { s, speed: m.veteran ? 21 : 18.5 });
      w.things.push(m.data.train); w.train = m.data.train;
      m.supply(-1500, 640, 2700); m.supply(2300, 700, 700);
    },
    start(m) { const t = m.data.train.loco.pos; return air(t.x - 1300, 760, t.z + 1500, 0.75); },
    update(m) {
      const T = m.data.train;
      if (T.s > T.map.rail.len - 700 && T.loco.alive && !T.derailed) m.lose('The train reached the fortress.');
      T.left = (T.map.rail.len - 700 - T.s) / Math.max(1, T.v);
    },
    stages: [
      {
        title: 'Strip the guns',
        enter(m) {
          const T = m.data.train, g = m.data.guns = T.cars.filter((c) => c.turret);
          for (const c of g) c.mark = true;
          m.goal('Destroy gun and flak cars', 3, () => (T.derailed ? 3 : dead(g)));
          m.marker(T.loco.pos, 'TRAIN', { unit: T.loco });
          m.say('halloran', 'Train sighted in the valley. Follow the smoke.', 1);
          m.say('goldie', 'Whole train, one track. It really cannot dodge, can it?', 8);
          m.after(22, () => m.state === 'play' && m.stageI === 0 && m.wave('midge', 3, { skill: 0.36, above: 260 }));
        },
        update: (m) => m.goals[0].done,
        skip(m) { for (const c of m.data.train.cars) if (c.turret) { c.alive = false; c.fallen = 1; c.turret.alive = false; } },
      },
      {
        title: 'Stop that engine', checkpoint: true, spawn(m) { const t = m.data.train.loco.pos; return air(t.x - 900, 760, t.z + 1100, 0.7); },
        enter(m) {
          const T = m.data.train; T.loco.mark = true;
          m.goal('Stop the locomotive', 1, () => (T.derailed || !T.loco.alive ? 1 : 0));
          m.marker(T.loco.pos, 'LOCOMOTIVE', { unit: T.loco });
          if (!T.derailed) m.wave('shard', 2, { skill: 0.42, above: 350 });
          m.say('deacon', 'Guns are quiet. Now the engine. Rockets or bombs, or take the bridge.', 1);
        },
        update: (m) => m.goals[0].done && m.stageT > 1.5,
        skip(m) { const T = m.data.train; T.loco.alive = false; T.loco.fallen = 1; T.v = 0; T.stopped = true; },
      },
      {
        title: 'Hammerhand', checkpoint: true, spawn(m) { const t = m.data.train.loco.pos; return air(t.x - 600, 900, t.z + 700, 0.6); },
        enter(m) {
          const h = m.data.ham = m.ace('hammer', { bearing: 0.1, dist: 2300, canFlee: true });
          m.data.hw = m.wave('maul', 1, { bearing: 0.3, dist: 2500, skill: 0.4, aware: true });
          m.goal('Beat Hammerhand', 1, () => (h.alive && !h.dying ? 0 : 1));
          m.marker(h.pos, 'HAMMERHAND', { unit: h });
          m.say('goldie', 'Yellow stripes, twin engines. That is Graff. Do NOT play chicken with him.', 4);
        },
        update: (m) => m.goals[0].done,
      },
    ],
  },

  /* ------------------------------------------------------------ 4 */
  {
    id: 'long_escort', n: 4, name: 'The Long Escort', map: 'longcoast', env: 'coast', par: 420, reward: 650, skill: 0.44, suggest: 'quarrel', home: [-5200, 3000],
    where: 'The Long Coast, 16:10', headline: ['DRAYHORSES GET THROUGH', 'Factory flattened as escort holds the line'], lostHead: 'BOMBERS LOST ON THE LONG COAST',
    brief: ['Five Drayhorse bombers, one engine works, and about twelve kilometres of people who disagree.', 'Stay near the bombers. Break up attacks early and do not chase stragglers over the horizon.', 'Two belts of flak sit under the route. Every gun you silence is a gun that is not shooting at them.'],
    goalText: 'Get at least two bombers to the factory and out again',
    route: [[3600, 5200], [900, 3400], [200, 1500], [100, -1000], [-300, -2800], [-1250, -4300]],
    bonus: [
      { id: 'five', text: 'Bring all five bombers through', check: (m) => flying(m.data.bombers) === 5 },
      { id: 'flak', text: 'Silence six flak guns', live: (m) => (m.w.targets.filter((t) => t.def.gun && !t.alive).length >= 6 ? true : undefined) }],
    setup(m) {
      m.data.coast = longCoast(m.w);
      const path = [[3000, 620, 4700], [1100, 620, 3300], [150, 620, 1500], [100, 640, -900], [-350, 620, -2700], [-1230, 600, -4330], [-2700, 720, -5000], [-4300, 800, -3600], [-5200, 800, -1500]].map((a) => new V3(...a));
      const cp = m.o.checkpoint || 0, at = [0, 2, 4, 6][cp];
      const p0 = at ? path[at - 1].clone().lerp(path[at], 0.35) : new V3(4100, 600, 5500);
      const h = headingOf(path[at].clone().sub(p0));
      const slots = [[0, 0, 0], [-46, -6, 48], [46, -6, 48], [-92, 6, 96], [92, 6, 96]];
      const list = m.data.bombers = [];
      const keep = m.o.carry?.bombers ?? 5;
      for (let i = 0; i < Math.max(3, keep); i++) {
        const off = new V3(...slots[i]);
        const b = m.w.spawn('drayhorse', { team: 0, pos: off.clone().applyAxisAngle(new V3(0, 1, 0), -h).add(p0), heading: h, speed: 52, name: ['Biscuit', 'Old Mabel', 'Second Helping', 'Tin Lizard', 'Sunday Best'][i], hpMul: m.veteran ? 1 : 1.35, gunnerSkill: 0.3, ai: { role: 'formation', path, leader: i ? list[0] : null, offset: off, cruise: 0.42, skill: 0.5 } });
        b.pilot.pathI = at; list.push(b);
      }
      m.data.path = path; m.data.at = at;
      m.supply(2100, 520, 2600); m.supply(900, 520, -2600);
    },
    start(m) { const b = m.data.bombers[0]; return { pos: b.pos.clone().add(new V3(70, 130, 150)), heading: headingOf(b.fwd), speed: 80 }; },
    update(m) {
      const L = m.data.bombers, n = flying(L), lead = L.find((b) => b.alive && !b.dying);
      if (n !== m.data.n0) { if (m.data.n0 && n < m.data.n0) m.say('halloran', n > 2 ? `We lost a bomber. ${n} still flying.` : 'Two bombers left. Keep them alive!'); m.data.n0 = n; m.bus.emit('carry', { bombers: n }); }
      if (n < 2) { m.lose('Too many bombers were lost.'); return; }
      m.data.lead = lead; m.data.pi = Math.max(m.data.pi || 0, lead.pilot.pathI);
      for (const b of L) if (b.pilot.leader === null && b !== lead) b.pilot.pathI = Math.max(b.pilot.pathI, lead.pilot.pathI);
      if (m.markers[0]) m.markers[0].pos = lead.pos;
      // Over the factory: open the doors.
      if (m.data.pi >= 5) for (const b of L) {
        if (!b.alive || b.dying || b.stores.carpet <= 0) continue;
        const t = m.data.coast.factories[b.id % 3];
        const d = Math.hypot(b.pos.x - t.pos.x, b.pos.z - t.pos.z);
        if (d < 560) { b.relT = (b.relT || 0) - 1 / 60; if (b.relT <= 0) { b.relT = 0.14; b.stores.carpet--; m.data.dropped = true; const it = m.w.ordnance.make('carpet', b); const tof = Math.sqrt(2 * (b.pos.y - t.pos.y) / 11.3); it.vel.set((t.pos.x + rand(-60, 60) - b.pos.x) / tof, 0, (t.pos.z + rand(-60, 60) - b.pos.z) / tof); it.dmgMul = 1.6; } }
      }
    },
    stages: [
      {
        title: 'Form up',
        enter(m) {
          m.goal('Protect the bombers to the coast', 1, () => (m.data.pi >= 2 ? 1 : 0));
          m.marker(m.data.bombers[0].pos, 'BOMBERS', { ally: true });
          m.say('drayhorse', 'Biscuit to Talon. Nice to have company. Kettle is on.', 1.5);
          m.after(9, () => { m.data.a = m.wave('midge', 4, { at: [200, 900, 3200], face: m.data.bombers[0].pos, skill: 0.36 }); });
        },
        update: (m) => m.goals[0].done,
      },
      {
        title: 'Flak alley', checkpoint: true, spawn(m) { return m.def.start(m); },
        enter(m) {
          m.goal('Protect the bombers through the flak', 1, () => (m.data.pi >= 4 ? 1 : 0));
          m.marker(m.data.bombers[0].pos, 'BOMBERS', { ally: true });
          m.say('deacon', 'Flak belt ahead. I count four guns. Go and be rude to them.', 1);
          m.after(16, () => m.state === 'play' && m.wave('shard', 3, { at: [1900, 1150, -200], face: m.data.bombers[0].pos, skill: 0.44, ai: { role: 'interceptBombers' } }));
        },
        update: (m) => m.goals[0].done,
      },
      {
        title: 'Red Needle', checkpoint: true, spawn(m) { return m.def.start(m); },
        enter(m) {
          m.goal('Protect the bombers over the factory', 1, () => (m.data.pi >= 6 ? 1 : 0));
          m.marker(m.data.bombers[0].pos, 'BOMBERS', { ally: true });
          m.after(3, () => { m.data.needle = m.ace('needle', { bearing: 0.7, dist: 2200 }); m.wave('shard', 2, { bearing: 0.9, dist: 2300, skill: 0.46, ai: { role: 'interceptBombers' } }); });
          m.say('goldie', 'Red nose, long wings. Oh no. That is Renn.', 6);
        },
        update: (m) => m.goals[0].done,
      },
      {
        title: 'Out the other side', checkpoint: true, spawn(m) { return m.def.start(m); },
        enter(m) {
          m.goal('Clear the sky around the bombers', 1, () => (m.hostile === 0 || m.data.pi >= 8 ? 1 : 0));
          m.marker(m.data.bombers[0].pos, 'BOMBERS', { ally: true });
          if (m.o.checkpoint === 3) m.wave('shard', 3, { dist: 1800, skill: 0.45, aware: true });
          m.say('drayhorse', 'Bombs away and good riddance! Take us home, Lanterns.', 1);
        },
        update: (m) => m.goals[0].done && m.stageT > 6,
      },
    ],
  },

  /* ------------------------------------------------------------ 5 */
  {
    id: 'blackout', n: 5, name: 'Blackout', map: 'vellmar', env: 'night', par: 500, reward: 750, skill: 0.48, suggest: 'brineback', home: [0, 5600],
    where: 'Vellmar Works, 01:30', headline: ['LIGHTS OUT AT VELLMAR', 'Night raiders vanish into the rain'], lostHead: 'NIGHT RAID CAUGHT IN THE LIGHTS',
    brief: ['Vellmar builds the engines. All of them. Tonight it is raining, which is the nicest thing that has happened all week.', 'Stay out of the searchlights. If one catches you, every gun in the city gets better at its job. Or put the lights out for good.', 'Fire bombs love a fuel depot. Watch the clouds on the way out. Something has been following our night flights.'],
    goalText: 'Burn two fuel depots and two factories',
    route: [[0, 4300], [-300, 1200], [600, -2200], [2300, -1700], [-2300, -2200]],
    bonus: [
      { id: 'lamps', text: 'Destroy five searchlights', live: (m) => (dead(m.data.city.lamps) >= 5 ? true : undefined) },
      { id: 'runway', text: 'Crater the runway', live: (m) => (m.data.city.field.runway.alive ? undefined : true) }],
    setup(m) { m.data.city = vellmarWorks(m.w); m.supply(300, 240, 1900); },
    start: () => air(0, 420, 4100, 0),
    update(m) {
      if (m.data.gone) return;
      if (m.w.player.lit) { m.data.litT = (m.data.litT || 0) + 1 / 60; if (!m.data.saidLit) { m.data.saidLit = true; m.say('pip', 'They have us in the lights! Get out of it or shoot it out!'); } }
    },
    stages: [
      {
        title: 'Slip in',
        enter(m) {
          m.goal('Burn fuel depots', 2, () => depotsDown(m.data.city.depots));
          m.say('halloran', 'Radio quiet from here. Fire bombs on the depots. Good luck, Talon.', 1.2);
          m.say('deacon', 'Lights sweep slow. Go between them.', 8);
        },
        update(m) { scramble(m, m.data.city.field, 'shard', 2, 75, 3); return m.goals[0].done; },
        skip(m) { for (const d of m.data.city.depots.slice(0, 2)) for (const t of d) { t.alive = false; t.fallen = 1; } },
      },
      {
        title: 'The engine works', checkpoint: true, spawn: () => air(0, 420, 1400, 0),
        enter(m) {
          m.goal('Destroy factories', 2, () => dead(m.data.city.factories));
          m.say('goldie', 'Now it is properly bright. Factories are the ones with the chimneys.', 1);
        },
        update(m) { scramble(m, m.data.city.field, 'shard', 2, 80, 5); return m.goals[0].done; },
        skip(m) { for (const t of m.data.city.factories.slice(0, 2)) { t.alive = false; t.fallen = 1; } },
      },
      {
        title: 'Ghostlight', checkpoint: true, spawn: () => air(-200, 700, 800, 3.1),
        enter(m) {
          const g = m.data.ghost = m.ace('ghost', { bearing: 2.6, dist: 1300 });
          m.goal('Survive Ghostlight and drive her off', 1, () => (g.alive && !g.dying && !g.pilot.fleeing ? 0 : 1));
          m.marker(g.pos, 'GHOSTLIGHT', { unit: g, hideInCloud: true });
          m.say('deacon', 'Nobody talk. Listen. That engine is not ours.', 1.5);
        },
        update(m) {
          // Hold out until dawn and she has to go home. Beating her sooner pays better.
          const g = m.data.ghost;
          if (m.stageT > 200 && g.alive && !g.dying && !g.pilot.fleeing) { g.pilot.fleeing = true; g.pilot.set('flee'); m.bus.emit('aceFlee', g); m.say('goldie', 'It is getting light. She is running for home!', 3); }
          return m.goals[0].done;
        },
      },
    ],
  },

  /* ------------------------------------------------------------ 6 */
  {
    id: 'carrier_down', n: 6, name: 'Carrier Down', map: 'deep', env: 'storm', par: 640, reward: 950, skill: 0.52, suggest: 'brineback',
    where: 'The Everlight Deep, 14:45', headline: ['EVERLIGHT STILL AFLOAT', 'Enemy carrier lost in the biggest battle of the war'], lostHead: 'EVERLIGHT LOST WITH HER LAMPS LIT',
    brief: ['They found us. Two waves of bombers are inbound and their fleet is right behind them.', 'Kill the dive bombers before they tip over. Once they are in the dive they are very hard to stop.', 'When the sky is clear, go for the carrier Nightglass. Torpedoes low and slow, or anything else you can throw. Land on deck any time to rearm.'],
    goalText: 'Protect the Everlight and sink the Nightglass',
    route: [[0, 2200], [600, 600], [0, -1400], [-300, -3600]],
    bonus: [
      { id: 'hull', text: 'Keep the Everlight above 60%', check: (m) => m.w.carrier.hp / m.w.carrier.max >= 0.6 },
      { id: 'battleship', text: 'Sink the battleship Gravemaker', live: (m) => (m.data.bb && !m.data.bb.alive ? true : undefined) }],
    setup(m) {
      m.data.fleet = lanternFleet(m.w, 0, 2300, 0, { speed: 3.5, escorts: [[260, 340, 'ANS Lamplighter'], [180, -360, 'ANS Tallow'], [-260, 60, 'ANS Wick']], carrier: { hp: m.veteran ? 5200 : 6800 } });
      const b = new Builder(m.w, 9), d = m.data;
      const cp = m.o.checkpoint || 0;
      const z = -5400;
      d.cv = b.ship('nightglass', 250, z - 500, Math.PI, { path: [[250, -2300], [2600, -3400], [250, -5200]], loop: true, speed: 5 });
      d.bb = b.ship('battleship', -350, z, Math.PI, { path: [[-350, -1500], [-2300, -2600], [-300, -4600]], loop: true, speed: 5.5 });
      d.dd = [b.ship('destroyer', 760, z + 100, Math.PI, { path: [[900, -1700], [2300, -3300], [700, -5000]], loop: true }), b.ship('destroyer', -900, z + 60, Math.PI, { path: [[-1000, -1500], [-2500, -3300], [-900, -5000]], loop: true, name: 'Destroyer Flint' })];
      m.w.carrier.mission = true;
      m.data.shellT = 14;
      if (m.o.carry?.hull && cp) m.w.carrier.hp = Math.max(m.w.carrier.max * 0.55, m.o.carry.hull * m.w.carrier.max);
      m.supply(900, 260, 1500);
    },
    start: () => air(-120, 620, 1500, 0),
    update(m, dt) {
      const c = m.w.carrier, d = m.data;
      if (!c.alive) { m.lose('The Everlight has gone down.'); return; }
      const f = Math.floor(c.hp / c.max * 4);
      if (f !== d.f0) { if (d.f0 !== undefined && f < d.f0) { m.say('halloran', ['She is listing badly! We cannot take much more!', 'Everlight is hurt. Fires below deck.', 'We are hit, but she is holding.'][f] || 'Damage control, forward!'); m.bus.emit('carry', { hull: c.hp / c.max }); } d.f0 = f; }
      // Long-range duel between the big guns.
      if (d.bb.alive && d.bb.pos.distanceTo(c.pos) < 3900) {
        d.shellT -= dt;
        if (d.shellT <= 0) {
          d.shellT = m.veteran ? 11 : 15;
          m.bus.emit('bigGuns', { ship: d.bb, target: c });
          for (let i = 0; i < 3; i++) m.after(3.4 + i * 0.4, () => {
            if (!d.bb.alive) return;
            const hit = Math.random() < 0.24;
            const pos = new V3(c.pos.x + rand(-1, 1) * (hit ? 12 : 90), hit ? 14 : 0, c.pos.z + rand(-1, 1) * (hit ? 70 : 170));
            m.bus.emit(hit ? 'explosion' : 'splash', { pos, radius: 24, size: 3.4, kind: 'bomb' });
            if (hit) c.hit(190, null, pos, 'bomb');
          });
        }
      }
    },
    stages: [
      {
        title: 'First wave',
        enter(m) {
          const c = m.w.carrier;
          m.data.w1 = m.wave('carrion', 4, { at: [400, 900, -1900], face: c.pos, skill: 0.4, gap: 60, ai: { role: 'strike', strikeTarget: c }, quiet: true });
          for (const e of m.data.w1) e.pilot.repeat = 1;
          m.data.w1e = m.wave('midge', 2, { at: [100, 1050, -1800], face: c.pos, skill: 0.42 });
          m.goal('Stop the dive bombers', 4, () => 4 - flying(m.data.w1));
          m.marker(c.pos, 'EVERLIGHT', { ally: true, unit: c });
          m.say('halloran', 'All stations, dive bombers from the north! Talon, get in among them!', 0.8);
        },
        update: (m) => m.goals[0].done && m.stageT > 20,
      },
      {
        title: 'Heavies', checkpoint: true, spawn: () => air(-120, 700, 1100, 0),
        enter(m) {
          const c = m.w.carrier;
          m.data.w2 = m.wave('monolith', 3, { at: [-500, 620, -2700], face: c.pos, skill: 0.4, gap: 62, formation: true, ai: { role: 'strike', strikeTarget: c, cruise: 0.75 }, quiet: true });
          for (const e of m.data.w2) e.pilot.bombAlt = 620;
          m.data.w2e = m.wave('shard', 3, { at: [-200, 1100, -2500], face: c.pos, skill: 0.46 });
          m.goal('Stop the heavy bombers', 3, () => 3 - m.data.w2.filter((e) => e.alive && !e.dying && e.pilot.role === 'strike').length);
          m.marker(c.pos, 'EVERLIGHT', { ally: true, unit: c });
          m.say('deacon', 'Three Monoliths. Stay out of the gap between them. Attack from the front quarter.', 2);
        },
        update: (m) => m.goals[0].done,
      },
      {
        title: 'Sink the Nightglass', checkpoint: true, spawn: () => air(0, 600, 400, 0),
        enter(m) {
          const d = m.data; d.cv.mark = true;
          m.goal('Sink the carrier Nightglass', 1, () => (d.cv.alive ? 0 : 1));
          m.marker(d.cv.pos, 'NIGHTGLASS', { unit: d.cv }); m.marker(m.w.carrier.pos, 'EVERLIGHT', { ally: true, unit: m.w.carrier });
          d.launch = 8;
          m.say('halloran', 'Sky is clearing. Now it is our turn. Find the Nightglass and put her under.', 1);
          m.say('goldie', 'Battleship next to her. Big one. I vote we do not say hello.', 9);
        },
        update(m, dt) {
          const d = m.data;
          d.launch -= dt;
          if (d.launch <= 0 && d.cv.alive && m.hostile < 5 && (d.launched || 0) < 5) { d.launch = 45; d.launched = (d.launched || 0) + 1; m.wave(pickType(d.launched), 2, { at: [d.cv.pos.x, 300, d.cv.pos.z], heading: Math.PI, skill: 0.46, aware: true }); }
          return m.goals[0].done && m.stageT > 4;
        },
        skip(m) { const c = m.data.cv; c.alive = false; c.gone = true; c.pos.y = -90; for (const g of c.guns) g.alive = false; },
      },
      {
        title: 'Old friends', checkpoint: true, spawn: () => air(0, 700, 300, 0),
        enter(m) {
          const back = returningAces(m.save.data ? m.save.data : m.save, 1, ['magpie']);
          const down = m.save.data.aces.magpie === 'down';
          const ids = [down ? 'needle' : 'magpie', ...back].filter((x, i, a) => a.indexOf(x) === i).slice(0, 2);
          m.data.aces6 = ids.map((id, i) => m.ace(id, { bearing: i ? -0.7 : 0.5, back: m.save.data.aces[id] === 'escaped', canFlee: id !== 'magpie' }));
          m.data.w4 = m.wave('midge', 2, { bearing: 0.4, skill: 0.5, aware: true });
          m.goal(ids.length > 1 ? 'Beat the aces' : 'Beat the ace', ids.length, () => ids.length - flying(m.data.aces6));
          m.marker(m.w.carrier.pos, 'EVERLIGHT', { ally: true, unit: m.w.carrier });
          m.say('halloran', 'One last flight off her deck before she went. Finish it, Talon.', 1);
        },
        update: (m) => m.goals[0].done,
      },
    ],
  },

  /* ------------------------------------------------------------ 7 */
  {
    id: 'leviathan', n: 7, name: 'Leviathan', map: 'roof', env: 'high', par: 560, reward: 1500, skill: 0.52, suggest: 'anvil', home: [0, 5800],
    where: 'Roof of the World, 17:30', headline: ['LEVIATHAN FALLS', 'The sky is ours again, says rookie nobody had heard of in spring'], lostHead: 'LEVIATHAN REACHES THE STRAIT',
    brief: ['This is what all those engines were for. Eight propellers, ten gunners, and a bomb bay the size of our hangar deck.', 'Its engine shutters stay closed while the gunners are alive. Silence the guns first, then stop the engines, then hit the bomb bay.', 'It is heading for the strait and the towns behind it. There is nobody else up here. Just us, and a supply blimp with a very nervous crew.'],
    goalText: 'Bring down the Leviathan',
    route: [[0, 4200], [0, 1200], [0, -1800]],
    bonus: [
      { id: 'guns', text: 'Silence all ten gunners', live: (m) => (m.data.lev && m.data.lev.left('gun') === 0 && !m.data.lev.dying ? true : undefined) },
      { id: 'wing', text: 'Keep Goldie and Deacon in the fight', check: (m) => !m.data.wingLost }],
    setup(m) {
      const L = m.data.lev = new Leviathan(m.w, { pos: new V3(0, 1150, -2600), heading: Math.PI });
      m.w.things.push(L);
      const cp = m.o.checkpoint || 0; if (cp) L.skipTo(Math.min(cp, 2));
      m.supply(1500, 1050, 1500, { blimp: true, radius: 75 }); m.supply(-2300, 1000, -1200, { blimp: true, radius: 75 });
      m.data.clock = m.veteran ? 600 : 780;
      m.w.sight = 5200; m.w.softCeil = 1900;
    },
    start: () => air(0, 1280, 1500, 0),
    update(m, dt) {
      m.data.clock -= dt;
      if (m.data.clock <= 0 && !m.data.lev.dying) m.lose('The Leviathan reached the strait.');
      for (const t of [240, 120, 45]) if (m.data.clock < t && !m.data['c' + t]) { m.data['c' + t] = true; m.say('halloran', t === 45 ? 'It is nearly at the strait! Now, Talon!' : `About ${Math.round(t / 60)} minutes until it reaches the strait.`); }
      if (m.data.lev.phase < 2 && m.hostile < 2 && (m.data.supT = (m.data.supT || 0) - dt) < -40) { m.data.supT = 0; m.wave('midge', 2, { at: [m.data.lev.pos.x, m.data.lev.pos.y - 90, m.data.lev.pos.z], skill: 0.42, aware: true }); }
    },
    stages: [
      {
        title: 'Silence the gunners',
        enter(m) {
          const L = m.data.lev;
          for (const g of L.parts.gun) g.mark = true;
          m.goal('Silence the gunners', 8, () => Math.min(8, 10 - L.left('gun')));
          m.marker(L.pos, 'LEVIATHAN', { boss: L });
          m.data.esc = m.wave('midge', 3, { at: [300, 1450, -1500], heading: Math.PI, skill: 0.45 });
          m.say('goldie', 'That is not an aeroplane. That is a street with wings.', 1.5);
          m.say('halloran', 'Gunners first. Keep moving. Never fly straight at it for long.', 7);
        },
        update: (m) => m.data.lev.phase >= 1,
      },
      {
        title: 'Stop the engines', checkpoint: true, spawn(m) { const L = m.data.lev; return air(L.pos.x + 200, 1350, L.pos.z + 1500, 0); },
        enter(m) {
          const L = m.data.lev;
          for (const e of L.parts.engine) e.mark = true;
          m.goal('Stop the engines', 6, () => Math.min(6, 8 - L.left('engine')));
          m.marker(L.pos, 'LEVIATHAN', { boss: L });
          m.wave('shard', 2, { bearing: 0.6, dist: 2000, skill: 0.48 });
          m.say('deacon', 'Shutters are open. Engines are bare. Cannons will do it.', 1);
        },
        update: (m) => m.data.lev.phase >= 2,
      },
      {
        title: 'The bomb bay', checkpoint: true, spawn(m) { const L = m.data.lev; return air(L.pos.x + 200, L.pos.y - 60, L.pos.z + 1500, 0); },
        enter(m) {
          const L = m.data.lev; L.parts.bay.mark = true;
          m.goal('Destroy the bomb bay', 1, () => (L.parts.bay.alive ? 0 : 1));
          m.marker(L.pos, 'LEVIATHAN', { boss: L });
          const back = returningAces(m.save.data, 1, ['undertaker']);
          m.data.a7 = ['undertaker', ...back].map((id, i) => m.ace(id, { bearing: i ? -0.8 : 0.8, dist: 2100, back: m.save.data.aces[id] === 'escaped', canFlee: false }));
          m.say('halloran', 'Bay doors are open underneath. Get below it and give it everything.', 1.5);
          m.say('pip', 'Below it. She said below it. Lovely.', 7);
        },
        update(m) { const L = m.data.lev; if (L.dying && !m.data.saidDown) { m.data.saidDown = true; m.say('goldie', 'It is going! Get clear, get clear, GET CLEAR!', 0.5); } return !L.alive; },
      },
    ],
  },
];
const pickType = (n) => (n % 3 === 0 ? 'maul' : n % 2 ? 'shard' : 'midge');
export const missionById = (id) => CAMPAIGN.find((m) => m.id === id);
