import type { Point, Wall } from '@/shared/models/types';
import { junctions } from './topology';
import { add, same, scale, unit } from './vector';

/** A wall's footprint, extended at joined ends so corners close. */
export function wallOutline(wall: Wall, walls: Wall[]): Point[] {
  const u = unit(wall.start, wall.end);
  const half = wall.thickness / 2;
  const joined = junctions(wall, walls);
  const reach = (end: Point) => (joined.some((j) => same(j.point, end)) ? half : 0);
  const a = add(wall.start, scale(u, -reach(wall.start)));
  const b = add(wall.end, scale(u, reach(wall.end)));
  const n = { x: -u.y * half, y: u.x * half };
  return [add(a, n), add(b, n), add(b, scale(n, -1)), add(a, scale(n, -1))];
}
