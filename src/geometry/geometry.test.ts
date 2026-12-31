import { describe, expect, it } from 'vitest';
import type { Opening, Wall } from '@/shared/models/types';
import { polygonArea, wallLength } from './measure';
import { createProjection } from './projection';
import { wallPrisms } from './solids';

const wall: Wall = {
  id: 'w',
  floorId: 'f',
  openingIds: [],
  start: { x: 0, y: 0 },
  end: { x: 3000, y: 0 },
  thickness: 100,
  height: 2400,
};

const window: Opening = {
  id: 'o',
  wallId: 'w',
  offset: 1000,
  width: 1000,
  height: 1200,
  sillHeight: 900,
  kind: 'window',
  style: 'fixed',
};

describe('geometry', () => {
  it('measures walls and polygons', () => {
    expect(wallLength(wall)).toBe(3000);
    const square = [
      { x: 0, y: 0 },
      { x: 2000, y: 0 },
      { x: 2000, y: 2000 },
      { x: 0, y: 2000 },
    ];
    expect(polygonArea(square)).toBe(4_000_000);
    expect(polygonArea([...square].reverse())).toBe(4_000_000);
  });

  it('builds piers, a sill and a lintel around a window', () => {
    expect(wallPrisms(wall, [window]).map((p) => [p.footprint[0].x, p.base, p.top])).toEqual([
      [-50, 0, 2400],
      [1000, 0, 900],
      [1000, 2100, 2400],
      [2000, 0, 2400],
    ]);
  });

  it('cuts long runs into chunks and ignores zero-length walls', () => {
    expect(wallPrisms(wall, [], 1100).map((p) => p.caps)).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
    expect(wallPrisms({ ...wall, end: wall.start }, [])).toEqual([]);
  });

  it('is a true plan view when not lifted', () => {
    const project = createProjection(0, { x: 0, y: 0 });
    expect(project({ x: 100, y: 200 }, 2400)).toMatchObject({ x: 100, y: 200 });
  });
});
