import { STYLES } from './pilot.js';
import { rand, pick } from '../core/math.js';

STYLES.thief = { attackFor: [7, 12], extendFor: [3, 6], evade: ['scissors', 'barrel', 'cloud', 'splitS'], range: 420, energy: 0.5 };
STYLES.ram = { attackFor: [8, 13], extendFor: [6, 9], evade: ['dive', 'break'], range: 620, energy: 0.7 };
STYLES.vulture = { attackFor: [6, 10], extendFor: [5, 8], evade: ['climb', 'splitS', 'break'], range: 540, energy: 0.8 };

/** Named rivals. Each has a paint job, a temper and a habit you can learn to punish. */
export const ACES = {
  magpie: {
    id: 'magpie', name: 'Corvin Thale', call: 'The Magpie', type: 'midge', style: 'thief', skill: 0.72, credits: 600,
    buff: { hp: 5, engine: 1.22, turn: 1.08, guns: 1.25 }, paint: 'ace_magpie',
    bio: 'Steals kills, steals medals, once stole a mess hall piano. Weaves hard when chased. Stay above him and wait.',
    lines: {
      enter: ['Ooh, shiny. New bird in the nest.', 'I collect Lanterns, you know. Hold still.'],
      hit: ['Rude!', 'That was my good wing!'],
      taunt: ['Is that all your engine, or is it napping?', 'I have had tighter turns from a milk truck.'],
      flee: ['Lovely party. I am taking my toys and going.', 'Another time, rookie!'],
      down: ['Oh. That is embarrassing.'],
      back: ['Miss me? I brought friends.'],
    },
  },
  hammer: {
    id: 'hammer', name: 'Ludo Graff', call: 'Hammerhand', type: 'maul', style: 'ram', skill: 0.62, credits: 700,
    buff: { hp: 2.8, engine: 1.12, turn: 1.18, guns: 1.2 }, paint: 'ace_hammer', headOn: true,
    bio: 'Comes straight at you with every gun lit. Never meet him nose to nose. Slip aside, then cut in behind.',
    lines: {
      enter: ['No tricks. No dancing. Come here.', 'I will go through you.'],
      hit: ['Is that supposed to hurt?', 'Hah! A scratch!'],
      taunt: ['Blink. Go on. Blink.', 'You fly like you are sorry.'],
      flee: ['Engine is cooked. Do not celebrate.', 'This is not finished, small one.'],
      down: ['Good. Good shot. Damn you.'],
      back: ['I had them weld it back on. Ready?'],
    },
  },
  needle: {
    id: 'needle', name: 'Ysolde Renn', call: 'Red Needle', type: 'shard', style: 'needle', skill: 0.82, credits: 800,
    buff: { hp: 3.6, engine: 1.14, turn: 1.14, guns: 1.15 }, paint: 'ace_needle',
    bio: 'Climbs, picks her moment, fires one short burst and is gone. She hates turning fights. Drag her down low.',
    lines: {
      enter: ['Four rounds each. I counted.', 'Lantern flight. You are untidy.'],
      hit: ['Acceptable.', 'You are learning. Stop it.'],
      taunt: ['Too slow. Too low. Too late.', 'I can hear your engine complaining.'],
      flee: ['I do not waste a good aeroplane on a bad day.', 'Correct your deflection. Then find me.'],
      down: ['Untidy of me.'],
      back: ['I have revised my opinion of you. Slightly.'],
    },
  },
  ghost: {
    id: 'ghost', name: 'Sable Quill', call: 'Ghostlight', type: 'shard', style: 'ghost', skill: 0.78, credits: 850,
    buff: { hp: 3.4, engine: 1.12, turn: 1.15, guns: 1.15 }, paint: 'ace_ghost',
    bio: 'Lives in the clouds and flies without lamps. When the radio goes quiet, look behind you.',
    lines: {
      enter: ['You left your lamp on.', 'Shh. Listen to the rain.'],
      hit: ['You can see me. How?', 'Lucky. In the dark. Remarkable.'],
      taunt: ['Behind you. No. Other behind you.', 'The clouds are mine.'],
      flee: ['Back into the dark, then.', 'You will not hear me next time.'],
      down: ['Oh. So that is what light is like.'],
      back: ['Clear sky today. How cruel.'],
    },
  },
  undertaker: {
    id: 'undertaker', name: 'Edda Kross', call: 'The Undertaker', type: 'maul', style: 'vulture', skill: 0.84, credits: 1100,
    buff: { hp: 3.2, engine: 1.2, turn: 1.28, guns: 1.25 }, paint: 'ace_undertaker',
    bio: 'Commands the guard flight of the Leviathan. Patient. Strikes when you are hurt or busy. Stay healthy and she gets careless.',
    lines: {
      enter: ['I measured you from the deck. Six feet, near enough.', 'No hurry. Everyone comes to me.'],
      hit: ['Noted.', 'That will be added to the bill.'],
      taunt: ['You look tired, Talon.', 'Smoke suits you.'],
      flee: ['We will reschedule.', 'Keep your appointment book open.'],
      down: ['Ah. My turn.'],
      back: ['We had an appointment.'],
    },
  },
};

/** Put an ace into the fight. canFlee decides whether they run when badly hurt. */
export function spawnAce(world, id, o = {}) {
  const A = ACES[id];
  const vet = world.veteran ? 1.15 : 0.92;
  const state = {
    id, def: A, saidHit: 0, tauntT: world.time + rand(14, 24), canFlee: o.canFlee ?? true, fled: false,
    onDefeat(plane, src) {
      // First time beaten they may slip away, trailing smoke.
      if (this.canFlee && !this.fled && plane.lostWing === 0 && !plane.lostTail && src) {
        this.fled = true;
        for (const k in plane.parts) plane.parts[k].hp = Math.max(plane.parts[k].hp, plane.parts[k].max * 0.3);
        plane.fire = 0;
        plane.pilot.fleeing = true; plane.pilot.set('flee');
        world.bus.emit('aceFlee', plane);
        return false;
      }
      return true;
    },
  };
  const p = world.spawn(A.type, {
    pos: o.pos, heading: o.heading, team: 1, name: A.call, ace: state, paint: A.paint,
    buff: { ...A.buff, hp: A.buff.hp * vet, guns: A.buff.guns * (world.veteran ? 1 : 0.85) },
    ai: { skill: Math.min(1, A.skill * (world.veteran ? 1.1 : 0.94)), style: A.style, aware: true, neverQuit: id !== 'ghost', ...o.ai },
  });
  p.pilot.headOn = !!A.headOn;
  p.scoreBonus = A.credits;
  world.bus.emit('aceEnter', { plane: p, back: o.back });
  return p;
}

/** Pick from the aces who got away earlier, for return visits. */
export function returningAces(save, max = 2, not = []) {
  const out = Object.entries(save.aces || {}).filter(([k, v]) => v === 'escaped' && !not.includes(k)).map(([k]) => k);
  out.sort(() => Math.random() - 0.5);
  return out.slice(0, max);
}
export const aceLine = (id, kind) => pick(ACES[id].lines[kind] || ['...']);
