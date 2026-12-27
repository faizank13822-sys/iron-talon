import { SPECS, PLAYER_PLANES } from '../flight/specs.js';
import { CAMPAIGN } from '../missions/campaign.js';
import { MODES } from '../missions/modes.js';
import { MAPS } from '../world/maps.js';
import { ENVS } from '../world/envs.js';
import { ACES } from '../enemies/aces.js';
import { WINGMEN } from '../enemies/wingmen.js';
import { artURL, EMBLEMS, NOSE_ART, PAINTS } from './art.js';
import { drawChart, pressPhoto } from './paper.js';
import { UPGRADES } from '../progression/shop.js';
import { time } from './hud.js';

const num = (n) => Math.round(n).toLocaleString('en-US');
const SHOW = (t) => Object.entries(t).filter(([, v]) => !v.hidden);

/** All menus. Each screen is plain HTML with data-act buttons that call a method here. */
export class Screens {
  constructor(game) {
    this.g = game; this.el = document.getElementById('ui'); this.name = '';
    this.brief = {}; this.ace = 'magpie'; this.free = { map: 'reach', env: 'noon' };
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      this.g.audio?.ui(b.dataset.snd || 'click');
      this[b.dataset.act]?.(b.dataset, b);
    });
    this.el.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-act]'); if (b && b !== this.hov) { this.hov = b; if (!b.disabled) this.g.audio?.ui('hover'); } });
    this.el.addEventListener('input', (e) => { if (e.target.dataset.set) this.setting(e.target); });
  }
  show(name, html, cls = '') {
    cancelAnimationFrame(this.raf); this.name = name;
    this.el.className = 'on ' + name + ' ' + cls;
    this.el.innerHTML = html;
    this.el.scrollTop = 0;
    queueMicrotask(() => this.el.querySelector('[autofocus]')?.focus({ preventScroll: true }));
  }
  hide() { cancelAnimationFrame(this.raf); this.el.className = ''; this.el.innerHTML = ''; this.name = ''; }
  get d() { return this.g.save.data; }
  purse() { return `<div class="purse"><b>${num(this.d.credits)}</b> credits</div>`; }
  back(act = 'menu', label = 'Back') { return `<button class="back" data-act="${act}">${label}</button>`; }

  /* ---------------------------------------------------- start */

  splash(p = 0, text = 'Warming up the engine') {
    if (this.name !== 'splash') this.show('splash', `<div class="mast"><h1>IRON <br>TALON</h1><p class="sub">Lantern Squadron needs a pilot</p><div class="load"><i></i></div><p class="note"></p></div>`);
    this.el.querySelector('.load i').style.width = Math.round(p * 100) + '%';
    this.el.querySelector('.note').textContent = text;
  }
  ready() {
    this.el.querySelector('.load').outerHTML = '<button class="play" data-act="play" autofocus>Play</button>';
    this.el.querySelector('.note').textContent = 'Sound on is best. Headphones are better.';
  }
  play() { this.g.begin(); }

  menu() {
    this.g.gfx?.setBackdrop?.('deck');
    const d = this.d, done = Object.keys(d.missions).length, next = CAMPAIGN[Math.min(d.unlockedMission, CAMPAIGN.length) - 1];
    this.show('menu', `
      <div class="mast"><h1>IRON <br>TALON</h1></div>
      <nav>
        <button data-act="briefing" data-id="${next.id}" class="lead" autofocus>${done ? 'Continue' : 'Start campaign'}<small>${next.n}. ${next.name}</small></button>
        <button data-act="campaign">Missions<small>${done} of ${CAMPAIGN.length} flown</small></button>
        <button data-act="modes">Other modes<small>Furball, bombing, duels, free flight</small></button>
        <button data-act="hangar">Hangar<small>${SPECS[d.plane].name}</small></button>
        <button data-act="rivals">Squadron and rivals<small>${d.aceKills.length} of ${Object.keys(ACES).length} aces beaten</small></button>
        <button data-act="settings">Settings and controls</button>
      </nav>
      <footer><button data-act="fullscreen">Full screen</button><button data-act="install" class="inst" ${this.g.installEvent ? '' : 'hidden'}>Install app</button><span>${num(d.credits)} credits</span><span>${num(d.kills)} kills</span></footer>`);
  }
  fullscreen() { this.g.toggleFullscreen(); }
  async install() { const e = this.g.installEvent; if (!e) return; e.prompt(); await e.userChoice; this.g.installEvent = null; this.el.querySelector('.inst')?.setAttribute('hidden', ''); }

  /* ---------------------------------------------------- choosing a fight */

  campaign() {
    const d = this.d;
    this.show('campaign', `${this.back()}<header><h2>Missions</h2>${this.purse()}</header><ol class="files">${CAMPAIGN.map((m) => {
      const r = d.missions[m.id], open = m.n <= d.unlockedMission;
      return `<li><button data-act="briefing" data-id="${m.id}" ${open ? '' : 'disabled'}><span class="no">${m.n}</span><span class="tt">${open ? m.name : 'Sealed orders'}<small>${open ? m.where : 'Finish the mission before this one'}</small></span>${r ? `<span class="rk r${r.rank}">${r.rank}</span><span class="bn">${m.bonus.map((b, i) => `<i class="${r.bonus?.[i] ? 'y' : ''}" title="${b.text}"></i>`).join('')}</span>` : ''}</button></li>`;
    }).join('')}</ol>`);
  }

  modes() {
    const b = this.d.best;
    this.show('modes', `${this.back()}<header><h2>Other modes</h2>${this.purse()}</header><div class="four">
      ${[['furball', `Best: wave ${b.furball || 0}`], ['bombing', `Best: ${num(b.bombing || 0)} damage`], ['duel', `${b.duel || 0} duels won`], ['free', 'Seven places, eight skies']].map(([id, s]) => `<button data-act="modeSetup" data-id="${id}"><h3>${MODES[id].name}</h3><p>${MODES[id].blurb}</p><small>${s}</small></button>`).join('')}</div>`);
  }
  modeSetup({ id }) {
    if (id === 'duel') return this.duel();
    if (id === 'free') return this.freeSetup();
    this.setup(id);
  }
  planePick(sel, act = 'pickPlane') {
    return `<div class="planes">${PLAYER_PLANES.map((k) => `<button data-act="${act}" data-id="${k}" class="${k === sel ? 'sel' : ''}" ${this.d.owned.includes(k) ? '' : 'disabled'}><b>${SPECS[k].name}</b><small>${this.d.owned.includes(k) ? SPECS[k].role : 'In the hangar shop'}</small></button>`).join('')}</div>`;
  }
  diffPick() {
    const v = this.g.settings.difficulty === 'veteran';
    return `<div class="diff"><button data-act="diff" data-v="easy" class="${v ? '' : 'sel'}"><b>Easy</b><small>Auto-level, aim help, lead marker</small></button><button data-act="diff" data-v="veteran" class="${v ? 'sel' : ''}"><b>Veteran</b><small>Raw stick, no help, 30% more pay</small></button></div>`;
  }
  diff({ v }, b) { this.g.settings.difficulty = v; this.g.save.write(); b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); }
  pickPlane({ id }, b) { this.brief.plane = id; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); }

  setup(id) {
    const m = MODES[id]; this.brief = { def: m, plane: this.pref(m) };
    this.show('setup', `${this.back('modes')}<header><h2>${m.name}</h2></header><p class="lede">${m.blurb}</p><h4>Aircraft</h4>${this.planePick(this.brief.plane)}<h4>Difficulty</h4>${this.diffPick()}<button class="go" data-act="launch" autofocus>Take off</button>`);
  }
  duel() {
    const m = MODES.duel; this.brief = { def: m, plane: this.pref(m) };
    this.show('setup duel', `${this.back('modes')}<header><h2>Ace Duel</h2></header><div class="aces">${Object.values(ACES).map((a) => `<button data-act="pickAce" data-id="${a.id}" class="${a.id === this.ace ? 'sel' : ''}"><img src="${artURL('face', a.id, 160)}" alt=""><b>${a.call}</b><small>${a.name}</small></button>`).join('')}</div><p class="lede bio">${ACES[this.ace].bio}</p><h4>Aircraft</h4>${this.planePick(this.brief.plane)}<h4>Difficulty</h4>${this.diffPick()}<button class="go" data-act="launch">Take off</button>`);
  }
  pickAce({ id }, b) { this.ace = id; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); this.el.querySelector('.bio').textContent = ACES[id].bio; }
  freeSetup() {
    const m = MODES.free; this.brief = { def: m, plane: this.pref(m) };
    const chips = (o, k, act) => `<div class="chips">${o.map(([id, n]) => `<button data-act="${act}" data-id="${id}" class="${this.free[k] === id ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    this.show('setup', `${this.back('modes')}<header><h2>Free Flight</h2></header><h4>Place</h4>${chips(Object.entries(MAPS).map(([k, v]) => [k, v.name]), 'map', 'freeMap')}<h4>Sky</h4>${chips(Object.entries(ENVS).map(([k, v]) => [k, v.name]), 'env', 'freeEnv')}<h4>Aircraft</h4>${this.planePick(this.brief.plane)}<h4>Handling</h4>${this.diffPick()}<button class="go" data-act="launch">Take off</button>`);
  }
  freeMap({ id }, b) { this.free.map = id; this.sel(b); }
  freeEnv({ id }, b) { this.free.env = id; this.sel(b); }
  sel(b) { b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); }
  pref(m) { return this.d.plane && this.d.owned.includes(this.d.plane) ? this.d.plane : m.suggest || 'tinder'; }

  briefing({ id }) {
    const m = CAMPAIGN.find((q) => q.id === id); this.brief = { def: m, plane: this.pref(m) };
    const sug = SPECS[m.suggest];
    this.g.audio?.ui('paper');
    this.show('briefing', `<div class="table"><div class="chart"><canvas></canvas><span class="tape">${m.name}</span></div>
      <section class="orders">${this.back('campaign')}<p class="when">${m.where}</p><h2>${m.name}</h2>
        <div class="speak"><img src="${artURL('face', 'halloran', 160)}" alt="Commander Halloran"><div class="typed"></div></div>
        <dl><dt>Main goal</dt><dd>${m.goalText}</dd><dt>Bonus</dt><dd>${m.bonus.map((b) => b.text).join('<br>')}</dd></dl>
        <h4>Aircraft <small>${this.d.owned.includes(m.suggest) ? 'Halloran suggests the ' + sug.name : ''}</small></h4>${this.planePick(this.brief.plane)}
        ${this.diffPick()}
        <button class="go" data-act="launch" autofocus>Take off</button></section></div>`);
    const draw = drawChart(this.el.querySelector('canvas'), m), box = this.el.querySelector('.typed');
    const full = m.brief.join('\n\n'), t0 = performance.now();
    box.innerHTML = m.brief.map((p) => `<p>${p}</p>`).join('');
    const ps = [...box.children], lens = m.brief.map((p) => p.length);
    const tick = (t) => {
      const e = (t - t0) / 1000; draw(e / 3.2);
      let n = e * 75; ps.forEach((p, i) => { p.innerHTML = `${m.brief[i].slice(0, Math.max(0, n))}<span class="ghost">${m.brief[i].slice(Math.max(0, n))}</span>`; n -= lens[i]; });
      if (e < Math.max(3.3, full.length / 75 + 0.2)) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  launch() {
    const b = this.brief, o = { plane: b.plane };
    if (b.def.id === 'duel') o.ace = this.ace;
    if (b.def.id === 'free') { o.mapId = this.free.map; o.env = this.free.env; }
    this.d.plane = b.plane; this.g.save.write();
    this.g.launch(b.def, o);
  }
  loading(name) { this.show('loading', `<p>${name}</p>`); }

  /* ---------------------------------------------------- hangar */

  hangar() {
    this.g.gfx?.setBackdrop?.('hangar', this.d);
    const d = this.d, id = this.view && SPECS[this.view] ? this.view : d.plane, s = SPECS[id], own = d.owned.includes(id), u = this.g.save.upgradesFor(id);
    this.view = id; this.tab ||= 'work';
    const bar = (n, v) => `<div class="stat"><span>${n}</span><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`;
    const guns = s.guns.mg.length * 0.09 + s.guns.cannon.length * 0.16;
    const swatch = (k, id2, name, img, sel) => { const own2 = d.unlocked[k].includes(id2), pr = { paints: PAINTS, emblems: EMBLEMS, art: NOSE_ART }[k][id2].price; return `<button data-act="style" data-k="${k}" data-id="${id2}" class="sw ${sel ? 'sel' : ''}" ${own2 || d.credits >= pr ? '' : 'disabled'} title="${name}">${img}<small>${name}${own2 ? '' : `<br>${pr} cr`}</small></button>`; };
    const pid = d.paint[id] || 'fleet', aid = d.noseArt[id] || 'none';
    this.show('hangar', `${this.back('menu')}
      <div class="tabs">${PLAYER_PLANES.map((k) => `<button data-act="viewPlane" data-id="${k}" class="${k === id ? 'sel' : ''}">${SPECS[k].name}${d.owned.includes(k) ? '' : `<small>${num(SPECS[k].price)} cr</small>`}</button>`).join('')}</div>
      <aside><header><h2>${s.name}</h2>${this.purse()}</header><p>${s.blurb}</p>
        ${bar('Speed', s.vmax * (1 + u.engine * 0.035) / 150)}${bar('Turning', s.turn * s.maxG / 13)}${bar('Guns', guns * (1 + u.guns * 0.13))}${bar('Armour', (s.hp.wingL + s.hp.engine) / 340 * (1 + u.armour * 0.2))}${bar('Bombs', (s.stores.dive * 2 + s.stores.torpedo * 4 + s.stores.rocket / 2) / 28 * (1 + u.racks * 0.3))}
        ${own ? `<div class="sub"><button data-act="tabTo" data-t="work" class="${this.tab === 'work' ? 'sel' : ''}">Workshop</button><button data-act="tabTo" data-t="paint" class="${this.tab === 'paint' ? 'sel' : ''}">Paint shop</button></div>
        ${this.tab === 'work' ? `<ul class="ups">${Object.entries(UPGRADES).map(([k, U]) => { const lv = u[k], c = U.cost[lv]; return `<li><div><b>${U.name}</b><small>${U.text}</small></div><span class="pips">${[0, 1, 2].map((i) => `<i class="${i < lv ? 'y' : ''}"></i>`).join('')}</span>${lv < 3 ? `<button data-act="up" data-k="${k}" ${d.credits >= c ? '' : 'disabled'}>${c} cr</button>` : '<em>Full</em>'}</li>`; }).join('')}</ul>`
        : `<h4>Paint</h4><div class="sws">${SHOW(PAINTS).map(([k, v]) => swatch('paints', k, v.name, `<span class="chip" style="background:linear-gradient(160deg,${v.top} 0 45%,${v.cam || v.top} 45% 62%,${v.low} 62%)"><i style="background:${v.band}"></i></span>`, pid === k)).join('')}</div><h4>Squadron emblem</h4><div class="sws">${SHOW(EMBLEMS).map(([k, v]) => swatch('emblems', k, v.name, `<img src="${artURL('emblem', k)}" alt="">`, d.emblem === k)).join('')}</div><h4>Nose art</h4><div class="sws">${SHOW(NOSE_ART).map(([k, v]) => swatch('art', k, v.name, `<img src="${artURL('nose', k)}" alt="">`, aid === k)).join('')}</div>`}
        ${d.plane === id ? '<p class="mine">This is your aircraft.</p>' : `<button class="go" data-act="fly" data-id="${id}">Fly this one</button>`}`
        : `<button class="go" data-act="buy" data-id="${id}" ${d.credits >= s.price ? '' : 'disabled'}>Buy for ${num(s.price)} credits</button>${d.credits < s.price ? `<p class="mine">You need ${num(s.price - d.credits)} more.</p>` : ''}`}
      </aside>`);
    this.g.gfx?.showPlane?.(id, d);
  }
  viewPlane({ id }) { this.view = id; this.hangar(); }
  tabTo({ t }) { this.tab = t; this.keep(() => this.hangar()); }
  keep(fn) { const a = this.el.querySelector('aside')?.scrollTop || 0; fn(); const e = this.el.querySelector('aside'); if (e) e.scrollTop = a; }
  up({ k }) { if (this.g.shop.upgrade(this.view, k)) this.g.audio?.ui('buy'); this.keep(() => this.hangar()); }
  buy({ id }) { if (this.g.shop.buyPlane(id)) this.g.audio?.ui('buy'); this.hangar(); }
  fly({ id }) { this.g.shop.selectPlane(id); this.hangar(); }
  style({ k, id }) { const was = this.d.plane; this.d.plane = this.view; this.g.shop.choose(k, id); this.d.plane = was; this.g.save.write(); this.keep(() => this.hangar()); }

  rivals() {
    const d = this.d, st = { down: 'Shot down', escaped: 'Got away. Will be back.' };
    this.show('rivals', `${this.back()}<header><h2>Squadron and rivals</h2></header><div class="cards">
      ${Object.values(WINGMEN).map((w) => `<figure><img src="${artURL('face', w.id, 200)}" alt=""><figcaption><b>${w.name}</b><i>${w.full}, flies the ${SPECS[w.plane].name}</i><p>${w.bio}</p></figcaption></figure>`).join('')}
      <figure><img src="${artURL('face', 'pip', 200)}" alt=""><figcaption><b>Pip</b><i>Philippa Marlowe, rear gunner</i><p>Rides in the back of the Anvil and the Brineback. Sings when nervous. Sings a lot.</p></figcaption></figure>
      ${Object.values(ACES).map((a) => `<figure class="foe ${d.aces[a.id] || ''}"><img src="${artURL('face', a.id, 200)}" alt=""><figcaption><b>${a.call}</b><i>${a.name}, flies a ${SPECS[a.type].name}</i><p>${a.bio}</p><em>${st[d.aces[a.id]] || 'Not met yet'}</em></figcaption></figure>`).join('')}</div>`);
  }

  /* ---------------------------------------------------- settings and pause */

  settings(o = {}) {
    this.from = o.from || (this.g.state === 'paused' ? 'pause' : 'menu');
    const s = this.g.settings;
    const range = (k, n, a, b, st) => `<label><span>${n}</span><input type="range" data-set="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}"><output>${Math.round(s[k] * 100)}%</output></label>`;
    const check = (k, n) => `<label><span>${n}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`;
    const sel = (k, n, o2) => `<label><span>${n}</span><select data-set="${k}">${o2.map(([v, t]) => `<option value="${v}" ${s[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    this.show('settings', `${this.back(this.from === 'pause' ? 'pause' : 'menu')}<header><h2>Settings</h2></header><div class="cols"><form onsubmit="return false">
      ${range('sensitivity', 'Steering sensitivity', 0.3, 2.5, 0.05)}${check('invert', 'Inverted pitch')}${range('volume', 'Sound volume', 0, 1, 0.05)}${range('music', 'Music volume', 0, 1, 0.05)}${range('shake', 'Screen shake', 0, 1.5, 0.05)}${check('flashing', 'Flashing effects')}${check('gunCam', 'Gun-camera replays')}${check('subtitles', 'Radio subtitles')}
      ${sel('quality', 'Graphics', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${sel('difficulty', 'Difficulty', [['easy', 'Easy'], ['veteran', 'Veteran']])}${sel('touch', 'Touch controls', [['auto', 'Automatic'], ['on', 'Always on'], ['off', 'Off']])}
      ${this.from === 'pause' ? '' : '<button class="danger" data-act="wipe">Erase all progress</button>'}</form>${this.keys()}</div>`);
  }
  keys() {
    const r = [['Mouse', 'Steer'], ['W S', 'Throttle'], ['A D', 'Roll'], ['Q E', 'Rudder'], ['Shift', 'Boost'], ['Space', 'Flaps'], ['Left click', 'Guns'], ['Right click', 'Rocket, bomb or torpedo'], ['Wheel or R Z', 'Change weapon'], ['1 2 3 4', 'Wing guns, cannons, burst, all'], ['T', 'Track a target'], ['X', 'Nerve, when full'], ['B', 'Look behind'], ['C', 'Camera'], ['5 6 7', 'Wingmen: attack, cover, bomb'], ['G', 'Gear and hook'], ['F', 'Full screen'], ['Enter', 'Finish after a win'], ['Esc', 'Pause']];
    const p = [['Left stick', 'Steer'], ['Right stick', 'Throttle and rudder'], ['RT, LT', 'Guns, bombs'], ['LB, RB', 'Gun mode, weapon'], ['A, B', 'Boost, flaps'], ['X, Y', 'Track, camera'], ['L3, R3', 'Nerve, look behind'], ['D-pad', 'Wingmen orders, gear']];
    const dl = (x) => `<dl class="keys">${x.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
    return `<section><h4>Keyboard and mouse</h4>${dl(r)}<h4>Gamepad</h4>${dl(p)}</section>`;
  }
  setting(i) {
    const k = i.dataset.set, v = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value;
    this.g.settings[k] = v; this.g.save.write(); this.g.applySettings(k);
    if (i.nextElementSibling?.tagName === 'OUTPUT') i.nextElementSibling.textContent = Math.round(v * 100) + '%';
  }
  wipe(_, b) { if (b.dataset.sure) { this.g.save.reset(); this.menu(); } else { b.dataset.sure = 1; b.textContent = 'Press again to erase everything'; } }

  pause() {
    const m = this.g.mission, cp = m.checkpoint;
    this.show('pause', `<div class="slip"><h2>Paused</h2><p>${m.def.name}${m.stage ? `. ${m.stage.title}` : ''}</p>
      <button data-act="resume" class="go" autofocus>Resume</button>${m.def.stages && cp > 0 ? '<button data-act="retry" data-cp="1">Restart from checkpoint</button>' : ''}<button data-act="retry">Restart ${m.def.mode ? '' : 'mission'}</button><button data-act="settings" data-from="pause">Settings and controls</button><button data-act="fullscreen">Full screen</button><button data-act="abandon">Quit to menu</button></div>`);
  }
  resume() { this.g.resume(); }
  retry({ cp }) { this.g.retry(!!cp); }
  abandon() { this.g.quit(); }

  perks({ cards, wave }, done) {
    this.show('perks', `<div class="hand"><h2>Wave ${wave} cleared</h2><p>Pick one</p><div>${cards.map((c, i) => `<button data-act="takePerk" data-i="${i}"><b>${c.name}</b><span>${c.text}</span></button>`).join('')}</div></div>`);
    this.perkDone = (i) => done(cards[i]);
  }
  takePerk({ i }) { this.perkDone(+i); }

  /* ---------------------------------------------------- the morning paper */

  results(r, o = {}) {
    const m = r.def, won = r.won, next = !m.mode && CAMPAIGN[m.n];
    const head = won ? m.headline[0] : m.lostHead || (m.id === 'furball' ? `LONE LANTERN HOLDS OFF ${r.extra.waves} WAVES` : 'LANTERN PILOT SHOT DOWN');
    const k = r.kills, facts = [];
    if (won) facts.push(m.headline[1] ? m.headline[1] + '.' : 'Witnesses describe a great deal of noise.');
    else facts.push(`${r.reason} The Admiralty describes the mood aboard the Everlight as damp.`);
    if (k.air) facts.push(`${k.air} enemy aircraft ${k.air === 1 ? 'was' : 'were'} brought down${k.ace ? ', a named ace among them' : ''}.`);
    if (k.ship) facts.push(`${k.ship} ${k.ship === 1 ? 'vessel' : 'vessels'} now ${k.ship === 1 ? 'rests' : 'rest'} on the seabed.`);
    if (k.ground > 3) facts.push(`${k.ground} buildings and guns will need replacing.`);
    if (r.tactics.sun) facts.push('Survivors complained that the attack came straight out of the sun.');
    if (r.tactics.overshoot) facts.push('At least one enemy flew past his own target, which experts call unfortunate.');
    if (r.escaped && ACES[r.escaped]) facts.push(`${ACES[r.escaped].call} escaped trailing smoke and has promised to return.`);
    if (r.landed) facts.push('The pilot returned to the carrier in one piece. The aircraft returned in several.');
    if (r.lostAfter) facts.push('The pilot was fished out of the water after the battle, wet but cheerful.');
    this.g.audio?.ui('paper');
    this.show('paper', `<article>
      <div class="mast2"><span>Late edition</span><h1>The Lantern Gazette</h1><span>Two pence</span></div>
      <div class="rule"><span>${m.where || ''}</span><span>${r.veteran ? 'Veteran flying' : 'Easy flying'}</span><span>${time(r.time)} in the air</span></div>
      <h2>${head}</h2>
      <div class="body"><figure><canvas></canvas><figcaption>${o.photo ? 'From the gun camera of our own Talon.' : 'An artist\'s impression.'}${o.reel ? ' <button data-act="reel">Play the film</button>' : ''}</figcaption></figure>
        <div class="copy">${facts.map((f) => `<p>${f}</p>`).join('')}${won ? '' : '<p class="tip">Advice from the ready room: height is speed you have saved up. Spend it on purpose.</p>'}</div>
        <div class="tally"><h3>The tally</h3><table>${[['Score', num(r.score)], ['Hit rate', Math.round(r.hit * 100) + '%'], ...(r.extra?.waves !== undefined ? [['Waves cleared', r.extra.waves]] : []), ...(r.extra?.damage !== undefined ? [['Damage', num(r.extra.damage)]] : [])].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
          ${r.bonus.length ? `<ul>${r.bonus.map((b) => `<li class="${b.done ? 'y' : ''}">${b.text}</li>`).join('')}</ul>` : ''}
          <h3>Pay packet</h3><table>${r.pay.map(([a, b]) => `<tr><td>${a}</td><td>${num(b)}</td></tr>`).join('')}<tr class="sum"><td>Total</td><td>${num(r.credits)}</td></tr></table></div></div>
      ${won && !m.mode ? `<div class="stamp r${r.rank}"><small>Rank</small>${r.rank}</div>` : ''}${o.news ? `<p class="news">${o.news}</p>` : ''}
      <div class="acts">${won && next ? `<button class="go" data-act="briefing" data-id="${next.id}" autofocus>Next mission</button>` : ''}${!won && !m.mode && r.checkpoint > 0 ? '<button class="go" data-act="retry" data-cp="1" autofocus>Retry from checkpoint</button>' : ''}<button data-act="retry">${won ? 'Fly it again' : 'Start over'}</button><button data-act="hangar">Hangar</button><button data-act="menu">Menu</button></div></article>`);
    pressPhoto(this.el.querySelector('figure canvas'), o.photo);
    this.g.gfx?.setBackdrop?.('deck');
  }
  reel() { this.g.playReel(this.el.querySelector('figure canvas')); }
}
