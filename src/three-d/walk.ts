/** Walking through the model: through doorways and up stairs, but not through walls. */
import { stairLayout, treadAt } from '@/geometry/stairs';
import { projectOnSegment } from '@/geometry/vector';
import { labelPoint, pointInPolygon } from '@/geometry/polygon';
import type { Floor, Point } from '@/shared/models/types';

export const EYE_HEIGHT = 1.6;
const RADIUS = 0.2;

function blockedAt(floor: Floor, p: Point): boolean {
  return floor.walls.some((wall) => {
    const on = projectOnSegment(p, wall.start, wall.end);
    if (on.distance >= wall.thickness / 2 + RADIUS) return false;
    const along = on.t * Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    // A door lets you through when your whole body fits between its jambs.
    return !floor.openings.some(
      (o) =>
        o.wallId === wall.id &&
        o.kind === 'door' &&
        along > o.offset + RADIUS * 0.6 &&
        along < o.offset + o.width - RADIUS * 0.6,
    );
  });
}

/** Where someone is standing: on the plan, and how high their feet are. */
export interface Footing {
  at: Point;
  z: number;
}

/** Room enough to stand under a step. */
const HEADROOM = 1.9;
/** The most you can step up or down at once. */
const STEP_UP = 0.4;

/** Whatever can be stood on at a point: a floor, or a tread of a flight between floors. */
function surfaces(floors: Floor[], p: Point): number[] {
  const ordered = [...floors].sort((a, b) => a.level - b.level);
  return ordered.flatMap((floor, i) => {
    const on = (from: Floor | undefined) =>
      (from?.stairs ?? []).flatMap((s) => treadAt(s, from as Floor, p) ?? []);
    const treads = on(floor);
    // A floor isn't there where its own stairs stand, or where stairs come up through it.
    const post = (floor.stairs ?? []).some((s) => {
      const { pole } = stairLayout(s, floor);
      return pole !== undefined && pointInPolygon(p, pole);
    });
    // A spiral's upper steps are high enough to walk under.
    const solid = treads.some((t) => t.base < HEADROOM);
    const open = !post && !solid && on(ordered[i - 1]).length === 0;
    return [...treads.map((t) => floor.elevation + t.top), ...(open ? [floor.elevation] : [])];
  });
}

/** The floor whose walls surround someone at this height. */
export function floorAt(floors: Floor[], z: number): Floor {
  const ordered = [...floors].sort((a, b) => a.level - b.level);
  return [...ordered].reverse().find((f) => f.elevation <= z + STEP_UP) ?? (ordered[0] as Floor);
}

/**
 * Moves by `delta` in small steps, sliding along anything in the way and going up or down
 * whatever stairs are underfoot.
 */
export function walk(floors: Floor[], from: Footing, delta: Point): Footing {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.y) / 0.05));
  let { at, z } = from;
  for (let i = 0; i < steps; i++) {
    const [dx, dy] = [delta.x / steps, delta.y / steps];
    for (const next of [
      { x: at.x + dx, y: at.y + dy },
      { x: at.x + dx, y: at.y },
      { x: at.x, y: at.y + dy },
    ]) {
      const [height] = surfaces(floors, next)
        .filter((h) => Math.abs(h - z) <= STEP_UP)
        .sort((a, b) => Math.abs(a - z) - Math.abs(b - z));
      if (height !== undefined && !blockedAt(floorAt(floors, height), next)) {
        at = next;
        z = height;
        break;
      }
    }
  }
  return { at, z };
}

/** Start in the middle of the largest room, clear of any stairs. */
export function startingPoint(floor: Floor): Point {
  const clear = (p: Point) => !(floor.stairs ?? []).some((s) => treadAt(s, floor, p));
  const rooms = [...floor.rooms].sort((a, b) => b.area - a.area);
  const candidates = rooms.flatMap((room) => {
    const middle = labelPoint(room.polygon);
    const towardCorners = room.polygon.map((c) => ({
      x: (middle.x + c.x) / 2,
      y: (middle.y + c.y) / 2,
    }));
    return [middle, ...towardCorners];
  });
  const found = candidates.find(clear);
  if (found) return found;
  const wall = floor.walls[0];
  return wall ? { x: wall.start.x + 1, y: wall.start.y + 1 } : { x: 0, y: 0 };
}
