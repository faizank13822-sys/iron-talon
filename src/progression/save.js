const KEY = 'iron-talon-save-v1';

export const DEFAULT_SETTINGS = {
  sensitivity: 1, invert: false, volume: 0.8, music: 0.6, shake: 1, flashing: true,
  quality: 'auto', difficulty: 'easy', subtitles: true, touch: 'auto', gunCam: true,
};

const fresh = () => ({
  version: 1,
  credits: 600,
  plane: 'tinder',
  owned: ['tinder', 'anvil'],
  upgrades: {},          // planeId -> { engine, guns, armour, racks }
  paint: {},             // planeId -> paint id
  emblem: 'lantern',
  noseArt: {},           // planeId -> art id
  unlocked: { paints: ['fleet'], emblems: ['lantern'], art: ['none'] },
  kills: 0, groundKills: 0, shipKills: 0, aceKills: [],
  aces: {},              // aceId -> 'escaped' | 'down'
  missions: {},          // missionId -> { rank, score, bonus: [bool, bool], hard }
  unlockedMission: 1,
  best: { furball: 0, bombing: 0, duel: 0 },
  seenHelp: false,
  settings: { ...DEFAULT_SETTINGS },
});

/** Player progress, stored in the browser only. */
export class Save {
  constructor() {
    this.data = fresh();
    this.ok = true;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        const f = fresh();
        this.data = { ...f, ...d,
          settings: { ...f.settings, ...d.settings },
          unlocked: { ...f.unlocked, ...d.unlocked },
          best: { ...f.best, ...d.best } };
      }
    } catch { this.ok = false; }
  }
  write() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; }
  }
  reset() {
    const s = this.data.settings;
    this.data = fresh();
    this.data.settings = s;
    this.write();
  }
  get settings() { return this.data.settings; }
  upgradesFor(id) { return { engine: 0, guns: 0, armour: 0, racks: 0, ...this.data.upgrades[id] }; }
}
