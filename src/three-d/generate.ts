/**
 * Builds the 3D model from the architectural model. It reads the project and never changes it,
 * so the plan and the model can't disagree.
 */
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { pointInPolygon, insetPolygon, signedArea } from '@/geometry/polygon';
import { stairLayout, stairRise } from '@/geometry/stairs';
import { add, scale, unit } from '@/geometry/vector';
import { SLAB_M } from '@/shared/models/factory';
import type { Floor, Opening, Point, Project, Wall } from '@/shared/models/types';
import { defaults } from './catalogue';
import { toPolygon, wallRegions } from './footprints';
import { createMesh, shareVertices, type Geometry, type Surface } from './mesh';
import { pitchedRoof } from './roof';

export type PartKind =
  'wall' | 'slab' | 'room' | 'ceiling' | 'door' | 'window' | 'glass' | 'stair' | 'roof';

export interface Part extends Geometry {
  key: string;
  /** The architectural element this belongs to, for selection. */
  id: string;
  floorId: string;
  kind: PartKind;
  /** Finish for each surface that appears in `groups`. */
  materials: Partial<Record<Surface, string>>;
}

export interface Options {
  /** Cut everything off this far above the floor, for the cutaway view. */
  cutHeight?: number;
}

const FRAME = 0.05;
const LIFT = 0.005;

/** An upright box laid along a direction: `u` runs along it and `v` across it. */
function block(origin: Point, direction: Point, u: [number, number], v: [number, number]): Polygon {
  const across = { x: -direction.y, y: direction.x };
  const point = (a: number, b: number) => add(origin, add(scale(direction, a), scale(across, b)));
  return toPolygon([point(u[0], v[0]), point(u[1], v[0]), point(u[1], v[1]), point(u[0], v[1])]);
}

function wallPart(
  floor: Floor,
  wall: Wall,
  region: MultiPolygon,
  openings: Opening[],
  solid: MultiPolygon,
  top: number,
): Part {
  const mesh = createMesh();
  const direction = unit(wall.start, wall.end);
  const reach = wall.thickness / 2 + 0.05;
  const base = floor.elevation;
  const height = Math.min(wall.height, top);
  const cuts = openings.map((o) => ({
    from: o.sillHeight,
    to: o.sillHeight + o.height,
    box: block(wall.start, direction, [o.offset, o.offset + o.width], [-reach, reach]),
  }));
  // Between two of these heights the wall's outline doesn't change.
  const levels = [
    ...new Set([0, height, ...cuts.flatMap((c) => [c.from, c.to]).filter((z) => z < height)]),
  ].sort((a, b) => a - b);
  const cutBands = levels.slice(1).map((to, i) => {
    const middle = ((levels[i] as number) + to) / 2;
    const holes = cuts.filter((c) => c.from < middle && c.to > middle).map((c) => c.box);
    return holes.length ? polygonClipping.difference(region, ...holes) : region;
  });
  // Split at the neighbours' corners too, so a long face divides where one room meets the next.
  const bands = shareVertices([...cutBands, solid]).slice(0, cutBands.length);

  const within = (shape: MultiPolygon, p: Point) =>
    shape.some(([outer, ...holes]) => {
      const inRing = (ring: Ring) =>
        pointInPolygon(
          p,
          ring.map(([x, y]) => ({ x, y })),
        );
      return inRing(outer as Ring) && !holes.some(inRing);
    });
  const roomOf = (p: Point) => floor.rooms.find((r) => pointInPolygon(p, r.polygon));
  const inRoom = (p: Point) => Boolean(roomOf(p));
  const surfaceOf = (middle: Point, out: Point): Surface => {
    const probe = add(middle, scale(out, 0.02));
    const room = roomOf(probe);
    if (room) return room.wallMaterialId ? `room:${room.id}` : 'interior';
    // The sides of an opening.
    if (within(region, probe)) return 'interior';
    if (!within(solid, probe)) return 'exterior';
    // A joint face buried in a neighbour. Paint it like the face it could show through.
    const along = { x: -out.y * reach, y: out.x * reach };
    const showsOutside = [add(probe, along), add(probe, scale(along, -1))].some(
      (p) => !within(solid, p) && !inRoom(p),
    );
    return showsOutside ? 'exterior' : 'interior';
  };

  bands.forEach((band, i) => {
    mesh.sides(band, base + (levels[i] as number), base + (levels[i + 1] as number), surfaceOf);
  });
  if (bands.length) {
    mesh.flat(bands[0] as MultiPolygon, base, false, 'interior');
    mesh.flat(bands[bands.length - 1] as MultiPolygon, base + height, true, 'interior');
  }
  for (let i = 1; i < bands.length; i++) {
    const [below, above] = [bands[i - 1] as MultiPolygon, bands[i] as MultiPolygon];
    const z = base + (levels[i] as number);
    // The sill below a hole, and the underside of the wall above it.
    mesh.flat(polygonClipping.difference(below, above), z, true, 'interior');
    mesh.flat(polygonClipping.difference(above, below), z, false, 'interior');
  }

  return {
    ...mesh.build(),
    key: wall.id,
    id: wall.id,
    floorId: floor.id,
    kind: 'wall',
    materials: {
      interior: wall.materialId ?? defaults.wall,
      exterior: wall.materialId ?? defaults.exterior,
      ...Object.fromEntries(
        floor.rooms.flatMap((r) => (r.wallMaterialId ? [[`room:${r.id}`, r.wallMaterialId]] : [])),
      ),
    },
  };
}

