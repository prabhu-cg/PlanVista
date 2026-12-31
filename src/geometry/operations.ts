/**
 * Every change to a floor. Each function is pure: it returns a new, fully derived floor, or
 * throws an AppError explaining why the change isn't allowed.
 */
import { AppError } from '@/shared/errors/app-error';
import type { Dimension, Floor, Opening, Point, Room, Wall } from '@/shared/models/types';
import { deriveFloor } from './derive';
import { wallLength } from './measure';
import { nearestFit, openingError } from './openings';
import { labelPoint } from './polygon';
import { add, cross, dot, EPS, projectOnSegment, same, sub, tidy, unit } from './vector';

export const MIN_WALL = 0.1;
export const DEFAULT_THICKNESS = 0.15;

const fail = (message: string): never => {
  throw new AppError('validation', message);
};
const uid = () => crypto.randomUUID();

/** The parts of ab not already covered by a collinear wall, as parameter ranges. */
function uncovered(walls: Wall[], a: Point, b: Point): [number, number][] {
  const u = unit(a, b);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const covered = walls
    .filter(
      (w) => Math.abs(cross(u, sub(w.start, a))) <= EPS && Math.abs(cross(u, sub(w.end, a))) <= EPS,
    )
    .map((w) => [dot(u, sub(w.start, a)), dot(u, sub(w.end, a))].sort((x, y) => x - y))
    .sort((x, y) => (x[0] as number) - (y[0] as number));
  const gaps: [number, number][] = [];
  let cursor = 0;
  for (const [from, to] of covered as [number, number][]) {
    if (from > cursor + EPS) gaps.push([cursor, Math.min(from, length)]);
    cursor = Math.max(cursor, to);
  }
  if (cursor < length - EPS) gaps.push([cursor, length]);
  return gaps.filter(([from, to]) => to - from >= MIN_WALL);
}

export interface WallStyle {
  thickness?: number;
  height?: number;
  materialId?: string;
  hidden?: boolean;
}

function newWalls(floor: Floor, a: Point, b: Point, style: WallStyle): Wall[] {
  const u = unit(a, b);
  return uncovered(floor.walls, a, b).map(([from, to]) => ({
    id: uid(),
    floorId: floor.id,
    start: tidy(add(a, { x: u.x * from, y: u.y * from })),
    end: tidy(add(a, { x: u.x * to, y: u.y * to })),
    thickness: style.thickness ?? DEFAULT_THICKNESS,
    height: style.height ?? floor.ceilingHeight,
    ...(style.materialId ? { materialId: style.materialId } : {}),
    openingIds: [],
  }));
}

/** Openings that a new or moved wall now runs into are an error, not silently broken. */
function checkOpenings(before: Floor, after: Floor): Floor {
  for (const opening of after.openings) {
    const problem = openingError(after, opening);
    const previous = before.openings.find((o) => o.id === opening.id);
    if (problem && !(previous && openingError(before, previous))) {
      return fail(`That would leave a ${opening.kind} in an impossible position. ${problem}`);
    }
  }
  return after;
}

export function addWall(floor: Floor, a: Point, b: Point, style: WallStyle = {}): Floor {
  if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_WALL) fail('A wall must be at least 10 cm long.');
  const walls = newWalls(floor, a, b, style);
  if (walls.length === 0) fail('There’s already a wall there.');
  return checkOpenings(floor, deriveFloor({ ...floor, walls: [...floor.walls, ...walls] }));
}

