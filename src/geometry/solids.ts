import type { Opening, Point, Wall } from '@/shared/models/types';
import { wallLength } from './measure';

/** A box standing on a floor: a four-cornered footprint between two heights. */
export interface Prism {
  footprint: [Point, Point, Point, Point];
  base: number;
  top: number;
  /** Whether the start and end faces are exposed, as opposed to joining the next chunk. */
  caps: [boolean, boolean];
}

/**
 * Splits a wall into solid boxes around its openings: full-height piers, sills below
 * and lintels above. Long runs are cut into chunks of at most `maxChunk` so that simple
 * depth sorting can draw them in the right order. Full-height piers reaching a wall end
 * are extended by half the thickness so that walls meeting at a corner close it.
 */
export function wallPrisms(wall: Wall, openings: Opening[], maxChunk = Infinity): Prism[] {
  const total = wallLength(wall);
  if (total === 0) return [];
  const ux = (wall.end.x - wall.start.x) / total;
  const uy = (wall.end.y - wall.start.y) / total;
  const half = wall.thickness / 2;
  const prisms: Prism[] = [];

  const add = (start: number, finish: number, base: number, top: number) => {
    if (finish - start <= 0 || top - base <= 0) return;
    const fullHeight = base === 0 && top === wall.height;
    const from = fullHeight && start === 0 ? -half : start;
    const to = fullHeight && finish === total ? total + half : finish;
    const chunks = Number.isFinite(maxChunk) ? Math.ceil((to - from) / maxChunk) : 1;
    const step = (to - from) / chunks;
    for (let i = 0; i < chunks; i += 1) {
      const a = from + i * step;
      const b = a + step;
      const at = (d: number, side: number): Point => ({
        x: wall.start.x + ux * d - uy * side,
        y: wall.start.y + uy * d + ux * side,
      });
      prisms.push({
        footprint: [at(a, half), at(b, half), at(b, -half), at(a, -half)],
        base,
        top,
        caps: [i === 0, i === chunks - 1],
      });
    }
  };

  const sorted = openings.filter((o) => o.wallId === wall.id).sort((a, b) => a.offset - b.offset);
  let cursor = 0;
  for (const opening of sorted) {
    add(cursor, opening.offset, 0, wall.height);
    const end = opening.offset + opening.width;
    add(opening.offset, end, 0, Math.min(opening.sillHeight, wall.height));
    add(opening.offset, end, opening.sillHeight + opening.height, wall.height);
    cursor = end;
  }
  add(cursor, total, 0, wall.height);
  return prisms;
}
