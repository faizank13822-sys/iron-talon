import { V3, Q4, clamp, smooth } from '../core/math.js';

const _q = new Q4(), _l = new V3(), _t = new V3();

/**
 * Turns a wanted direction into stick and rudder. The player uses it in Easy
 * mode (the mouse points, the plane follows) and every AI pilot uses it too.
 */
export function flyTo(p, dir, o = {}) {
  const gain = o.gain ?? 1;
  // Too low to pull through a half loop: go round in a flat turn instead of diving at the ground.
  if (p.fwd.y > -0.3 && dir.y < 0.5 && dir.dot(p.fwd) < 0.25) {
    const room = p.pos.y - p.world.map.surface(p.pos.x, p.pos.z);
    if (room < 260 + p.speed * 3.6) {
      const n = Math.hypot(p.fwd.x, p.fwd.z) || 1, fx = p.fwd.x / n, fz = p.fwd.z / n, cross = dir.x * -fz + dir.z * fx;
      const side = Math.abs(cross) > 0.25 ? Math.sign(cross) : p.right.y < 0 ? 1 : -1;
      _t.set(fx * 0.3 - fz * side, room < 180 ? 0.3 : 0.06, fz * 0.3 + fx * side).normalize(); dir = _t;
    }
  }
  _q.copy(p.quat).invert();
  _l.copy(dir).applyQuaternion(_q);
  const ang = Math.acos(clamp(-_l.z, -1, 1));
  const pitchErr = Math.atan2(_l.y, Math.max(0.05, -_l.z));
  const yawErr = Math.atan2(_l.x, Math.max(0.05, -_l.z));
  const inp = p.input;

  // How far to roll so the target sits above the nose.
  let rollErr;
  const pushOk = ang < (o.push ?? 0.32) && _l.y < 0;
  if (pushOk) rollErr = Math.atan2(_l.x, Math.abs(_l.y) + 0.12);
  else rollErr = Math.atan2(_l.x, _l.y);

  // Near the target we level the wings instead (unless told not to).
  const bank = Math.atan2(-p.right.y, p.upv.y);     // positive when right wing is low
  const levelErr = -bank;
  const w = smooth(0.03, o.levelAng ?? 0.2, ang);
  const steep = Math.abs(p.fwd.y) > 0.9 ? 0 : 1;   // no meaningful level when vertical
  const wantRoll = rollErr * w + levelErr * (1 - w) * steep * (o.level ?? 1);
  const rollRate = -p.omega.z;
  inp.roll = clamp(wantRoll * 2.4 * gain - rollRate * 0.32, -1, 1);

  const align = clamp(Math.cos(rollErr) * 1.15, pushOk ? 0.5 : 0, 1);
  const pitchRate = p.omega.x;
  let pc = pitchErr * 4.2 * gain - pitchRate * 0.75;
  if (ang > 0.35) pc = Math.sign(_l.y || 1) * Math.min(1, ang * 2.2);
  if (_l.y < 0 && !pushOk) pc = Math.max(pc, -0.25);
  inp.pitch = clamp(pc * (pc > 0 ? align * w + (1 - w) : 1), -1, 1);
  inp.yaw = clamp(yawErr * 3 * gain, -1, 1) * (1 - 0.5 * w);
  return ang;
}
