import { V3, clamp, lerp, TAU, G, leadPoint, headingOf } from '../core/math.js';
import { ROUNDS, GUN_MODES } from '../weapons/guns.js';
import { ORDNANCE, WEAPON_ORDER, TORP, SKIP } from '../weapons/ordnance.js';
import { PART_NAMES } from '../flight/aircraft.js';

const _v = new V3(), _w = new V3(), _p = new V3();
const COL = { bone: '#efe6d0', amber: '#f0ab3c', red: '#ff5f42', green: '#a9d08a', dim: 'rgba(239,230,208,.55)', ink: 'rgba(10,14,16,.55)', ally: '#8fd0d8' };
const F = (px, fam = 'League Gothic') => `${px}px "${fam}", Impact, sans-serif`;

/** Everything drawn over the battlefield: dials, sights, markers and warnings. */
export class Hud {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.faces = {}; this.needles = { spd: 0, alt: 0, thr: 0, heat: 0, fuel: 1 };
    this.pops = []; this.hitT = 0; this.killT = 0; this.dmgDir = []; this.on = true; this.t = 0;
    this.partFlash = {};
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    this.W = innerWidth; this.H = innerHeight; this.d = d;
    this.cv.width = Math.round(this.W * d); this.cv.height = Math.round(this.H * d);
    this.S = clamp(Math.min(this.W / 1280, this.H / 720), matchMedia('(pointer: coarse)').matches ? 0.78 : 0.6, 1.5);
    this.faces = {};
  }
  bind(m) {
    this.m = m; this.w = m.w; this.pops = []; this.dmgDir = []; this.partFlash = {};
    const b = m.bus;
    b.on('award', ({ text, pts }) => this.pop(text, '+' + pts, COL.amber));
    b.on('goalDone', (g) => this.pop(g.text.toUpperCase(), 'DONE', COL.green));
    b.on('bonusDone', (g) => this.pop('BONUS', g.text, COL.amber));
    b.on('stage', ({ stage, first }) => this.title(stage.title, first ? '' : 'NEXT'));
    b.on('waveStart', (n) => this.title('WAVE ' + n, ''));
    b.on('bossPhase', ({ phase }) => this.title(phase === 1 ? 'ENGINE SHUTTERS OPEN' : 'BOMB BAY EXPOSED', ''));
    b.on('missionWon', () => this.title('MISSION COMPLETE', ''));
    b.on('missionLost', (q) => this.title(q.reason.toUpperCase().replace(/\.$/, ''), ''));
    b.on('planeHit', ({ plane, src, part }) => {
      if (src?.isPlayer && plane.team === 1) this.hitT = 0.16;
      if (plane.isPlayer) { this.partFlash[part] = 1; if (src?.pos) { _v.copy(src.pos).sub(plane.pos); this.dmgDir.push({ p: src.pos.clone(), t: 1 }); if (this.dmgDir.length > 5) this.dmgDir.shift(); } }
    });
    b.on('targetHit', ({ src }) => { if (src?.isPlayer) this.hitT = 0.12; });
    b.on('planeDown', ({ plane, killer }) => { if (killer?.isPlayer && plane.team === 1) { this.killT = 0.9; this.pop(plane.name.toUpperCase() + ' DOWN', '+' + (plane.spec.score + (plane.scoreBonus || 0)), COL.red); } });
    b.on('targetDown', ({ target, src }) => { if (src?.isPlayer && target.score) { this.killT = 0.5; if (target.score >= 100) this.pop(target.name.toUpperCase(), '+' + target.score, COL.bone); } });
    b.on('supply', () => this.pop('REARMED AND PATCHED', '', COL.green));
    b.on('rearmed', () => this.pop('REARMED ON DECK', 'Throttle up to launch', COL.green));
    b.on('nerveReady', () => this.pop('NERVE READY', this.touch ? 'Tap NERVE' : 'Press X', COL.amber));
    b.on('overheat', (p) => p.isPlayer && this.pop('ENGINE OVERHEATED', 'Ease off the boost', COL.red));
    b.on('gunsJam', (p) => p.isPlayer && this.pop('GUNS TOO HOT', 'Let them cool', COL.red));
    b.on('flapsBlown', (p) => p.isPlayer && this.pop('FLAPS UP', 'Too fast', COL.bone));
    b.on('torpedoFail', (q) => q.owner?.isPlayer && this.pop('TORPEDO BROKE UP', 'Lower and slower', COL.red));
    b.on('torpedoRun', (q) => q.owner?.isPlayer && this.pop('TORPEDO RUNNING', '', COL.green));
    b.on('derail', () => this.pop('THE BRIDGE IS OUT', 'Train down', COL.amber));
    b.on('shielded', () => { if (!(this.shT > this.t)) { this.shT = this.t + 3; this.pop('ARMOURED SHUTTERS', 'Gunners first', COL.dim); } });
    b.on('homeReached', (q) => q.home?.ship && this.pop('OVER THE EVERLIGHT', 'Land, or finish now', COL.green));
    b.on('cratering', (q) => this.pop('RUNWAY HIT', `${q.craters} of 3 craters`, COL.bone));
  }
  pop(a, b, col) { this.pops.unshift({ a, b, col, t: 2.6 }); if (this.pops.length > 4) this.pops.pop(); }
  title(a, b) { this.big = { a, b, t: 3.4 }; }

  /* -------------------------------------------------------- helpers */

  project(v) {
    _p.copy(v).applyMatrix4(this.cam.matrixWorldInverse);
    const behind = _p.z > -0.1;
    const z = Math.max(0.1, Math.abs(_p.z)), e = this.cam.projectionMatrix.elements;
    const x = (_p.x * e[0]) / z, y = (_p.y * e[5]) / z;
    return { x: (x * 0.5 + 0.5) * this.W, y: (-y * 0.5 + 0.5) * this.H, on: !behind && Math.abs(x) < 1 && Math.abs(y) < 1, behind, lx: _p.x, ly: _p.y };
  }
  text(s, x, y, size, col = COL.bone, align = 'left', fam) {
    const c = this.c;
    c.font = F(size, fam); c.textAlign = align; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(8,10,12,.7)'; c.fillText(s, x + 1.2, y + 1.4);
    c.fillStyle = col; c.fillText(s, x, y);
  }

  /** True when a label would not cover one already drawn this frame. */
  room(x, y, w, h) { for (const r of this.used) if (Math.abs(r[0] - x) < (r[2] + w) / 2 && Math.abs(r[1] - y) < (r[3] + h) / 2) return false; this.used.push([x, y, w, h]); return true; }

  /** Paint a dial once and reuse it. */
  face(key, r, o) {
    if (this.faces[key]) return this.faces[key];
    const d = this.d, cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(r * 2.24 * d);
    const c = cv.getContext('2d'); c.scale(d, d); c.translate(r * 1.12, r * 1.12);
    let g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#b79a5e'); g.addColorStop(0.5, '#5b4a2b'); g.addColorStop(1, '#2f2617');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.09, 0, TAU); c.fill();
    g = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r); g.addColorStop(0, '#242a2b'); g.addColorStop(1, '#0d1011');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    const a0 = o.a0, a1 = o.a1, n = o.ticks;
    for (const z of o.zones || []) { c.strokeStyle = z[2]; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r * 0.86, lerp(a0, a1, z[0]), lerp(a0, a1, z[1])); c.stroke(); }
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n), big = i % (o.major || 1) === 0;
      c.strokeStyle = big ? '#efe6d0' : 'rgba(239,230,208,.5)'; c.lineWidth = big ? 2 : 1;
      c.beginPath(); c.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); c.lineTo(Math.cos(a) * r * (big ? 0.76 : 0.83), Math.sin(a) * r * (big ? 0.76 : 0.83)); c.stroke();
      if (big && o.label) { const t = o.label(i / n); if (t !== null) { c.fillStyle = '#efe6d0'; c.font = F(r * 0.25); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58); } }
    }
    c.fillStyle = 'rgba(239,230,208,.75)'; c.font = F(r * 0.24); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.name, 0, r * (o.nameY ?? 0.42));
    for (const a of [0.8, 2.35, 3.95, 5.5]) { c.fillStyle = '#80693c'; c.beginPath(); c.arc(Math.cos(a) * r * 1.045, Math.sin(a) * r * 1.045, r * 0.03, 0, TAU); c.fill(); }
    return (this.faces[key] = cv);
  }
  dial(key, x, y, r, v, o) {
    const c = this.c, f = this.face(key, r, o), s = r * 2.24;
    c.drawImage(f, x - s / 2, y - s / 2, s, s);
    const a = lerp(o.a0, o.a1, clamp(v));
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = o.hot && v > o.hot ? COL.red : COL.amber;
    c.beginPath(); c.moveTo(-r * 0.2, -r * 0.05); c.lineTo(r * 0.8, -r * 0.012); c.lineTo(r * 0.8, r * 0.012); c.lineTo(-r * 0.2, r * 0.05); c.fill();
    if (o.v2 !== undefined) { c.rotate(lerp(o.a0, o.a1, o.v2) - a); c.fillStyle = COL.bone; c.beginPath(); c.moveTo(0, -r * 0.05); c.lineTo(r * 0.48, 0); c.lineTo(0, r * 0.05); c.fill(); }
    c.restore();
    c.fillStyle = '#30291c'; c.beginPath(); c.arc(x, y, r * 0.1, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.ellipse(x - r * 0.2, y - r * 0.45, r * 0.6, r * 0.34, -0.4, 0, TAU); c.fill();
  }

  /* -------------------------------------------------------- frame */

  draw(dt, cam, control, fcam, opt) {
    const c = this.c, p = this.w.player;
    this.cam = cam; this.t += dt; this.touch = opt.touch; this.inside = fcam.view === 'cockpit' && !fcam.behind;
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    if (!this.on || !p) return;
    const S = this.S; this.used = [];
    this.hitT -= dt; this.killT -= dt;
    if (!p.down) {
      if (!fcam.behind) this.sights(p, control, fcam, S);
      this.contacts(p, fcam, S);
      this.instruments(dt, p, S);
      this.armament(p, S);
      this.warnings(p, S);
    }
    this.compass(p, S);
    this.objectives(S);
    this.topRight(p, S);
    this.popups(dt, S);
  }

  sights(p, control, fcam, S) {
    const c = this.c, w = this.w, easy = !w.veteran;
    // Gun sight at the range the guns are zeroed for.
    const mode = GUN_MODES[p.gunMode];
    const g = this.project(_v.copy(p.pos).addScaledVector(p.fwd, 280));
    this.gx = g.x; this.gy = g.y;
    if (g.on && !p.grounded) {
      const col = p.gunJam ? COL.red : COL.amber;
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.8 * S; c.globalAlpha = 0.95;
      const R = (mode.id === 'burst' ? 9 : mode.id === 'all' ? 26 : 18) * S;
      const ring = (r, a = 0, b = TAU) => { c.beginPath(); c.arc(g.x, g.y, r, a, b); c.stroke(); };
      if (mode.id === 'mg') { ring(R); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; c.beginPath(); c.moveTo(g.x + Math.cos(a) * R, g.y + Math.sin(a) * R); c.lineTo(g.x + Math.cos(a) * R * 1.4, g.y + Math.sin(a) * R * 1.4); c.stroke(); } } else if (mode.id === 'cannon') { ring(R, Math.PI * 0.75, Math.PI * 2.25); for (let i = 1; i < 4; i++) { const yy = g.y + i * 9 * S; c.beginPath(); c.moveTo(g.x - (12 - i * 2.4) * S, yy); c.lineTo(g.x + (12 - i * 2.4) * S, yy); c.stroke(); } } else if (mode.id === 'burst') { for (const s of [-1, 1]) { c.beginPath(); c.moveTo(g.x + s * R, g.y - R); c.lineTo(g.x + s * R * 0.4, g.y); c.lineTo(g.x + s * R, g.y + R); c.stroke(); } } else { ring(R); ring(R * 0.55); }
      c.beginPath(); c.arc(g.x, g.y, 1.7 * S, 0, TAU); c.fill();
      // Gun heat wraps round the sight.
      const h = p.gunHeat / 100;
      if (h > 0.04) { c.strokeStyle = h > 0.75 ? COL.red : COL.bone; c.lineWidth = 3 * S; c.globalAlpha = 0.85; c.beginPath(); c.arc(g.x, g.y, 33 * S, Math.PI * 0.5 - h * Math.PI * 0.85, Math.PI * 0.5 + h * Math.PI * 0.85); c.stroke(); }
      c.globalAlpha = 1;
      if (this.hitT > 0 || this.killT > 0.5) { c.strokeStyle = this.killT > 0.5 ? COL.red : '#fff'; c.lineWidth = 2.4 * S; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.moveTo(g.x + sx * 8 * S, g.y + sy * 8 * S); c.lineTo(g.x + sx * 16 * S, g.y + sy * 16 * S); c.stroke(); } }
    }
    // Where the mouse is pointing.
    if (control.mode === 'aim') {
      const a = this.project(_v.copy(cam_(this.cam)).addScaledVector(control.aimDir, 1000));
      if (!a.behind) { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.6 * S; c.beginPath(); c.arc(a.x, a.y, 13 * S, 0, TAU); c.stroke(); }
    } else if (control.mode === 'direct') {
      const x = this.W / 2, y = this.H / 2, R = 88 * S;
      c.strokeStyle = 'rgba(239,230,208,.16)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, R, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(x + control.vx * R, y - control.vy * R, 4 * S, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + control.vx * R, y - control.vy * R); c.stroke();
    }
    if (p.weapon && p.stores[p.weapon] > 0) this.bombSight(p, S, easy);
  }

  /** Each weapon gets its own way of aiming. */
  bombSight(p, S, easy) {
    const c = this.c, w = this.w, type = p.weapon;
    const alt = p.pos.y - w.map.surface(p.pos.x, p.pos.z);
    const low = p.pos.y > 2 && p.fwd.y < 0.12;
    c.lineWidth = 1.8 * S;
    if (type === 'torpedo' || type === 'skip') {
      const T = type === 'torpedo';
      if (alt > 260) return;
      const okA = alt < (T ? TORP.maxAlt : SKIP.maxAlt), okS = T ? p.speed < TORP.maxSpeed : p.speed > SKIP.minSpeed, okL = Math.abs(p.fwd.y) < (T ? 0.2 : 0.3);
      const good = okA && okS && okL, col = good ? COL.green : COL.amber;
      const x = this.W / 2 + 74 * S, y = this.H / 2 + 34 * S;
      this.text(good ? 'RELEASE' : !okA ? 'LOWER' : !okS ? (T ? 'SLOWER' : 'FASTER') : 'LEVEL OUT', x, y, 22 * S, col);
      this.text(`${Math.round(alt)} m   ${Math.round(p.speed * 3.6)} km/h`, x, y + 19 * S, 15 * S, COL.dim);
      if (easy) {
        // A line on the water showing the run.
        _w.copy(p.fwd); _w.y = 0; _w.normalize();
        const drop = Math.sqrt(2 * Math.max(1, p.pos.y) / 11.3) * p.speed;
        c.strokeStyle = col; c.setLineDash(T ? [10 * S, 7 * S] : [3 * S, 9 * S]); c.beginPath(); let st = false;
        for (let i = 0; i <= 8; i++) { const q = this.project(_v.copy(p.pos).addScaledVector(_w, drop + i * (T ? 90 : 45)).setY(0.5)); if (q.behind) continue; st ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y); st = true; }
        c.stroke(); c.setLineDash([]);
      }
      return;
    }
    if (type === 'rocket') {
      if (easy && low && w.ordnance.predict(p, 'rocket', _w)) {
        const q = this.project(_w);
        if (q.on && _w.distanceTo(p.pos) < 1500) { c.strokeStyle = COL.bone; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(q.x + s * 14 * S, q.y - 9 * S); c.lineTo(q.x + s * 6 * S, q.y); c.lineTo(q.x + s * 14 * S, q.y + 9 * S); c.stroke(); } c.fillStyle = COL.bone; c.fillRect(q.x - 1, q.y - 1, 2.4, 2.4); }
      }
      return;
    }
    if (!easy || p.fwd.y > 0.3 || !w.ordnance.predict(p, type, _w)) return;
    const q = this.project(_w);
    const steep = type === 'dive' ? clamp((-p.fwd.y - 0.35) / 0.4) : 1;
    const col = type === 'dive' ? (steep > 0.8 ? COL.green : COL.amber) : type === 'fire' ? '#ff9c4a' : COL.bone;
    const over = this.targetNear(_w, type);
    c.strokeStyle = over ? COL.red : col;
    const x = clamp(q.x, 60, this.W - 60), y = clamp(q.y, 60, this.H - 60);
    if (q.behind) return;
    if (type === 'carpet') { _w.y += 1; const e = this.project(_v.copy(p.fwd).setY(0).normalize().multiplyScalar(p.speed * 0.8).add(_w)); c.lineWidth = 3 * S; c.setLineDash([5 * S, 5 * S]); c.beginPath(); c.moveTo(x, y); c.lineTo(e.x, e.y); c.stroke(); c.setLineDash([]); } else {
      c.beginPath(); c.arc(x, y, 14 * S, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(x - 21 * S, y); c.lineTo(x - 7 * S, y); c.moveTo(x + 7 * S, y); c.lineTo(x + 21 * S, y); c.moveTo(x, y - 21 * S); c.lineTo(x, y - 7 * S); c.moveTo(x, y + 7 * S); c.lineTo(x, y + 21 * S); c.stroke();
      if (type === 'dive' && steep < 0.8) this.text('STEEPER', x, y > this.H - 110 * S ? y - 30 * S : y + 32 * S, 15 * S, COL.dim, 'center');
    }
    if (this.gx && !q.on) return;
    c.strokeStyle = 'rgba(239,230,208,.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(this.gx, this.gy); c.lineTo(x, y); c.stroke();
  }
  targetNear(v, type) {
    const r = ORDNANCE[type].radius * 0.7;
    for (const t of this.w.targets) if (t.alive && t.team === 1 && !t.airborne && Math.abs(t.pos.x - v.x) < t.radius + r && Math.abs(t.pos.z - v.z) < t.radius + r && t.distTo(v) < r) return t;
    return null;
  }

  contacts(p, fcam, S) {
    const c = this.c, w = this.w, W = this.W, H = this.H;
    const tr = fcam.tracking;
    let lead = null, best = 1e9;
    const arrows = [];
    for (const e of w.planes) {
      if (e === p || !e.alive || e.dying || e.team === 2) continue;
      const d = e.pos.distanceTo(p.pos);
      const q = this.project(e.pos);
      if (e.team === 0) {
        if (q.on && d < 1600 && !e.grounded) { c.globalAlpha = 0.75; this.text(e.name.toUpperCase(), q.x, q.y - 22 * S, 14 * S, COL.ally, 'center'); c.globalAlpha = 1; if (e.spec.bomber) this.bar(q.x, q.y - 12 * S, 34 * S, e.health, COL.ally); }
        continue;
      }
      if (d > w.sight * 0.95 || (e.inCloud > 0.6 && d > 260 && e !== tr)) continue;
      if (w.env.night && d > 1500 && e !== tr) continue;
      const hunting = e.pilot?.target === p && e.pilot.state === 'attack';
      if (q.on) {
        const s = clamp(900 / d, 1, 5) * 9 * S * (e.spec.bomber ? 1.6 : 1);
        const col = hunting ? COL.red : '#e9856b';
        c.strokeStyle = col; c.lineWidth = (e === tr ? 2.6 : 1.6) * S; c.globalAlpha = clamp(1.25 - d / w.sight, 0.45, 1);
        this.corners(q.x, q.y, s, e === tr ? 0.9 : 0.42);
        if (this.room(q.x, q.y + s + 11 * S, 44 * S, 15 * S)) this.text(d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m', q.x, q.y + s + 11 * S, 14 * S, col, 'center');
        if (e === tr || e.ace?.def) { this.text(e.name.toUpperCase(), q.x, q.y - s - (e === tr ? 17 : 10) * S, 17 * S, e.ace?.def ? COL.amber : COL.bone, 'center'); if (e === tr || d < 700) this.bar(q.x, q.y - s - 7 * S, 40 * S, Math.min(e.health, e.worst * 1.3), COL.red); }
        if (e.pilot && !e.pilot.aware && d < 1500) this.text('UNAWARE', q.x, q.y - s - 9 * S, 12 * S, COL.green, 'center');
        c.globalAlpha = 1;
        const off = Math.hypot(q.x - (this.gx ?? W / 2), q.y - (this.gy ?? H / 2));
        if (d < 850 && off + (e === tr ? -300 : 0) < best) { best = off + (e === tr ? -300 : 0); lead = e; }
      }
      if (!q.on) arrows.push({ e, d: d - (hunting ? 900 : 0) - (e === tr ? 2000 : 0), q, hunting, dist: d });
    }
    // Lead marker, Easy only.
    if (lead && w.aimAssist && best < 420 * S && !p.grounded) {
      const R = p.gunMode === 2 ? ROUNDS.cannon : ROUNDS.mg;
      leadPoint(p.pos, p.vel, lead.pos, lead.vel, R.speed, _v, 0);
      const a = this.project(_v), b = this.project(lead.pos);
      if (!a.behind) {
        const close = Math.hypot(a.x - this.gx, a.y - this.gy) < 18 * S;
        c.strokeStyle = close ? COL.green : COL.amber; c.lineWidth = 2 * S;
        c.globalAlpha = 0.6; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(a.x, a.y); c.stroke(); c.globalAlpha = 1;
        c.beginPath(); c.arc(a.x, a.y, 7 * S, 0, TAU); c.stroke(); c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(a.x, a.y, 2.2 * S, 0, TAU); c.fill();
      }
    }
    arrows.sort((a, b) => a.d - b.d);
    for (const a of arrows.slice(0, 4)) this.arrow(a.q, a.hunting ? COL.red : '#e9856b', S, a.dist, a.hunting);
    this.markers(p, S, tr);
    for (const d of this.dmgDir) { d.t -= 0.02; const q = this.project(d.p); const an = Math.atan2(q.behind ? -q.ly : -q.ly, q.lx); c.strokeStyle = `rgba(255,80,50,${clamp(d.t) * 0.8})`; c.lineWidth = 6 * S; c.beginPath(); c.arc(W / 2, H / 2, 150 * S, an - 0.22, an + 0.22); c.stroke(); }
    this.dmgDir = this.dmgDir.filter((d) => d.t > 0);
  }

  markers(p, S, tr) {
    const c = this.c, w = this.w, list = [];
    for (const t of w.targets) {
      if (!t.alive || t.team !== 1 || t.hidden || t.shield) continue;
      if (!t.mark && t !== tr) { continue; }
      list.push({ t, d: t.pos.distanceTo(p.pos) });
    }
    this.missionMarks(p, S);
    list.sort((a, b) => a.d - b.d);
    list.slice(0, 14).forEach(({ t, d }, i) => {
      const q = this.project(_v.copy(t.pos).setY(t.pos.y + (t.airborne ? 0 : t.boxes[0][4] + 6)));
      if (!q.on) { if (i === 0 && !this.m.markers.length) this.arrow(q, COL.amber, S, d); return; }
      const near = (i < 3 || t === tr) && this.room(q.x, q.y - 12 * S, 78 * S, 44 * S);
      c.strokeStyle = COL.amber; c.lineWidth = 1.8 * S; c.globalAlpha = near ? 0.95 : 0.55;
      const s = (near ? 7 : 5) * S;
      c.beginPath(); c.moveTo(q.x, q.y - s); c.lineTo(q.x + s, q.y); c.lineTo(q.x, q.y + s); c.lineTo(q.x - s, q.y); c.closePath(); c.stroke();
      if (near) { this.text(t.name.toUpperCase(), q.x, q.y - 26 * S, 15 * S, COL.amber, 'center'); this.bar(q.x, q.y - 15 * S, 32 * S, t.hp / t.max, COL.amber); if (d < 5000) this.text(d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m', q.x, q.y + 17 * S, 13 * S, COL.dim, 'center'); }
      c.globalAlpha = 1;
    });
    for (const z of w.zones) {
      if (z.off_) continue;
      const d = z.pos.distanceTo(p.pos), q = this.project(z.pos);
      if (!q.on || z.type === 'ring' && z !== w.zones.find((r) => r.type === 'ring' && !r.off_)) continue;
      if (z.type === 'supply' && d < 4500) { c.globalAlpha = z.cool > 0 ? 0.3 : 0.85; this.text(z.cool > 0 ? 'RESTOCKING' : 'SUPPLY', q.x, q.y - 12 * S, 15 * S, COL.green, 'center'); this.text(d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m', q.x, q.y + 2 * S, 12 * S, COL.dim, 'center'); c.globalAlpha = 1; }
    }
  }

  missionMarks(p, S) {
    const c = this.c;
    for (const m of this.m.markers) {
      if (m.unit && !m.unit.alive || m.hideInCloud && m.unit?.inCloud > 0.5) continue;
      const pos = m.unit ? m.unit.pos : m.pos;
      const d = pos.distanceTo(p.pos), q = this.project(_v.copy(pos).setY(pos.y + (m.boss ? 24 : m.unit?.isShip ? 34 : 14)));
      const col = m.ally || m.home ? COL.ally : COL.amber;
      if (!q.on) { this.arrow(q, col, S, d); continue; }
      if (m.unit?.kind === 'plane') continue;
      if (!m.home && !this.room(q.x, q.y - 8 * S, 84 * S, 30 * S)) continue;
      this.text(m.label, q.x, q.y - 14 * S, 17 * S, col, 'center');
      if (d > 320) this.text(d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m', q.x, q.y + 1 * S, 13 * S, COL.dim, 'center');
      c.strokeStyle = col; c.lineWidth = 1.5 * S; c.beginPath(); c.moveTo(q.x - 5 * S, q.y + 9 * S); c.lineTo(q.x, q.y + 14 * S); c.lineTo(q.x + 5 * S, q.y + 9 * S); c.stroke();
    }
  }

  corners(x, y, s, k) { const c = this.c, l = s * k * 1.1; c.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + a * s, y + b * (s - l)); c.lineTo(x + a * s, y + b * s); c.lineTo(x + a * (s - l), y + b * s); } c.stroke(); }
  bar(x, y, w, v, col) { const c = this.c; c.fillStyle = 'rgba(8,10,12,.6)'; c.fillRect(x - w / 2 - 1, y - 2.5, w + 2, 5); c.fillStyle = col; c.fillRect(x - w / 2, y - 1.5, w * clamp(v), 3); }
  arrow(q, col, S, dist, pulse) {
    const c = this.c, W = this.W, H = this.H;
    const a = Math.atan2(-q.ly, q.lx), rx = Math.min(W * 0.36, 430 * S), ry = Math.min(H * 0.35, 250 * S);
    const x = W / 2 + Math.cos(a) * rx, y = H / 2 + Math.sin(a) * ry;
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.globalAlpha = pulse ? 0.65 + Math.sin(this.t * 11) * 0.35 : 0.8;
    c.beginPath(); c.moveTo(15 * S, 0); c.lineTo(-5 * S, -9 * S); c.lineTo(-1 * S, 0); c.lineTo(-5 * S, 9 * S); c.fill(); c.restore(); c.globalAlpha = 1;
    this.text(dist > 999 ? (dist / 1000).toFixed(1) : String(Math.round(dist / 10) * 10), x - Math.cos(a) * 20 * S, y - Math.sin(a) * 18 * S, 13 * S, col, 'center');
  }

  instruments(dt, p, S) {
    const n = this.needles, k = Math.min(1, dt * 7);
    const kmh = p.speed * 3.6;
    n.spd = lerp(n.spd, kmh / 800, k); n.alt = lerp(n.alt, (p.pos.y % 1000) / 1000, Math.abs(n.alt - (p.pos.y % 1000) / 1000) > 0.5 ? 1 : k); n.thr = lerp(n.thr, p.throttle, k); n.heat = lerp(n.heat, p.heat / 100, k); n.fuel = lerp(n.fuel, p.fuel, k);
    // In the cockpit the real panel does this job.
    if (this.inside) { const y = this.H - 34 * S; this.text(`${Math.round(kmh / 5) * 5} km/h`, 24 * S, y - 26 * S, 26 * S, p.stall > 0 ? COL.red : COL.bone); this.text(`${Math.round(p.pos.y / 5) * 5} m`, 24 * S, y, 26 * S); let x = 24 * S; if (p.flaps) { this.tag('FLAPS', x, y - 60 * S, S, COL.amber); x += 58 * S; } if (p.boosting) this.tag('BOOST', x, y - 60 * S, S, COL.red); return; }
    const touch = this.touch, q = touch ? 0.62 : 1, R = 52 * S * q, r = 31 * S * q;
    let x = touch ? 14 * S + R * 1.1 : 24 * S + R, y = touch ? 86 * S + R : this.H - 22 * S - R;
    const stallF = p.spec.stall * 3.6 / 800;
    this.dial('spd', x, y, R, n.spd, { a0: 2.36, a1: 7.06, ticks: 16, major: 4, name: 'KM/H', label: (t) => Math.round(t * 800), zones: [[0, stallF, '#b5452c'], [p.spec.vmax * 3.6 * 1.55 / 800, 1, '#b5452c']] });
    this.text(String(Math.round(kmh / 5) * 5), x, y + R * 0.68, 19 * S * q, p.stall > 0 ? COL.red : COL.bone, 'center');
    x += R * 2.32;
    this.dial('alt', x, y, R, n.alt, { a0: -Math.PI / 2, a1: Math.PI * 1.5, ticks: 20, major: 4, name: 'METRES', label: (t) => (t < 1 ? Math.round(t * 10) : null), v2: clamp(p.pos.y / 10000 * 3.33) });
    this.text(String(Math.round(p.pos.y / 5) * 5), x, y + R * 0.68, 19 * S * q, COL.bone, 'center');
    if (touch) { x = 14 * S + r * 1.1; y += R + r * 1.35; } else { x += R + r * 1.35; y = this.H - 22 * S - r; }
    const small = [['thr', n.thr, 'POWER', { }], ['heat', n.heat, 'HEAT', { zones: [[0.8, 1, '#b5452c']], hot: 0.8 }], ['fuel', n.fuel, 'FUEL', { zones: [[0, 0.15, '#b5452c']] }]];
    for (const [key, v, name, o] of small) { this.dial(key, x, y, r, v, { a0: 2.5, a1: 6.92, ticks: 8, major: 4, name, nameY: 0.5, label: null, ...o }); x += r * 2.4; }
    if (!touch) {
      const xx = 24 * S + R * 4.32 + 14 * S;
      if (p.flaps) this.tag('FLAPS', xx + 0, this.H - 98 * S, S, COL.amber);
      if (p.boosting) this.tag('BOOST', xx + 58 * S, this.H - 98 * S, S, COL.red);
      if (p.gear && !p.grounded) this.tag('GEAR', xx + 116 * S, this.H - 98 * S, S, COL.green);
    }
  }
  tag(s, x, y, S, col) { const c = this.c; c.font = F(16 * S); const w = c.measureText(s).width + 12 * S; c.fillStyle = COL.ink; c.fillRect(x, y - 10 * S, w, 20 * S); c.strokeStyle = col; c.lineWidth = 1.4; c.strokeRect(x, y - 10 * S, w, 20 * S); this.text(s, x + 6 * S, y + 1, 16 * S, col); }

  armament(p, S) {
    const c = this.c, touch = this.touch;
    const x = this.W - (touch ? 16 : 24) * S, y = touch ? 170 * S : this.H - 26 * S;
    const mode = GUN_MODES[p.gunMode];
    const can = p.gunMode === 2, ammo = can ? p.cannonAmmo : p.gunMode === 4 ? `${p.mgAmmo} / ${p.cannonAmmo}` : p.mgAmmo;
    if (p.weapon) {
      const O = ORDNANCE[p.weapon], n = p.stores[p.weapon];
      this.text(O.name, x, y - 25 * S, 22 * S, n ? COL.bone : COL.dim, 'right');
      this.text(String(n), x, y, 32 * S, n ? COL.amber : COL.red, 'right');
      // The other racks, small.
      let xx = x - 46 * S;
      if (!touch) for (const k of [...WEAPON_ORDER].reverse()) { if (!p.maxStores[k] || k === p.weapon) continue; this.text(`${ORDNANCE[k].short} ${p.stores[k]}`, xx, y + 1, 14 * S, p.stores[k] ? COL.dim : 'rgba(239,230,208,.22)', 'right'); xx -= 47 * S; }
    }
    const gy = y - 58 * S;
    this.text(mode.name, x, gy - 17 * S, 22 * S, p.gunJam ? COL.red : COL.bone, 'right');
    this.text(String(ammo), x, gy + 4 * S, 22 * S, p.gunJam ? COL.red : COL.amber, 'right');
    this.bodyDamage(p, x - (touch ? 118 : 148) * S, gy - (touch ? 10 : 24) * S, (touch ? 26 : 34) * S);
    // Nerve meter.
    const nv = this.m.nerve, nx = this.W / 2, ny = this.H - 20 * S, nw = 150 * S;
    if (!touch) {
      c.fillStyle = COL.ink; c.fillRect(nx - nw / 2 - 2, ny - 5 * S, nw + 4, 10 * S);
      const act = nv.active > 0, v = act ? nv.active / 3.4 : nv.value / 100;
      c.fillStyle = act ? '#fff' : nv.value >= 100 ? (Math.sin(this.t * 8) > 0 ? COL.amber : '#ffe2a0') : '#b98a3c'; c.fillRect(nx - nw / 2, ny - 3 * S, nw * clamp(v), 6 * S);
      this.text(nv.value >= 100 && !act ? 'NERVE  [X]' : 'NERVE', nx, ny - 14 * S, 14 * S, nv.value >= 100 ? COL.amber : COL.dim, 'center');
    }
  }

  /** Plan view of the plane, coloured by damage. */
  bodyDamage(p, x, y, s) {
    const c = this.c;
    const col = (k) => { const f = p.frac(k), fl = this.partFlash[k] || 0; if (fl > 0) this.partFlash[k] = fl - 0.04; if (fl > 0.05) return '#fff'; return f > 0.7 ? 'rgba(169,208,138,.8)' : f > 0.35 ? '#f0ab3c' : f > 0 ? '#ff5f42' : '#3b1c17'; };
    c.save(); c.translate(x, y); c.scale(s / 34, s / 34);
    const poly = (pts, k) => { c.fillStyle = col(k); c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); };
    poly([[-6, -8], [-44, -1], [-44, 6], [-6, 9]], 'wingL'); poly([[6, -8], [44, -1], [44, 6], [6, 9]], 'wingR');
    poly([[-5, -32], [5, -32], [6, -14], [-6, -14]], 'engine'); poly([[-5, -12], [5, -12], [5, 0], [-5, 0]], 'pilot'); poly([[-5, 2], [5, 2], [4, 16], [-4, 16]], 'tank'); poly([[-3.5, 18], [3.5, 18], [2.5, 28], [15, 31], [15, 36], [-15, 36], [-15, 31], [-2.5, 28]], 'tail');
    c.restore();
    if (p.fire > 0) this.text('FIRE', x, y + s * 1.35, 15 * this.S, COL.red, 'center'); else if (p.leak) this.text('LEAK', x, y + s * 1.35, 14 * this.S, COL.amber, 'center');
  }

  warnings(p, S) {
    const x = this.W / 2, y = this.H * 0.3, w = this.w;
    const blink = Math.sin(this.t * 12) > -0.2;
    const alt = p.pos.y - w.map.surface(p.pos.x, p.pos.z);
    let m = null;
    if (this.m.outside) m = [`TURN BACK  ${Math.max(0, Math.ceil(14 - (this.m.outT || 0)))}`, COL.red];
    else if (p.stalled) m = ['STALL', COL.red]; else if (p.stall > 0.15 && !p.grounded) m = ['STALL WARNING', COL.amber];
    else if (!p.grounded && p.vel.y < -12 && alt / -p.vel.y < 2.4 && !p.gear) m = ['PULL UP', COL.red];
    else if (p.fire > 0) m = ['ENGINE FIRE. DIVE TO PUT IT OUT', COL.red];
    else if (p.parts.engine.hp <= 0) m = ['ENGINE DEAD', COL.red];
    else if (p.fuel < 0.1) m = ['LOW FUEL', COL.amber]; else if (p.overheated) m = ['ENGINE OVERHEATED', COL.amber]; else if (p.lit) m = ['CAUGHT IN THE LIGHTS', COL.amber];
    if (m && (blink || m[1] !== COL.red)) this.text(m[0], x, y, 32 * S, m[1], 'center');
    if (p.inCloud > 0.5) this.text('IN CLOUD', x, this.H * 0.3 + 28 * S, 16 * S, COL.ally, 'center');
    if (p.grounded && p.throttle < 0.2 && this.m.time > 2) this.text(this.touch ? 'SLIDE THE THROTTLE UP' : 'HOLD W TO OPEN THE THROTTLE', x, this.H * 0.68, 24 * S, COL.bone, 'center');
  }

  compass(p, S) {
    const c = this.c, W = this.W, y = 26 * S, w = 210 * S, h = headingOf(p.fwd);
    c.fillStyle = COL.ink; c.fillRect(W / 2 - w, y - 13 * S, w * 2, 25 * S);
    c.save(); c.beginPath(); c.rect(W / 2 - w, y - 16 * S, w * 2, 34 * S); c.clip();
    const pp = w / 1.05;
    for (let i = 0; i < 24; i++) {
      let d = i * TAU / 24 - h; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
      if (Math.abs(d) > 1.15) continue;
      const x = W / 2 + d * pp;
      if (i % 3 === 0) this.text(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 3], x, y, (i % 6 ? 15 : 20) * S, i === 0 ? COL.amber : COL.bone, 'center'); else { c.fillStyle = COL.dim; c.fillRect(x, y - 3 * S, 1.2, 7 * S); }
    }
    for (const m of this.m.markers) { const q = m.unit ? m.unit.pos : m.pos; let d = headingOf(_v.copy(q).sub(p.pos)) - h; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const x = W / 2 + clamp(d, -1.03, 1.03) * pp; c.fillStyle = m.ally || m.home ? COL.ally : COL.amber; c.beginPath(); c.moveTo(x, y + 13 * S); c.lineTo(x - 5 * S, y + 5 * S); c.lineTo(x + 5 * S, y + 5 * S); c.fill(); }
    c.restore();
    c.fillStyle = COL.amber; c.beginPath(); c.moveTo(W / 2, y - 7 * S); c.lineTo(W / 2 - 5 * S, y - 15 * S); c.lineTo(W / 2 + 5 * S, y - 15 * S); c.fill();
  }

  objectives(S) {
    const m = this.m, x = 24 * S; let y = 24 * S;
    if (m.state === 'won') { this.text('MISSION COMPLETE', x, y, 24 * S, COL.green); this.text(this.touch ? 'Tap FINISH, or fly home for a bonus' : m.home ? 'ENTER to finish, or fly home for a bonus' : 'ENTER to finish', x, y + 22 * S, 16 * S, COL.bone); return; }
    for (const g of m.goals) {
      const big = g.total > 1 && g.total < 1e8;
      this.text((g.done ? '✓ ' : '') + g.text + (big ? `   ${g.cur} / ${g.total}` : g.total >= 1e8 ? `   ${g.cur}` : ''), x, y, 21 * S, g.done ? COL.green : COL.bone); y += 23 * S;
    }
    for (const b of m.bonus) { this.text((b.state === 'done' ? '✓ ' : b.state === 'failed' ? '✕ ' : '○ ') + b.text, x, y, 15 * S, b.state === 'done' ? COL.green : b.state === 'failed' ? 'rgba(239,230,208,.3)' : COL.dim); y += 18 * S; }
  }

  topRight(p, S) {
    const m = this.m, w = this.w, x = this.W - (this.touch ? 78 : 24 * S); let y = 24 * S;
    if (m.clock !== undefined) { this.text(time(m.clock), x, y, 34 * S, m.clock < 20 ? COL.red : COL.bone, 'right'); y += 30 * S; }
    this.text(m.score.toLocaleString('en-US'), x, y, 24 * S, COL.bone, 'right'); y += 22 * S;
    if (m.data.clock) { this.text('REACHES THE STRAIT IN ' + time(m.data.clock), x, y, 17 * S, m.data.clock < 90 ? COL.red : COL.amber, 'right'); y += 20 * S; }
    if (w.train?.left && w.train.loco.alive && !w.train.derailed) { this.text('FORTRESS IN ' + time(w.train.left), x, y, 17 * S, w.train.left < 90 ? COL.red : COL.amber, 'right'); y += 20 * S; }
    if (w.carrier?.mission) { this.text('EVERLIGHT', x - 90 * S, y, 16 * S, COL.ally, 'right'); this.bar(x - 42 * S, y, 80 * S, w.carrier.hp / w.carrier.max, COL.ally); y += 20 * S; }
    for (const q of w.wingmen || []) { const out = q.retired || !q.alive; this.text(q.name.toUpperCase() + (out ? '  GONE HOME' : q.pilot.order === 'cover' ? '  COVER' : q.pilot.order === 'bomb' ? '  BOMBING' : ''), x, y, 15 * S, out ? 'rgba(239,230,208,.3)' : COL.ally, 'right'); y += 17 * S; }
    if (m.data.lev && !m.data.lev.dying) { const L = m.data.lev, W = this.W, bw = 360 * S; this.text('LEVIATHAN', W / 2, 56 * S, 20 * S, COL.bone, 'center'); this.bar(W / 2, 72 * S, bw, L.frac, COL.red); }
  }

  popups(dt, S) {
    let y = this.H * 0.4;
    for (const q of this.pops) {
      q.t -= dt; const a = clamp(q.t * 1.6) * clamp((2.6 - q.t) * 9);
      this.c.globalAlpha = a;
      this.text(q.a, this.W / 2 + 210 * S, y, 22 * S, q.col); if (q.b) this.text(q.b, this.W / 2 + 210 * S, y + 19 * S, 15 * S, COL.bone);
      y += 44 * S;
    }
    this.c.globalAlpha = 1; this.pops = this.pops.filter((q) => q.t > 0);
    const b = this.big;
    if (b && b.t > 0) { b.t -= dt; this.c.globalAlpha = clamp(b.t) * clamp((3.4 - b.t) * 3); this.text(b.a, this.W / 2, this.H * 0.24, 46 * S, COL.bone, 'center'); this.c.globalAlpha = 1; }
  }
}
const cam_ = (c) => c.position;
export const time = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export { PART_NAMES };
