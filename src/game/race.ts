import { AIDriver, type AIOpponent } from './ai';
import { clamp } from './mathx';
import { Track } from './track';
import { SPORT_CAR, type CarSpec } from './carSpec';
import { Vehicle, type DriverInput, NEUTRAL_INPUT } from './vehicle';

export type RacePhase = 'countdown' | 'racing' | 'finished';

export interface CarSetup {
  id: number;
  name: string;
  color: string;
  isPlayer: boolean;
  skill: number;
  laneBias: number;
}

export interface LapRecord {
  lap: number;
  time: number;
}

export class RaceCar {
  readonly setup: CarSetup;
  readonly vehicle: Vehicle;
  readonly ai: AIDriver | null;

  progress = 0;
  lastS = 0;
  trackIndex = 0;
  lap = 1;
  lapStartTime = 0;
  lapTimes: number[] = [];
  bestLap: number | null = null;
  finished = false;
  finishTime: number | null = null;
  position = 1;
  stuckTimer = 0;
  offTrackTimer = 0;
  topSpeed = 0;

  constructor(setup: CarSetup, spec: CarSpec) {
    this.setup = setup;
    this.vehicle = new Vehicle(spec);
    this.ai = setup.isPlayer ? null : new AIDriver(setup.skill, setup.laneBias, setup.id + 3);
  }
}

export const DEFAULT_GRID: CarSetup[] = [
  { id: 0, name: 'YOU', color: '#ff2d2d', isPlayer: true, skill: 1, laneBias: 0 },
  { id: 1, name: 'R. VOSS', color: '#2f7bff', isPlayer: false, skill: 0.985, laneBias: 0.7 },
  { id: 2, name: 'K. NAKAMURA', color: '#ffd23f', isPlayer: false, skill: 0.955, laneBias: -0.8 },
  { id: 3, name: 'M. OKONKWO', color: '#22d38a', isPlayer: false, skill: 0.93, laneBias: 0.2 }
];

export class RaceSim {
  readonly track: Track;
  readonly cars: RaceCar[] = [];
  readonly totalLaps: number;

  phase: RacePhase = 'countdown';
  countdown = 3.8;
  time = 0;
  private finishOrder: number[] = [];

  constructor(track: Track, setups: CarSetup[] = DEFAULT_GRID, totalLaps = 3, spec: CarSpec = SPORT_CAR) {
    this.track = track;
    this.totalLaps = totalLaps;
    setups.forEach((setup, slot) => {
      const car = new RaceCar(setup, spec);
      const grid = track.gridSlot(slot);
      car.vehicle.reset({ x: grid.x, y: spec.cgHeight, z: grid.z }, grid.yaw);
      const proj = track.project(grid.x, grid.z);
      car.lastS = proj ? proj.s : 0;
      car.trackIndex = proj ? proj.index : 0;
      car.progress = (proj ? proj.s : 0) - track.length;
      this.cars.push(car);
    });
    this.updatePositions();
  }

  get player(): RaceCar {
    return this.cars[0];
  }

  get leader(): RaceCar {
    return this.cars.reduce((a, b) => (b.progress > a.progress ? b : a));
  }

  restart(): void {
    this.phase = 'countdown';
    this.countdown = 3.8;
    this.time = 0;
    this.finishOrder = [];
    this.cars.forEach((car, slot) => {
      const grid = this.track.gridSlot(slot);
      car.vehicle.reset({ x: grid.x, y: car.vehicle.spec.cgHeight, z: grid.z }, grid.yaw);
      const proj = this.track.project(grid.x, grid.z);
      car.lastS = proj ? proj.s : 0;
      car.trackIndex = proj ? proj.index : 0;
      car.progress = (proj ? proj.s : 0) - this.track.length;
      car.lap = 1;
      car.lapStartTime = 0;
      car.lapTimes = [];
      car.bestLap = null;
      car.finished = false;
      car.finishTime = null;
      car.position = 1;
      car.stuckTimer = 0;
      car.offTrackTimer = 0;
      car.topSpeed = 0;
    });
    this.updatePositions();
  }

