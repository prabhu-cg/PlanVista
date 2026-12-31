/**
 * The plan outline of each wall. Walls meeting at a point are mitred to each other, and where
 * one runs into another part way it is trimmed, so no two outlines overlap or leave a gap.
 */
import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import { add, cross, dot, lineIntersection, same, scale, sub, unit } from '@/geometry/vector';
import type { Point, Wall } from '@/shared/models/types';

/** Rounded so that edges which should coincide really do. */
const round = (n: number) => Math.round(n * 1e5) / 1e5;
export const toPolygon = (points: Point[]): Polygon => [
  points.map((p) => [round(p.x), round(p.y)] as [number, number]),
];

const normal = (u: Point): Point => ({ x: -u.y, y: u.x });

/** Past this many wall thicknesses a mitre is a spike, so the corner is cut off instead. */
const MITRE_LIMIT = 3;

interface Arm {
  wall: Wall;
  end: 'start' | 'end';
  /** Pointing away from the joint. */
  u: Point;
  left?: Point;
  right?: Point;
}

export function wallOutlines(walls: Wall[]): Map<string, Point[]> {
  const joints: { at: Point; arms: Arm[] }[] = [];
  for (const wall of walls) {
    for (const end of ['start', 'end'] as const) {
      const at = wall[end];
      let joint = joints.find((j) => same(j.at, at));
      if (!joint) joints.push((joint = { at, arms: [] }));
      joint.arms.push({ wall, end, u: unit(at, wall[end === 'start' ? 'end' : 'start']) });
    }
  }

  const corners = new Map<string, Point[]>();
  for (const { at, arms } of joints) {
    arms.sort((a, b) => Math.atan2(a.u.y, a.u.x) - Math.atan2(b.u.y, b.u.x));
    const side = (arm: Arm, sign: 1 | -1) =>
      add(at, scale(normal(arm.u), (sign * arm.wall.thickness) / 2));
    arms.forEach((arm, i) => {
      const next = arms[(i + 1) % arms.length] as Arm;
      let left = side(arm, 1);
      let right = side(next, -1);
      if (arms.length > 1 && Math.abs(cross(arm.u, next.u)) > 0.02) {
        const meet = lineIntersection(left, add(left, arm.u), right, add(right, next.u));
        const limit = Math.max(arm.wall.thickness, next.wall.thickness) * MITRE_LIMIT;
        if (meet && Math.hypot(meet.x - at.x, meet.y - at.y) <= limit) left = right = meet;
      }
      arm.left = left;
      next.right = right;
    });
    for (const arm of arms) {
      const right = arm.right as Point;
      const left = arm.left as Point;
      // The joint itself is part of the outline only where it sticks out between the corners.
      const inward = dot(sub(at, scale(add(left, right), 0.5)), arm.u) < -1e-6;
      corners.set(`${arm.wall.id}:${arm.end}`, inward ? [right, at, left] : [right, left]);
    }
  }

  return new Map(
    walls.map((w) => [
      w.id,
      [...(corners.get(`${w.id}:start`) as Point[]), ...(corners.get(`${w.id}:end`) as Point[])],
    ]),
  );
}

/** Outlines with every overlap given to exactly one wall (the longer one). */
export function wallRegions(walls: Wall[]): Map<string, MultiPolygon> {
  const outlines = wallOutlines(walls);
  const length = (w: Wall) => Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
  const regions = new Map<string, MultiPolygon>();
  const taken: Polygon[] = [];
  for (const wall of [...walls].sort((a, b) => length(b) - length(a))) {
    const outline = toPolygon(outlines.get(wall.id) as Point[]);
    regions.set(wall.id, taken.length ? polygonClipping.difference(outline, ...taken) : [outline]);
    taken.push(outline);
  }
  return regions;
}
