import { describe, expect, it } from 'vitest';
import { addOpening, addRoom, addWall } from '@/geometry/operations';
import {
  addStair,
  floorAbove,
  restack,
  setCeiling,
  stairLayout,
  stairSteps,
  updateStair,
} from '@/geometry/stairs';
import { validateFloor } from '@/geometry/validate';
import { applyTemplate, templates } from '@/floorplan/templates';
import { createFloor, createProject } from '@/shared/models/factory';
import type { Floor, Point, Project, Stair } from '@/shared/models/types';
import { wallOutlines } from './footprints';
import { generateFloor, generateRoof, type Part } from './generate';
import { startingPoint, walk } from './walk';

/** Signed volume by the divergence theorem, and the sum of area-weighted normals. */
function measure(part: Part) {
  const p = part.positions;
  let volume = 0;
  const leak = [0, 0, 0];
  let misaligned = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => [p[i + k]!, p[i + k + 1]!, p[i + k + 2]!]) as [
      number[],
      number[],
      number[],
    ];
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const n = [
      u[1]! * v[2]! - u[2]! * v[1]!,
      u[2]! * v[0]! - u[0]! * v[2]!,
      u[0]! * v[1]! - u[1]! * v[0]!,
    ];
    volume += (a[0]! * n[0]! + a[1]! * n[1]! + a[2]! * n[2]!) / 6;
    n.forEach((k, axis) => (leak[axis]! += k / 2));
    const stored = [part.normals[i]!, part.normals[i + 1]!, part.normals[i + 2]!];
    if (stored[0]! * n[0]! + stored[1]! * n[1]! + stored[2]! * n[2]! < -1e-9) misaligned++;
  }
  return { volume, leak: Math.hypot(...leak), misaligned };
}

const wallsOf = (parts: Part[]) => parts.filter((p) => p.kind === 'wall');
const volumeOf = (parts: Part[]) => parts.reduce((sum, p) => sum + measure(p).volume, 0);

/** A 4 × 3 m room on wall centres, 0.2 m walls, 2.7 m high. */
const room = () => addRoom(createFloor(0), { x: 0, y: 0 }, { x: 4, y: 3 }, { thickness: 0.2 });
/** Outer rectangle minus inner rectangle, extruded: what four mitred walls must add up to. */
const RING = (4.2 * 3.2 - 3.8 * 2.8) * 2.7;

describe('walls', () => {
  it('mitres corners so a room is one seamless ring, with every solid closed', () => {
    const parts = wallsOf(generateFloor(room()));
    expect(volumeOf(parts)).toBeCloseTo(RING, 4);
    for (const part of parts) {
      expect(measure(part).leak).toBeLessThan(1e-6);
      expect(measure(part).misaligned).toBe(0);
    }
  });

  it('mitres an angled corner to the same point for both walls', () => {
    let floor = addWall(createFloor(0), { x: 0, y: 0 }, { x: 3, y: 0 });
    floor = addWall(floor, { x: 3, y: 0 }, { x: 5, y: 2 });
    const [a, b] = [...wallOutlines(floor.walls).values()];
    const shared = a!.filter((p) => b!.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6));
    expect(shared).toHaveLength(2);
  });

  it('doesn’t double up where a partition meets a wall part way', () => {
    const floor = addWall(room(), { x: 2, y: 0 }, { x: 2, y: 3 }, { thickness: 0.1 });
    const parts = wallsOf(generateFloor(floor));
    expect(volumeOf(parts)).toBeCloseTo(RING + 0.1 * 2.8 * 2.7, 4);
  });

  it('marks faces toward a room as interior and the rest as exterior', () => {
    const [top] = wallsOf(generateFloor(room()));
    const surfaces = top!.groups.map((g) => g.surface);
    expect(surfaces).toContain('interior');
    expect(surfaces).toContain('exterior');
  });
});

