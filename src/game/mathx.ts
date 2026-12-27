// Minimal, dependency-free vector and quaternion math for the vehicle simulation.
// The physics core deliberately avoids Babylon types so it can be unit tested in Node.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
});
export const len = (a: Vec3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const lenSq = (a: Vec3): number => a.x * a.x + a.y * a.y + a.z * a.z;
export const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : v3(0, 0, 0);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t)
});
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const sign = (v: number): number => (v < 0 ? -1 : v > 0 ? 1 : 0);

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const quatIdentity = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const a = norm(axis);
  const s = Math.sin(angle / 2);
  return { x: a.x * s, y: a.y * s, z: a.z * s, w: Math.cos(angle / 2) };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
  };
}

export function quatNormalize(q: Quat): Quat {
  const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  if (l < 1e-9) return quatIdentity();
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

export function quatRotate(q: Quat, v: Vec3): Vec3 {
  // v' = q * v * q^-1, expanded.
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x
  };
}

export function quatFromYawPitchRoll(yaw: number, pitch: number, roll: number): Quat {
  // Yaw about Y, pitch about X, roll about Z (radians). Applied yaw * pitch * roll.
  const qy = quatFromAxisAngle(v3(0, 1, 0), yaw);
  const qx = quatFromAxisAngle(v3(1, 0, 0), pitch);
  const qz = quatFromAxisAngle(v3(0, 0, 1), roll);
  return quatNormalize(quatMultiply(quatMultiply(qy, qx), qz));
}

export function quatToYaw(q: Quat): number {
  const f = quatRotate(q, v3(0, 0, 1));
  return Math.atan2(f.x, f.z);
}

export function integrateQuat(q: Quat, omegaWorld: Vec3, dt: number): Quat {
  const dq = quatMultiply({ x: omegaWorld.x, y: omegaWorld.y, z: omegaWorld.z, w: 0 }, q);
  return quatNormalize({
    x: q.x + dq.x * 0.5 * dt,
    y: q.y + dq.y * 0.5 * dt,
    z: q.z + dq.z * 0.5 * dt,
    w: q.w + dq.w * 0.5 * dt
  });
}

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Smoothly approach a target with a maximum rate per second. */
export function approach(current: number, target: number, maxDelta: number): number {
  const d = target - current;
  if (Math.abs(d) <= maxDelta) return target;
  return current + Math.sign(d) * maxDelta;
}