/** Four walls around the rectangle with corners a and c, reusing any already in place. */
export function addRoom(floor: Floor, a: Point, c: Point, style: WallStyle = {}): Floor {
  if (Math.abs(c.x - a.x) < 0.5 || Math.abs(c.y - a.y) < 0.5) {
    fail('A room must be at least 50 cm on each side.');
  }
  const [x1, x2] = [Math.min(a.x, c.x), Math.max(a.x, c.x)];
  const [y1, y2] = [Math.min(a.y, c.y), Math.max(a.y, c.y)];
  const corners = [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
  let next = floor;
  corners.forEach((corner, i) => {
    const walls = newWalls(next, corner, corners[(i + 1) % 4] as Point, style);
    next = { ...next, walls: [...next.walls, ...walls] };
  });
  return checkOpenings(floor, deriveFloor(next));
}

/** Nudges openings clear of corners after walls change length, refusing if they can't fit. */
function settleOpenings(before: Floor, floor: Floor): Floor {
  let next = floor;
  for (const { id } of floor.openings) {
    const opening = next.openings.find((o) => o.id === id) as Opening;
    const wall = next.walls.find((w) => w.id === opening.wallId) as Wall;
    const previous = before.walls.find((w) => w.id === wall.id);
    if (previous && Math.abs(wallLength(previous) - wallLength(wall)) < 1e-6) continue;
    const offset =
      nearestFit(next, wall, opening.width, opening.offset, id) ??
      fail(`The wall would be too short for its ${opening.kind}.`);
    next = { ...next, openings: next.openings.map((o) => (o.id === id ? { ...o, offset } : o)) };
  }
  return next;
}

/**
 * Moves joints. Every wall ending at a `from` point follows it, and walls that meet a moved
 * wall part way along stay joined to it.
 */
export function moveJoints(floor: Floor, moves: { from: Point; to: Point }[]): Floor {
  const target = (p: Point) => moves.find((m) => same(m.from, p))?.to;
  let walls = floor.walls.map((w) => ({
    ...w,
    start: tidy(target(w.start) ?? w.start),
    end: tidy(target(w.end) ?? w.end),
  }));
  floor.walls.forEach((before, index) => {
    const after = walls[index] as Wall;
    const ds = sub(after.start, before.start);
    const de = sub(after.end, before.end);
    if (Math.hypot(ds.x, ds.y) + Math.hypot(de.x, de.y) < 1e-9) return;
    const follow = (p: Point): Point => {
      const on = projectOnSegment(p, before.start, before.end);
      if (on.distance > EPS || same(p, before.start) || same(p, before.end) || target(p)) return p;
      if (same(ds, de, 1e-6)) return tidy(add(p, ds));
      return tidy(projectOnSegment(p, after.start, after.end).point);
    };
    walls = walls.map((w) =>
      w.id === after.id ? w : { ...w, start: follow(w.start), end: follow(w.end) },
    );
  });
  if (walls.some((w) => wallLength(w) < MIN_WALL)) fail('That would squash a wall to nothing.');
  return checkOpenings(floor, deriveFloor(settleOpenings(floor, { ...floor, walls })));
}

/** Ids of the walls implied by a selection that may include rooms. */
function selectedWalls(floor: Floor, ids: ReadonlySet<string>): Set<string> {
  return new Set([
    ...floor.walls.filter((w) => ids.has(w.id)).map((w) => w.id),
    ...floor.rooms.filter((r) => ids.has(r.id)).flatMap((r) => r.wallIds),
  ]);
}

export function moveSelection(floor: Floor, ids: ReadonlySet<string>, delta: Point): Floor {
  const wallIds = selectedWalls(floor, ids);
  const moves = floor.walls
    .filter((w) => wallIds.has(w.id))
    .flatMap((w) => [w.start, w.end])
    .map((from) => ({ from, to: add(from, delta) }));
  const moved = moves.length ? moveJoints(floor, moves) : floor;
  return {
    ...moved,
    ...(moved.stairs
      ? {
          stairs: moved.stairs.map((s) =>
            ids.has(s.id) ? { ...s, position: tidy(add(s.position, delta)) } : s,
          ),
        }
      : {}),
    furniture: moved.furniture.map((f) =>
      ids.has(f.id) ? { ...f, position: { ...tidy(add(f.position, delta)), z: f.position.z } } : f,
    ),
    annotations: moved.annotations.map((a) =>
      ids.has(a.id) ? { ...a, position: tidy(add(a.position, delta)) } : a,
    ),
    dimensions: moved.dimensions.map((d) =>
      ids.has(d.id) ? { ...d, start: tidy(add(d.start, delta)), end: tidy(add(d.end, delta)) } : d,
    ),
  };
}

export function setWallLength(floor: Floor, wallId: string, length: number): Floor {
  const wall = floor.walls.find((w) => w.id === wallId) ?? fail('That wall no longer exists.');
  if (length < MIN_WALL) fail('A wall must be at least 10 cm long.');
  const u = unit(wall.start, wall.end);
  const end = add(wall.start, { x: u.x * length, y: u.y * length });
  // A wall crossing this end square-on moves with it, so rectangles stay rectangles.
  const delta = sub(end, wall.end);
  const moves = [{ from: wall.end, to: end }];
  for (const other of floor.walls) {
    const isSquare = Math.abs(dot(u, unit(other.start, other.end))) < 1e-3;
    if (other.id === wall.id || !isSquare) continue;
    if (same(other.start, wall.end)) moves.push({ from: other.end, to: add(other.end, delta) });
    if (same(other.end, wall.end)) moves.push({ from: other.start, to: add(other.start, delta) });
  }
  return moveJoints(floor, moves);
}

export function updateWall(floor: Floor, wallId: string, patch: WallStyle): Floor {
  if (patch.thickness !== undefined && (patch.thickness < 0.05 || patch.thickness > 1)) {
    fail('Use a thickness between 5 cm and 1 m.');
  }
  if (patch.height !== undefined && (patch.height < 0.5 || patch.height > 10)) {
    fail('Use a height between 0.5 m and 10 m.');
  }
  const walls = floor.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w));
  return checkOpenings(floor, deriveFloor({ ...floor, walls }));
}

