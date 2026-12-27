import type { Vec3 } from './mathx';

export interface TorquePoint {
  rpm: number;
  torque: number;
}

export interface WheelSpec {
  /** Position of the suspension mount in body space (x right, y up, z forward). */
  mount: Vec3;
  /** Radius of the tyre, metres. */
  radius: number;
  /** Suspension length when fully extended, metres. */
  restLength: number;
  /** Maximum usable compression, metres. */
  maxTravel: number;
  /** Spring rate, N/m. */
  spring: number;
  /** Damping when compressing, N*s/m. */
  bumpDamping: number;
  /** Damping when extending, N*s/m. */
  reboundDamping: number;
  /** Brake torque share, 0..1 (front and rear each sum to 1). */
  brakeBias: number;
  /** 1 when the wheel is driven, 0 when it only rolls. */
  driven: number;
  /** 1 when the wheel steers, 0 otherwise. */
  steered: number;
  /** Rotational inertia of wheel + hub, kg*m^2. */
  inertia: number;
}

export interface CarSpec {
  id: string;
  name: string;
  mass: number;
  /** Height of the centre of gravity above the ground, metres. */
  cgHeight: number;
  /** Inertia about body x (pitch), y (yaw), z (roll), kg*m^2. */
  inertia: Vec3;
  wheelbase: number;
  trackWidth: number;
  wheels: WheelSpec[];
  engine: {
    idleRpm: number;
    redlineRpm: number;
    limiterRpm: number;
    torqueCurve: TorquePoint[];
    engineBraking: number;
    /** Torque lost to the driveline when the clutch slips at standstill, 0..1. */
    launchSlipFactor: number;
  };
  gearbox: {
    /** Forward ratios, index 0 is first gear. Reverse is handled separately. */
    ratios: number[];
    reverseRatio: number;
    finalDrive: number;
    efficiency: number;
    upshiftRpm: number;
    downshiftRpm: number;
    shiftTime: number;
  };
  tyre: {
    /** Peak friction coefficient on asphalt. */
    mu: number;
    /** Longitudinal magic formula shape. */
    longB: number;
    longC: number;
    /** Lateral magic formula shape. */
    latB: number;
    latC: number;
    /** Load sensitivity: mu falls as vertical load rises. */
    loadSensitivity: number;
    /** Reference load for load sensitivity, N. */
    referenceLoad: number;
  };
  aero: {
    /** Drag area, Cd*A in m^2. */
    dragArea: number;
    /** Downforce area, Cl*A in m^2 (negative lift). */
    downforceArea: number;
  };
  brakes: {
    maxTorque: number;
    handbrakeShare: number;
  };
  steering: {
    maxAngleLowSpeed: number;
    maxAngleHighSpeed: number;
    /** Speed (m/s) at which the high speed limit is reached. */
    speedFalloff: number;
    rate: number;
  };
  /** Anti-roll bar stiffness, N/m of compression difference across an axle. */
  antiRoll: number;
}

const R = 0.345;
const WB = 2.66;
const TRACK = 1.6;
const HALF_WB = WB / 2;

export const SPORT_CAR: CarSpec = {
  id: 'vx-gt',
  name: 'VX-GT',
  mass: 1380,
  cgHeight: 0.46,
  inertia: { x: 2290, y: 2360, z: 640 },
  wheelbase: WB,
  trackWidth: TRACK,
  wheels: [
    // Front left
    {
      mount: { x: -TRACK / 2, y: 0.02, z: HALF_WB },
      radius: R,
      restLength: 0.2,
      maxTravel: 0.17,
      spring: 57500,
      bumpDamping: 5200,
      reboundDamping: 7400,
      brakeBias: 0.3,
      driven: 0,
      steered: 1,
      inertia: 1.15
    },
    // Front right
    {
      mount: { x: TRACK / 2, y: 0.02, z: HALF_WB },
      radius: R,
      restLength: 0.2,
      maxTravel: 0.17,
      spring: 57500,
      bumpDamping: 5200,
      reboundDamping: 7400,
      brakeBias: 0.3,
      driven: 0,
      steered: 1,
      inertia: 1.15
    },
    // Rear left
    {
      mount: { x: -TRACK / 2, y: 0.04, z: -HALF_WB },
      radius: R + 0.015,
      restLength: 0.2,
      maxTravel: 0.17,
      spring: 62000,
      bumpDamping: 5600,
      reboundDamping: 8000,
      brakeBias: 0.2,
      driven: 1,
      steered: 0,
      inertia: 1.25
    },
    // Rear right
    {
      mount: { x: TRACK / 2, y: 0.04, z: -HALF_WB },
      radius: R + 0.015,
      restLength: 0.2,
      maxTravel: 0.17,
      spring: 62000,
      bumpDamping: 5600,
      reboundDamping: 8000,
      brakeBias: 0.2,
      driven: 1,
      steered: 0,
      inertia: 1.25
    }
  ],
  engine: {
    idleRpm: 950,
    redlineRpm: 7600,
    limiterRpm: 7900,
    torqueCurve: [
      { rpm: 800, torque: 200 },
      { rpm: 1500, torque: 290 },
      { rpm: 2500, torque: 355 },
      { rpm: 3500, torque: 395 },
      { rpm: 4500, torque: 420 },
      { rpm: 5200, torque: 428 },
      { rpm: 6000, torque: 415 },
      { rpm: 6800, torque: 388 },
      { rpm: 7400, torque: 350 },
      { rpm: 7900, torque: 300 }
    ],
    engineBraking: 0.055,
    launchSlipFactor: 0.55
  },
  gearbox: {
    ratios: [3.42, 2.14, 1.56, 1.22, 0.99, 0.82],
    reverseRatio: 3.1,
    finalDrive: 3.68,
    efficiency: 0.92,
    upshiftRpm: 7150,
    downshiftRpm: 2650,
    shiftTime: 0.16
  },
  tyre: {
    mu: 1.42,
    longB: 11,
    longC: 1.62,
    latB: 8.6,
    latC: 1.42,
    loadSensitivity: 0.00016,
    referenceLoad: 4200
  },
  aero: {
    dragArea: 0.92,
    downforceArea: 1.35
  },
  brakes: {
    maxTorque: 6200,
    handbrakeShare: 0.65
  },
  steering: {
    maxAngleLowSpeed: 0.52,
    maxAngleHighSpeed: 0.085,
    speedFalloff: 62,
    rate: 4.2
  },
  antiRoll: 14000
};
