import type { Point } from '@/shared/models/types';
import { cross, dot, lineIntersection, lerp, norm, segmentIntersection, sub, unit } from './vector';

/** Shoelace area; positive when the outline runs clockwise on screen (y down). */
export function signedArea(points: Point[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    twice += cross(p, points[(i + 1) % points.length] as Point);
  });
  return twice / 2;
}

export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < lerp(a, b, (p.y - a.y) / (b.y - a.y)).x) inside = !inside;
  });
  return inside;
}

/** True when no two non-adjacent edges meet. */
export function isSimplePolygon(points: Point[]): boolean {
  const n = points.length;
  if (n < 3 || Math.abs(signedArea(points)) < 1e-6) return false;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [points[i], points[i + 1], points[j], points[(j + 1) % n]] as [
        Point,
        Point,
        Point,
        Point,
      ];
      if (segmentIntersection(a, b, c, d)) return false;
    }
  }
  return true;
}

/** Area-weighted centre, or the first suitable interior point for hooked shapes. */
export function labelPoint(points: Point[]): Point {
  const area = signedArea(points);
  let x = 0;
  let y = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] as Point;
    const f = cross(p, q);
    x += (p.x + q.x) * f;
    y += (p.y + q.y) * f;
  });
  const centre = { x: x / (6 * area), y: y / (6 * area) };
  if (pointInPolygon(centre, points)) return centre;
  for (let i = 0; i < points.length; i += 1) {
    const mid = lerp(points[i] as Point, points[(i + 2) % points.length] as Point, 0.5);
    if (pointInPolygon(mid, points)) return mid;
  }
  return points[0] as Point;
}

/**
 * Moves every edge of a clockwise (positive area) outline inwards by its own distance,
 * turning wall centre lines into the faces seen from inside the room.
 */
export function insetPolygon(points: Point[], distances: number[]): Point[] {
  const n = points.length;
  const edges = points.map((a, i) => {
    const b = points[(i + 1) % n] as Point;
    const u = unit(a, b);
    // Left-hand normal of the travel direction points inwards for positive area.
    const offset = { x: -u.y * (distances[i] as number), y: u.x * (distances[i] as number) };
    return {
      a: { x: a.x + offset.x, y: a.y + offset.y },
      b: { x: b.x + offset.x, y: b.y + offset.y },
      u,
    };
  });
  const result: Point[] = [];
  edges.forEach((edge, i) => {
    const previous = edges[(i - 1 + n) % n] as (typeof edges)[number];
    const straight = Math.abs(cross(previous.u, edge.u)) < 1e-6 && dot(previous.u, edge.u) > 0;
    if (straight) {
      // Same direction: a single point, or a small step where thickness changes.
      if (norm(sub(previous.b, edge.a)) > 1e-6) result.push(previous.b, edge.a);
      return;
    }
    result.push(lineIntersection(previous.a, previous.b, edge.a, edge.b) ?? edge.a);
  });
  return result;
}
