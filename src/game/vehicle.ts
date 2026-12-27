import type { CarSpec, WheelSpec } from './carSpec';
import {
  add,
  approach,
  clamp,
  cross,
  dot,
  integrateQuat,
  len,
  lerp,
  norm,
  quatRotate,
  scale,
  sub,
  v3,
  type Quat,
  type Vec3
} from './mathx';

export interface DriverInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: number;
  /** Nitrous: 0 or 1. Adds torque while the bottle lasts. */
  nos?: number;
}

export const NEUTRAL_INPUT: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nos: 0 };

export interface SurfaceSample {
  /** Friction multiplier: 1 on asphalt, lower on grass and kerbs. */
  grip: number;
  /** Extra rolling resistance in newtons. */
  rollingResistance: number;
}

export const ASPHALT: SurfaceSample = { grip: 1, rollingResistance: 0 };

export interface WheelState {
  contact: boolean;
  compression: number;
  prevCompression: number;
  load: number;
  spin: number;
  slipAngle: number;
  slipRatio: number;
  worldPos: Vec3;
  groundVelocity: number;
  surfaceGrip: number;
  /** True when the tyre is sliding well past its peak grip. */
  sliding: boolean;
}

/** Simplified Pacejka magic formula, normalised to a peak of about 1. */
function magic(x: number, B: number, C: number, E = 0.96): number {
  const bx = B * x;
  return Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx))));
}

export function torqueAtRpm(spec: CarSpec, rpm: number): number {
  const curve = spec.engine.torqueCurve;
  if (rpm <= curve[0].rpm) return curve[0].torque;
  const last = curve[curve.length - 1];
  if (rpm >= last.rpm) return last.torque;
  for (let i = 1; i < curve.length; i++) {
    if (rpm <= curve[i].rpm) {
      const a = curve[i - 1];
      const b = curve[i];
      const t = (rpm - a.rpm) / (b.rpm - a.rpm);
      return a.torque + (b.torque - a.torque) * t;
    }
  }
  return last.torque;
}

export interface VehicleSnapshot {
  pos: Vec3;
  quat: Quat;
}

export class Vehicle {
  readonly spec: CarSpec;

  pos: Vec3 = v3(0, 0.46, 0);
  quat: Quat = { x: 0, y: 0, z: 0, w: 1 };
  vel: Vec3 = v3();
  /** World-space angular velocity, rad/s. */
  omega: Vec3 = v3();

  prevPos: Vec3 = v3(0, 0.46, 0);
  prevQuat: Quat = { x: 0, y: 0, z: 0, w: 1 };

  wheels: WheelState[];
  wheelSpecs: WheelSpec[];

  gear = 1;
  rpm = 950;
  shiftTimer = 0;
  steerAngle = 0;
  throttle = 0;
  brake = 0;
  handbrake = 0;
  reverseHold = 0;
  nos = 1;
  nosActive = false;
  private brakeReleased = true;
  gearShiftedAt = 0;

  /** Distance driven since the simulation started, metres (for diagnostics). */
  odometer = 0;

  constructor(spec: CarSpec) {
    this.spec = spec;
    this.wheelSpecs = spec.wheels;
    this.wheels = spec.wheels.map(() => ({
      contact: true,
      compression: 0.06,
      prevCompression: 0.06,
      load: 0,
      spin: 0,
      slipAngle: 0,
      slipRatio: 0,
      worldPos: v3(),
      groundVelocity: 0,
      surfaceGrip: 1,
      sliding: false
    }));
    this.rpm = spec.engine.idleRpm;
    this.settle();
  }

  reset(pos: Vec3, yaw: number): void {
    this.pos = { ...pos };
    this.prevPos = { ...pos };
    this.quat = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    this.prevQuat = { ...this.quat };
    this.vel = v3();
    this.omega = v3();
    this.gear = 1;
    this.rpm = this.spec.engine.idleRpm;
    this.shiftTimer = 0;
    this.steerAngle = 0;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = 0;
    this.odometer = 0;
    for (const w of this.wheels) {
      w.spin = 0;
      w.compression = 0.06;
      w.prevCompression = 0.06;
      w.load = 0;
    }
    this.settle();
  }

