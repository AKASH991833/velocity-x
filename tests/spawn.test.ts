import { describe, expect, it } from 'vitest';
import { Track, TRACK_POINTS } from '../src/game/track';

describe('grid spawn', () => {
  it('puts every car on the asphalt', () => {
    const track = new Track(TRACK_POINTS);
    for (let slot = 0; slot < 4; slot++) {
      const g = track.gridSlot(slot);
      const p = track.project(g.x, g.z);
      console.log('slot', slot, 'pos', g.x.toFixed(1), g.z.toFixed(1), 'lateral', p?.lateral.toFixed(2), 'halfWidth', track.halfWidth, 'yaw', g.yaw.toFixed(2));
      expect(p).not.toBeNull();
      expect(Math.abs(p!.lateral)).toBeLessThan(track.halfWidth - 1);
    }
  });
});
