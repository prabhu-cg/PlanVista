/** Finds a sensible place for a staircase, so adding a floor can connect it in one go. */
import type { Floor, Point, Room, Stair } from '@/shared/models/types';
import { footprint } from './furniture';
import { openingSpan } from './hit';
import { pointInPolygon } from './polygon';
import { stairLayout } from './stairs';
import { add, lerp, scale, unit } from './vector';

/** Clear floor needed before the first step and after the last. */
const LANDING = 0.8;
const STEP = 0.2;

const shapes: Partial<Stair>[] = [
  { shape: 'u', turn: 'right' },
  { shape: 'u', turn: 'left' },
  { shape: 'l', turn: 'right' },
  { shape: 'l', turn: 'left' },
  { shape: 'straight' },
];

/** Halls first: a staircase belongs where people already pass through. */
const rank = (room: Room) => (room.type === 'hallway' ? 0 : room.type === 'living' ? 1 : 2);

/** The floor a door needs on each side of it. */
function doorSpaces(floor: Floor): Point[][] {
  return floor.openings.flatMap((opening) => {
    const span = opening.kind === 'door' ? openingSpan(floor, opening.id) : undefined;
    if (!span) return [];
    const u = unit(span.wall.start, span.wall.end);
    const out = scale({ x: -u.y, y: u.x }, span.wall.thickness / 2 + 0.7);
    return [
      [
        add(span.a, out),
        add(span.b, out),
        add(span.b, scale(out, -1)),
        add(span.a, scale(out, -1)),
      ],
    ];
  });
}

/** Points across a convex shape, close enough together to catch any real overlap. */
function samples(shape: Point[]): Point[] {
  const centre = {
    x: shape.reduce((sum, p) => sum + p.x, 0) / shape.length,
    y: shape.reduce((sum, p) => sum + p.y, 0) / shape.length,
  };
  return shape.flatMap((p, i) => {
    const next = shape[(i + 1) % shape.length] as Point;
    return [p, lerp(p, next, 0.5)].flatMap((q) => [lerp(q, centre, 0.04), lerp(q, centre, 0.5)]);
  });
}

export function autoStair(floor: Floor, under?: Floor): Stair | null {
  // Over an existing flight the only safe place is directly above it.
  const flight = under?.stairs?.[0];
  if (flight) return { ...flight, id: crypto.randomUUID() };

  const doors = doorSpaces(floor);
  const things = floor.furniture
    .filter((f) => f.size.height > 0.05 && f.position.z < 2)
    .map(footprint);
  const rooms = [...floor.rooms].sort((a, b) => rank(a) - rank(b) || b.area - a.area);
  // Furniture can be moved, so it only rules a place out on the first pass.
  for (const blocked of [[...doors, ...things], doors]) {
    for (const room of rooms) {
      if (room.type === 'bathroom') continue;
      const found = fit(floor, room, blocked);
      if (found) return found;
    }
  }
  return null;
}

function fit(floor: Floor, room: Room, blocked: Point[][]): Stair | null {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const corners = [
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
  ];
  const clear = (p: Point) =>
    pointInPolygon(p, room.polygon) && !blocked.some((shape) => pointInPolygon(p, shape));

  for (const shape of shapes) {
    let best: { stair: Stair; score: number } | null = null;
    for (const rotation of [0, 90, 180, 270]) {
      const base: Stair = {
        id: '',
        position: { x: 0, y: 0 },
        rotation,
        width: 1,
        going: 0.26,
        ...shape,
      };
      // Laid out once at the origin, then moved about.
      const { treads, path } = stairLayout(base, floor);
      const [start, second] = [path[0] as Point, path[1] as Point];
      const [before, end] = [path[path.length - 2] as Point, path[path.length - 1] as Point];
      const enter = add(start, scale(unit(start, second), -LANDING / 2));
      const leave = add(end, scale(unit(before, end), LANDING / 2));
      const cover = treads.flatMap((t) => samples(t.outline));
      const landings = [start, enter, end, leave];
      const centre = {
        x: cover.reduce((sum, p) => sum + p.x, 0) / cover.length,
        y: cover.reduce((sum, p) => sum + p.y, 0) / cover.length,
      };
      for (let x = left; x <= right; x += STEP) {
        for (let y = top; y <= bottom; y += STEP) {
          const at = { x, y };
          if (!landings.every((p) => clear(add(p, at))) || !cover.every((p) => clear(add(p, at)))) {
            continue;
          }
          // Tucked into a corner leaves the most room free.
          const middle = add(centre, at);
          const score = Math.min(...corners.map((c) => Math.hypot(middle.x - c.x, middle.y - c.y)));
          if (!best || score < best.score) {
            best = { stair: { ...base, position: { x, y } }, score };
          }
        }
      }
    }
    if (best) {
      const { x, y } = best.stair.position;
      return {
        ...best.stair,
        id: crypto.randomUUID(),
        position: { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 },
      };
    }
  }
  return null;
}