export function updateRoom(
  floor: Floor,
  roomId: string,
  patch: Partial<
    Pick<
      Room,
      | 'name'
      | 'type'
      | 'ceilingHeight'
      | 'floorMaterialId'
      | 'wallMaterialId'
      | 'ceilingMaterialId'
      | 'light'
      | 'hidden'
    >
  >,
): Floor {
  if (patch.name !== undefined && !patch.name.trim()) fail('A room needs a name.');
  return { ...floor, rooms: floor.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) };
}

/** Internal width and depth of a rectangular room, or null for other shapes. */
export function roomSize(room: Room): { width: number; depth: number } | null {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const depth = Math.max(...ys) - Math.min(...ys);
  return Math.abs(width * depth - room.area) < 0.001 ? { width, depth } : null;
}

export function resizeRoom(floor: Floor, roomId: string, width: number, depth: number): Floor {
  const room = floor.rooms.find((r) => r.id === roomId) ?? fail('That room no longer exists.');
  const size = roomSize(room) ?? fail('Only rectangular rooms can be resized by number.');
  if (width < 0.3 || depth < 0.3) fail('A room must be at least 30 cm on each side.');
  const points = floor.walls
    .filter((w) => room.wallIds.includes(w.id))
    .flatMap((w) => [w.start, w.end]);
  const right = Math.max(...room.polygon.map((p) => p.x));
  const bottom = Math.max(...room.polygon.map((p) => p.y));
  const dx = width - size.width;
  const dy = depth - size.depth;
  const moves = floor.walls
    .flatMap((w) => [w.start, w.end])
    .filter((p) => points.some((q) => same(p, q)))
    .map((from) => ({
      from,
      to: {
        // Joints on the right and bottom faces move; the top-left corner stays put.
        x: from.x > right - EPS ? from.x + dx : from.x,
        y: from.y > bottom - EPS ? from.y + dy : from.y,
      },
    }));
  return moveJoints(floor, moves);
}

const openingDefaults = {
  door: {
    width: 0.9,
    height: 2.1,
    sillHeight: 0,
    hinge: 'start',
    swing: 'inward',
    style: 'single',
  },
  window: { width: 1.2, height: 1.2, sillHeight: 0.9, style: 'casement' },
} as const;

