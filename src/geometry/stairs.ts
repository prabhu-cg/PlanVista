/** Straight flights of stairs, and keeping floors stacked on one another. */
import { AppError } from '@/shared/errors/app-error';
import { createFloor, SLAB_M, floorName } from '@/shared/models/factory';
import { deriveFloor } from './derive';
import type { Floor, Point, Project, Stair } from '@/shared/models/types';
import { pointInPolygon } from './polygon';
import { add, scale, tidy } from './vector';

const MAX_RISER = 0.19;

export const DEFAULT_ROOF = { type: 'none', pitch: 30, overhang: 0.3 } as const;

/** How far a flight from this floor has to climb. */
export const stairRise = (floor: Pick<Floor, 'ceilingHeight'>) => floor.ceilingHeight + SLAB_M;

export const stairSteps = (rise: number) => Math.max(2, Math.ceil(rise / MAX_RISER));

export const stairDirection = (stair: Stair): Point => {
  const r = (stair.rotation * Math.PI) / 180;
  return { x: Math.cos(r), y: Math.sin(r) };
};

/** A point `run` metres up the flight and `side` metres across from its centre line. */
export function stairPoint(stair: Stair, run: number, side: number): Point {
  const u = stairDirection(stair);
  return add(stair.position, add(scale(u, run), scale({ x: -u.y, y: u.x }, side)));
}

export interface Tread {
  outline: Point[];
  /** Height of this tread above the floor the flight starts on. */
  top: number;
  /** Height of its underside. Zero where the stair is solid down to the floor. */
  base: number;
}

export interface StairLayout {
  /** One for every riser, from the bottom up. A landing is a wide tread. */
  treads: Tread[];
  /** The line someone climbing follows. */
  path: Point[];
  /** The post a spiral winds around. */
  pole?: Point[];
}

/** A tread laid out in the stair's own terms: distance along, and distance toward the turn. */
type Local = [run: number, across: number][];

const POLE_RADIUS = 0.1;
/** A spiral stops short of a full circle so that no tread sits over another. */
const MAX_SWEEP = (330 * Math.PI) / 180;
const SPIRAL_TREAD = 0.18;
const WINDERS = 3;

const box = (run: [number, number], across: [number, number]): Local => [
  [run[0], across[0]],
  [run[1], across[0]],
  [run[1], across[1]],
  [run[0], across[1]],
];

/**
 * A quarter turn in a square of side `width`: one landing, or wedge-shaped winders that
 * meet at the inner corner. `from` and `to` point from there along the way in and the way out.
 */
function quarter(
  inner: [number, number],
  from: [number, number],
  to: [number, number],
  width: number,
  count: number,
): Local[] {
  const at = (angle: number): [number, number] => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const reach = width / Math.max(c, s);
    return [
      inner[0] + (from[0] * c + to[0] * s) * reach,
      inner[1] + (from[1] * c + to[1] * s) * reach,
    ];
  };
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [(i * Math.PI) / 2 / count, ((i + 1) * Math.PI) / 2 / count];
    const corner = a < Math.PI / 4 - 1e-6 && b > Math.PI / 4 + 1e-6 ? [at(Math.PI / 4)] : [];
    return [inner, at(a), ...corner, at(b)];
  });
}

