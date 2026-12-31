/**
 * Lays out a room's furniture by rules: big pieces back to a wall, clear of doors and windows,
 * with the small things placed around them. The same room and style always give the same result.
 */
import { findAsset, type Asset } from '@/assets/catalogue';
import {
  doorZones,
  facing,
  footprint,
  normalAngle,
  overlaps,
  restingHeight,
  wallShape,
} from '@/geometry/furniture';
import { labelPoint, pointInPolygon } from '@/geometry/polygon';
import { treadAt } from '@/geometry/stairs';
import { add, projectOnSegment, scale, unit } from '@/geometry/vector';
import type { Floor, FurnitureItem, Point, Room } from '@/shared/models/types';
import { findPreset, presets, type Preset, type Slot } from './presets';

interface Spot {
  position: Point;
  rotation: number;
}

const WOODEN = new Set([
  'wardrobe',
  'dresser',
  'counter',
  'sink',
  'hob',
  'wall-cabinet',
  'island',
  'vanity',
  'sideboard',
  'shoe-cabinet',
  'desk',
  'table-small',
  'bookcase',
]);
const UPHOLSTERED = new Set([
  'bed-double',
  'bed-single',
  'diwan',
  'swing',
  'rug',
  'curtain',
  'office-chair',
  'towel-rail',
]);

function finishOf(asset: Asset, preset: Preset) {
  if (UPHOLSTERED.has(asset.key)) return preset.upholstery;
  return WOODEN.has(asset.key) ? preset.joinery : undefined;
}