/** Places a door or window centred as near `distance` along the wall as it will fit. */
export function addOpening(
  floor: Floor,
  kind: Opening['kind'],
  wallId: string,
  distance: number,
  patch: OpeningPatch = {},
): { floor: Floor; id: string } {
  const wall = floor.walls.find((w) => w.id === wallId) ?? fail('Doors and windows go on a wall.');
  const shape = { ...openingDefaults[kind], ...patch };
  const offset =
    nearestFit(floor, wall, shape.width, distance - shape.width / 2) ??
    fail(`There isn’t room for a ${kind} on this wall.`);
  const height = Math.min(shape.height, wall.height - shape.sillHeight);
  const opening = { ...shape, id: uid(), wallId, kind, offset, height } as Opening;
  const problem = openingError(floor, opening);
  if (problem) fail(problem);
  return {
    floor: deriveFloor({ ...floor, openings: [...floor.openings, opening] }),
    id: opening.id,
  };
}

export type OpeningPatch = Partial<
  Pick<Opening, 'offset' | 'width' | 'height' | 'sillHeight' | 'materialId' | 'hidden'> & {
    hinge: 'start' | 'end';
    swing: 'inward' | 'outward';
    style: string;
  }
>;

export function updateOpening(floor: Floor, id: string, patch: OpeningPatch): Floor {
  const current = floor.openings.find((o) => o.id === id) ?? fail('It no longer exists.');
  const next = { ...current, ...patch } as Opening;
  const problem = openingError(floor, next);
  if (problem) fail(problem);
  return deriveFloor({ ...floor, openings: floor.openings.map((o) => (o.id === id ? next : o)) });
}

/** Drags an opening to the wall nearest the pointer, keeping it wholly on that wall. */
export function slideOpening(floor: Floor, id: string, pointer: Point): Floor {
  const opening = floor.openings.find((o) => o.id === id) ?? fail('It no longer exists.');
  const nearest = floor.walls
    .map((wall) => ({ wall, on: projectOnSegment(pointer, wall.start, wall.end) }))
    .sort((a, b) => a.on.distance - b.on.distance)[0];
  if (!nearest) return floor;
  const { wall, on } = nearest;
  const wanted = on.t * wallLength(wall) - opening.width / 2;
  const offset = nearestFit(floor, wall, opening.width, wanted, id);
  if (offset === null) return floor;
  const next = { ...opening, wallId: wall.id, offset };
  if (openingError(floor, next)) return floor;
  return deriveFloor({ ...floor, openings: floor.openings.map((o) => (o.id === id ? next : o)) });
}

export function removeItems(floor: Floor, ids: ReadonlySet<string>): Floor {
  const walls = new Set(floor.walls.filter((w) => ids.has(w.id)).map((w) => w.id));
  // Deleting a room removes the walls that no surviving room shares.
  for (const room of floor.rooms.filter((r) => ids.has(r.id))) {
    for (const wallId of room.wallIds) {
      const shared = floor.rooms.some((r) => !ids.has(r.id) && r.wallIds.includes(wallId));
      if (!shared) walls.add(wallId);
    }
  }
  return deriveFloor({
    ...floor,
    walls: floor.walls.filter((w) => !walls.has(w.id)),
    openings: floor.openings.filter((o) => !ids.has(o.id) && !walls.has(o.wallId)),
    dimensions: floor.dimensions.filter((d) => !ids.has(d.id)),
    annotations: floor.annotations.filter((a) => !ids.has(a.id)),
    ...(floor.stairs ? { stairs: floor.stairs.filter((s) => !ids.has(s.id)) } : {}),
    furniture: floor.furniture.filter((f) => !ids.has(f.id)),
  });
}

export interface Clipboard {
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  dimensions: Floor['dimensions'];
  annotations: Floor['annotations'];
  stairs: NonNullable<Floor['stairs']>;
  furniture: Floor['furniture'];
}

export function copyItems(floor: Floor, ids: ReadonlySet<string>): Clipboard {
  const wallIds = selectedWalls(floor, ids);
  return {
    walls: floor.walls.filter((w) => wallIds.has(w.id)),
    openings: floor.openings.filter((o) => wallIds.has(o.wallId)),
    rooms: floor.rooms.filter((r) => r.wallIds.every((id) => wallIds.has(id))),
    dimensions: floor.dimensions.filter((d) => ids.has(d.id)),
    annotations: floor.annotations.filter((a) => ids.has(a.id)),
    stairs: (floor.stairs ?? []).filter((s) => ids.has(s.id)),
    furniture: floor.furniture.filter((f) => ids.has(f.id)),
  };
}

