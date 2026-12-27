import { describe, it } from 'vitest';
import { RaceSim } from '../src/game/race';
import { Track, TRACK_POINTS } from '../src/game/track';

const DT = 1 / 120;

describe('debug2', () => {
  it('measures AI cornering behaviour', () => {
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
    const hits = [0, 0, 0, 0];
    const worstLat = [0, 0, 0, 0];
    let minSpeed = 999;
    let maxSpeed = 0;
    const t0 = Date.now();
    let steps = 0;
    while (race.phase !== 'finished' && steps < 120 * 400) {
      race.step(DT);
      steps++;
      if (steps % 12 === 0) {
        race.cars.forEach((c, i) => {
          const p = track.project(c.vehicle.pos.x, c.vehicle.pos.z);
          if (!p) return;
          if (p.distance > track.halfWidth + 2.2) hits[i]++;
          worstLat[i] = Math.max(worstLat[i], p.distance);
        });
      }
    }
    console.log('phase', race.phase, 'time', race.time.toFixed(1), 'ms', Date.now() - t0);
    race.cars.forEach((c, i) => {
      console.log(
        c.setup.name,
        'laps', c.lapTimes.map((t) => t.toFixed(1)).join('/'),
        'best', c.bestLap?.toFixed(1),
        'hits', hits[i],
        'worstLat', worstLat[i].toFixed(1),
        'top', c.topSpeed.toFixed(0)
      );
    });
    // Where are the tightest corners and what does the profile think?
    let tightest = 0;
    let tightestIdx = 0;
    track.samples.forEach((s, i) => {
      if (Math.abs(s.curvature) > tightest) {
        tightest = Math.abs(s.curvature);
        tightestIdx = i;
      }
    });
    console.log('tightest radius', (1 / tightest).toFixed(1), 'm at s', track.samples[tightestIdx].s.toFixed(0),
      'profile speed', (track.targetSpeed[tightestIdx] * 3.6).toFixed(0), 'km/h');
    const speeds = Array.from(track.targetSpeed).map((v) => v * 3.6);
    console.log('profile min/max km/h', Math.min(...speeds).toFixed(0), Math.max(...speeds).toFixed(0));
  });
});