function turning(stair: Stair, count: number) {
  const { going, width } = stair;
  const half = width / 2;
  const shape = stair.shape ?? 'straight';
  const treads: Local[] = [];
  const flight = (n: number, make: (i: number) => Local) => {
    for (let i = 0; i < n; i++) treads.push(make(i));
  };

  if (shape === 'straight') {
    const landings = stair.landings ?? 0;
    const at = new Set(
      Array.from({ length: landings }, (_, k) =>
        Math.round((count * (k + 1)) / (landings + 1) - 1),
      ),
    );
    let run = 0;
    flight(count, (i) => {
      const from = run;
      run += at.has(i) ? width : going;
      return box([from, run], [-half, half]);
    });
    return {
      treads,
      path: [
        [0, 0],
        [run, 0],
      ] as Local,
    };
  }

  const each = stair.corner === 'winder' ? WINDERS : 1;
  // A U with no gap between its flights turns on one half landing, or six winders.
  const gap = shape === 'u' ? (stair.gap ?? 0) : 0;
  const corners = shape === 'l' || (gap === 0 && each === 1) ? 1 : 2;
  const used = corners * each;
  const middle = gap > 0 ? Math.max(1, Math.min(Math.round(gap / going), count - used - 2)) : 0;
  const first = Math.ceil((count - used - middle) / 2);
  const second = count - used - middle - first;
  const turn = first * going;

  flight(first, (i) => box([i * going, (i + 1) * going], [-half, half]));
  if (shape === 'u' && corners === 1) {
    treads.push(box([turn, turn + width], [-half, half + width]));
  } else {
    treads.push(...quarter([turn, half], [0, -1], [1, 0], width, each));
  }
  if (shape === 'l') {
    flight(second, (i) => box([turn, turn + width], [half + i * going, half + (i + 1) * going]));
    return {
      treads,
      path: [
        [0, 0],
        [turn + half, 0],
        [turn + half, half + second * going],
      ] as Local,
    };
  }
  flight(middle, (i) =>
    box([turn, turn + width], [half + (i * gap) / middle, half + ((i + 1) * gap) / middle]),
  );
  if (corners === 2) treads.push(...quarter([turn, half + gap], [1, 0], [0, 1], width, each));
  const far = half + gap;
  flight(second, (i) => box([turn - (i + 1) * going, turn - i * going], [far, far + width]));
  return {
    treads,
    path: [
      [0, 0],
      [turn + half, 0],
      [turn + half, gap + width],
      [turn - second * going, gap + width],
    ] as Local,
  };
}

function spiral(stair: Stair, count: number, rise: number): StairLayout {
  const u = stairDirection(stair);
  const side = stair.turn === 'left' ? -1 : 1;
  const radius = POLE_RADIUS + stair.width / 2;
  const centre = stairPoint(stair, 0, radius * side);
  const inward = { x: -u.y * side, y: u.x * side };
  const step = Math.min(stair.going / radius, MAX_SWEEP / count);
  const point = (angle: number, r: number) =>
    add(centre, add(scale(inward, -r * Math.cos(angle)), scale(u, r * Math.sin(angle))));
  const riser = rise / count;
  const treads = Array.from({ length: count }, (_, i) => {
    const arc = [0, 0.5, 1].map((f) => (i + f) * step);
    return {
      outline: [
        ...arc.map((a) => point(a, POLE_RADIUS)),
        ...[...arc].reverse().map((a) => point(a, POLE_RADIUS + stair.width)),
      ],
      top: riser * (i + 1),
      base: Math.max(0, riser * (i + 1) - SPIRAL_TREAD),
    };
  });
  return {
    treads,
    path: [
      point(0, radius),
      ...treads.map((_, i) => point((i + 0.5) * step, radius)),
      point(count * step, radius),
    ],
    pole: Array.from({ length: 12 }, (_, i) => point((i * Math.PI) / 6, POLE_RADIUS)),
  };
}

/** Where each tread of a stair lies, whatever its shape. */
export function stairLayout(stair: Stair, floor: Pick<Floor, 'ceilingHeight'>): StairLayout {
  const rise = stairRise(floor);
  const count = stairSteps(rise);
  if (stair.shape === 'spiral') return spiral(stair, count, rise);
  const side = stair.turn === 'left' ? -1 : 1;
  const place = ([run, across]: [number, number]) => stairPoint(stair, run, across * side);
  const { treads, path } = turning(stair, count);
  return {
    treads: treads.map((outline, i) => ({
      outline: outline.map(place),
      top: (rise / count) * (i + 1),
      base: 0,
    })),
    path: path.map(place),
  };
}

/** Every corner of every tread, for framing and box selection. */
export const stairCorners = (stair: Stair, floor: Pick<Floor, 'ceilingHeight'>) =>
  stairLayout(stair, floor).treads.flatMap((t) => t.outline);

export const treadAt = (stair: Stair, floor: Pick<Floor, 'ceilingHeight'>, p: Point) =>
  stairLayout(stair, floor).treads.find((t) => pointInPolygon(p, t.outline));

export function addStair(floor: Floor, at: Point): { floor: Floor; id: string } {
  const stair: Stair = {
    id: crypto.randomUUID(),
    position: tidy(at),
    rotation: 0,
    width: 1,
    going: 0.26,
  };
  return { floor: { ...floor, stairs: [...(floor.stairs ?? []), stair] }, id: stair.id };
}