function createPlanner(floor: Floor, room: Room, preset: Preset) {
  const placed: FurnitureItem[] = [];
  const walls = floor.walls.filter((w) => room.wallIds.includes(w.id));
  const doors = doorZones(floor).map((d) => d.area);
  const windows = floor.openings.flatMap((o) => {
    const wall = floor.walls.find((w) => w.id === o.wallId);
    if (!wall || o.kind !== 'window') return [];
    const u = unit(wall.start, wall.end);
    const n = scale({ x: -u.y, y: u.x }, wall.thickness / 2 + 0.3);
    const [a, b] = [
      add(wall.start, scale(u, o.offset)),
      add(wall.start, scale(u, o.offset + o.width)),
    ];
    return [
      {
        sill: o.sillHeight,
        area: [add(a, n), add(b, n), add(b, scale(n, -1)), add(a, scale(n, -1))],
      },
    ];
  });
  const ceiling = room.ceilingHeight ?? floor.ceilingHeight;

  const make = (asset: Asset, spot: Spot, z = restingHeight(asset, ceiling)): FurnitureItem => {
    const materialId = finishOf(asset, preset);
    return {
      id: crypto.randomUUID(),
      roomId: room.id,
      catalogueKey: asset.key,
      name: asset.name,
      position: { ...spot.position, z },
      rotation: normalAngle(spot.rotation),
      size: { ...asset.size },
      ...(materialId ? { materialId } : {}),
    };
  };

  const fits = (item: FurnitureItem) => {
    const shape = footprint(item);
    // Pulled in a touch so that touching a wall counts as inside.
    const inner = footprint({
      ...item,
      size: { width: item.size.width - 0.04, depth: Math.max(0.01, item.size.depth - 0.04) },
    });
    if (!inner.every((p) => pointInPolygon(p, room.polygon))) return false;
    if (floor.walls.some((w) => overlaps(shape, wallShape(w), 0.02))) return false;
    if (item.size.height < 0.03) return true;
    const [low, high] = [item.position.z, item.position.z + item.size.height];
    if (low < 2 && doors.some((d) => overlaps(shape, d))) return false;
    if (windows.some((w) => high > w.sill + 0.05 && overlaps(shape, w.area))) return false;
    if (low < 0.1 && (floor.stairs ?? []).some((s) => shape.some((p) => treadAt(s, floor, p)))) {
      return false;
    }
    return !placed.some(
      (other) =>
        other.size.height >= 0.03 &&
        low < other.position.z + other.size.height - 0.01 &&
        other.position.z < high - 0.01 &&
        overlaps(shape, footprint(other)),
    );
  };

  const tryPlace = (asset: Asset, spots: Spot[], z?: number) => {
    for (const spot of spots) {
      const item = make(asset, spot, z);
      if (fits(item)) {
        placed.push(item);
        return item;
      }
    }
    return undefined;
  };

  /** Every place along the room's walls, best first. */
  const alongWalls = (
    asset: Asset,
    score: (spot: Spot, fromEnd: number, run: number) => number,
  ) => {
    const found: { spot: Spot; value: number }[] = [];
    for (const wall of walls) {
      const u = unit(wall.start, wall.end);
      const length = projectOnSegment(wall.end, wall.start, wall.end).t
        ? Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y)
        : 0;
      for (const side of [1, -1]) {
        const n = scale({ x: -u.y, y: u.x }, side);
        const out = wall.thickness / 2 + asset.size.depth / 2 + 0.005;
        const rotation = (Math.atan2(-n.x, n.y) * 180) / Math.PI;
        for (let s = asset.size.width / 2; s <= length - asset.size.width / 2; s += 0.1) {
          const position = add(wall.start, add(scale(u, s), scale(n, out)));
          if (!pointInPolygon(position, room.polygon)) continue;
          const spot = { position, rotation };
          const fromEnd = Math.min(s, length - s) - asset.size.width / 2;
          found.push({ spot, value: score(spot, fromEnd, length) });
        }
      }
    }
    return found.sort((a, b) => b.value - a.value).map((f) => f.spot);
  };

  const asset = (key: string) => findAsset(key) as Asset;
  const pick = (slot: Slot) => asset(preset.picks[slot]);

  return {
    placed,
    pick,
    asset,
    /** Centred on a long wall. */
    wall: (a: Asset) =>
      tryPlace(
        a,
        alongWalls(a, (_, fromEnd, run) => run + fromEnd * 2),
      ),
    corner: (a: Asset) =>
      tryPlace(
        a,
        alongWalls(a, (_, fromEnd) => -fromEnd),
      ),
    /** On the wall facing an item, as nearly opposite it as possible. */
    opposite(a: Asset, anchor: FurnitureItem) {
      const front = facing(anchor.rotation);
      return tryPlace(
        a,
        alongWalls(a, (spot) => {
          const [dx, dy] = [
            spot.position.x - anchor.position.x,
            spot.position.y - anchor.position.y,
          ];
          const ahead = dx * front.x + dy * front.y;
          const aside = Math.abs(dx * front.y - dy * front.x);
          const turned = Math.cos(((spot.rotation - anchor.rotation - 180) * Math.PI) / 180);
          return turned * 10 - aside * 3 + Math.min(ahead, 4);
        }),
      );
    },
    front(a: Asset, anchor: FurnitureItem, gap: number, turn = 0) {
      const reach = anchor.size.depth / 2 + gap + a.size.depth / 2;
      const position = add(anchor.position, scale(facing(anchor.rotation), reach));
      return tryPlace(a, [{ position, rotation: anchor.rotation + turn }]);
    },
    /** Both sides of an item, backs level with its back. */
    beside(a: Asset, anchor: FurnitureItem) {
      const front = facing(anchor.rotation);
      const right = { x: front.y, y: -front.x };
      const back = (a.size.depth - anchor.size.depth) / 2;
      for (const side of [-1, 1]) {
        const over = (anchor.size.width + a.size.width) / 2 + 0.05;
        const position = add(anchor.position, add(scale(right, side * over), scale(front, back)));
        tryPlace(a, [{ position, rotation: anchor.rotation }]);
      }
    },
    /** Chairs facing a table from its long sides. */
    around(a: Asset, table: FurnitureItem) {
      const front = facing(table.rotation);
      const right = { x: front.y, y: -front.x };
      const out = table.size.depth / 2 + a.size.depth / 2 + 0.03;
      const seats = table.size.width >= 1.7 ? [-0.55, 0, 0.55] : [-0.28, 0.28];
      for (const side of [-1, 1]) {
        for (const x of seats) {
          const position = add(table.position, add(scale(right, x), scale(front, side * out)));
          tryPlace(a, [{ position, rotation: table.rotation + (side < 0 ? 0 : 180) }]);
        }
      }
    },
    /** As near the middle of the room as it goes. */
    middle(a: Asset) {
      const centre = labelPoint(room.polygon);
      const offsets = [0, -0.4, 0.4, -0.8, 0.8, -1.2, 1.2, -1.8, 1.8];
      const spots = offsets
        .flatMap((x) => offsets.map((y) => ({ x, y })))
        .sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y))
        .flatMap((o) => [0, 90].map((rotation) => ({ position: add(centre, o), rotation })));
      return tryPlace(a, spots);
    },
    /** Resting on or hung above an item. */
    above(a: Asset, anchor: FurnitureItem, z: number) {
      const back = (a.size.depth - anchor.size.depth) / 2;
      const position = add(anchor.position, scale(facing(anchor.rotation), back));
      return tryPlace(a, [{ position, rotation: anchor.rotation }], z);
    },
    overhead(a: Asset, over?: FurnitureItem) {
      const position = over ? { x: over.position.x, y: over.position.y } : labelPoint(room.polygon);
      return tryPlace(a, [{ position, rotation: 0 }]);
    },
    /** A rug under and in front of an item. */
    rug(anchor: FurnitureItem, forward: number) {
      const position = add(anchor.position, scale(facing(anchor.rotation), forward));
      return tryPlace(asset('rug'), [{ position, rotation: anchor.rotation }], 0);
    },
  };
}