  /** Push the body down until the springs carry its weight, so it does not drop in at spawn. */
  private settle(): void {
    const g = 9.81;
    const spec = this.spec;
    let total = 0;
    for (const s of this.wheelSpecs) total += s.spring;
    const sag = (spec.mass * g) / total;
    this.pos.y = spec.cgHeight - sag + 0.03;
    this.prevPos.y = this.pos.y;
    for (const w of this.wheels) {
      w.compression = sag;
      w.prevCompression = sag;
    }
  }

  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  get speedKmh(): number {
    return this.speed * 3.6;
  }

  get forward(): Vec3 {
    return quatRotate(this.quat, v3(0, 0, 1));
  }

  get up(): Vec3 {
    return quatRotate(this.quat, v3(0, 1, 0));
  }

  get right(): Vec3 {
    return quatRotate(this.quat, v3(1, 0, 0));
  }

  get isFlipped(): boolean {
    return this.up.y < 0.35;
  }

  get gearLabel(): string {
    if (this.gear < 0) return 'R';
    if (this.speed < 0.4 && this.throttle < 0.02) return 'N';
    return String(this.gear);
  }

  getRpmFraction(): number {
    const s = this.spec.engine;
    return clamp((this.rpm - s.idleRpm) / (s.redlineRpm - s.idleRpm), 0, 1.05);
  }