/** Pastes with fresh ids, shifted by `delta`. Fails rather than stacking walls on walls. */
export function pasteItems(
  floor: Floor,
  clip: Clipboard,
  delta: Point,
): { floor: Floor; ids: string[] } {
  const wallIds = new Map(clip.walls.map((w) => [w.id, uid()]));
  const move = (p: Point) => tidy(add(p, delta));
  const walls = clip.walls.map((w) => ({
    ...w,
    id: wallIds.get(w.id) as string,
    floorId: floor.id,
    start: move(w.start),
    end: move(w.end),
  }));
  const clash = walls.some((w) => {
    const gaps = uncovered(floor.walls, w.start, w.end);
    const free = gaps.reduce((sum, [from, to]) => sum + to - from, 0);
    return free < wallLength(w) - MIN_WALL;
  });
  if (clash) fail('The copy would sit on top of existing walls. Move the original first.');
  const openings = clip.openings.map((o) => ({
    ...o,
    id: uid(),
    wallId: wallIds.get(o.wallId) as string,
  }));
  const rooms = clip.rooms.map((r) => ({
    ...r,
    id: uid(),
    name: `${r.name} copy`,
    floorId: floor.id,
    wallIds: r.wallIds.map((id) => wallIds.get(id) as string),
    polygon: r.polygon.map(move),
  }));
  const dimensions = clip.dimensions.map((d) => ({
    ...d,
    id: uid(),
    start: move(d.start),
    end: move(d.end),
  }));
  const annotations = clip.annotations.map((a) => ({
    ...a,
    id: uid(),
    position: move(a.position),
  }));
  const stairs = clip.stairs.map((s) => ({ ...s, id: uid(), position: move(s.position) }));
  const groups = new Map<string, string>();
  const furniture = clip.furniture.map((f) => {
    // Copies of a group form a group of their own.
    if (f.groupId && !groups.has(f.groupId)) groups.set(f.groupId, uid());
    return {
      ...f,
      id: uid(),
      position: { ...move(f.position), z: f.position.z },
      ...(f.groupId ? { groupId: groups.get(f.groupId) as string } : {}),
    };
  });
  const next = deriveFloor({
    ...floor,
    ...(stairs.length ? { stairs: [...(floor.stairs ?? []), ...stairs] } : {}),
    furniture: [...floor.furniture, ...furniture],
    walls: [...floor.walls, ...walls],
    openings: [...floor.openings, ...openings],
    rooms: [...floor.rooms, ...rooms],
    dimensions: [...floor.dimensions, ...dimensions],
    annotations: [...floor.annotations, ...annotations],
  });
  return {
    floor: checkOpenings(floor, next),
    ids: [...walls, ...dimensions, ...annotations, ...stairs, ...furniture].map((item) => item.id),
  };
}

export function addDimension(floor: Floor, start: Point, end: Point, offset = 0.4): Floor {
  if (same(start, end)) fail('Pick two different points to measure.');
  const dimension: Dimension = { id: uid(), start: tidy(start), end: tidy(end), offset };
  return { ...floor, dimensions: [...floor.dimensions, dimension] };
}

export function addAnnotation(floor: Floor, position: Point, text: string): Floor {
  const value = text.trim().slice(0, 200);
  if (!value) fail('Type the note’s text.');
  const note = { id: uid(), position: tidy(position), text: value };
  return { ...floor, annotations: [...floor.annotations, note] };
}

export function updateAnnotation(floor: Floor, id: string, text: string): Floor {
  const value = text.trim().slice(0, 200);
  if (!value) fail('Type the note’s text.');
  return {
    ...floor,
    annotations: floor.annotations.map((a) => (a.id === id ? { ...a, text: value } : a)),
  };
}

/** Where a room's name is drawn. */
export const roomLabelPoint = (room: Room) => labelPoint(room.polygon);

