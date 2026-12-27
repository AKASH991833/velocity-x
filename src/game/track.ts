// Track geometry: a closed circuit defined by control points, sampled into a
// polyline with arc-length parameterisation, a racing line and a target-speed
// profile. Pure maths, no Babylon dependency.

export interface P2 {
  x: number;
  z: number;
}

export interface TrackSample {
  x: number;
  z: number;
  /** Distance along the centreline from the start/finish line, metres. */
  s: number;
  /** Unit tangent (direction of travel). */
  tx: number;
  tz: number;
  /** Unit right-hand normal (positive lateral is to the right of travel). */
  nx: number;
  nz: number;
  /** Signed curvature, 1/m. Positive turns right. */
  curvature: number;
  width: number;
  left: P2;
  right: P2;
}

export interface Projection {
  index: number;
  s: number;
  /** Distance from the centreline, positive to the right. */
  lateral: number;
  /** Distance from the centreline in metres (unsigned). */
  distance: number;
  /** Track width at the nearest sample. */
  width: number;
}

export interface SurfaceSample {
  grip: number;
  rollingResistance: number;
  kind: 'asphalt' | 'kerb' | 'grass';
}

/** Circuit control points, metres, x east and z north. Closed loop. */
export const TRACK_POINTS: P2[] = [
  { x: 0, z: 0 },
  { x: 0, z: 160 },
  { x: 0, z: 300 },
  { x: 16, z: 372 },
  { x: 64, z: 420 },
  { x: 136, z: 432 },
  { x: 196, z: 408 },
  { x: 232, z: 356 },
  { x: 244, z: 292 },
  { x: 238, z: 226 },
  { x: 206, z: 178 },
  { x: 152, z: 158 },
  { x: 96, z: 160 },
  { x: 52, z: 132 },
  { x: 40, z: 76 },
  { x: 56, z: 22 },
  { x: 96, z: -14 },
  { x: 150, z: -34 },
  { x: 204, z: -60 },
  { x: 240, z: -108 },
  { x: 250, z: -172 },
  { x: 232, z: -238 },
  { x: 192, z: -288 },
  { x: 134, z: -316 },
  { x: 72, z: -318 },
  { x: 18, z: -286 },
  { x: -6, z: -232 },
  { x: -8, z: -172 },
  { x: 0, z: -112 },
  { x: 2, z: -56 },
  { x: 0, z: -14 }
];

const CENTRIPETAL = 0.5;

