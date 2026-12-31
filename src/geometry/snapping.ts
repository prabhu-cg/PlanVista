import type { Floor, Point } from '@/shared/models/types';
import { norm, projectOnSegment, sub, tidy } from './vector';

export interface SnapOptions {
  grid: boolean;
  gridSize: number;
  endpoints: boolean;
  /** Catch radius in metres (a few screen pixels at the current zoom). */
  tolerance: number;
  /** Wall start point, for 45° constraint. */
  from?: Point | undefined;
  constrainAngle?: boolean;
}

export interface Guide {
  from: Point;
  to: Point;
}

export interface Snap {
  point: Point;
  kind: 'endpoint' | 'wall' | 'grid' | 'free';
  guides: Guide[];
}

export function snapPoint(floor: Floor, raw: Point, options: SnapOptions): Snap {
  const { grid, gridSize, endpoints, tolerance, from, constrainAngle } = options;
  let target = raw;
  if (from && constrainAngle) {
    const d = sub(raw, from);
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(d.y, d.x) / step) * step;
    const length = norm(d);
    target = { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
  }
  const corners = floor.walls.flatMap((w) => [w.start, w.end]);

  if (endpoints && !constrainAngle) {
    const near = corners
      .map((p) => ({ p, d: norm(sub(p, target)) }))
      .filter((c) => c.d <= tolerance)
      .sort((a, b) => a.d - b.d)[0];
    if (near) return { point: near.p, kind: 'endpoint', guides: [] };
  }

  const round = (v: number) => (grid ? Math.round(v / gridSize) * gridSize : v);
  let point = { x: round(target.x), y: round(target.y) };
  let kind: Snap['kind'] = grid ? 'grid' : 'free';
  const guides: Guide[] = [];

  // Line up with existing corners, one axis at a time.
  if (endpoints && !constrainAngle) {
    for (const axis of ['x', 'y'] as const) {
      const match = corners
        .filter((p) => Math.abs(p[axis] - target[axis]) <= tolerance)
        .sort((a, b) => Math.abs(a[axis] - target[axis]) - Math.abs(b[axis] - target[axis]))[0];
      if (match) {
        point = { ...point, [axis]: match[axis] };
        guides.push({ from: match, to: point });
      }
    }
    // Landing on a wall's run makes a junction.
    const on = floor.walls
      .map((w) => projectOnSegment(point, w.start, w.end))
      .filter((hit) => hit.distance <= tolerance)
      .sort((a, b) => a.distance - b.distance)[0];
    if (on) {
      point = on.point;
      kind = 'wall';
    }
  }
  // Guides end where the point finally landed.
  return { point: tidy(point), kind, guides: guides.map((g) => ({ ...g, to: point })) };
}