/**
 * Joins two walls: walls in line become one, and walls at an angle are extended or trimmed to
 * meet at a corner.
 */
export function joinWalls(floor: Floor, firstId: string, secondId: string): Floor {
  const a = floor.walls.find((w) => w.id === firstId);
  const b = floor.walls.find((w) => w.id === secondId);
  if (!a || !b || a === b) return fail('Select two walls to join.');
  const u = unit(a.start, a.end);
  const v = unit(b.start, b.end);

  if (Math.abs(cross(u, v)) < 0.02) {
    const apart = Math.abs(cross(u, sub(b.start, a.start)));
    if (apart > Math.max(a.thickness, b.thickness)) {
      return fail('Those walls run side by side, so they can’t be joined.');
    }
    const along = (p: Point) => dot(u, sub(p, a.start));
    const all = [a.start, a.end, b.start, b.end].map(along);
    const at = (t: number) => tidy(add(a.start, { x: u.x * t, y: u.y * t }));
    const merged: Wall = { ...a, start: at(Math.min(...all)), end: at(Math.max(...all)) };
    // Openings keep their place on the plan, measured from the new start.
    const openings = floor.openings.map((o) => {
      if (o.wallId !== a.id && o.wallId !== b.id) return o;
      const host = o.wallId === a.id ? a : b;
      const dir = unit(host.start, host.end);
      const from = add(host.start, { x: dir.x * o.offset, y: dir.y * o.offset });
      const to = add(from, { x: dir.x * o.width, y: dir.y * o.width });
      const offset = Math.min(along(from), along(to)) - Math.min(...all);
      return { ...o, wallId: a.id, offset };
    });
    const walls = floor.walls.filter((w) => w.id !== b.id).map((w) => (w.id === a.id ? merged : w));
    return checkOpenings(floor, deriveFloor({ ...floor, walls, openings }));
  }

  const t = cross(sub(b.start, a.start), v) / cross(u, v);
  const corner = tidy(add(a.start, { x: u.x * t, y: u.y * t }));
  const nearest = (w: Wall) =>
    Math.hypot(w.start.x - corner.x, w.start.y - corner.y) <
    Math.hypot(w.end.x - corner.x, w.end.y - corner.y)
      ? w.start
      : w.end;
  // A wall that already runs past the corner stays as it is, giving a T-junction.
  const moves = [a, b]
    .filter((w) => projectOnSegment(corner, w.start, w.end).distance > EPS)
    .map((w) => ({ from: nearest(w), to: corner }));
  if (!moves.length) return fail('Those walls already meet.');
  return moveJoints(floor, moves);
}

/** Resizes a whole floor, for when the drawing was calibrated to the wrong length. */
export function scaleFloor(floor: Floor, factor: number): Floor {
  if (!(factor > 0.05 && factor < 20)) return fail('That’s too far from the current size.');
  const at = (p: Point) => tidy({ x: p.x * factor, y: p.y * factor });
  return deriveFloor({
    ...floor,
    walls: floor.walls.map((w) => ({
      ...w,
      start: at(w.start),
      end: at(w.end),
      thickness: w.thickness * factor,
    })),
    openings: floor.openings.map((o) => ({
      ...o,
      offset: o.offset * factor,
      width: o.width * factor,
    })),
    dimensions: floor.dimensions.map((d) => ({
      ...d,
      start: at(d.start),
      end: at(d.end),
      offset: d.offset * factor,
    })),
    annotations: floor.annotations.map((n) => ({ ...n, position: at(n.position) })),
    furniture: floor.furniture.map((f) => ({
      ...f,
      position: { ...at(f.position), z: f.position.z },
    })),
    ...(floor.stairs
      ? {
          stairs: floor.stairs.map((st) => ({
            ...st,
            position: at(st.position),
            width: st.width * factor,
          })),
        }
      : {}),
    ...(floor.reference
      ? {
          reference: {
            ...floor.reference,
            metresPerPixel: floor.reference.metresPerPixel * factor,
            origin: at(floor.reference.origin),
          },
        }
      : {}),
  });
}
