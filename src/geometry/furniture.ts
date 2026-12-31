/**
 * Placing furniture: footprints, snapping to walls, and what overlaps what.
 * Rotation is in degrees clockwise on the plan. At 0 an item's back is toward the top of the
 * plan and its front faces down.
 */
import { AppError } from '@/shared/errors/app-error';
import type { Floor, FurnitureItem, Point, Room } from '@/shared/models/types';
import { pointInPolygon } from './polygon';
import { add, projectOnSegment, scale, tidy, unit } from './vector';

/** What placement needs to know about a catalogue item. */
export interface Placeable {
  key: string;
  name: string;
  size: FurnitureItem['size'];
  mount: 'floor' | 'wall' | 'ceiling';
  elevation?: number;
  flat?: boolean;
}

export const facing = (rotation: number): Point => {
  const r = (rotation * Math.PI) / 180;
  return { x: -Math.sin(r), y: Math.cos(r) };
};

export const normalAngle = (degrees: number) =>
  (((Math.round(degrees * 10) / 10) % 360) + 360) % 360;

/** The four corners on the plan: back left, back right, front right, front left. */
export function footprint(item: {
  position: Point;
  rotation: number;
  size: { width: number; depth: number };
}): Point[] {
  const front = facing(item.rotation);
  const right = { x: front.y, y: -front.x };
  const corner = (x: number, z: number) =>
    add(
      item.position,
      add(scale(right, (x * item.size.width) / 2), scale(front, (z * item.size.depth) / 2)),
    );
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

/** Whether two convex shapes overlap by more than `slack` metres. */
export function overlaps(a: Point[], b: Point[], slack = 0.01): boolean {
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i] as Point;
      const q = shape[(i + 1) % shape.length] as Point;
      const axis = unit(p, q);
      const n = { x: -axis.y, y: axis.x };
      const range = (points: Point[]) => {
        const along = points.map((v) => v.x * n.x + v.y * n.y);
        return [Math.min(...along), Math.max(...along)] as const;
      };
      const [a1, a2] = range(a);
      const [b1, b2] = range(b);
      if (a2 - slack <= b1 || b2 - slack <= a1) return false;
    }
  }
  return true;
}

export const roomAt = (floor: Floor, p: Point): Room | undefined =>
  [...floor.rooms].sort((a, b) => a.area - b.area).find((r) => pointInPolygon(p, r.polygon));

const withRoom = (floor: Floor, item: FurnitureItem): FurnitureItem => {
  const roomId = roomAt(floor, item.position)?.id;
  const rest = { ...item };
  delete rest.roomId;
  return roomId ? { ...rest, roomId } : rest;
};

export interface Snapped {
  position: Point;
  rotation: number;
}

const WALL_REACH = 0.25;

/**
 * Sits an item flat against a wall it is near, back to the wall. Otherwise the position is
 * rounded to the grid step.
 */
export function snapToWall(
  floor: Floor,
  item: { position: Point; rotation: number; size: { width: number; depth: number } },
  step = 0.05,
): Snapped {
  const half = item.size.depth / 2;
  const near = floor.walls
    .map((wall) => {
      const on = projectOnSegment(item.position, wall.start, wall.end);
      return { wall, on, gap: on.distance - wall.thickness / 2 - half };
    })
    .filter(({ on, gap }) => on.t > 0 && on.t < 1 && gap < WALL_REACH && on.distance > 1e-6)
    .sort((a, b) => a.gap - b.gap)[0];
  if (!near) {
    const round = (n: number) => Math.round(n / step) * step;
    return {
      position: tidy({ x: round(item.position.x), y: round(item.position.y) }),
      rotation: item.rotation,
    };
  }
  const away = unit(near.on.point, item.position);
  return {
    position: tidy(add(near.on.point, scale(away, near.wall.thickness / 2 + half))),
    rotation: normalAngle((Math.atan2(-away.x, away.y) * 180) / Math.PI),
  };
}

/** How high an item's underside is, by default. */
export const restingHeight = (asset: Placeable, ceiling: number) =>
  asset.mount === 'ceiling'
    ? Math.max(0, ceiling - asset.size.height)
    : asset.mount === 'wall'
      ? (asset.elevation ?? 1)
      : 0;

export function addFurniture(
  floor: Floor,
  asset: Placeable,
  at: Point,
  rotation = 0,
): { floor: Floor; id: string } {
  const room = roomAt(floor, at);
  const item = withRoom(floor, {
    id: crypto.randomUUID(),
    catalogueKey: asset.key,
    name: asset.name,
    position: {
      ...tidy(at),
      z: restingHeight(asset, room?.ceilingHeight ?? floor.ceilingHeight),
    },
    rotation: normalAngle(rotation),
    size: { ...asset.size },
  });
  return { floor: { ...floor, furniture: [...floor.furniture, item] }, id: item.id };
}

/** Small things that sit on whatever they are dropped on. */
const STACKS = new Set(['tv', 'desk-lamp', 'vase', 'brass-vase', 'plant-small', 'clock']);

/** Puts an item down where it was dropped: against a near wall, or on top of a table. */
export function dropFurniture(
  floor: Floor,
  asset: Placeable,
  at: Point,
): { floor: Floor; id: string } {
  const under = STACKS.has(asset.key)
    ? floor.furniture
        .filter((f) => f.position.z + f.size.height <= 1.2 && pointInPolygon(at, footprint(f)))
        .sort((a, b) => b.position.z + b.size.height - (a.position.z + a.size.height))[0]
    : undefined;
  if (under) {
    const placed = addFurniture(floor, asset, at, under.rotation);
    const top = under.position.z + under.size.height;
    return {
      floor: updateFurniture(placed.floor, placed.id, { position: { ...at, z: top } }),
      id: placed.id,
    };
  }
  const { position, rotation } = snapToWall(floor, { position: at, rotation: 0, size: asset.size });
  return addFurniture(floor, asset, position, rotation);
}

