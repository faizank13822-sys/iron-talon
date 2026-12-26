/**
 * Every aircraft in the game. All names, shapes and numbers are original.
 * Units are metres, seconds and radians. The nose points along -Z.
 *
 * design drives both the 3D model and the damage boxes, so what you see is what you hit.
 * fus rows are [z, half width, half height, centre y, squareness].
 */
export const SPECS = {
  /* ---------------- Lantern Squadron ---------------- */
  tinder: {
    id: 'tinder', name: 'S-3 Tinder', role: 'Nimble fighter', side: 'lantern', price: 0,
    blurb: 'Light, honest and quick to turn. She forgives mistakes that would kill you in anything else.',
    vmax: 112, thrust: 7.6, stall: 31, maxG: 8.6, turn: 1.3, roll: 3.5, yaw: 0.6, ind: 0.125, mass: 1,
    hp: { engine: 90, wingL: 95, wingR: 95, tail: 85, tank: 80, pilot: 80 },
    guns: { mg: [[-2.1, -0.42, -2.4], [-1.7, -0.42, -2.45], [1.7, -0.42, -2.45], [2.1, -0.42, -2.4]], cannon: [[-1.2, -0.45, -2.9], [1.2, -0.45, -2.9]] },
    mgAmmo: 1800, cannonAmmo: 120,
    stores: { rocket: 8, dive: 2, carpet: 8, skip: 2, torpedo: 0, fire: 2 },
    design: {
      fus: [[-3.75, .6, .6, 0, 2], [-3.6, .74, .74, 0, 2], [-2.7, .8, .82, 0, 2.1], [-1.9, .7, .84, .02, 2.2], [-.7, .62, .88, .04, 2.3], [.5, .58, .86, .06, 2.2], [1.8, .46, .68, .1, 2.1], [3.1, .3, .46, .17, 2], [4.3, .12, .26, .26, 2], [4.75, .03, .12, .3, 2]],
      wing: { z0: -1.75, y: -.48, root: 2.55, tip: .9, span: 5.9, sweep: .45, dih: .095, ell: 1, thick: .15 },
      tail: { z: 3.3, y: .28, root: 1.35, tip: .7, span: 2.2, sweep: .35 },
      fins: [{ x: 0, y: .35, z: 3.05, h: 1.55, root: 1.65, tip: .8, sweep: .6 }],
      canopy: { z0: -.95, z1: 1.25, w: .46, h: .62, y: .7, peak: .35 },
      eng: [{ x: 0, y: 0, z: -3.8, r: .74, kind: 'radial', prop: 1.65, blades: 3 }],
    },
  },
  quarrel: {
    id: 'quarrel', name: 'V-7 Quarrel', role: 'Fast interceptor', side: 'lantern', price: 2600,
    blurb: 'A long nose, a thin wing and an engine that never calms down. Dive, shoot, leave.',
    vmax: 140, thrust: 9.2, stall: 39, maxG: 8.4, turn: 1.08, roll: 3.2, yaw: 0.5, ind: 0.15, mass: 1.1,
    hp: { engine: 85, wingL: 95, wingR: 95, tail: 85, tank: 80, pilot: 90 },
    guns: { mg: [[-2.3, -.3, -2.2], [-1.95, -.3, -2.25], [1.95, -.3, -2.25], [2.3, -.3, -2.2]], cannon: [[0, .28, -4.6], [-1.5, -.32, -2.6], [1.5, -.32, -2.6]] },
    mgAmmo: 1600, cannonAmmo: 150,
    stores: { rocket: 10, dive: 2, carpet: 8, skip: 2, torpedo: 0, fire: 2 },
    design: {
      fus: [[-4.9, .3, .32, 0, 2], [-4.6, .42, .46, 0, 2], [-3.4, .5, .62, 0, 2.3], [-2, .54, .74, 0, 2.5], [-.6, .54, .82, .02, 2.4], [.8, .5, .8, .05, 2.2], [2.2, .4, .6, .1, 2], [3.7, .24, .38, .17, 2], [5, .1, .2, .24, 2], [5.4, .03, .1, .26, 2]],
      wing: { z0: -1.5, y: -.38, root: 2.5, tip: 1.05, span: 5.7, sweep: 1.05, dih: .085, ell: .25, thick: .12 },
      tail: { z: 3.9, y: .2, root: 1.25, tip: .65, span: 2.1, sweep: .6 },
      fins: [{ x: 0, y: .3, z: 3.6, h: 1.6, root: 1.8, tip: .75, sweep: .95 }],
      canopy: { z0: -.3, z1: 2, w: .42, h: .58, y: .66, peak: .3 },
      eng: [{ x: 0, y: 0, z: -4.95, r: .34, kind: 'inline', prop: 1.75, blades: 4 }],
      scoop: { x: 0, y: -.78, z: .2, w: .34, h: .26, l: 2 },
    },
  },
  anvil: {
    id: 'anvil', name: 'H-9 Anvil', role: 'Heavy fighter-bomber', side: 'lantern', price: 0,
    blurb: 'Two engines, a nose full of guns and Pip Marlowe in the back with a pair of machine guns.',
    vmax: 118, thrust: 7.1, stall: 38, maxG: 6.8, turn: .98, roll: 2.3, yaw: 0.42, ind: 0.15, mass: 1.7,
    hp: { engine: 150, wingL: 150, wingR: 150, tail: 125, tank: 120, pilot: 115 },
    guns: { mg: [[-.35, -.1, -4.6], [.35, -.1, -4.6], [-.35, .15, -4.6], [.35, .15, -4.6]], cannon: [[-.22, -.38, -4.5], [.22, -.38, -4.5], [-.5, -.36, -4.4], [.5, -.36, -4.4]] },
    mgAmmo: 2000, cannonAmmo: 200,
    stores: { rocket: 12, dive: 5, carpet: 16, skip: 3, torpedo: 1, fire: 4 },
    gunner: [{ pos: [0, 1.15, 1.7], dir: [0, .25, 1], cone: 1.25, name: 'Pip' }],
    design: {
      fus: [[-5, .3, .34, -.05, 2.2], [-4.6, .52, .52, -.05, 2.4], [-3.4, .66, .74, 0, 2.5], [-1.8, .68, .86, .04, 2.6], [.2, .66, .86, .05, 2.5], [2, .54, .7, .1, 2.3], [3.8, .36, .46, .16, 2.1], [5.4, .16, .26, .22, 2], [5.9, .05, .12, .24, 2]],
      wing: { z0: -1.7, y: -.2, root: 3.1, tip: 1.25, span: 8, sweep: .55, dih: .075, ell: .35, thick: .155 },
      tail: { z: 4.5, y: .3, root: 1.6, tip: 1.2, span: 3.1, sweep: .25 },
      fins: [{ x: -3, y: -.35, z: 4.35, h: 2, root: 1.7, tip: 1, sweep: .45 }, { x: 3, y: -.35, z: 4.35, h: 2, root: 1.7, tip: 1, sweep: .45 }],
      canopy: { z0: -1.9, z1: 2.4, w: .5, h: .6, y: .72, peak: .22 },
      eng: [{ x: -2.75, y: -.12, z: -3.1, r: .66, kind: 'radial', prop: 1.7, blades: 3, len: 4 }, { x: 2.75, y: -.12, z: -3.1, r: .66, kind: 'radial', prop: 1.7, blades: 3, len: 4 }],
    },
  },
  brineback: {
    id: 'brineback', name: 'T-4 Brineback', role: 'Torpedo bomber', side: 'lantern', price: 1800,
    blurb: 'Big wing, big belly, bad temper. Flies like a barn and hits like the barn landed on you.',
    vmax: 102, thrust: 6.3, stall: 31, maxG: 6, turn: 1, roll: 2.1, yaw: 0.42, ind: 0.15, mass: 1.6,
    hp: { engine: 140, wingL: 150, wingR: 150, tail: 125, tank: 125, pilot: 115 },
    guns: { mg: [[-2.6, -.5, -2.1], [2.6, -.5, -2.1]], cannon: [[-2.2, -.5, -2.5], [2.2, -.5, -2.5]] },
    mgAmmo: 1500, cannonAmmo: 140,
    stores: { rocket: 8, dive: 4, carpet: 12, skip: 4, torpedo: 3, fire: 4 },
    gunner: [{ pos: [0, 1.4, 1.9], dir: [0, .25, 1], cone: 1.25, name: 'Pip' }],
    design: {
      fus: [[-4.3, .7, .7, 0, 2], [-4.1, .86, .86, 0, 2], [-3, .92, .98, -.02, 2.2], [-1.6, .82, 1.08, -.05, 2.4], [0, .76, 1.08, -.03, 2.4], [1.8, .62, .9, .06, 2.2], [3.6, .4, .6, .16, 2], [5.3, .16, .3, .28, 2], [5.8, .05, .14, .32, 2]],
      wing: { z0: -2, y: -.55, root: 3.1, tip: 1.6, span: 7.9, sweep: .3, dih: .02, ell: .45, thick: .16, kink: { at: .3, dih: -.02, dih2: .16 } },
      tail: { z: 4, y: .3, root: 1.8, tip: 1, span: 3, sweep: .4 },
      fins: [{ x: 0, y: .4, z: 3.7, h: 1.95, root: 2.2, tip: 1.1, sweep: .75 }],
      canopy: { z0: -1.6, z1: 2.7, w: .56, h: .72, y: .84, peak: .2 },
      eng: [{ x: 0, y: 0, z: -4.35, r: .86, kind: 'radial', prop: 1.95, blades: 4 }],
    },
  },
  drayhorse: {
    id: 'drayhorse', name: 'B-2 Drayhorse', role: 'Bomber', side: 'lantern', friendlyOnly: true,
    vmax: 74, thrust: 4.2, stall: 32, maxG: 2.6, turn: .5, roll: .8, yaw: .3, ind: .3, mass: 4, bomber: true,
    hp: { engine: 420, wingL: 460, wingR: 460, tail: 380, tank: 380, pilot: 340 },
    guns: { mg: [], cannon: [] }, mgAmmo: 0, cannonAmmo: 0, stores: { carpet: 24 },
    gunner: [
      { pos: [0, 1.7, 1], dir: [0, .4, 1], cone: 1.45, name: 'dorsal' },
      { pos: [0, .2, 9.2], dir: [0, 0, 1], cone: 1.0, name: 'tail' },
      { pos: [0, -1.4, 1.5], dir: [0, -.6, 1], cone: 1.3, name: 'belly' }],
    design: {
      fus: [[-8, .5, .5, -.2, 2], [-7.6, .85, .9, -.15, 2.1], [-6, 1.05, 1.25, 0, 2.3], [-3, 1.1, 1.35, 0, 2.5], [1, 1.1, 1.3, 0, 2.5], [4.5, .85, 1, .15, 2.2], [7.5, .5, .65, .35, 2], [9.4, .35, .42, .45, 2], [9.8, .2, .26, .45, 2]],
      wing: { z0: -3, y: .5, root: 4.3, tip: 1.7, span: 13.4, sweep: .8, dih: .04, ell: .35, thick: .17 },
      tail: { z: 7.2, y: .5, root: 2.3, tip: 1.4, span: 4.7, sweep: .5 },
      fins: [{ x: 0, y: .7, z: 6.4, h: 3.2, root: 3, tip: 1.5, sweep: 1.1 }],
      canopy: { z0: -6.2, z1: -3.6, w: .72, h: .6, y: 1.05, peak: .3 },
      eng: [{ x: -4.2, y: .35, z: -4.3, r: .85, kind: 'radial', prop: 2, blades: 3, len: 4.4 }, { x: 4.2, y: .35, z: -4.3, r: .85, kind: 'radial', prop: 2, blades: 3, len: 4.4 }],
    },
  },

  /* ---------------- Obsidian Fleet ---------------- */
  midge: {
    id: 'midge', name: 'Midge', role: 'Scout', side: 'obsidian', score: 100, credits: 40,
    vmax: 102, thrust: 7, stall: 28, maxG: 7.6, turn: 1.22, roll: 3.4, yaw: .6, ind: .14, mass: .8,
    hp: { engine: 46, wingL: 44, wingR: 44, tail: 42, tank: 40, pilot: 40 },
    guns: { mg: [[-.3, .55, -2.9], [.3, .55, -2.9]], cannon: [] }, mgAmmo: 9999, cannonAmmo: 0, stores: {},
    design: {
      fus: [[-3, .5, .5, 0, 2], [-2.9, .62, .62, 0, 2], [-2.1, .66, .68, 0, 2], [-1, .54, .7, 0, 2.2], [.2, .46, .66, .02, 2.2], [1.6, .32, .46, .08, 2], [2.9, .17, .27, .14, 2], [3.6, .05, .12, .18, 2]],
      wing: { z0: -1.5, y: .52, root: 1.75, tip: .95, span: 4.9, sweep: .75, dih: .02, ell: .5, thick: .14, kink: { at: .35, dih: .2, dih2: -.05 } },
      tail: { z: 2.65, y: .1, root: 1.05, tip: .55, span: 1.7, sweep: .45 },
      fins: [{ x: 0, y: .2, z: 2.35, h: 1.25, root: 1.4, tip: .6, sweep: .7 }],
      canopy: { z0: -.6, z1: .9, w: .36, h: .5, y: .5, peak: .35 },
      eng: [{ x: 0, y: 0, z: -3.05, r: .62, kind: 'radial', prop: 1.4, blades: 2 }],
      skids: true,
    },
  },
  shard: {
    id: 'shard', name: 'Shard', role: 'Interceptor', side: 'obsidian', score: 160, credits: 60,
    vmax: 134, thrust: 8.6, stall: 40, maxG: 7.6, turn: .96, roll: 2.9, yaw: .45, ind: .17, mass: 1.1,
    hp: { engine: 66, wingL: 66, wingR: 66, tail: 60, tank: 56, pilot: 58 },
    guns: { mg: [[-.35, -.1, -3.9], [.35, -.1, -3.9]], cannon: [[0, -.35, -4]] }, mgAmmo: 9999, cannonAmmo: 999, stores: {},
    design: {
      // Twin-boom pusher: the propeller is behind the pilot.
      fus: [[-4.3, .08, .08, -.1, 2], [-3.9, .24, .26, -.08, 2], [-2.8, .44, .5, -.02, 2.2], [-1.4, .56, .7, .04, 2.4], [.2, .58, .74, .06, 2.4], [1.6, .55, .62, .04, 2.1], [2.3, .42, .46, .02, 2]],
      wing: { z0: -.9, y: -.1, root: 2.4, tip: 1, span: 5.8, sweep: 1.5, dih: .05, ell: .1, thick: .11 },
      tail: { z: 4.75, y: .32, root: 1.05, tip: 1.05, span: 1.85, sweep: 0 },
      fins: [{ x: -1.8, y: .1, z: 4.3, h: 1.35, root: 1.6, tip: .7, sweep: .8 }, { x: 1.8, y: .1, z: 4.3, h: 1.35, root: 1.6, tip: .7, sweep: .8 }],
      booms: [{ x: -1.8, y: .02, z0: .1, z1: 5.7, r: .24 }, { x: 1.8, y: .02, z0: .1, z1: 5.7, r: .24 }],
      canopy: { z0: -2.2, z1: .1, w: .42, h: .5, y: .52, peak: .4 },
      eng: [{ x: 0, y: .02, z: 2.35, r: .4, kind: 'inline', prop: 1.5, blades: 4, pusher: true }],
    },
  },
  maul: {
    id: 'maul', name: 'Maul', role: 'Heavy fighter', side: 'obsidian', score: 220, credits: 85,
    vmax: 116, thrust: 6.6, stall: 40, maxG: 5.8, turn: .74, roll: 1.8, yaw: .35, ind: .2, mass: 1.8,
    hp: { engine: 130, wingL: 135, wingR: 135, tail: 115, tank: 105, pilot: 110 },
    guns: { mg: [[-.4, .1, -5], [.4, .1, -5]], cannon: [[-.25, -.35, -5.1], [.25, -.35, -5.1]] }, mgAmmo: 9999, cannonAmmo: 999, stores: {},
    gunner: [{ pos: [0, 1.05, 1.4], dir: [0, .25, 1], cone: 1.05, name: 'rear' }],
    design: {
      fus: [[-5.2, .42, .42, -.05, 3], [-4.8, .6, .6, -.03, 3], [-3.2, .72, .78, 0, 3], [-1, .72, .84, .02, 3], [1.2, .62, .76, .04, 2.8], [3.4, .4, .5, .1, 2.4], [5.2, .16, .26, .18, 2], [5.6, .06, .12, .2, 2]],
      wing: { z0: -2, y: -.05, root: 3.5, tip: 2.2, span: 7.2, sweep: .3, dih: .03, ell: .05, thick: .17 },
      tail: { z: 4.2, y: .25, root: 1.7, tip: 1.2, span: 2.9, sweep: .3 },
      fins: [{ x: 0, y: .3, z: 3.9, h: 2, root: 2.1, tip: 1.3, sweep: .5 }],
      canopy: { z0: -2.2, z1: 1.8, w: .5, h: .5, y: .68, peak: .2 },
      eng: [{ x: -2.4, y: -.1, z: -4, r: .72, kind: 'radial', prop: 1.65, blades: 3, len: 4.2 }, { x: 2.4, y: -.1, z: -4, r: .72, kind: 'radial', prop: 1.65, blades: 3, len: 4.2 }],
    },
  },
  carrion: {
    id: 'carrion', name: 'Carrion', role: 'Dive bomber', side: 'obsidian', score: 180, credits: 70,
    vmax: 92, thrust: 5.8, stall: 31, maxG: 5.6, turn: .85, roll: 1.9, yaw: .4, ind: .2, mass: 1.4,
    hp: { engine: 80, wingL: 85, wingR: 85, tail: 74, tank: 70, pilot: 70 },
    guns: { mg: [[-2, -.3, -2], [2, -.3, -2]], cannon: [] }, mgAmmo: 9999, cannonAmmo: 0, stores: { dive: 1 },
    gunner: [{ pos: [0, 1.2, 1.5], dir: [0, .3, 1], cone: .95, name: 'rear' }],
    design: {
      fus: [[-3.9, .5, .55, 0, 2], [-3.7, .62, .7, 0, 2.2], [-2.6, .7, .84, 0, 2.4], [-1.2, .66, .9, .02, 2.4], [.4, .6, .86, .05, 2.3], [2.2, .42, .6, .12, 2.1], [3.9, .22, .34, .2, 2], [5, .06, .14, .26, 2]],
      wing: { z0: -1.8, y: .1, root: 2.7, tip: 1.5, span: 6.9, sweep: .25, dih: .1, ell: .2, thick: .15, kink: { at: .28, dih: .3, dih2: -.1 } },
      tail: { z: 3.7, y: .3, root: 1.4, tip: 1.05, span: 2.4, sweep: .2 },
      fins: [{ x: 0, y: .4, z: 3.4, h: 1.7, root: 1.8, tip: 1.1, sweep: .45 }],
      canopy: { z0: -1.3, z1: 2.1, w: .46, h: .62, y: .74, peak: .25 },
      eng: [{ x: 0, y: 0, z: -4, r: .58, kind: 'inline', prop: 1.7, blades: 3 }],
      spats: [{ x: -1.95, z: -.8 }, { x: 1.95, z: -.8 }],
    },
  },
  monolith: {
    id: 'monolith', name: 'Monolith', role: 'Heavy bomber', side: 'obsidian', score: 500, credits: 180,
    vmax: 72, thrust: 4, stall: 31, maxG: 2.4, turn: .45, roll: .7, yaw: .28, ind: .3, mass: 5, bomber: true,
    hp: { engine: 330, wingL: 360, wingR: 360, tail: 300, tank: 290, pilot: 260 },
    guns: { mg: [], cannon: [] }, mgAmmo: 0, cannonAmmo: 0, stores: { carpet: 24 },
    gunner: [
      { pos: [0, 1.9, -1], dir: [0, .8, .6], cone: 1.5, name: 'dorsal' },
      { pos: [0, .3, 10.2], dir: [0, 0, 1], cone: 1.05, name: 'tail' },
      { pos: [0, -1.7, 2], dir: [0, -.8, .6], cone: 1.4, name: 'belly' }],
    design: {
      fus: [[-9.4, .7, .7, -.3, 3], [-9, 1, 1.05, -.2, 3], [-7, 1.2, 1.45, 0, 3.4], [-3, 1.25, 1.55, 0, 3.6], [2, 1.2, 1.5, 0, 3.4], [6, .9, 1.1, .15, 2.8], [9, .5, .7, .35, 2.4], [10.6, .32, .4, .4, 2]],
      wing: { z0: -3.4, y: .9, root: 4.9, tip: 2.3, span: 15.4, sweep: 1.1, dih: .02, ell: .05, thick: .17 },
      tail: { z: 8.1, y: .7, root: 2.6, tip: 2, span: 5.2, sweep: .3 },
      fins: [{ x: -5, y: -.3, z: 7.8, h: 3.1, root: 2.8, tip: 1.6, sweep: .8 }, { x: 5, y: -.3, z: 7.8, h: 3.1, root: 2.8, tip: 1.6, sweep: .8 }],
      canopy: { z0: -8, z1: -5.6, w: .85, h: .5, y: 1.2, peak: .3 },
      eng: [-8.4, -4.3, 4.3, 8.4].map((x) => ({ x, y: .85, z: -4.6, r: .82, kind: 'radial', prop: 1.9, blades: 3, len: 4 })),
    },
  },
};

