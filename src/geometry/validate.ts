/** Problems worth telling the person about. Operations prevent most; imports may not. */
import type { Floor, Point } from '@/shared/models/types';
import { wallLength } from './measure';
import { openingError } from './openings';
import { isSimplePolygon, pointInPolygon } from './polygon';
import { stairLayout } from './stairs';
import { junctions } from './topology';
import { cross, dot, EPS, same, sub, unit } from './vector';

export interface Issue {
  severity: 'error' | 'warning';
  message: string;
  ids: string[];
}

export function validateFloor(floor: Floor): Issue[] {
  const issues: Issue[] = [];
  const report = (severity: Issue['severity'], message: string, ...ids: string[]) =>
    issues.push({ severity, message, ids });

  floor.walls.forEach((wall, i) => {
    if (wallLength(wall) < EPS) return report('error', 'A wall has no length.', wall.id);
    const joined = junctions(wall, floor.walls);
    const loose = [wall.start, wall.end].filter((end) => !joined.some((j) => same(j.point, end)));
    if (loose.length === 2 && joined.length === 0) {
      report('warning', 'A wall isn’t connected to anything.', wall.id);
    } else if (loose.length > 0) {
      report('warning', 'A wall has an open end.', wall.id);
    }
    const u = unit(wall.start, wall.end);
    for (const other of floor.walls.slice(i + 1)) {
      const collinear =
        Math.abs(cross(u, sub(other.start, wall.start))) <= EPS &&
        Math.abs(cross(u, sub(other.end, wall.start))) <= EPS;
      if (!collinear) continue;
      const [a, b] = [dot(u, sub(other.start, wall.start)), dot(u, sub(other.end, wall.start))];
      if (Math.min(wallLength(wall), Math.max(a, b)) - Math.max(0, Math.min(a, b)) > EPS) {
        report('error', 'Two walls lie on top of each other.', wall.id, other.id);
      }
    }
  });

  for (const opening of floor.openings) {
    const problem = openingError(floor, opening);
    if (problem) report('error', `A ${opening.kind} is misplaced. ${problem}`, opening.id);
  }

  for (const room of floor.rooms) {
    if (!isSimplePolygon(room.polygon) || room.area < 0.1) {
      report('error', `${room.name} has an outline that isn’t a usable shape.`, room.id);
    }
    const nested = floor.rooms.find(
      (other) =>
        other.id !== room.id && other.polygon.every((p) => pointInPolygon(p, room.polygon)),
    );
    if (nested) {
      report('warning', `${nested.name} sits inside ${room.name}, so areas overlap.`, nested.id);
    }
  }
  for (const stair of floor.stairs ?? []) {
    const { treads } = stairLayout(stair, floor);
    const covered = (p: Point) => treads.some((t) => pointInPolygon(p, t.outline));
    // Well inside the flight, so a stair built against a wall doesn't count.
    const within = (p: Point) =>
      [
        [0, 0],
        [0.08, 0],
        [-0.08, 0],
        [0, 0.08],
        [0, -0.08],
      ].every(([x = 0, y = 0]) => covered({ x: p.x + x, y: p.y + y }));
    // Sampled along each wall: one through the middle of the flight is what matters.
    const crossed = floor.walls.find((wall) =>
      Array.from({ length: 81 }, (_, i) => ({
        x: wall.start.x + ((wall.end.x - wall.start.x) * i) / 80,
        y: wall.start.y + ((wall.end.y - wall.start.y) * i) / 80,
      })).some(within),
    );
    if (crossed) report('warning', 'A flight of stairs runs through a wall.', stair.id, crossed.id);
  }
  return issues;
}