describe('openings', () => {
  const withOpening = (kind: 'door' | 'window', patch = {}) => {
    const floor = room();
    return addOpening(floor, kind, floor.walls[0]!.id, 2, patch).floor;
  };

  it.each([
    ['a single door', 'door', {}, 0.9 * 2.1],
    ['a double door', 'door', { style: 'double', width: 1.6 }, 1.6 * 2.1],
    ['a sliding door', 'door', { style: 'sliding', width: 2 }, 2 * 2.1],
    ['a window', 'window', {}, 1.2 * 1.2],
    ['a floor-to-ceiling window', 'window', { sillHeight: 0, height: 2.7 }, 1.2 * 2.7],
    ['a custom opening', 'window', { width: 0.7, height: 0.5, sillHeight: 1.6 }, 0.35],
  ] as const)('cuts a real hole for %s', (_, kind, patch, face) => {
    const parts = wallsOf(generateFloor(withOpening(kind, patch)));
    expect(volumeOf(parts)).toBeCloseTo(RING - face * 0.2, 4);
    for (const part of parts) expect(measure(part).leak).toBeLessThan(1e-6);
  });

  it('leaves no pinholes: every wall edge is shared by two faces', () => {
    for (const part of wallsOf(generateFloor(withOpening('window')))) {
      const edges = new Map<string, number>();
      for (let i = 0; i < part.positions.length; i += 9) {
        const corners = [0, 3, 6].map((k) =>
          part.positions
            .slice(i + k, i + k + 3)
            .map((n) => n.toFixed(4))
            .join(),
        );
        corners.forEach((from, k) => {
          const to = corners[(k + 1) % 3] as string;
          const key = [from, to].sort().join('|');
          edges.set(key, (edges.get(key) ?? 0) + 1);
        });
      }
      expect([...edges.values()].filter((n) => n % 2 !== 0)).toEqual([]);
    }
  });

  it('fills the hole with a frame, and glass for windows', () => {
    const parts = generateFloor(withOpening('window'));
    expect(parts.some((p) => p.kind === 'window')).toBe(true);
    expect(parts.some((p) => p.kind === 'glass')).toBe(true);
  });
});

describe('floors, stairs and roof', () => {
  const twoStorey = (): Project => {
    const project = createProject({ name: 'Two', floorCount: 2 });
    const floors = project.floors.map((f) => addRoom(f, { x: 0, y: 0 }, { x: 5, y: 4 })) as [
      Floor,
      Floor,
    ];
    const withStair = addStair(floors[0], { x: 0.5, y: 1 }).floor;
    return { ...project, floors: [withStair, floors[1]] };
  };
  const heights = (part: Part) => part.positions.filter((_, i) => i % 3 === 1);

  it('stacks floors and follows a changed ceiling', () => {
    const project = twoStorey();
    const taller = restack({
      ...project,
      floors: [setCeiling(project.floors[0]!, 3.2), project.floors[1]!],
    });
    expect(taller.floors[1]!.elevation).toBeCloseTo(3.45);
    expect(taller.floors[0]!.walls[0]!.height).toBe(3.2);
  });

  it('climbs to the next floor and leaves a hole in its slab', () => {
    const [ground, upper] = twoStorey().floors as [Floor, Floor];
    const stair = generateFloor(ground).find((p) => p.kind === 'stair')!;
    expect(Math.max(...heights(stair))).toBeCloseTo(upper.elevation);
    const slab = (parts: Part[]) => measure(parts.find((p) => p.kind === 'slab')!).volume;
    const run = stairSteps(2.95) * 0.26;
    expect(slab(generateFloor(upper)) - slab(generateFloor(upper, ground))).toBeCloseTo(
      run * 1 * 0.25,
      3,
    );
  });

  it.each(['flat', 'gable', 'hip'] as const)('puts a %s roof on the top floor', (type) => {
    const project = { ...twoStorey(), roof: { type, pitch: 30, overhang: 0.3 } };
    const [roof] = generateRoof(project);
    // A pitched roof's eaves hang below the wall tops by the overhang's share of the slope.
    const drop = type === 'flat' ? 0 : 0.3 * Math.tan(Math.PI / 6);
    expect(Math.min(...heights(roof!))).toBeCloseTo(2.95 + 2.7 - drop);
    expect(measure(roof!).leak).toBeLessThan(1e-6);
    expect(measure(roof!).volume).toBeGreaterThan(0);
    expect(measure(roof!).misaligned).toBe(0);
  });

  /** An L: an 8 × 4 m wing and a 4 × 4 m wing below its left end. */
  const ell = (turn = 0) => {
    const spin = (x: number, y: number) => ({
      x: x * Math.cos(turn) - y * Math.sin(turn),
      y: x * Math.sin(turn) + y * Math.cos(turn),
    });
    const points = [spin(0, 0), spin(8, 0), spin(8, 4), spin(4, 4), spin(4, 8), spin(0, 8)];
    return points.reduce(
      (floor, p, i) => addWall(floor, p, points[(i + 1) % points.length]!),
      createFloor(0),
    );
  };

  it.each([
    ['hip', 0],
    ['gable', 0],
    ['hip', 0.5],
    ['gable', 0.5],
  ] as const)('fits a %s roof to an L-shaped floor turned %s rad', (type, turn) => {
    const project = {
      ...createProject({ name: 'L', floorCount: 1 }),
      floors: [ell(turn)],
      roof: { type, pitch: 30, overhang: 0.3 },
    };
    const [roof] = generateRoof(project);
    const body = roof!.groups.find((g) => g.surface === 'body')!;
    const slopes = {
      ...roof!,
      positions: roof!.positions.slice(body.start * 3, (body.start + body.count) * 3),
      normals: roof!.normals.slice(body.start * 3, (body.start + body.count) * 3),
    };
    expect(measure(slopes).leak).toBeLessThan(1e-3);
    expect(measure(slopes).misaligned).toBe(0);
    expect(measure(slopes).volume).toBeGreaterThan(0);
    // Nothing hangs over the empty quarter of the L, beyond the overhang.
    for (let i = 0; i < roof!.positions.length; i += 3) {
      const [x, y] = [roof!.positions[i]!, roof!.positions[i + 2]!];
      const u = x * Math.cos(turn) + y * Math.sin(turn);
      const v = -x * Math.sin(turn) + y * Math.cos(turn);
      expect(u > 4.6 && v > 4.6).toBe(false);
    }
    expect(roof!.groups.some((g) => g.surface === 'exterior')).toBe(true);
  });

  it('cuts everything off at the cutaway height', () => {
    const parts = generateFloor(room(), undefined, { cutHeight: 1.2 });
    expect(Math.max(...parts.flatMap(heights))).toBeCloseTo(1.2);
    expect(parts.some((p) => p.kind === 'ceiling')).toBe(false);
  });
});