for (const s of Object.values(SPECS)) {
  s.drag = s.thrust / (s.vmax * s.vmax);
  s.radius = Math.max(s.design.wing.span, -s.design.fus[0][0], s.design.fus.at(-1)[0]) + 1;
  s.boxes = hitBoxes(s.design);
}

/** Damage boxes: [part, cx, cy, cz, hx, hy, hz], derived from the design. */
function hitBoxes(d) {
  const b = [];
  const w = d.wing, c = d.canopy;
  const zn = d.fus[0][0], zt = d.fus.at(-1)[0];
  const midR = Math.max(...d.fus.map((r) => r[1])), midH = Math.max(...d.fus.map((r) => r[2]));
  b.push(['pilot', 0, c.y - .1, (c.z0 + c.z1) / 2 * .6 + c.z0 * .4, c.w + .1, .65, Math.min(1.1, (c.z1 - c.z0) / 2)]);
  for (const e of d.eng) {
    if (e.x === 0) b.push(['engine', 0, e.y, e.pusher ? e.z - .9 : e.z + 1.1, e.r + .25, e.r + .25, 1.3]);
    else b.push(['engine', e.x, e.y, e.z + 1.5, e.r + .15, e.r + .15, 1.7]);
  }
  b.push(['tank', 0, 0, (zn + zt) / 2 + .3, midR, midH, (zt - zn) * .2]);
  b.push(['tail', 0, .2, zt * .72, .35, .6, zt * .3]);
  b.push(['tail', 0, d.tail.y, d.tail.z + d.tail.root * .5, d.tail.span, .22, d.tail.root * .6]);
  for (const f of d.fins) b.push(['tail', f.x, f.y + f.h / 2, f.z + f.root * .55, .22, f.h / 2, f.root * .6]);
  const yT = wingY(w, .75);
  const zc = w.z0 + w.sweep * .5 + (w.root + w.tip) * .25;
  for (const s of [-1, 1]) {
    b.push([s < 0 ? 'wingL' : 'wingR', s * w.span * .5, (w.y + yT) / 2, zc, w.span * .5, Math.abs(yT - w.y) / 2 + .22, (w.root + w.tip) * .27]);
  }
  return b;
}

/** Height of the wing at a span fraction, allowing for gull-shaped wings. */
export function wingY(w, f) {
  const x = f * w.span;
  if (w.kink) {
    const k = w.kink.at * w.span;
    return x < k ? w.y + x * w.kink.dih : w.y + k * w.kink.dih + (x - k) * w.kink.dih2;
  }
  return w.y + x * w.dih;
}

export const PLAYER_PLANES = ['tinder', 'quarrel', 'anvil', 'brineback'];
