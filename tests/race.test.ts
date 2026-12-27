import { describe, expect, it } from 'vitest';
import { RaceSim, formatTime } from '../src/game/race';
import { Track, TRACK_POINTS } from '../src/game/track';
import type { CarSetup } from '../src/game/race';

const DT = 1 / 120;

function allAI(): CarSetup[] {
  return [
    { id: 0, name: 'A', color: '#fff', isPlayer: false, skill: 0.99, laneBias: 0 },
    { id: 1, name: 'B', color: '#fff', isPlayer: false, skill: 0.97, laneBias: 0.6 },
    { id: 2, name: 'C', color: '#fff', isPlayer: false, skill: 0.95, laneBias: -0.6 },
    { id: 3, name: 'D', color: '#fff', isPlayer: false, skill: 0.93, laneBias: 0.2 }
  ];
}

describe('race simulation', () => {
  const track = new Track(TRACK_POINTS);

  it('counts down and then starts', () => {
    const race = new RaceSim(track, allAI());
    expect(race.phase).toBe('countdown');
    for (let i = 0; i < Math.round(4.2 / DT); i++) race.step(DT);
    expect(race.phase).toBe('racing');
  });

  it('runs a full three-lap race with AI drivers that stay on the track', () => {
    const race = new RaceSim(track, allAI());
    let steps = 0;
    const maxSteps = Math.round(420 / DT);
    let maxOffTrack = 0;
    while (race.phase !== 'finished' && steps < maxSteps) {
      race.step(DT);
      steps++;
      if (steps % 60 === 0) {
        for (const car of race.cars) {
          const proj = track.project(car.vehicle.pos.x, car.vehicle.pos.z);
          if (proj) maxOffTrack = Math.max(maxOffTrack, proj.distance);
        }
      }
    }
    expect(race.phase).toBe('finished');
    expect(race.time).toBeLessThan(400);

    for (const car of race.cars) {
      expect(car.finished).toBe(true);
      expect(car.lapTimes.length).toBeGreaterThanOrEqual(3);
      expect(car.bestLap).not.toBeNull();
      if (car.bestLap !== null) {
        expect(car.bestLap).toBeGreaterThan(40);
        expect(car.bestLap).toBeLessThan(180);
      }
      expect(car.topSpeed).toBeGreaterThan(120);
    }
    // Nobody should be spending the race out in the grass.
    expect(maxOffTrack).toBeLessThan(track.halfWidth + 12);
  });

  it('keeps the field in a realistic spread', () => {
    const race = new RaceSim(track, allAI());
    let steps = 0;
    while (race.phase !== 'finished' && steps < Math.round(420 / DT)) {
      race.step(DT);
      steps++;
    }
    const standings = race.standings();
    expect(standings.length).toBe(4);
    expect(standings[0].position).toBe(1);
    // When the leader takes the flag the rest of the field is still running,
    // so compare progress rather than finish times.
    expect(standings[0].finished).toBe(true);
    for (const car of standings) {
      expect(car.progress).toBeGreaterThan(1.6 * track.length);
    }
    const spread = standings[0].progress - standings[3].progress;
    expect(spread).toBeGreaterThan(0);
    expect(spread).toBeLessThan(2 * track.length);
  });

  it('formats lap times as m:ss.mmm', () => {
    expect(formatTime(83.456)).toBe('01:23.456');
    expect(formatTime(null)).toBe('--:--.---');
  });
});
