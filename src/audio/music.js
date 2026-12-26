/**
 * An original score played live by oscillators: low brass, strings, horn lead,
 * timpani and snare. Layers join in as the fight heats up.
 */
const N = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const hz = (n) => { const m = /^([A-G]b?)(\d)$/.exec(n); return 440 * 2 ** ((N[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
const parse = (s) => s.trim().split(/\s+/).map((t) => { const [n, l] = t.split(':'); return [n === '-' ? null : n.split('+'), +l]; });

/* Each tune is a list of note:beats. The Lantern theme is a rising call answered by a falling step. */
const LEAD = parse('D4:1.5 F4:.5 A4:2 G4:1 F4:1 E4:1.5 F4:.5 D4:3 -:1 D4:1.5 F4:.5 C5:2 Bb4:1 A4:1 G4:1.5 A4:.5 F4:3 -:1 Bb4:1.5 A4:.5 G4:2 A4:1 Bb4:1 C5:1.5 Bb4:.5 A4:3 -:1 F4:1 G4:1 A4:1 D5:2 C5:1 A4:1.5 G4:.5 A4:4 -:1');
const CALM = parse('A4:3 F4:1 G4:4 E4:3 F4:1 D4:4 -:2 A4:2 Bb4:3 A4:1 G4:3 F4:1 A4:6 -:2');
const DARK = parse('D4:.5 Eb4:.5 D4:1 A4:2 Ab4:2 -:2 D4:.5 Eb4:.5 D4:1 Bb4:2 A4:2 -:2 F4:1 Gb4:1 A4:2 C5:1.5 B4:.5 Bb4:4 -:2');
const WIN = parse('D4:.75 D4:.25 F4:1 A4:1 D5:2 C5:.5 D5:.5 E5:1 F5:3 -:1 D5+Gb5+A5:6'), LOSE = parse('A4:2 F4:2 E4:2 D4:3 -:1 Bb3:2 A3:5');
const SONG = {
  menu: { bpm: 76, lead: CALM, voice: 'horn', chords: ['D3 A3 D4 F4', 'Bb2 F3 D4 F4', 'G2 D3 Bb3 D4', 'A2 E3 A3 Db4'], len: 8, layers: { pad: 1, lead: 0.8, bass: 0.4 } },
  calm: { bpm: 92, lead: CALM, voice: 'horn', chords: ['D3 A3 D4 F4', 'C3 G3 C4 E4', 'Bb2 F3 Bb3 D4', 'A2 E3 A3 C4'], len: 8, layers: { pad: 0.8, lead: 0.35, bass: 0.5, timp: 0.25 } },
  fight: { bpm: 138, lead: LEAD, voice: 'brass', chords: ['D3 A3 D4 F4', 'D3 A3 D4 F4', 'Bb2 F3 Bb3 D4', 'C3 G3 C4 E4', 'G2 D3 G3 Bb3', 'D3 A3 D4 F4', 'Bb2 F3 D4 F4', 'A2 E3 A3 Db4'], len: 4, layers: { pad: 0.5, lead: 1, bass: 1, timp: 1, snare: 1, ost: 1, stab: 1 } },
  boss: { bpm: 126, lead: DARK, voice: 'brass', chords: ['D3 A3 D4 F4', 'Eb3 Bb3 Eb4 G4', 'D3 A3 D4 F4', 'Ab2 Eb3 Ab3 C4', 'Bb2 F3 Bb3 Db4', 'D3 A3 D4 F4', 'Gb2 Db3 Gb3 Bb3', 'A2 E3 A3 Db4'], len: 4, layers: { pad: 0.7, lead: 1, bass: 1, timp: 1, snare: 1, ost: 1, stab: 1 } },
  win: { bpm: 112, lead: WIN, voice: 'brass', chords: ['D3 A3 D4 F4', 'C3 G3 C4 E4', 'Bb2 F3 Bb3 D4', 'D3 A3 D4 Gb4'], len: 4, once: true, layers: { pad: 1, lead: 1, bass: 1, timp: 1, snare: 0.7 } },
  lose: { bpm: 66, lead: LOSE, voice: 'horn', chords: ['D3 A3 D4 F4', 'Bb2 F3 Bb3 D4', 'G2 D3 G3 Bb3', 'A2 E3 A3 C4'], len: 4, once: true, layers: { pad: 1, lead: 0.8, bass: 0.6 } },
};

export class Music {
  constructor(ctx, out, S) {
    this.ctx = ctx; this.S = S; this.heat = 0; this.want = 0; this.song = null;
    this.bus = ctx.createGain(); this.bus.gain.value = 0; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3.5; const rev = ctx.createConvolver(); rev.buffer = S.hall; const wet = ctx.createGain(); wet.gain.value = 0.42; this.bus.connect(comp); this.bus.connect(rev); rev.connect(wet); wet.connect(comp); comp.connect(out);
    this.brassWave = ctx.createPeriodicWave(new Float32Array(16), new Float32Array([0, 1, 0.82, 0.68, 0.5, 0.4, 0.3, 0.22, 0.16, 0.12, 0.09, 0.07, 0.05, 0.04, 0.03, 0.02])); this.hornWave = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.46, 0.26, 0.12, 0.06, 0.03, 0.015]));
  }
  play(name, fade = 1.2) {
    if (this.name === name && !SONG[name]?.once) return;
    const t = this.ctx.currentTime, g = this.bus.gain; this.name = name; this.song = null;
    g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.16);
    this.next = SONG[name] ? { song: SONG[name], at: t + 0.6, fade } : null;
  }
  /** Look a little ahead and book the next half-beats. */
  tick(dt) {
    this.heat += (this.want - this.heat) * Math.min(1, dt * (this.want > this.heat ? 0.9 : 0.28)); const now = this.ctx.currentTime;
    if (this.next && now >= this.next.at) { this.song = this.next.song; this.beat = 0; this.at = now + 0.06; this.li = 0; this.lb = 0; const g = this.bus.gain; g.cancelScheduledValues(now); g.setTargetAtTime(1, now, this.next.fade * 0.3); this.next = null; }
    const s = this.song; if (!s) return; const h = 60 / s.bpm / 2; if (this.at < this.ctx.currentTime - 0.3) this.at = this.ctx.currentTime + 0.05;
    while (this.song && this.at < this.ctx.currentTime + 0.28) { this.step(s, this.at, h); this.at += h; this.beat += 0.5; }
  }
  step(s, t, h) {
    const b = this.beat, L = s.layers, hot = this.name === 'fight' || this.name === 'boss' ? 0.35 + this.heat * 0.65 : 1, bar = Math.floor(b / s.len) % s.chords.length, ch = s.chords[bar].split(' '), in4 = b % 4, q = h * 2;
    const total = s.lead.reduce((a, x) => a + x[1], 0); if (s.once && b >= Math.max(total, s.len * 2)) { this.song = null; return; }
    if (b % s.len === 0) { if (L.pad) ch.forEach((n, i) => this.strings(hz(n), t, q * s.len * 1.02, 0.05 * L.pad * (i ? 1 : 1.3))); }
    if (L.bass && (b % (s.len >= 8 ? 4 : 1) === 0)) this.brass(hz(ch[0]) / 2, t, q * (s.len >= 8 ? 3.4 : 0.6), 0.12 * L.bass * hot, 'low');
    if (L.ost && hot > 0.45) { const a = [0, 2, 3, 2, 1, 2, 3, 2][Math.floor(b * 2) % 8]; this.spic(hz(ch[a]) * 2, t, h * 0.8, 0.045 * hot); }
    if (L.stab && hot > 0.6 && (in4 === 0 || in4 === 2.5) && bar % 2 === 1) for (const n of ch.slice(1)) this.brass(hz(n), t, h * 0.9, 0.05 * hot, 'mid');
    if (L.timp && (in4 === 0 || (hot > 0.7 && (in4 === 1.5 || in4 === 3)))) this.timp(hz(ch[0]) / 2, t, 0.34 * L.timp * hot * (in4 === 0 ? 1 : 0.6));
    if (L.snare && hot > 0.55) { const p = [0, 0, 1, 0.4, 0, 0.5, 1, 0.55][Math.floor(b * 2) % 8]; if (p) this.snare(t, p * 0.1 * hot); if (hot > 0.85 && in4 === 3.5) { this.snare(t, 0.05); this.snare(t + h / 2, 0.07); } }
    // Melody runs on its own clock so phrases can cross bars.
    if (b + 1e-6 >= this.lb) { const [n, l] = s.lead[this.li % s.lead.length]; if (this.li < s.lead.length || !s.once) { const on = (L.lead || 0) * (this.name === 'fight' || this.name === 'boss' ? Math.max(0, (hot - 0.5) * 2) : 1); const off = (this.lb - b) * q; if (n && on > 0.05) for (const x of n) { this.brass(hz(x), t + off, l * q * 0.94, 0.12 * on, s.voice); if (hot > 0.8 && s.voice === 'brass') this.brass(hz(x) / 2, t + off, l * q * 0.94, 0.07 * on, 'mid'); } this.lb += l; this.li++; } while (this.lb < b + 0.5 && s.lead[this.li % s.lead.length] && this.li < s.lead.length * 999) { const [m, k] = s.lead[this.li % s.lead.length]; const on = L.lead * hot; if (m) for (const x of m) this.brass(hz(x), t + (this.lb - b) * q, k * q * 0.94, 0.11 * on, s.voice); this.lb += k; this.li++; if (s.once && this.li >= s.lead.length) { this.lb = 1e9; break; } } }
  }
  env(g, t, a, len, r, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(v * 0.72, t + a, 0.16); g.gain.setTargetAtTime(0.0001, t + Math.max(a, len - r), r * 0.45); }
  brass(f, t, len, v, kind) {
    const c = this.ctx, g = c.createGain(), flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 0.8; const horn = kind === 'horn', top = kind === 'low' ? 700 : horn ? 1300 : 2700; flt.frequency.setValueAtTime(f * 1.4, t); flt.frequency.linearRampToValueAtTime(Math.min(top, f * 7), t + (horn ? 0.14 : 0.07)); flt.frequency.setTargetAtTime(f * 3.2, t + 0.12, 0.3); this.env(g, t, horn ? 0.09 : 0.035, len, 0.16, v);
    for (const d of kind === 'low' ? [-5, 5] : [-7, 0, 6]) { const o = c.createOscillator(); o.setPeriodicWave(horn ? this.hornWave : this.brassWave); o.frequency.value = f; o.detune.setValueAtTime(d - 22, t); o.detune.linearRampToValueAtTime(d, t + 0.06); if (len > 0.7) { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = 5.1; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(7, t + Math.min(len, 0.9)); l.connect(a); a.connect(o.detune); l.start(t); l.stop(t + len + 0.5); } o.connect(flt); o.start(t); o.stop(t + len + 0.6); } flt.connect(g); g.connect(this.bus);
  }
  strings(f, t, len, v) { const c = this.ctx, g = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1500; this.env(g, t, 0.7, len, 0.8, v); for (const d of [-11, -4, 5, 12]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(l); o.start(t); o.stop(t + len + 1.6); } l.connect(g); g.connect(this.bus); }
  spic(f, t, len, v) { const c = this.ctx, g = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(3200, t); l.frequency.setTargetAtTime(900, t, 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(0.0001, t + 0.03, len * 0.28); for (const d of [-8, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(l); o.start(t); o.stop(t + len + 0.3); } l.connect(g); g.connect(this.bus); }
  timp(f, t, v) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); while (f < 62) f *= 2; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0.0001, t + 0.02, 0.24); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 1.4); }
  snare(t, v) { const c = this.ctx, n = c.createBufferSource(), g = c.createGain(), h = c.createBiquadFilter(); n.buffer = this.S.noise; h.type = 'bandpass'; h.frequency.value = 2900; h.Q.value = 0.6; g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0.0001, t + 0.01, 0.045); n.connect(h); h.connect(g); g.connect(this.bus); n.start(t, Math.random() * 2, 0.3); }
}