  /** Advance the simulation by one fixed step. */
  step(dt: number, input: DriverInput, surfaceAt: (x: number, z: number) => SurfaceSample): void {
    const spec = this.spec;
    this.prevPos = { ...this.pos };
    this.prevQuat = { ...this.quat };

    this.throttle = clamp(input.throttle, 0, 1);
    this.brake = clamp(input.brake, 0, 1);
    this.handbrake = clamp(input.handbrake, 0, 1);
    const steerInput = clamp(input.steer, -1, 1);

    // Nitrous: a 3 second bottle that refills over 18 seconds.
    const wantNos = (input.nos ?? 0) > 0.5 && this.throttle > 0.2;
    this.nosActive = wantNos && this.nos > 0.01;
    if (this.nosActive) this.nos = Math.max(0, this.nos - dt / 3);
    else this.nos = Math.min(1, this.nos + dt / 18);

    const q = this.quat;
    const right = quatRotate(q, v3(1, 0, 0));
    const up = quatRotate(q, v3(0, 1, 0));
    const fwd = quatRotate(q, v3(0, 0, 1));
    const planarSpeed = this.speed;

    // ---- Steering -------------------------------------------------------
    const speedT = clamp(planarSpeed / spec.steering.speedFalloff, 0, 1);
    const maxSteer = lerp(spec.steering.maxAngleLowSpeed, spec.steering.maxAngleHighSpeed, speedT);
    const steerTarget = steerInput * maxSteer;
    this.steerAngle = approach(this.steerAngle, steerTarget, spec.steering.rate * dt);

    // ---- Drivetrain -----------------------------------------------------
    const drivenWheels: number[] = [];
    for (let i = 0; i < this.wheelSpecs.length; i++) if (this.wheelSpecs[i].driven > 0) drivenWheels.push(i);
    let avgSpin = 0;
    for (const i of drivenWheels) avgSpin += this.wheels[i].spin;
    avgSpin /= Math.max(1, drivenWheels.length);

    const gearRatio = (this.gear < 0 ? -spec.gearbox.reverseRatio : spec.gearbox.ratios[this.gear - 1]) * spec.gearbox.finalDrive;
    const wheelRpm = (avgSpin * gearRatio * 60) / (2 * Math.PI);
    const clutchSlip = clamp(1 - planarSpeed / 6.5, 0, 1);
    const rpmTarget = Math.max(wheelRpm, spec.engine.idleRpm + this.throttle * 2800 * clutchSlip);
    const rpmRate = rpmTarget > this.rpm ? 12000 : 7000;
    this.rpm = approach(this.rpm, clamp(rpmTarget, spec.engine.idleRpm, spec.engine.limiterRpm), rpmRate * dt);
    this.rpm = clamp(this.rpm, spec.engine.idleRpm, spec.engine.limiterRpm);

    if (this.shiftTimer > 0) this.shiftTimer -= dt;

    if (this.brake < 0.1) this.brakeReleased = true;

    if (this.gear < 0) {
      // Leaving reverse: release the brake, then hold it again at a standstill.
      if (this.brake > 0.55 && planarSpeed < 0.6 && this.throttle < 0.05 && this.brakeReleased) {
        this.reverseHold += dt;
        if (this.reverseHold > 0.45) {
          this.gear = 1;
          this.shiftTimer = 0.2;
          this.reverseHold = 0;
          this.brakeReleased = false;
        }
      } else {
        this.reverseHold = 0;
      }
    } else if (this.brake > 0.55 && planarSpeed < 0.6 && this.throttle < 0.05) {
      // Enter reverse from a standstill.
      this.reverseHold += dt;
      if (this.reverseHold > 0.45) {
        this.gear = -1;
        this.reverseHold = 0;
        this.shiftTimer = 0.2;
        this.brakeReleased = false;
      }
    } else {
      this.reverseHold = 0;
    }

    if (this.shiftTimer <= 0 && this.gear > 0) {
      if (this.throttle > 0.15 && this.rpm > spec.gearbox.upshiftRpm && this.gear < spec.gearbox.ratios.length) {
        this.gear++;
        this.shiftTimer = spec.gearbox.shiftTime;
      } else if (this.gear > 1 && this.rpm < spec.gearbox.downshiftRpm && planarSpeed > 3) {
        this.gear--;
        this.shiftTimer = spec.gearbox.shiftTime;
      }
    }

    let engineTorque = torqueAtRpm(spec, this.rpm) * this.throttle;
    if (this.throttle < 0.03) {
      engineTorque = -(torqueAtRpm(spec, this.rpm) * 0.12 + 12) * clamp((this.rpm - spec.engine.idleRpm) / 1200, 0, 1);
    }
    if (this.nosActive) engineTorque *= 1.34;
    if (this.rpm > spec.engine.redlineRpm) engineTorque *= 0.15;
    if (this.shiftTimer > 0) engineTorque = 0;

    const axleTorque = engineTorque * gearRatio * spec.gearbox.efficiency;
    const driveTorquePerWheel = axleTorque / Math.max(1, drivenWheels.length);

    // ---- Forces ---------------------------------------------------------
    let force = v3();
    let torque = v3();

    const brakeTorqueAt = (i: number): number => {
      const s = this.wheelSpecs[i];
      let t = this.brake * s.brakeBias * spec.brakes.maxTorque;
      if (this.handbrake > 0 && s.steered === 0) t += this.handbrake * spec.brakes.handbrakeShare * spec.brakes.maxTorque;
      return t;
    };

    // Anti-roll bar coupling per axle.
    const arb = [0, 0, 0, 0];
    for (const [a, b] of [
      [0, 1],
      [2, 3]
    ]) {
      const delta = (this.wheels[a].compression - this.wheels[b].compression) * spec.antiRoll;
      arb[a] -= delta;
      arb[b] += delta;
    }

    let anyContact = false;
    for (let i = 0; i < this.wheelSpecs.length; i++) {
      const ws = this.wheels[i];
      const s = this.wheelSpecs[i];
      const mountWorld = add(this.pos, quatRotate(q, s.mount));
      const upY = Math.max(up.y, 0.35);
      const dGround = mountWorld.y / upY;
      const reach = s.restLength + s.radius;

      let compression = 0;
      let contact = false;
      if (dGround > 0 && dGround <= reach + 0.02) {
        compression = clamp(reach - dGround, 0, s.maxTravel + 0.04);
        contact = compression > 0.002;
      }

      const compRate = (compression - ws.prevCompression) / Math.max(dt, 1e-5);
      ws.prevCompression = compression;
      ws.compression = compression;

      let springForce = s.spring * compression;
      if (compression > s.maxTravel * 0.82) {
        springForce += (compression - s.maxTravel * 0.82) * 220000;
      }
      const dampForce = compRate > 0 ? s.bumpDamping * compRate : s.reboundDamping * compRate;
      let suspensionForce = contact ? Math.max(0, springForce + dampForce + arb[i]) : 0;

      const contactPoint = sub(mountWorld, scale(up, dGround));
      ws.worldPos = contactPoint;

      if (!contact || suspensionForce <= 0) {
        ws.contact = false;
        ws.load = 0;
        ws.slipAngle = 0;
        ws.slipRatio = 0;
        ws.sliding = false;
        // Free wheel: it keeps spinning and slowly slows down.
        const freeTorque = s.driven > 0 ? driveTorquePerWheel : 0;
        ws.spin += (freeTorque / s.inertia) * dt;
        ws.spin *= 1 - 0.8 * dt;
        continue;
      }

      anyContact = true;
      const r = sub(contactPoint, this.pos);
      const vContact = add(this.vel, cross(this.omega, r));

      const fwdG = norm(sub(fwd, scale(up, dot(fwd, up))));
      const rightG = norm(sub(right, scale(up, dot(right, up))));
      // Steered wheels work in their own frame: this is what generates the
      // lateral force that yaws the car.
      const steer = s.steered ? this.steerAngle : 0;
      const cosS = Math.cos(steer);
      const sinS = Math.sin(steer);
      const wFwd = norm(add(scale(fwdG, cosS), scale(rightG, sinS)));
      const wRight = norm(sub(scale(rightG, cosS), scale(fwdG, sinS)));
      const vLong = dot(vContact, wFwd);
      const vLat = dot(vContact, wRight);

      const surf = surfaceAt(contactPoint.x, contactPoint.z);
      const loadSens = clamp(1 - spec.tyre.loadSensitivity * (suspensionForce - spec.tyre.referenceLoad), 0.62, 1.18);
      const mu = spec.tyre.mu * surf.grip * loadSens;
      const gripLimit = mu * suspensionForce;

      const slipAngle = Math.atan2(vLat, Math.max(Math.abs(vLong), 2.2));
      let fy = -gripLimit * magic(slipAngle, spec.tyre.latB, spec.tyre.latC);

      const slipRatio = (ws.spin * s.radius - vLong) / Math.max(Math.abs(vLong), 2.5);
      let fx = gripLimit * magic(slipRatio, spec.tyre.longB, spec.tyre.longC);

      // Combined slip: the friction circle caps the total force.
      const mag = Math.hypot(fx, fy);
      if (mag > gripLimit && mag > 1e-3) {
        const k = gripLimit / mag;
        fx *= k;
        fy *= k;
      }

      // Rolling resistance and off-track drag.
      const rollDir = Math.abs(vLong) > 0.05 ? Math.sign(vLong) : 0;
      fx -= rollDir * (0.012 * suspensionForce + surf.rollingResistance);

      // Stationary hold: without this the car creeps on its idle and settles.
      if (this.throttle < 0.02 && Math.abs(vLong) < 0.9 && this.brake < 0.05) {
        fx -= Math.sign(vLong || 1) * Math.min(Math.abs(vLong) * 900, 600);
      }

      ws.contact = true;
      ws.load = suspensionForce;
      ws.slipAngle = slipAngle;
      ws.slipRatio = slipRatio;
      ws.surfaceGrip = surf.grip;
      ws.sliding = Math.abs(slipAngle) > 0.3 || Math.abs(slipRatio) > 0.28;
      ws.groundVelocity = vLong;

      // Wheel spin: drive torque, braking and the reaction from the contact patch.
      const driveTorque = s.driven > 0 ? driveTorquePerWheel : 0;
      let spin = ws.spin + ((driveTorque - fx * s.radius) / s.inertia) * dt;
      const brakeTorque = brakeTorqueAt(i);
      if (brakeTorque > 0) {
        const brakeDelta = (brakeTorque * dt) / s.inertia;
        if (Math.abs(spin) <= brakeDelta) spin = 0;
        else spin -= Math.sign(spin) * brakeDelta;
      }
      ws.spin = clamp(spin, -400, 400);

      const wheelForce = add(add(scale(wFwd, fx), scale(wRight, fy)), scale(up, suspensionForce));
      force = add(force, wheelForce);
      torque = add(torque, cross(r, wheelForce));
    }

    // ---- Aero and gravity ----------------------------------------------
    const vSq = planarSpeed * planarSpeed;
    if (planarSpeed > 0.5) {
      const drag = 0.5 * 1.225 * spec.aero.dragArea * vSq;
      force = add(force, scale(norm(v3(this.vel.x, 0, this.vel.z)), -drag));
    }
    const downforce = 0.5 * 1.225 * spec.aero.downforceArea * vSq;
    force = add(force, scale(up, -downforce));
    force.y -= spec.mass * 9.81;

    // ---- Integrate ------------------------------------------------------
    this.vel = add(this.vel, scale(force, dt / spec.mass));
    this.pos = add(this.pos, scale(this.vel, dt));
    this.odometer += planarSpeed * dt;

    const inv = v3(1 / spec.inertia.x, 1 / spec.inertia.y, 1 / spec.inertia.z);
    const torqueBody = quatRotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, torque);
    const alphaBody = v3(torqueBody.x * inv.x, torqueBody.y * inv.y, torqueBody.z * inv.z);
    const alphaWorld = quatRotate(q, alphaBody);
    this.omega = add(this.omega, scale(alphaWorld, dt));
    const damp = Math.exp(-1.1 * dt);
    this.omega = scale(this.omega, damp);
    this.quat = integrateQuat(this.quat, this.omega, dt);

