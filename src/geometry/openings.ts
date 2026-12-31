/** Where doors and windows may sit along their host walls. */
import type { Floor, Opening, Wall } from '@/shared/models/types';
import { wallLength } from './measure';
import { junctions } from './topology';

type Interval = [number, number];

/** Stretches of a wall taken by other openings or by walls joining it. */
function blocked(floor: Floor, wall: Wall, ignoreId?: string): Interval[] {
  const taken: Interval[] = floor.openings
    .filter((o) => o.wallId === wall.id && o.id !== ignoreId)
    .map((o) => [o.offset, o.offset + o.width]);
  for (const { distance, other } of junctions(wall, floor.walls)) {
    taken.push([distance - other.thickness / 2, distance + other.thickness / 2]);
  }
  return taken;
}

const SLACK = 0.001;

export function openingError(floor: Floor, opening: Opening): string | null {
  const wall = floor.walls.find((w) => w.id === opening.wallId);
  if (!wall) return 'A door or window needs a wall to sit in.';
  if (opening.width <= 0 || opening.height <= 0) return 'Width and height must be above zero.';
  const end = opening.offset + opening.width;
  if (opening.offset < -SLACK || end > wallLength(wall) + SLACK) {
    return 'It doesn’t fit within the wall.';
  }
  if (opening.sillHeight < 0 || opening.sillHeight + opening.height > wall.height + SLACK) {
    return 'It is taller than the wall allows.';
  }
  const clash = blocked(floor, wall, opening.id).some(
    ([from, to]) => opening.offset < to - SLACK && end > from + SLACK,
  );
  return clash ? 'It overlaps another opening or a joining wall.' : null;
}

/** The valid offset nearest to `wanted`, or null when the wall has no room. */
export function nearestFit(
  floor: Floor,
  wall: Wall,
  width: number,
  wanted: number,
  ignoreId?: string,
): number | null {
  const max = wallLength(wall) - width;
  if (max < -SLACK) return null;
  const taken = blocked(floor, wall, ignoreId);
  const candidates = [wanted, 0, max, ...taken.flatMap(([from, to]) => [from - width, to])]
    .map((c) => Math.max(0, Math.min(max, c)))
    .filter((c) => taken.every(([from, to]) => c >= to - SLACK || c + width <= from + SLACK));
  if (candidates.length === 0) return null;
  return candidates.reduce((best, c) =>
    Math.abs(c - wanted) < Math.abs(best - wanted) ? c : best,
  );
}
