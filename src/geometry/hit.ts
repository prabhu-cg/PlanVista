/** What is under a point on the plan, and what falls inside a selection box. */
import type { Floor, Point } from '@/shared/models/types';
import { wallLength } from './measure';
import { pointInPolygon } from './polygon';
import { footprint } from './furniture';
import { stairCorners, treadAt } from './stairs';
import { add, lerp, projectOnSegment, scale, unit } from './vector';

export type ItemKind =
  'wall' | 'room' | 'opening' | 'dimension' | 'annotation' | 'stair' | 'furniture';

export function kindOf(floor: Floor, id: string): ItemKind | null {
  if (floor.walls.some((w) => w.id === id)) return 'wall';
  if (floor.rooms.some((r) => r.id === id)) return 'room';
  if (floor.openings.some((o) => o.id === id)) return 'opening';
  if (floor.dimensions.some((d) => d.id === id)) return 'dimension';
  if (floor.annotations.some((a) => a.id === id)) return 'annotation';
  if (floor.stairs?.some((s) => s.id === id)) return 'stair';
  if (floor.furniture.some((f) => f.id === id)) return 'furniture';
  return null;
}

/** The dimension line itself, offset from the points it measures. */
export function dimensionLine(d: { start: Point; end: Point; offset: number }) {
  const u = unit(d.start, d.end);
  const shift = scale({ x: u.y, y: -u.x }, d.offset);
  return { a: add(d.start, shift), b: add(d.end, shift) };
}

export function openingSpan(floor: Floor, openingId: string) {
  const opening = floor.openings.find((o) => o.id === openingId);
  const wall = floor.walls.find((w) => w.id === opening?.wallId);
  if (!opening || !wall) return null;
  const length = wallLength(wall);
  return {
    opening,
    wall,
    a: lerp(wall.start, wall.end, opening.offset / length),
    b: lerp(wall.start, wall.end, (opening.offset + opening.width) / length),
  };
}

export function hitTest(floor: Floor, p: Point, tolerance: number): string | null {
  const note = floor.annotations.find(
    (a) =>
      Math.abs(p.x - a.position.x) < tolerance * 4 && Math.abs(p.y - a.position.y) < tolerance * 2,
  );
  if (note) return note.id;
  const dimension = floor.dimensions.find((d) => {
    const { a, b } = dimensionLine(d);
    return projectOnSegment(p, a, b).distance <= tolerance;
  });
  if (dimension) return dimension.id;
  for (const opening of floor.openings) {
    const span = openingSpan(floor, opening.id);
    if (
      span &&
      projectOnSegment(p, span.a, span.b).distance <= span.wall.thickness / 2 + tolerance
    ) {
      return opening.id;
    }
  }
  const wall = floor.walls
    .map((w) => ({ w, d: projectOnSegment(p, w.start, w.end).distance - w.thickness / 2 }))
    .filter((hit) => hit.d <= tolerance)
    .sort((a, b) => a.d - b.d)[0];
  if (wall) return wall.w.id;
  // Whatever stands highest is on top; rugs are underneath everything.
  const piece = [...floor.furniture]
    .sort((a, b) => b.position.z + b.size.height - (a.position.z + a.size.height))
    .find((f) => pointInPolygon(p, footprint(f)));
  if (piece) return piece.id;
  const stair = floor.stairs?.find((s) => treadAt(s, floor, p));
  if (stair) return stair.id;
  const rooms = floor.rooms
    .filter((r) => pointInPolygon(p, r.polygon))
    .sort((a, b) => a.area - b.area);
  return rooms[0]?.id ?? null;
}

/** Items lying wholly inside the box with opposite corners a and b. */
export function itemsInBox(floor: Floor, a: Point, b: Point): string[] {
  const inside = (p: Point) =>
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y);
  return [
    ...floor.walls.filter((w) => inside(w.start) && inside(w.end)).map((w) => w.id),
    ...floor.openings
      .filter((o) => {
        const span = openingSpan(floor, o.id);
        return span && inside(span.a) && inside(span.b);
      })
      .map((o) => o.id),
    ...floor.dimensions.filter((d) => inside(d.start) && inside(d.end)).map((d) => d.id),
    ...floor.annotations.filter((n) => inside(n.position)).map((n) => n.id),
    ...floor.furniture.filter((f) => footprint(f).every(inside)).map((f) => f.id),
    ...(floor.stairs ?? []).filter((s) => stairCorners(s, floor).every(inside)).map((s) => s.id),
  ];
}