it('warns when stairs run through a wall', () => {
  const crossing = addWall(
    addStair(room(), { x: 0.5, y: 1.5 }).floor,
    { x: 2, y: 0 },
    { x: 2, y: 3 },
  );
  const warns = (floor: Floor) => validateFloor(floor).some((i) => i.message.includes('stairs'));
  expect(warns(crossing)).toBe(true);
  expect(warns(addStair(createFloor(0), { x: 0, y: 0 }).floor)).toBe(false);
});

it('copies a floor upward with its windows and inside doors only', () => {
  const home = applyTemplate(
    createFloor(0),
    templates.find((t) => t.id === '2bhk')!,
  );
  const upper = floorAbove(home, 1);
  expect(upper.walls).toHaveLength(home.walls.length);
  const names = (f: Floor) => f.rooms.map((r) => r.name).sort();
  expect(names(upper)).toEqual(names(home));
  const count = (f: Floor, kind: string) => f.openings.filter((o) => o.kind === kind).length;
  expect(count(upper, 'window')).toBe(count(home, 'window'));
  expect(count(upper, 'door')).toBe(count(home, 'door') - 1);
});

describe.each(templates)('the $name template', (template) => {
  it('builds closed, outward-facing walls', () => {
    const parts = generateFloor(applyTemplate(createFloor(0), template));
    for (const part of wallsOf(parts)) {
      const { leak, volume, misaligned } = measure(part);
      expect(leak).toBeLessThan(1e-5);
      expect(volume).toBeGreaterThan(0);
      expect(misaligned).toBe(0);
    }
  });
});

describe('walking', () => {
  const floor = (() => {
    const base = room();
    return addOpening(base, 'door', base.walls[1]!.id, 1.5).floor;
  })();

  it('starts inside, stops at walls and passes through doors', () => {
    const start = startingPoint(floor);
    expect(start.x).toBeGreaterThan(0);
    expect(walk([floor], { at: { x: 2, y: 1.5 }, z: 0 }, { x: -5, y: 0 }).at.x).toBeGreaterThan(
      0.29,
    );
    expect(walk([floor], { at: { x: 2, y: 1.5 }, z: 0 }, { x: 4, y: 0 }).at.x).toBeCloseTo(6);
  });
});

