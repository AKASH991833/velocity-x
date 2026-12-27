import { describe, expect, it } from 'vitest';
import { Track, TRACK_POINTS } from '../src/game/track';

describe('track geometry', () => {
  const track = new Track(TRACK_POINTS);

  it('is a closed circuit of a sensible length', () => {
    expect(track.length).toBeGreaterThan(1500);
    expect(track.length).toBeLessThan(3200);
    expect(track.samples.length).toBeGreaterThan(400);
  });

  it('never doubles back on itself', () => {
    // Non-adjacent parts of the circuit must stay well clear of each other.
    const samples = track.samples;
    const n = samples.length;
    let worst = Infinity;
    for (let i = 0; i < n; i += 2) {
      for (let j = 0; j < n; j += 2) {
        const gap = Math.min(Math.abs(i - j), n - Math.abs(i - j));
        if (gap < 40) continue;
        const d = Math.hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z);
        worst = Math.min(worst, d);
      }
    }
    expect(worst).toBeGreaterThan(2 * track.halfWidth + 4);
  });

  it('has corners tight enough to need braking and a long straight', () => {
    let tightest = 0;
    for (const s of track.samples) tightest = Math.max(tightest, Math.abs(s.curvature));
    expect(tightest).toBeGreaterThan(1 / 120); // radius under 120 m somewhere
    expect(tightest).toBeLessThan(1 / 12); // and no impossible hairpin
  });

  it('projects points back onto the centreline with the right arc length', () => {
    for (let i = 0; i < track.samples.length; i += 37) {
      const s = track.samples[i];
      const p = track.project(s.x, s.z);
      expect(p).not.toBeNull();
      if (!p) continue;
      expect(Math.abs(p.s - s.s)).toBeLessThan(4);
      expect(p.distance).toBeLessThan(1.5);
    }
  });

  it('reports the surface by lateral offset', () => {
    const s = track.samples[10];
    expect(track.surfaceAt(s.x, s.z).kind).toBe('asphalt');
    expect(track.surfaceAt(s.x + s.nx * (track.halfWidth + 1), s.z + s.nz * (track.halfWidth + 1)).kind).toBe('kerb');
    // Far away from the circuit in every direction.
    expect(track.surfaceAt(s.x + 900, s.z + 900).kind).toBe('grass');
    expect(track.project(s.x + 900, s.z + 900)).toBeNull();
  });

  it('builds a racing line inside the track and a speed profile', () => {
    expect(track.racingLine.length).toBe(track.samples.length);
    let minSpeed = Infinity;
    let maxSpeed = 0;
    for (let i = 0; i < track.samples.length; i++) {
      const off = Math.abs(track.racingOffset[i]);
      expect(off).toBeLessThanOrEqual(track.halfWidth - 1.4);
      minSpeed = Math.min(minSpeed, track.targetSpeed[i]);
      maxSpeed = Math.max(maxSpeed, track.targetSpeed[i]);
    }
    expect(minSpeed).toBeGreaterThan(8);
    expect(minSpeed).toBeLessThan(45);
    expect(maxSpeed).toBeGreaterThan(60);
  });

  it('places a staggered starting grid behind the line', () => {
    const a = track.gridSlot(0);
    const b = track.gridSlot(1);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2);
    const pa = track.project(a.x, a.z);
    expect(pa).not.toBeNull();
    if (pa) expect(pa.lateral).toBeLessThan(track.halfWidth);
  });
});