    // Keep the chassis out of the ground if it rolls over or lands hard.
    if (this.pos.y < 0.32) {
      this.pos.y = 0.32;
      if (this.vel.y < 0) this.vel.y = 0;
    }

    // Kill the last flicker of motion when parked.
    if (!anyContact) {
      this.vel = scale(this.vel, 1 - 0.2 * dt);
    }
    if (planarSpeed < 0.12 && this.throttle < 0.02 && this.brake > 0.2) {
      this.vel.x *= 0.7;
      this.vel.z *= 0.7;
    }
  }

  /** Interpolated transform for rendering between fixed physics steps. */
  renderTransform(alpha: number): VehicleSnapshot {
    const t = clamp(alpha, 0, 1);
    return {
      pos: {
        x: lerp(this.prevPos.x, this.pos.x, t),
        y: lerp(this.prevPos.y, this.pos.y, t),
        z: lerp(this.prevPos.z, this.pos.z, t)
      },
      quat: {
        x: lerp(this.prevQuat.x, this.quat.x, t),
        y: lerp(this.prevQuat.y, this.quat.y, t),
        z: lerp(this.prevQuat.z, this.quat.z, t),
        w: lerp(this.prevQuat.w, this.quat.w, t)
      }
    };
  }

  /** Wheel contact points in world space, used by the renderer and for dust effects. */
  wheelWorldPositions(): Vec3[] {
    return this.wheels.map((w) => w.worldPos);
  }

  get bodySpeed(): number {
    return len(this.vel);
  }
}
