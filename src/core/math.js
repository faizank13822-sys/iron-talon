import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const Q4 = THREE.Quaternion;
export const G = 9.81;
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrapPi = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

/** Seeded random generator so worlds are identical on every visit. */
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

export const rand = (a = 0, b = 1) => a + (b - a) * Math.random();
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const randSign = () => (Math.random() < 0.5 ? -1 : 1);

/** Random point inside a unit sphere. */
export function randInSphere(out, r = 1) {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * TAU;
  const m = Math.cbrt(Math.random()) * r;
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a) * m, u * m, s * Math.sin(a) * m);
}

/** Direction from heading (0 = north = -Z, clockwise positive) and climb angle. */
export function dirFrom(heading, climb = 0, out = new V3()) {
  const c = Math.cos(climb);
  return out.set(Math.sin(heading) * c, Math.sin(climb), -Math.cos(heading) * c);
}
export const headingOf = (d) => Math.atan2(d.x, -d.z);

const _m = new THREE.Matrix4();
const _x = new V3(), _y = new V3(), _z = new V3();
/** Quaternion whose -Z axis points along dir. */
export function quatLook(dir, up, out) {
  _z.copy(dir).negate().normalize();
  _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}
export const UP = new V3(0, 1, 0);

/** Clock position (1 to 12) of a world point relative to a plane. */
export function clockOf(plane, target) {
  _x.copy(target).sub(plane.pos).applyQuaternion(_q.copy(plane.quat).invert());
  let c = Math.round((Math.atan2(_x.x, -_x.z) / TAU) * 12);
  if (c <= 0) c += 12;
  return c;
}
const _q = new Q4();

/** Squared distance from point p to segment ab. */
export function segPointDistSq(ax, ay, az, bx, by, bz, px, py, pz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const l = dx * dx + dy * dy + dz * dz;
  let t = l > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l : 0;
  t = clamp(t);
  const x = ax + dx * t - px, y = ay + dy * t - py, z = az + dz * t - pz;
  return x * x + y * y + z * z;
}

/** Segment vs axis-aligned box. Returns entry t in [0,1] or -1. */
export function segBox(ax, ay, az, bx, by, bz, cx, cy, cz, hx, hy, hz) {
  let t0 = 0, t1 = 1;
  const d = [bx - ax, by - ay, bz - az];
  const o = [ax - cx, ay - cy, az - cz];
  const h = [hx, hy, hz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (Math.abs(o[i]) > h[i]) return -1;
    } else {
      const inv = 1 / d[i];
      let a = (-h[i] - o[i]) * inv, b = (h[i] - o[i]) * inv;
      if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) return -1;
    }
  }
  return t0;
}

/**
 * Point to aim at so a projectile of the given speed meets a moving target.
 * Uses the shooter's own velocity and allows for bullet drop.
 */
export function leadPoint(sPos, sVel, tPos, tVel, speed, out, grav = 0) {
  const rx = tPos.x - sPos.x, ry = tPos.y - sPos.y, rz = tPos.z - sPos.z;
  const vx = tVel.x - sVel.x, vy = tVel.y - sVel.y, vz = tVel.z - sVel.z;
  const a = vx * vx + vy * vy + vz * vz - speed * speed;
  const b = 2 * (rx * vx + ry * vy + rz * vz);
  const c = rx * rx + ry * ry + rz * rz;
  let t = Math.sqrt(c) / speed;
  if (Math.abs(a) > 1e-4) {
    const disc = b * b - 4 * a * c;
    if (disc > 0) {
      const s = Math.sqrt(disc);
      const t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
      const m = Math.min(t1 > 0 ? t1 : 1e9, t2 > 0 ? t2 : 1e9);
      if (m < 1e8) t = m;
    }
  }
  t = Math.min(t, 4);
  return out.set(tPos.x + vx * t, tPos.y + vy * t + 0.5 * grav * t * t, tPos.z + vz * t);
}