/** Frames, leaves and glass that sit in a wall's opening. */
function joinery(floor: Floor, wall: Wall, opening: Opening, top: number): Part[] {
  const frame = createMesh();
  const glass = createMesh();
  const direction = unit(wall.start, wall.end);
  const half = wall.thickness / 2 + 0.01;
  const from = opening.offset;
  const to = from + opening.width;
  const [low, high] = [opening.sillHeight, opening.sillHeight + opening.height];
  const add3 = (
    mesh: typeof frame,
    u: [number, number],
    v: [number, number],
    z: [number, number],
  ) => {
    const roof = Math.min(z[1], top);
    if (roof - z[0] > 0.001) {
      mesh.prism(
        [block(wall.start, direction, u, v)],
        floor.elevation + z[0],
        floor.elevation + roof,
      );
    }
  };
  const across: [number, number] = [-half, half];
  add3(frame, [from, from + FRAME], across, [low, high]);
  add3(frame, [to - FRAME, to], across, [low, high]);
  add3(frame, [from + FRAME, to - FRAME], across, [high - FRAME, high]);

  const clear: [number, number] = [from + FRAME, to - FRAME];
  const width = clear[1] - clear[0];
  if (opening.kind === 'window') {
    add3(frame, clear, across, [low, low + FRAME]);
    add3(glass, clear, [-0.006, 0.006], [low + FRAME, high - FRAME]);
    if (opening.style !== 'fixed') {
      const middle = (from + to) / 2;
      add3(frame, [middle - 0.02, middle + 0.02], [-0.03, 0.03], [low + FRAME, high - FRAME]);
    }
  } else if (opening.style === 'sliding') {
    const panel = width / 2 + 0.03;
    add3(frame, [clear[0], clear[0] + panel], [0.005, 0.04], [0, high - FRAME]);
    add3(frame, [clear[1] - panel, clear[1]], [-0.04, -0.005], [0, high - FRAME]);
  } else {
    // Leaves stand open a little so the doorway reads as a door.
    const leaves =
      opening.style === 'double'
        ? [
            { hinge: clear[0], toward: 1, length: width / 2 },
            { hinge: clear[1], toward: -1, length: width / 2 },
          ]
        : opening.hinge === 'start'
          ? [{ hinge: clear[0], toward: 1, length: width }]
          : [{ hinge: clear[1], toward: -1, length: width }];
    const side = opening.swing === 'inward' ? 1 : -1;
    const open = (35 * Math.PI) / 180;
    const across2 = { x: -direction.y, y: direction.x };
    for (const leaf of leaves) {
      const hinge = add(wall.start, scale(direction, leaf.hinge));
      const along = add(
        scale(direction, leaf.toward * Math.cos(open)),
        scale(across2, side * Math.sin(open)),
      );
      frame.prism(
        [block(hinge, along, [0, leaf.length], [-0.02, 0.02])],
        floor.elevation,
        floor.elevation + Math.min(high - FRAME, top),
      );
    }
  }

  const material = opening.materialId ?? defaults[opening.kind];
  const part = (mesh: typeof frame, kind: PartKind): Part => ({
    ...mesh.build(),
    key: `${opening.id}:${kind}`,
    id: opening.id,
    floorId: floor.id,
    kind,
    materials: { body: material },
  });
  return [part(frame, opening.kind), part(glass, 'glass')].filter((p) => p.positions.length);
}

/** The floor's outer outline: everything its walls and rooms cover, with courtyards filled. */
export function floorOutline(floor: Floor, regions = wallRegions(floor.walls)): MultiPolygon {
  const pieces: Polygon[] = [
    ...[...regions.values()].flat(),
    ...floor.rooms.map((r) => toPolygon(r.polygon)),
  ];
  if (!pieces.length) return [];
  const [first, ...rest] = pieces;
  return polygonClipping.union(first as Polygon, ...rest).map(([outer]) => [outer as Ring]);
}