function dist2(a: P2, b: P2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Centripetal Catmull-Rom point between p1 and p2. */
function catmullRom(p0: P2, p1: P2, p2: P2, p3: P2, t: number): P2 {
  const t0 = 0;
  const t1 = t0 + Math.pow(Math.max(dist2(p0, p1), 1e-4), CENTRIPETAL);
  const t2 = t1 + Math.pow(Math.max(dist2(p1, p2), 1e-4), CENTRIPETAL);
  const t3 = t2 + Math.pow(Math.max(dist2(p2, p3), 1e-4), CENTRIPETAL);
  const tt = t1 + (t2 - t1) * t;

  const lerpP = (a: P2, b: P2, ta: number, tb: number, tc: number): P2 => {
    const d = tb - ta;
    if (Math.abs(d) < 1e-9) return { x: a.x, z: a.z };
    const u = (tc - ta) / d;
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
  };

  const a1 = lerpP(p0, p1, t0, t1, tt);
  const a2 = lerpP(p1, p2, t1, t2, tt);
  const a3 = lerpP(p2, p3, t2, t3, tt);
  const b1 = lerpP(a1, a2, t0, t2, tt);
  const b2 = lerpP(a2, a3, t1, t3, tt);
  return lerpP(b1, b2, t1, t2, tt);
}

function densify(points: P2[], perSegment = 40): P2[] {
  const out: P2[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      out.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  return out;
}

function resample(points: P2[], spacing: number): P2[] {
  const out: P2[] = [];
  let carry = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const segLen = dist2(a, b);
    if (segLen < 1e-9) continue;
    let t = 0;
    while (carry + (1 - t) * segLen >= spacing) {
      const need = (spacing - carry) / segLen;
      t += need;
      carry = 0;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    carry += (1 - t) * segLen;
  }
  return out;
}

export interface TrackOptions {
  width?: number;
  spacing?: number;
}

export class Track {
  readonly samples: TrackSample[] = [];
  readonly length: number;
  readonly halfWidth: number;
  readonly spacing: number;
  /** Lateral offset of the racing line at each sample, metres (positive right). */
  readonly racingOffset: Float32Array;
  /** Target speed of the racing line at each sample, m/s. */
  readonly targetSpeed: Float32Array;
  /** Racing line points, one per sample. */
  readonly racingLine: P2[] = [];

  private readonly cellSize = 24;
  private readonly grid = new Map<string, number[]>();
  private readonly minX: number;
  private readonly minZ: number;

  constructor(points: P2[] = TRACK_POINTS, options: TrackOptions = {}) {
    const spacing = options.spacing ?? 3;
    const halfWidth = (options.width ?? 13.5) / 2;
    this.spacing = spacing;
    this.halfWidth = halfWidth;

    const dense = densify(points);
    const res = resample(dense, spacing);

    // Cumulative arc length.
    let s = 0;
    for (let i = 0; i < res.length; i++) {
      const p = res[i];
      const next = res[(i + 1) % res.length];
      const prev = res[(i - 1 + res.length) % res.length];
      const txRaw = next.x - prev.x;
      const tzRaw = next.z - prev.z;
      const tl = Math.hypot(txRaw, tzRaw) || 1;
      const tx = txRaw / tl;
      const tz = tzRaw / tl;
      this.samples.push({
        x: p.x,
        z: p.z,
        s,
        tx,
        tz,
        nx: tz,
        nz: -tx,
        curvature: 0,
        width: halfWidth * 2,
        left: { x: 0, z: 0 },
        right: { x: 0, z: 0 }
      });
      s += dist2(p, next);
    }
    this.length = s;

    // Curvature from the heading change between adjacent samples.
    const n = this.samples.length;
    for (let i = 0; i < n; i++) {
      const a = this.samples[(i - 1 + n) % n];
      const b = this.samples[(i + 1) % n];
      const ha = Math.atan2(a.tx, a.tz);
      const hb = Math.atan2(b.tx, b.tz);
      let dh = hb - ha;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const ds = 2 * spacing;
      this.samples[i].curvature = dh / ds;
    }
    // Smooth the curvature so the AI does not chase sampling noise.
    const smooth = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let acc = 0;
      let w = 0;
      for (let k = -3; k <= 3; k++) {
        const wt = 4 - Math.abs(k);
        acc += this.samples[(i + k + n) % n].curvature * wt;
        w += wt;
      }
      smooth[i] = acc / w;
    }
    for (let i = 0; i < n; i++) {
      const sm = smooth[i];
      this.samples[i].curvature = sm;
      const s0 = this.samples[i];
      s0.left = { x: s0.x - s0.nx * halfWidth, z: s0.z - s0.nz * halfWidth };
      s0.right = { x: s0.x + s0.nx * halfWidth, z: s0.z + s0.nz * halfWidth };
    }

    this.racingOffset = this.computeRacingLine();
    for (let i = 0; i < n; i++) {
      const sm = this.samples[i];
      this.racingLine.push({ x: sm.x + sm.nx * this.racingOffset[i], z: sm.z + sm.nz * this.racingOffset[i] });
    }
    this.targetSpeed = this.computeSpeedProfile();

    // Spatial grid for fast nearest-sample queries.
    let minX = Infinity;
    let minZ = Infinity;
    for (const sm of this.samples) {
      minX = Math.min(minX, sm.x);
      minZ = Math.min(minZ, sm.z);
    }
    this.minX = minX;
    this.minZ = minZ;
    for (let i = 0; i < n; i++) {
      const key = this.cellKey(this.samples[i].x, this.samples[i].z);
      const list = this.grid.get(key);
      if (list) list.push(i);
      else this.grid.set(key, [i]);
    }
  }

  private cellKey(x: number, z: number): string {
    const cx = Math.floor((x - this.minX) / this.cellSize);
    const cz = Math.floor((z - this.minZ) / this.cellSize);
    return `${cx},${cz}`;
  }

  /** Nearest centreline sample, using a spatial hash. Returns null far from the track. */
  project(x: number, z: number): Projection | null {
    const cx = Math.floor((x - this.minX) / this.cellSize);
    const cz = Math.floor((z - this.minZ) / this.cellSize);
    let best = -1;
    let bestD2 = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const i of list) {
          const sm = this.samples[i];
          const d2 = (sm.x - x) * (sm.x - x) + (sm.z - z) * (sm.z - z);
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
      }
    }
    if (best < 0) return null;
    return this.projectionAt(best, x, z);
  }

  private projectionAt(index: number, x: number, z: number): Projection {
    const sm = this.samples[index];
    const lateral = (x - sm.x) * sm.nx + (z - sm.z) * sm.nz;
    return {
      index,
      s: sm.s,
      lateral,
      distance: Math.abs(lateral),
      width: sm.width
    };
  }

  /** Projection with a search window around a known index (fast path for cars). */
  projectNear(x: number, z: number, hint: number): Projection {
    const n = this.samples.length;
    let best = hint;
    let bestD2 = Infinity;
    for (let k = -25; k <= 25; k++) {
      const i = (hint + k + n) % n;
      const sm = this.samples[i];
      const d2 = (sm.x - x) * (sm.x - x) + (sm.z - z) * (sm.z - z);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return this.projectionAt(best, x, z);
  }

  surfaceAt(x: number, z: number): SurfaceSample {
    const p = this.project(x, z);
    if (!p) return { grip: 0.55, rollingResistance: 2400, kind: 'grass' };
    const edge = p.width / 2;
    if (p.distance <= edge) return { grip: 1, rollingResistance: 0, kind: 'asphalt' };
    if (p.distance <= edge + 1.7) return { grip: 0.94, rollingResistance: 120, kind: 'kerb' };
    if (p.distance <= edge + 2.6) return { grip: 0.82, rollingResistance: 400, kind: 'grass' };
    return { grip: 0.55, rollingResistance: 2600, kind: 'grass' };
  }

  /** True when the car has hit the barrier line. */
  barrierHit(lateral: number): { hit: boolean; side: number; penetration: number } {
    const limit = this.halfWidth + 2.35;
    const d = Math.abs(lateral);
    if (d > limit) {
      return { hit: true, side: Math.sign(lateral), penetration: d - limit };
    }
    return { hit: false, side: 0, penetration: 0 };
  }

  sampleAt(s: number): TrackSample {
    const n = this.samples.length;
    const idx = ((Math.floor(((s % this.length) + this.length) / this.length * n) % n) + n) % n;
    return this.samples[idx];
  }

  racingPointAt(s: number): P2 {
    const n = this.samples.length;
    const idx = ((Math.floor(((s % this.length) + this.length) / this.length * n) % n) + n) % n;
    return this.racingLine[idx];
  }

  targetSpeedAt(index: number): number {
    return this.targetSpeed[((index % this.targetSpeed.length) + this.targetSpeed.length) % this.targetSpeed.length];
  }

  /** Widest point of the track at a sample, used for grid placement. */
  gridSlot(slot: number): { x: number; z: number; yaw: number } {
    // Stagger the grid behind the start line, two columns. The cars are
    // aligned with the straight ahead rather than the local tangent, which
    // still bends slightly where the last corner meets the straight.
    const n = this.samples.length;
    const back = 16 + Math.floor(slot / 2) * 10;
    const side = slot % 2 === 0 ? -3.0 : 3.0;
    const s = this.length - back;
    const idx = Math.floor((s / this.length) * n) % n;
    const lookIdx = (idx + Math.round(40 / this.spacing)) % n;
    const here = this.samples[idx];
    const ahead = this.samples[lookIdx];
    const yaw = Math.atan2(ahead.tx, ahead.tz);
    return { x: here.x + ahead.nx * side, z: here.z + ahead.nz * side, yaw };
  }

  private computeRacingLine(): Float32Array {
    const n = this.samples.length;
    const offsets = new Float32Array(n);
    const limit = this.halfWidth - 1.5;
    const px = new Float32Array(n);
    const pz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      px[i] = this.samples[i].x;
      pz[i] = this.samples[i].z;
    }
    // Relax the line toward the inside of corners while keeping it smooth.
    for (let iter = 0; iter < 260; iter++) {
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n;
        const next = (i + 1) % n;
        const mx = (px[prev] + px[next]) * 0.5;
        const mz = (pz[prev] + pz[next]) * 0.5;
        const sm = this.samples[i];
        // Project the midpoint onto the sample's normal axis.
        const target = (mx - sm.x) * sm.nx + (mz - sm.z) * sm.nz;
        const cur = offsets[i];
        offsets[i] = cur + (target - cur) * 0.35;
        if (offsets[i] > limit) offsets[i] = limit;
        if (offsets[i] < -limit) offsets[i] = -limit;
        px[i] = sm.x + sm.nx * offsets[i];
        pz[i] = sm.z + sm.nz * offsets[i];
      }
    }
    // Light smoothing pass to remove kinks.
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = (offsets[(i - 1 + n) % n] + offsets[i] * 2 + offsets[(i + 1) % n]) / 4;
    }
    return out;
  }

  private computeSpeedProfile(): Float32Array {
    const n = this.samples.length;
    const speeds = new Float32Array(n);
    const latAccel = 11.4; // m/s^2 the tyres can hold in a corner
    const brakeDecel = 12.5;
    const accel = 6.5;
    const vMax = 88;

    // Curvature along the racing line.
    const curv = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.racingLine[(i - 2 + n) % n];
      const b = this.racingLine[i];
      const c = this.racingLine[(i + 2) % n];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const bcx = c.x - b.x;
      const bcz = c.z - b.z;
      const crossProd = abx * bcz - abz * bcx;
      const la = Math.hypot(abx, abz);
      const lb = Math.hypot(bcx, bcz);
      const lc = Math.hypot(c.x - a.x, c.z - a.z);
      curv[i] = la * lb * lc > 1e-6 ? (2 * crossProd) / (la * lb * lc) : 0;
    }

    for (let i = 0; i < n; i++) {
      const k = Math.abs(curv[i]);
      speeds[i] = k > 1e-5 ? Math.min(vMax, Math.sqrt(latAccel / k)) : vMax;
    }

    // Backward pass for braking, forward pass for acceleration.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const next = (i + 1) % n;
        const ds = this.spacing;
        const limit = Math.sqrt(speeds[next] * speeds[next] + 2 * brakeDecel * ds);
        if (speeds[i] > limit) speeds[i] = limit;
      }
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n;
        const ds = this.spacing;
        const limit = Math.sqrt(speeds[prev] * speeds[prev] + 2 * accel * ds);
        if (speeds[i] > limit) speeds[i] = limit;
      }
    }
    return speeds;
  }

  /** Corner severity at a sample, 0 (straight) to 1 (tightest corner). */
  cornerIntensity(index: number): number {
    const k = Math.abs(this.samples[index].curvature);
    return Math.min(1, k / 0.02);
  }
}
