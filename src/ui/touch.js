import { clamp } from '../core/math.js';

/** On-screen stick, throttle and buttons for phones and tablets. */
export class TouchPad {
  constructor(game) {
    this.g = game; this.on = false;
    const el = this.el = document.createElement('div'); el.id = 'touch'; el.hidden = true;
    el.innerHTML = `<div class="stick"><i></i></div><div class="thr"><i></i><span>POWER</span></div>
      <button data-h="fire" class="big">GUNS</button><button data-h="secondary" class="mid">DROP</button><button data-h="boost" class="sm b1">BOOST</button>
      <button data-e="weaponNext" class="sm b2">WEAPON</button><button data-e="gunNext" class="sm b3">GUN</button><button data-e="flaps" class="sm b4">FLAPS</button>
      <button data-e="track" class="sm t1">TRACK</button><button data-e="camera" class="sm t2">VIEW</button><button data-h="look" class="sm t3">BEHIND</button><button data-e="nerve" class="sm t4">NERVE</button><button data-e="order" class="sm t5">ORDERS</button>
      <button data-e="pause" class="sm pz">II</button><button data-e="confirm" class="fin" hidden>FINISH</button>`;
    document.body.append(el);
    const T = game.input.touch, stick = el.querySelector('.stick'), nub = stick.firstElementChild;
    let id = null, ox = 0, oy = 0;
    const R = 58;
    const move = (e) => { let x = (e.clientX - ox) / R, y = (e.clientY - oy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } T.x = x; T.y = -y; nub.style.transform = `translate(${x * R}px,${y * R}px)`; };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); const b = stick.getBoundingClientRect(); ox = clamp(e.clientX, b.left + 50, b.right - 50); oy = clamp(e.clientY, b.top + 50, b.bottom - 50); this.use(); move(e); });
    stick.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const up = (e) => { if (e.pointerId !== id) return; id = null; T.x = T.y = 0; nub.style.transform = ''; };
    stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
    const thr = el.querySelector('.thr'), knob = thr.firstElementChild;
    const setT = (e) => { const b = thr.getBoundingClientRect(); T.throttle = clamp(1 - (e.clientY - b.top - 14) / (b.height - 28)); knob.style.bottom = T.throttle * 82 + '%'; };
    thr.addEventListener('pointerdown', (e) => { thr.setPointerCapture(e.pointerId); this.use(); setT(e); }); thr.addEventListener('pointermove', (e) => e.buttons && setT(e));
    for (const b of el.querySelectorAll('button')) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); this.use(); b.classList.add('dn'); b.setPointerCapture(e.pointerId);
        const h = b.dataset.h, k = b.dataset.e;
        if (h) T[h] = true; if (h === 'secondary') game.input.edges.add('secondaryDown');
        if (k === 'order') { this.oi = ((this.oi ?? -1) + 1) % 3; game.input.edges.add(['orderAttack', 'orderCover', 'orderBomb'][this.oi]); } else if (k) game.input.edges.add(k);
      });
      const off = () => { b.classList.remove('dn'); const h = b.dataset.h; if (h) T[h] = false; if (h === 'secondary') game.input.edges.add('secondaryUp'); };
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
    }
    this.knob = knob;
  }
  use() { this.g.input.device = 'touch'; }
  static wanted(s) { return s.touch === 'on' || (s.touch !== 'off' && matchMedia('(pointer: coarse)').matches); }
  show(v, p) {
    this.on = v; this.el.hidden = !v;
    if (v) { this.g.input.device = 'touch'; this.g.input.touch.throttle = p.throttle; this.knob.style.bottom = p.throttle * 82 + '%'; }
  }
  update(m) { const f = this.el.querySelector('.fin'); f.hidden = m.state !== 'won'; this.el.querySelector('.t4').classList.toggle('rdy', m.nerve.value >= 100); }
}
