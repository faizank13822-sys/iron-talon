import { SPECS } from '../flight/specs.js';
import { EMBLEMS, NOSE_ART, PAINTS } from '../ui/art.js';

export const UPGRADES = {
  engine: { name: 'Engine', text: 'More power and a higher top speed', cost: [350, 700, 1200] },
  guns: { name: 'Guns', text: 'Harder hits, less heat', cost: [350, 700, 1200] },
  armour: { name: 'Armour', text: 'Every part takes more damage', cost: [300, 650, 1100] },
  racks: { name: 'Bomb racks', text: 'Carry more, hit harder', cost: [300, 600, 1000] },
};

/** All the ways to spend credits. Each returns true when the purchase went through. */
export class Shop {
  constructor(save) { this.save = save; }
  get d() { return this.save.data; }
  pay(n) { if (this.d.credits < n) return false; this.d.credits -= n; return true; }
  buyPlane(id) { if (this.d.owned.includes(id) || !this.pay(SPECS[id].price)) return false; this.d.owned.push(id); this.d.plane = id; this.save.write(); return true; }
  selectPlane(id) { if (!this.d.owned.includes(id)) return false; this.d.plane = id; this.save.write(); return true; }
  upgrade(id, k) {
    const u = (this.d.upgrades[id] ||= {}), lv = u[k] || 0;
    if (lv >= 3 || !this.pay(UPGRADES[k].cost[lv])) return false;
    u[k] = lv + 1; this.save.write(); return true;
  }
  choose(kind, id) {
    const T = { paints: PAINTS, emblems: EMBLEMS, art: NOSE_ART }[kind], own = this.d.unlocked[kind];
    if (!own.includes(id)) { if (!this.pay(T[id].price)) return false; own.push(id); }
    if (kind === 'paints') this.d.paint[this.d.plane] = id; else if (kind === 'emblems') this.d.emblem = id; else this.d.noseArt[this.d.plane] = id;
    this.save.write(); return true;
  }
}
