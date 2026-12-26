// Plays every mission and mode without graphics. Usage: node tests/sim.mjs [runs] [filter] [vet]
import { CAMPAIGN } from '../src/missions/campaign.js';
import { MODES } from '../src/missions/modes.js';
import { Mission } from '../src/missions/runner.js';
import { Save } from '../src/progression/save.js';
import { Bot } from './bot.mjs';

globalThis.localStorage ||= { getItem: () => null, setItem() {} };
const runs = +process.argv[2] || 3, filter = process.argv[3] || '', vet = process.argv[4] === 'vet';
const skill = +(process.argv[5] || 0.6);
const list = [...CAMPAIGN, MODES.duel, MODES.furball, MODES.bombing].filter((d) => d.id.includes(filter));
for (const def of list) {
  const out = [];
  for (let r = 0; r < runs; r++) {
    const save = new Save(); save.data.aces = { needle: 'escaped' };
    let cp = 0, tries = 0, res = null, carry = {}, total = 0;
    while (tries < 4) {
      const m = new Mission(def, { save, checkpoint: cp, retries: tries, plane: def.suggest || 'tinder', ace: 'needle', veteran: vet, carry, onEnd: (q) => { res = q; } });
      m.bus.on('carry', (c) => Object.assign(carry, c));
      m.bus.on('perks', (e) => MODES.furball.choose(m, e.cards[0]));
      const bot = new Bot(m, { skill });
      let t = 0; res = null;
      while (!res && t < 1300) { bot.update(1 / 60); m.nerve.update(1 / 60); m.step(1 / 60); t += 1 / 60; if (process.env.V && Math.round(t * 60) % 1200 === 0) console.log('   ', t | 0, m.stageI, bot.mode, bot.state, 'hp', m.w.player.health.toFixed(2), 'alt', m.w.player.pos.y | 0, m.goals.map((g) => g.text + ' ' + g.cur + '/' + g.total).join('; '), 'enemies', m.hostile); }
      total += t; cp = m.checkpoint; tries++;
      if (!res) { res = { won: false, reason: 'TIMEOUT ' + m.stageI + ' ' + m.goals.map((g) => g.text + g.cur + '/' + g.total), rank: '-', bonus: [], kills: m.kills, credits: 0 }; break; }
      if (res.won || def.mode) break;
    }
    out.push(`${res.won ? 'WON ' + res.rank : 'LOST'} try${tries} ${(total | 0)}s air${res.kills.air} gnd${res.kills.ground} ship${res.kills.ship} bonus${res.bonus.filter((b) => b.done).length} cr${res.credits}${res.won ? '' : ' (' + res.reason + ')'}${res.extra ? ' ' + JSON.stringify(res.extra) : ''}`);
  }
  console.log(def.id.padEnd(14), out.join('\n               '));
}
