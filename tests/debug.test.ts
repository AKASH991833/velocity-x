import { describe, it } from 'vitest';
import { SPORT_CAR } from '../src/game/carSpec';
import { Vehicle } from '../src/game/vehicle';
import { RaceSim } from '../src/game/race';
import { Track, TRACK_POINTS } from '../src/game/track';

const DT = 1 / 120;
const flat = () => ({ grip: 1, rollingResistance: 0 });

describe('debug', () => {
  it('logs straight line behaviour', () => {
    const v = new Vehicle(SPORT_CAR);
    for (let i = 0; i < 120 * 2; i++) v.step(DT, { throttle: 0, brake: 0, steer: 0, handbrake: 0 }, flat);
    console.log('rest: speed', v.speed.toFixed(3), 'y', v.pos.y.toFixed(3), 'rpm', v.rpm.toFixed(0), 'gear', v.gear,
      'loads', v.wheels.map((w) => w.load.toFixed(0)).join(','),
      'comp', v.wheels.map((w) => w.compression.toFixed(3)).join(','));
    const v2 = new Vehicle(SPORT_CAR);
    for (let i = 0; i < 120 * 6; i++) v2.step(DT, { throttle: 1, brake: 0, steer: 0, handbrake: 0 }, flat);
    console.log('6s full throttle:', (v2.speed * 3.6).toFixed(1), 'km/h gear', v2.gear, 'rpm', v2.rpm.toFixed(0));
  });

  it('logs steering behaviour', () => {
    const v = new Vehicle(SPORT_CAR);
    let t = 0;
    while (v.speed < 60 / 3.6 && t < 20) {
      v.step(DT, { throttle: 1, brake: 0, steer: 0, handbrake: 0 }, flat);
      t += DT;
    }
    console.log('at speed', (v.speed * 3.6).toFixed(1));
    for (let i = 0; i < 120 * 3; i++) {
      v.step(DT, { throttle: 0.35, brake: 0, steer: 1, handbrake: 0 }, flat);
      if (i % 30 === 0) {
        const f = v.forward;
        console.log(
          't', (i * DT).toFixed(2),
          'yaw', Math.atan2(f.x, f.z).toFixed(3),
          'steerAngle', v.steerAngle.toFixed(3),
          'speed', (v.speed * 3.6).toFixed(1),
          'slip', v.wheels.map((w) => w.slipAngle.toFixed(2)).join(','),
          'loads', v.wheels.map((w) => w.load.toFixed(0)).join(','),
          'omegaY', v.omega.y.toFixed(2)
        );
      }
    }
  });

  it('logs race progress', () => {
    const track = new Track(TRACK_POINTS);
    const setups = [0, 1, 2, 3].map((i) => ({
      id: i,
      name: 'C' + i,
      color: '#fff',
      isPlayer: false,
      skill: 0.99 - i * 0.02,
      laneBias: 0
    }));
    const race = new RaceSim(track, setups);
    for (let s = 0; s < 120; s++) {
      for (let i = 0; i < 120; i++) race.step(DT);
      if (s % 10 === 0) {
        console.log(
          'race t', s,
          race.cars.map((c) => `p${c.position} prog${(c.progress / track.length).toFixed(2)} lap${c.lap} v${(c.vehicle.speed * 3.6).toFixed(0)}`).join(' | ')
        );
      }
    }
    console.log('track length', track.length.toFixed(0), 'phase', race.phase);
  });
});