function stairParts(floor: Floor, top: number): Part[] {
  return (floor.stairs ?? [])
    .filter((s) => !s.hidden)
    .map((stair) => {
      const mesh = createMesh();
      const { treads, pole } = stairLayout(stair, floor);
      const rise = stairRise(floor);
      for (const tread of treads) {
        mesh.prism(
          [toPolygon(tread.outline)],
          floor.elevation + Math.min(tread.base, top),
          floor.elevation + Math.min(tread.top, top),
        );
      }
      if (pole) {
        // The post stands a hand rail's height above the floor it reaches.
        mesh.prism([toPolygon(pole)], floor.elevation, floor.elevation + Math.min(rise + 0.9, top));
      }
      return {
        ...mesh.build(),
        key: stair.id,
        id: stair.id,
        floorId: floor.id,
        kind: 'stair' as const,
        materials: { body: stair.materialId ?? defaults.stair },
      };
    });
}

/** One floor. `below` supplies the stairs that come up through this floor's slab. */
export function generateFloor(floor: Floor, below?: Floor, options: Options = {}): Part[] {
  const top = options.cutHeight ?? Infinity;
  const regions = wallRegions(floor.walls);
  const solid = [...regions.values()].flat();
  const parts: Part[] = [];
  const holes = (from: Floor | undefined) =>
    (from?.stairs ?? []).flatMap((s) =>
      stairLayout(s, from as Floor).treads.map((t) => toPolygon(t.outline)),
    );
  const cut = (region: MultiPolygon, openings: Polygon[]) =>
    openings.length && region.length ? polygonClipping.difference(region, ...openings) : region;

  const outline = floorOutline(floor, regions);
  if (outline.length) {
    const mesh = createMesh();
    mesh.prism(cut(outline, holes(below)), floor.elevation - SLAB_M, floor.elevation);
    parts.push({
      ...mesh.build(),
      key: `${floor.id}:slab`,
      id: floor.id,
      floorId: floor.id,
      kind: 'slab',
      materials: { body: defaults.slab },
    });
  }

  for (const wall of floor.walls) {
    if (wall.hidden) continue;
    const openings = floor.openings.filter((o) => o.wallId === wall.id);
    parts.push(wallPart(floor, wall, regions.get(wall.id) as MultiPolygon, openings, solid, top));
    openings
      .filter((o) => !o.hidden)
      .forEach((o) => parts.push(...joinery(floor, wall, o, Math.min(top, wall.height))));
  }

  for (const room of floor.rooms) {
    if (room.hidden) continue;
    const surface = [toPolygon(room.polygon)];
    const face = createMesh();
    face.flat(cut(surface, holes(below)), floor.elevation + LIFT, true, 'body');
    parts.push({
      ...face.build(),
      key: `${room.id}:floor`,
      id: room.id,
      floorId: floor.id,
      kind: 'room',
      materials: { body: room.floorMaterialId ?? defaults.floor },
    });
    const height = room.ceilingHeight ?? floor.ceilingHeight;
    if (height < top) {
      const ceiling = createMesh();
      ceiling.flat(cut(surface, holes(floor)), floor.elevation + height - LIFT, false, 'body');
      parts.push({
        ...ceiling.build(),
        key: `${room.id}:ceiling`,
        id: room.id,
        floorId: floor.id,
        kind: 'ceiling',
        materials: { body: room.ceilingMaterialId ?? defaults.ceiling },
      });
    }
  }

  return [...parts, ...stairParts(floor, top)];
}

/** A roof over the highest floor that has walls. */
export function generateRoof(project: Project): Part[] {
  const roof = project.roof;
  if (!roof || roof.type === 'none') return [];
  const floor = [...project.floors]
    .sort((a, b) => b.level - a.level)
    .find((f) => f.walls.length > 0);
  if (!floor) return [];
  const outline = floorOutline(floor);
  const eaves = floor.elevation + Math.max(...floor.walls.map((w) => w.height));
  const mesh = createMesh();

  if (roof.type === 'flat') {
    for (const [ring] of outline) {
      let points = (ring as Ring).slice(0, -1).map(([x, y]) => ({ x, y }));
      if (signedArea(points) < 0) points = points.reverse();
      const edge = insetPolygon(
        points,
        points.map(() => -roof.overhang),
      );
      mesh.prism([toPolygon(edge)], eaves, eaves + 0.2);
    }
  } else {
    try {
      pitchedRoof(mesh, outline, roof, eaves);
    } catch {
      // Walls a hair out of line can defeat the slope cutting; a flat roof beats no view.
      return generateRoof({ ...project, roof: { ...roof, type: 'flat' } });
    }
  }

  const geometry = mesh.build();
  if (!geometry.positions.length) return [];
  return [
    {
      ...geometry,
      key: 'roof',
      id: 'roof',
      floorId: floor.id,
      kind: 'roof',
      materials: { body: roof.materialId ?? defaults.roof, exterior: defaults.exterior },
    },
  ];
}