type Planner = ReturnType<typeof createPlanner>;

function living(plan: Planner, room: Room) {
  const sofa = plan.wall(plan.pick('sofa')) ?? plan.wall(plan.asset('sofa'));
  if (sofa) {
    plan.rug(sofa, 0.9);
    plan.front(plan.pick('coffee'), sofa, 0.45);
    const unit = plan.opposite(plan.pick('tvUnit'), sofa);
    if (unit) plan.above(plan.asset('tv'), unit, unit.size.height);
    plan.above(plan.asset('picture'), sofa, 1.3);
  }
  plan.corner(plan.pick('armchair'));
  plan.corner(plan.asset('floor-lamp'));
  plan.corner(plan.pick('accent'));
  // A room big enough to eat in as well gets a table.
  if (room.area > 18) {
    const table = plan.middle(plan.asset('table-small'));
    if (table) plan.around(plan.pick('chair'), table);
  }
  plan.overhead(plan.pick('ceiling'));
}

const layouts: Record<Room['type'], (plan: Planner, room: Room) => void> = {
  living,
  bedroom(plan) {
    const bed = plan.wall(plan.pick('bed')) ?? plan.wall(plan.asset('bed-single')) ?? undefined;
    if (bed) {
      plan.beside(plan.pick('nightstand'), bed);
      plan.rug(bed, 0.7);
    }
    plan.corner(plan.pick('wardrobe'));
    plan.wall(plan.asset('dresser'));
    plan.corner(plan.pick('accent'));
    plan.overhead(plan.pick('ceiling'));
  },
  kitchen(plan) {
    plan.corner(plan.asset('fridge'));
    plan.wall(plan.asset('sink'));
    plan.wall(plan.asset('hob'));
    for (let i = 0; i < 2; i++) plan.corner(plan.asset('counter'));
    plan.wall(plan.asset('wall-cabinet'));
    plan.overhead(plan.asset('pendant'));
  },
  bathroom(plan) {
    plan.corner(plan.asset('shower'));
    plan.wall(plan.asset('toilet'));
    const vanity = plan.wall(plan.asset('vanity'));
    if (vanity) plan.above(plan.asset('mirror'), vanity, 1.15);
    plan.wall(plan.asset('towel-rail'));
  },
  dining(plan) {
    const table = plan.middle(plan.pick('dining')) ?? plan.middle(plan.asset('table-small'));
    if (table) plan.around(plan.pick('chair'), table);
    plan.wall(plan.pick('storage'));
    plan.corner(plan.pick('accent'));
    plan.overhead(plan.pick('ceiling'), table);
  },
  study(plan) {
    const desk = plan.wall(plan.pick('desk')) ?? plan.wall(plan.asset('desk'));
    if (desk) plan.front(plan.asset('office-chair'), desk, 0.02, 180);
    plan.wall(plan.asset('bookcase'));
    plan.corner(plan.pick('accent'));
    plan.overhead(plan.pick('ceiling'));
  },
  hallway(plan) {
    plan.wall(plan.asset('shoe-cabinet'));
    plan.wall(plan.asset('mirror'));
    plan.overhead(plan.asset('pendant'));
  },
  other(plan) {
    plan.wall(plan.pick('storage'));
    plan.corner(plan.pick('accent'));
    plan.overhead(plan.pick('ceiling'));
  },
};

/**
 * A clear place for one more item: wall pieces on a wall, ceiling pieces overhead, the rest in
 * open floor. Undefined when nothing is free.
 */
export function freeSpot(floor: Floor, roomId: string, asset: Asset): Spot | undefined {
  const room = floor.rooms.find((r) => r.id === roomId);
  if (!room) return undefined;
  const planner = createPlanner(floor, room, presets[0] as Preset);
  planner.placed.push(...floor.furniture);
  const item =
    asset.mount === 'ceiling'
      ? planner.overhead(asset)
      : asset.mount === 'wall'
        ? planner.wall(asset)
        : (planner.middle(asset) ?? planner.wall(asset));
  return item && { position: item.position, rotation: item.rotation };
}

/** Furniture for one room. Nothing on the floor is moved; the caller decides what to replace. */
export function arrangeRoom(floor: Floor, roomId: string, styleId?: string): FurnitureItem[] {
  const room = floor.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const preset = findPreset(styleId ?? room.style) ?? (presets[0] as Preset);
  const planner = createPlanner(floor, room, preset);
  layouts[room.type](planner, room);
  return planner.placed;
}
