import type { Point } from '@/shared/models/types';

/** Points closer than this (5 mm) are treated as the same place. */
export const EPS = 0.005;

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
export const norm = (a: Point) => Math.hypot(a.x, a.y);
export const same = (a: Point, b: Point, eps = EPS) =>
  Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
export const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export const unit = (a: Point, b: Point): Point => {
  const d = sub(b, a);
  const length = norm(d) || 1;
  return scale(d, 1 / length);
};
/** Rounds to a tenth of a millimetre so repeated edits don't accumulate float noise. */
export const tidy = (p: Point): Point => ({
  x: Math.round(p.x * 1e4) / 1e4,
  y: Math.round(p.y * 1e4) / 1e4,
});

/** Closest point of segment ab to p, with its parameter along the segment (0 to 1). */
export function projectOnSegment(p: Point, a: Point, b: Point) {
  const d = sub(b, a);
  const lengthSq = dot(d, d);
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / lengthSq));
  const point = lerp(a, b, t);
  return { t, point, distance: norm(sub(p, point)) };
}

/** Where two non-parallel infinite lines meet. */
export function lineIntersection(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const denominator = cross(r, s);
  if (Math.abs(denominator) < 1e-9) return null;
  return add(a, scale(r, cross(sub(c, a), s) / denominator));
}

/** Where two segments cross or touch. Parallel segments return null. */
export function segmentIntersection(a: Point, b: Point, c: Point, d: Point): Point | null {
  const at = lineIntersection(a, b, c, d);
  if (!at) return null;
  return projectOnSegment(at, a, b).distance <= EPS && projectOnSegment(at, c, d).distance <= EPS
    ? at
    : null;
}
