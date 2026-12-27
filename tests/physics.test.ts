import { describe, expect, it } from 'vitest';
import { SPORT_CAR } from '../src/game/carSpec';
import { Vehicle, type DriverInput } from '../src/game/vehicle';

const flat = () => ({ grip: 1, rollingResistance: 0 });
const DT = 1 / 120;

function drive(v: Vehicle, seconds: number, input: DriverInput, surface = flat): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) v.step(DT, input, surface);
}

function accelerateTo(v: Vehicle, kmh: number): number {
  const target = kmh / 3.6;
  let t = 0;
  while (v.speed < target && t < 30) {
    v.step(DT, { throttle: 1, brake: 0, steer: 0, handbrake: 0 }, flat);
    t += DT;
  }
  return t;
}

describe('vehicle physics', () => {
  it('starts at rest on its springs without exploding', () => {
    const v = new Vehicle(SPORT_CAR);
    drive(v, 2, { throttle: 0, brake: 0, steer: 0, handbrake: 0 });
    expect(Number.isFinite(v.pos.y)).toBe(true);
    expect(v.speed).toBeLessThan(0.5);
    expect(v.pos.y).toBeGreaterThan(0.3);
    expect(v.pos.y).toBeLessThan(0.8);
    const load = v.wheels.reduce((a, w) => a + w.load, 0);
    expect(load).toBeGreaterThan(SPORT_CAR.mass * 9.81 * 0.85);
    expect(load).toBeLessThan(SPORT_CAR.mass * 9.81 * 1.2);
  });

  it('accelerates from 0 to 100 km/h in a supercar-plausible time', () => {
    const v = new Vehicle(SPORT_CAR);
    const t = accelerateTo(v, 100);
    expect(t).toBeGreaterThan(2.5);
    expect(t).toBeLessThan(6.5);
  });

  it('reaches a top speed between 230 and 320 km/h', () => {
    const v = new Vehicle(SPORT_CAR);
    drive(v, 60, { throttle: 1, brake: 0, steer: 0, handbrake: 0 });
    expect(v.speedKmh).toBeGreaterThan(230);
    expect(v.speedKmh).toBeLessThan(320);
  });

  it('goes through the gears and holds the engine near the limiter at top speed', () => {
    const v = new Vehicle(SPORT_CAR);
    drive(v, 40, { throttle: 1, brake: 0, steer: 0, handbrake: 0 });
    expect(v.gear).toBeGreaterThanOrEqual(5);
    expect(v.rpm).toBeGreaterThan(4000);
    expect(v.rpm).toBeLessThanOrEqual(SPORT_CAR.engine.limiterRpm);
  });

  it('brakes from 100 km/h in a realistic distance', () => {
    const v = new Vehicle(SPORT_CAR);
    accelerateTo(v, 100);
    const startX = v.pos.x;
    const startZ = v.pos.z;
    let t = 0;
    while (v.speed > 1 && t < 10) {
      v.step(DT, { throttle: 0, brake: 1, steer: 0, handbrake: 0 }, flat);
      t += DT;
    }
    const distance = Math.hypot(v.pos.x - startX, v.pos.z - startZ);
    expect(distance).toBeGreaterThan(24);
    expect(distance).toBeLessThan(55);
  });

  it('turns when steered and stays stable', () => {
    const v = new Vehicle(SPORT_CAR);
    accelerateTo(v, 60);
    const yaw0 = Math.atan2(v.forward.x, v.forward.z);
    drive(v, 2, { throttle: 0.35, brake: 0, steer: 1, handbrake: 0 });
    const yaw1 = Math.atan2(v.forward.x, v.forward.z);
    expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.3);
    expect(v.isFlipped).toBe(false);
    expect(Number.isFinite(v.pos.x)).toBe(true);
  });

  it('holds a steady corner without spinning out at moderate speed', () => {
    const v = new Vehicle(SPORT_CAR);
    accelerateTo(v, 80);
    // Hold a constant steering input for four seconds; the car should keep
    // turning rather than snap into a spin.
    let yawRateMax = 0;
    for (let i = 0; i < Math.round(4 / DT); i++) {
      v.step(DT, { throttle: 0.25, brake: 0, steer: 0.45, handbrake: 0 }, flat);
      yawRateMax = Math.max(yawRateMax, Math.abs(v.omega.y));
    }
    expect(v.speed).toBeGreaterThan(15);
    expect(yawRateMax).toBeLessThan(4);
    expect(v.isFlipped).toBe(false);
  });

  it('loses grip and slides off track when the surface is grass', () => {
    const v = new Vehicle(SPORT_CAR);
    accelerateTo(v, 90);
    const yaw0 = Math.atan2(v.forward.x, v.forward.z);
    const grass = () => ({ grip: 0.55, rollingResistance: 2400 });
    drive(v, 2.5, { throttle: 1, brake: 0, steer: 0.8, handbrake: 0 }, grass);
    const yaw1 = Math.atan2(v.forward.x, v.forward.z);
    expect(Math.abs(yaw1 - yaw0)).toBeLessThan(2.4);
    expect(v.speed).toBeLessThan(27);
  });

  it('reverses when the brake is held at a standstill', () => {
    const v = new Vehicle(SPORT_CAR);
    drive(v, 1.2, { throttle: 0, brake: 1, steer: 0, handbrake: 0 });
    expect(v.gear).toBe(-1);
    drive(v, 1.5, { throttle: 0.6, brake: 0, steer: 0, handbrake: 0 });
    const forward = v.forward;
    const along = v.vel.x * forward.x + v.vel.z * forward.z;
    expect(along).toBeLessThan(0);
  });

  it('never produces NaN under abusive input', () => {
    const v = new Vehicle(SPORT_CAR);
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 120 * 60; i++) {
      const input = {
        throttle: rand() > 0.4 ? 1 : 0,
        brake: rand() > 0.85 ? 1 : 0,
        steer: rand() * 2 - 1,
        handbrake: rand() > 0.97 ? 1 : 0
      };
      v.step(DT, input, flat);
      if (!Number.isFinite(v.pos.x) || !Number.isFinite(v.pos.y) || !Number.isFinite(v.pos.z)) {
        throw new Error(`state went non-finite at step ${i}`);
      }
    }
    expect(Number.isFinite(v.rpm)).toBe(true);
    expect(Number.isFinite(v.speed)).toBe(true);
  });
});