const variants: [string, Partial<Stair>][] = [
  ['straight', {}],
  ['straight with two landings', { landings: 2 }],
  ['L-shaped', { shape: 'l' }],
  ['L-shaped with winders', { shape: 'l', corner: 'winder' }],
  ['U-shaped', { shape: 'u' }],
  ['U-shaped with winders', { shape: 'u', corner: 'winder' }],
  ['U with two landings', { shape: 'u', gap: 0.8 }],
  ['U with a gap and winders', { shape: 'u', gap: 0.8, corner: 'winder' }],
  ['spiral', { shape: 'spiral' }],
];

describe.each(variants)('%s stairs', (_, variant) => {
  const house = (turn: 'left' | 'right') => {
    const project = createProject({ name: 'Climb', floorCount: 2 });
    const [ground, upper] = project.floors.map((f) =>
      addRoom(f, { x: -10, y: -10 }, { x: 10, y: 10 }),
    ) as [Floor, Floor];
    const placed = addStair(ground, { x: 0, y: 0 });
    return { floors: [updateStair(placed.floor, placed.id, { ...variant, turn }), upper], upper };
  };
  /** Walks the line a climber follows, then a little further off the top. */
  const climb = (floors: Floor[]) => {
    const { path } = stairLayout(floors[0]!.stairs![0]!, floors[0]!);
    const [a, b] = path.slice(-2) as [Point, Point];
    const beyond = {
      x: b.x + ((b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y)) * 0.5,
      y: b.y + ((b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y)) * 0.5,
    };
    // A spiral is left sideways from its top step, away from the post.
    const { pole } = stairLayout(floors[0]!.stairs![0]!, floors[0]!);
    const route = [{ x: -0.5, y: 0 }, ...path, beyond];
    if (pole) {
      const post = {
        x: pole.reduce((sum, p) => sum + p.x, 0) / pole.length,
        y: pole.reduce((sum, p) => sum + p.y, 0) / pole.length,
      };
      const top = path[path.length - 2]!;
      route.splice(-2, 2, { x: top.x * 2.5 - post.x * 1.5, y: top.y * 2.5 - post.y * 1.5 });
    }
    const go = (points: Point[], z: number) =>
      points
        .slice(1)
        .reduce((from, to) => walk(floors, from, { x: to.x - from.at.x, y: to.y - from.at.y }), {
          at: points[0]!,
          z,
        });
    return { route, go };
  };

  it.each(['left', 'right'] as const)('can be climbed and descended turning %s', (turn) => {
    const { floors, upper } = house(turn);
    const { route, go } = climb(floors);
    const top = go(route, 0);
    expect(top.z).toBeCloseTo(upper.elevation);
    expect(go([...route].reverse(), top.z).z).toBeCloseTo(0);
  });

  it('can’t be walked into half way up, upstairs or down', () => {
    const { floors, upper } = house('right');
    // Head for the middle tread from well outside the flight.
    const { treads } = stairLayout(floors[0]!.stairs![0]!, floors[0]!);
    const { outline } = treads[Math.floor(treads.length / 2)]!;
    const target = {
      x: outline.reduce((sum, p) => sum + p.x, 0) / outline.length,
      y: outline.reduce((sum, p) => sum + p.y, 0) / outline.length,
    };
    const from = { x: target.x, y: -6 };
    const delta = { x: 0, y: target.y + 6 };
    expect(walk(floors, { at: from, z: 0 }, delta).z).toBeLessThan(upper.elevation / 2);
    expect(walk(floors, { at: from, z: upper.elevation }, delta).z).toBeCloseTo(upper.elevation);
  });

  it('keeps one riser per step and climbs the whole height', () => {
    const { floors, upper } = house('right');
    const { treads } = stairLayout(floors[0]!.stairs![0]!, floors[0]!);
    expect(treads).toHaveLength(stairSteps(2.95));
    expect(treads.at(-1)!.top).toBeCloseTo(upper.elevation);
    for (const part of generateFloor(floors[0]!).filter((p) => p.kind === 'stair')) {
      expect(measure(part).leak).toBeLessThan(1e-4);
      expect(measure(part).misaligned).toBe(0);
    }
  });
});