  /** Advance the whole race by one fixed physics step. */
  step(dt: number, playerInput: DriverInput = NEUTRAL_INPUT): void {
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.time = 0;
        for (const car of this.cars) car.lapStartTime = 0;
      }
      // Cars hold still on the grid but the engines are alive.
      for (const car of this.cars) {
        car.vehicle.step(dt, NEUTRAL_INPUT, (x, z) => this.track.surfaceAt(x, z));
      }
      this.updatePositions();
      return;
    }

    if (this.phase === 'finished') {
      // Let everyone roll to a stop after the flag.
      for (const car of this.cars) {
        const input: DriverInput = car.setup.isPlayer
          ? { throttle: 0, brake: clamp(playerInput.brake + 0.35, 0, 1), steer: playerInput.steer * 0.5, handbrake: 0 }
          : { throttle: 0, brake: 0.45, steer: 0, handbrake: 0 };
        car.vehicle.step(dt, input, (x, z) => this.track.surfaceAt(x, z));
      }
      return;
    }

    this.time += dt;

    for (const car of this.cars) {
      const others: AIOpponent[] = this.cars
        .filter((c) => c !== car)
        .map((c) => ({ pos: c.vehicle.pos, speed: c.vehicle.speed, id: c.setup.id }));

      let input: DriverInput;
      if (car.ai) {
        input = car.ai.update(car.vehicle, this.track, car.progress, this.time, others, car.trackIndex);
      } else {
        input = playerInput;
      }

      car.vehicle.step(dt, input, (x, z) => this.track.surfaceAt(x, z));
      this.resolveBarrier(car);
      this.updateProgress(car, dt);
      car.topSpeed = Math.max(car.topSpeed, car.vehicle.speedKmh);
    }

    this.resolveCarCollisions();
    this.updatePositions();

    if (this.player.finished && this.phase === 'racing') {
      this.phase = 'finished';
    }
  }

  private resolveBarrier(car: RaceCar): void {
    const v = car.vehicle;
    const proj = this.track.projectNear(v.pos.x, v.pos.z, car.trackIndex);
    car.trackIndex = proj.index;
    const limit = this.track.halfWidth + 2.25;
    if (Math.abs(proj.lateral) > limit) {
      const sm = this.track.samples[proj.index];
      const side = Math.sign(proj.lateral);
      const over = Math.abs(proj.lateral) - limit;
      v.pos.x -= sm.nx * side * over;
      v.pos.z -= sm.nz * side * over;
      const outward = (v.vel.x * sm.nx + v.vel.z * sm.nz) * side;
      if (outward > 0) {
        v.vel.x -= sm.nx * side * outward * 1.35;
        v.vel.z -= sm.nz * side * outward * 1.35;
        v.vel.x *= 0.9;
        v.vel.z *= 0.9;
        // Scrub some yaw so the car does not stick to the wall.
        v.omega.y *= 0.7;
      }
    }
  }

  private updateProgress(car: RaceCar, dt: number): void {
    const v = car.vehicle;
    const proj = this.track.projectNear(v.pos.x, v.pos.z, car.trackIndex);
    car.trackIndex = proj.index;
    let ds = proj.s - car.lastS;
    if (ds > this.track.length / 2) ds -= this.track.length;
    if (ds < -this.track.length / 2) ds += this.track.length;
    car.lastS = proj.s;
    car.progress += ds;

    const lapsDone = Math.max(0, Math.floor(car.progress / this.track.length));
    if (lapsDone > car.lapTimes.length && car.progress > 0) {
      const lapTime = this.time - car.lapStartTime;
      if (lapTime > 5) {
        car.lapTimes.push(lapTime);
        car.lapStartTime = this.time;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
    }
    car.lap = clamp(lapsDone + 1, 1, this.totalLaps);

    if (!car.finished && car.progress >= this.totalLaps * this.track.length) {
      car.finished = true;
      car.finishTime = this.time;
      this.finishOrder.push(car.setup.id);
    }

    // Recovery: if a car ends up stuck or off the world, put it back on the track.
    const speed = v.speed;
    if (speed < 1.2) car.stuckTimer += dt;
    else car.stuckTimer = 0;
    if (proj.distance > this.track.halfWidth + 6) car.offTrackTimer += dt;
    else car.offTrackTimer = 0;

    if (car.stuckTimer > 4 || car.offTrackTimer > 3 || v.pos.y < -2 || Math.abs(v.pos.y) > 40) {
      const idx = car.trackIndex;
      const sm = this.track.samples[idx];
      v.reset({ x: sm.x, y: v.spec.cgHeight, z: sm.z }, Math.atan2(sm.tx, sm.tz));
      car.lastS = sm.s;
      car.stuckTimer = 0;
      car.offTrackTimer = 0;
    }
  }

  private resolveCarCollisions(): void {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i].vehicle;
        const b = this.cars[j].vehicle;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const minDist = 2.35;
        if (d < minDist && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = minDist - d;
          a.pos.x -= nx * overlap * 0.5;
          a.pos.z -= nz * overlap * 0.5;
          b.pos.x += nx * overlap * 0.5;
          b.pos.z += nz * overlap * 0.5;
          const rel = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (rel < 0) {
            const j2 = -rel * 0.55;
            a.vel.x -= nx * j2;
            a.vel.z -= nz * j2;
            b.vel.x += nx * j2;
            b.vel.z += nz * j2;
          }
        }
      }
    }
  }

  private updatePositions(): void {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  standings(): RaceCar[] {
    return [...this.cars].sort((a, b) => a.position - b.position);
  }

  get raceClock(): string {
    return formatTime(this.time);
  }
}

export function formatTime(seconds: number | null): string {
  if (seconds === null || !isFinite(seconds)) return '--:--.---';
  const t = Math.max(0, seconds);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
