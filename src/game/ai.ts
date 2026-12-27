import { clamp, dot, quatToYaw, wrapAngle } from './mathx';
import type { Track } from './track';
import type { DriverInput, Vehicle } from './vehicle';

export interface AIOpponent {
  pos: { x: number; z: number };
  speed: number;
  id: number;
}

/**
 * Computer driver: pure-pursuit steering along the track's racing line and
 * speed targets from the precomputed corner speed profile, with basic traffic
 * avoidance and a little personality.
 */
export class AIDriver {
  readonly skill: number;
  readonly laneBias: number;
  readonly caution: number;
  private wobblePhase: number;

  constructor(skill = 1, laneBias = 0, seed = 1) {
    this.skill = skill;
    this.laneBias = laneBias;
    this.caution = 0.93 + 0.05 * (((seed * 9301 + 49297) % 233280) / 233280);
    this.wobblePhase = (seed * 1.7) % (Math.PI * 2);
  }

  update(
    vehicle: Vehicle,
    track: Track,
    progress: number,
    time: number,
    others: AIOpponent[],
    trackIndex: number
  ): DriverInput {
    const speed = vehicle.speed;
    const fwd = vehicle.forward;
    const right = vehicle.right;

    // ---- Traffic --------------------------------------------------------
    let avoidOffset = 0;
    let trafficLift = 0;
    for (const o of others) {
      const ox = o.pos.x - vehicle.pos.x;
      const oz = o.pos.z - vehicle.pos.z;
      const ahead = ox * fwd.x + oz * fwd.z;
      if (ahead > 0.5 && ahead < 18) {
        const lateral = ox * right.x + oz * right.z;
        if (Math.abs(lateral) < 2.7) {
          avoidOffset = lateral >= 0 ? -2.8 : 2.8;
          trafficLift = Math.max(trafficLift, ahead < 10 ? 0.6 : 0.25);
        }
      }
    }

    // ---- Steering: pure pursuit plus lateral tracking of the racing line --
    const proj = track.projectNear(vehicle.pos.x, vehicle.pos.z, trackIndex);
    const desiredOffset = track.racingOffset[proj.index] + this.laneBias;
    const lateralError = proj.lateral - desiredOffset;

    const lookahead = clamp(6.5 + speed * 0.55, 9, 34);
    const aimS = progress + lookahead;
    const aimPoint = track.racingPointAt(aimS);
    const aimSample = track.sampleAt(aimS);
    const laneShift = avoidOffset + this.laneBias + Math.sin(time * 0.6 + this.wobblePhase) * 0.25;
    const targetX = aimPoint.x + aimSample.nx * laneShift;
    const targetZ = aimPoint.z + aimSample.nz * laneShift;

    const toX = targetX - vehicle.pos.x;
    const toZ = targetZ - vehicle.pos.z;
    const localForward = toX * fwd.x + toZ * fwd.z;
    const localRight = toX * right.x + toZ * right.z;
    const alpha = Math.atan2(localRight, Math.max(localForward, 0.1));
    const wheelbase = vehicle.spec.wheelbase;
    const delta = Math.atan2(2 * wheelbase * Math.sin(alpha), lookahead);

    const maxSteer = vehicle.spec.steering.maxAngleLowSpeed +
      (vehicle.spec.steering.maxAngleHighSpeed - vehicle.spec.steering.maxAngleLowSpeed) *
        clamp(speed / vehicle.spec.steering.speedFalloff, 0, 1);
    let steer = delta / Math.max(maxSteer, 0.02);
    // Only pull back when the car is properly wide of the line; a tight
    // tracker fights the pure-pursuit term and scrubs speed.
    const wide = Math.abs(lateralError) - 2.4;
    if (wide > 0) steer -= Math.sign(lateralError) * Math.min(wide * 0.08, 0.35);
    steer = clamp(steer, -1, 1);

    // A little counter-steer if the car is already sliding.
    const slipYaw = Math.atan2(vehicle.vel.x, vehicle.vel.z);
    const headingYaw = quatToYaw(vehicle.quat);
    const slide = wrapAngle(slipYaw - headingYaw);
    steer = clamp(steer - slide * 0.35, -1, 1);

    // ---- Speed ----------------------------------------------------------
    const aheadIndex = trackIndex + Math.max(2, Math.round(speed * 0.4));
    const brakeDistanceIndex = trackIndex + Math.max(4, Math.round((speed * speed) / (2 * 11) / track.spacing));
    let targetSpeed = track.targetSpeedAt(aheadIndex);
    for (let k = trackIndex; k < brakeDistanceIndex; k += 2) {
      targetSpeed = Math.min(targetSpeed, track.targetSpeedAt(k));
    }
    targetSpeed *= this.skill * this.caution;

    let throttle = 0;
    let brake = 0;
    const error = targetSpeed - speed;
    if (error > 0.8) throttle = clamp(0.35 + error * 0.5, 0, 1);
    else if (error < -0.8) brake = clamp(-error * 0.22, 0, 1);
    else throttle = clamp(0.3 + error * 0.15, 0, 1);
    throttle *= 1 - trafficLift;
    if (trafficLift > 0) brake = Math.max(brake, trafficLift * 0.4);

    // Running wide: ease off and let the steering bring it back.
    const edge = proj.width / 2 - 1.0;
    if (Math.abs(lateralError) > edge) {
      throttle *= 0.5;
      brake = Math.max(brake, 0.12);
    }

    return { throttle, brake, steer, handbrake: 0, nos: 0 };
  }
}