export function updateStair(floor: Floor, id: string, patch: Partial<Stair>): Floor {
  const fail = (message: string): never => {
    throw new AppError('validation', message);
  };
  if (patch.width !== undefined && (patch.width < 0.6 || patch.width > 3)) {
    fail('Use a stair width between 60 cm and 3 m.');
  }
  if (patch.going !== undefined && (patch.going < 0.22 || patch.going > 0.4)) {
    fail('Use a tread depth between 22 and 40 cm.');
  }
  if (patch.gap !== undefined && (patch.gap < 0 || patch.gap > 1.5)) {
    fail('Use a gap of 1.5 m or less.');
  }
  return {
    ...floor,
    stairs: (floor.stairs ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
  };
}

/**
 * A starting point for the storey above: the same walls, windows and inside doors, so the
 * stairs arrive somewhere. Doors to outside are left out, as they would open onto a drop.
 */
export function floorAbove(floor: Floor, level: number): Floor {
  const next = createFloor(level, floor.ceilingHeight);
  const ids = new Map(floor.walls.map((w) => [w.id, crypto.randomUUID()]));
  const inside = (wallId: string) =>
    floor.rooms.filter((r) => r.wallIds.includes(wallId)).length > 1;
  const openings = floor.openings
    .filter((o) => o.kind === 'window' || inside(o.wallId))
    .map((o) => ({ ...o, id: crypto.randomUUID(), wallId: ids.get(o.wallId) as string }));
  return deriveFloor({
    ...next,
    walls: floor.walls.map((w) => {
      const id = ids.get(w.id) as string;
      return {
        ...w,
        id,
        floorId: next.id,
        openingIds: openings.filter((o) => o.wallId === id).map((o) => o.id),
      };
    }),
    openings,
    // So each room keeps its name, type and finishes.
    rooms: floor.rooms.map((r) => ({
      ...r,
      id: crypto.randomUUID(),
      floorId: next.id,
      wallIds: r.wallIds.map((id) => ids.get(id) as string),
    })),
  });
}

/** Sits each floor on the ceiling and slab of the one below, with the ground floor at zero. */
export function restack(project: Project): Project {
  const order = [...project.floors].sort((a, b) => a.level - b.level);
  const ground = order.findIndex((f) => f.level === 0);
  const height = (f: Floor) => f.ceilingHeight + SLAB_M;
  const base = -order.slice(0, Math.max(0, ground)).reduce((sum, f) => sum + height(f), 0);
  const elevations = new Map<string, number>();
  order.reduce((at, floor) => {
    elevations.set(floor.id, Math.round(at * 1000) / 1000);
    return at + height(floor);
  }, base);
  if (project.floors.every((f) => f.elevation === elevations.get(f.id))) return project;
  return {
    ...project,
    floors: project.floors.map((f) =>
      f.elevation === elevations.get(f.id)
        ? f
        : { ...f, elevation: elevations.get(f.id) as number },
    ),
  };
}

/** Changes a floor's ceiling; walls that reached the old ceiling follow it. */
export function setCeiling(floor: Floor, ceilingHeight: number): Floor {
  if (!(ceilingHeight >= 2 && ceilingHeight <= 6)) {
    throw new AppError('validation', 'Use a height between 2 m and 6 m.');
  }
  const openingsTop = floor.openings.reduce((top, o) => Math.max(top, o.sillHeight + o.height), 0);
  if (openingsTop > ceilingHeight + 0.001) {
    throw new AppError('validation', 'Lower the taller doors and windows first.');
  }
  return {
    ...floor,
    ceilingHeight,
    walls: floor.walls.map((w) =>
      Math.abs(w.height - floor.ceilingHeight) < 1e-6 ? { ...w, height: ceilingHeight } : w,
    ),
  };
}

/**
 * Takes an upper floor out, moving the ones above it down. Floors still carrying their
 * automatic name are renumbered; renamed ones keep their name. The ground floor stays.
 */
export function removeFloor(project: Project, floorId: string): Project {
  const gone = project.floors.find((f) => f.id === floorId);
  if (!gone || gone.level <= 0) return project;
  return restack({
    ...project,
    floors: project.floors
      .filter((f) => f.id !== floorId)
      .map((f) => {
        if (f.level < gone.level) return f;
        const level = f.level - 1;
        const name = f.name === floorName(f.level) ? floorName(level) : f.name;
        return { ...f, level, name };
      }),
  });
}