export function updateFurniture(
  floor: Floor,
  id: string,
  patch: Partial<Pick<FurnitureItem, 'position' | 'rotation' | 'size' | 'materialId' | 'name'>>,
): Floor {
  if (patch.size) {
    const { width, depth, height } = patch.size;
    if ([width, depth, height].some((n) => !(n >= 0.01 && n <= 10))) {
      throw new AppError('validation', 'Each side must be between 1 cm and 10 m.');
    }
  }
  return {
    ...floor,
    furniture: floor.furniture.map((f) =>
      f.id === id
        ? withRoom(floor, {
            ...f,
            ...patch,
            rotation: normalAngle(patch.rotation ?? f.rotation),
          })
        : f,
    ),
  };
}

/** Turns items about their shared middle. */
export function rotateFurniture(floor: Floor, ids: ReadonlySet<string>, degrees: number): Floor {
  const chosen = floor.furniture.filter((f) => ids.has(f.id));
  if (!chosen.length) return floor;
  const middle = {
    x: chosen.reduce((sum, f) => sum + f.position.x, 0) / chosen.length,
    y: chosen.reduce((sum, f) => sum + f.position.y, 0) / chosen.length,
  };
  const r = (degrees * Math.PI) / 180;
  return {
    ...floor,
    furniture: floor.furniture.map((f) => {
      if (!ids.has(f.id)) return f;
      const [dx, dy] = [f.position.x - middle.x, f.position.y - middle.y];
      const turned = tidy({
        x: middle.x + dx * Math.cos(r) - dy * Math.sin(r),
        y: middle.y + dx * Math.sin(r) + dy * Math.cos(r),
      });
      return withRoom(floor, {
        ...f,
        position: { ...turned, z: f.position.z },
        rotation: normalAngle(f.rotation + degrees),
      });
    }),
  };
}

/** Selecting one item of a group selects all of it. */
export function expandGroups(floor: Floor, ids: ReadonlySet<string>): ReadonlySet<string> {
  const groups = new Set(
    floor.furniture.flatMap((f) => (ids.has(f.id) && f.groupId ? [f.groupId] : [])),
  );
  if (!groups.size) return ids;
  return new Set([
    ...ids,
    ...floor.furniture.filter((f) => f.groupId && groups.has(f.groupId)).map((f) => f.id),
  ]);
}

export function groupFurniture(floor: Floor, ids: ReadonlySet<string>, group: boolean): Floor {
  const groupId = crypto.randomUUID();
  return {
    ...floor,
    furniture: floor.furniture.map((f) => {
      if (!ids.has(f.id)) return f;
      const rest = { ...f };
      delete rest.groupId;
      return group ? { ...rest, groupId } : rest;
    }),
  };
}

export interface Clash {
  message: string;
  ids: string[];
}

/** Space a door needs in front of and behind it. */
const DOOR_CLEARANCE = 0.6;

export function doorZones(floor: Floor): { id: string; area: Point[] }[] {
  return floor.openings.flatMap((o) => {
    const wall = floor.walls.find((w) => w.id === o.wallId);
    if (!wall || o.kind !== 'door') return [];
    const u = unit(wall.start, wall.end);
    const n = { x: -u.y, y: u.x };
    const reach = wall.thickness / 2 + DOOR_CLEARANCE;
    const at = (along: number, across: number) =>
      add(wall.start, add(scale(u, along), scale(n, across)));
    return [
      {
        id: o.id,
        area: [
          at(o.offset, -reach),
          at(o.offset + o.width, -reach),
          at(o.offset + o.width, reach),
          at(o.offset, reach),
        ],
      },
    ];
  });
}

export function wallShape(wall: Floor['walls'][number]): Point[] {
  const u = unit(wall.start, wall.end);
  const half = scale({ x: -u.y, y: u.x }, wall.thickness / 2);
  const back = scale(half, -1);
  return [add(wall.start, half), add(wall.end, half), add(wall.end, back), add(wall.start, back)];
}

const spans = (f: FurnitureItem) => [f.position.z, f.position.z + f.size.height] as const;

/** Items standing in one another, in a wall, or across a doorway. */
export function clashes(floor: Floor): Clash[] {
  const solid = floor.furniture
    // Rugs and mats lie under everything.
    .filter((f) => f.size.height >= 0.03)
    .map((f) => ({ item: f, shape: footprint(f), span: spans(f) }));
  const found: Clash[] = [];
  solid.forEach((a, i) => {
    for (const b of solid.slice(i + 1)) {
      const level = a.span[0] < b.span[1] - 0.01 && b.span[0] < a.span[1] - 0.01;
      if (level && overlaps(a.shape, b.shape)) {
        found.push({
          message: `${a.item.name} overlaps ${b.item.name.toLowerCase()}.`,
          ids: [a.item.id, b.item.id],
        });
      }
    }
    const wall = floor.walls.find((w) => overlaps(a.shape, wallShape(w), 0.02));
    if (wall) {
      found.push({ message: `${a.item.name} runs into a wall.`, ids: [a.item.id, wall.id] });
    }
    const door = doorZones(floor).find((d) => a.span[0] < 2 && overlaps(a.shape, d.area, 0.05));
    if (door) {
      found.push({ message: `${a.item.name} is in the way of a door.`, ids: [a.item.id, door.id] });
    }
  });
  return found;
}
